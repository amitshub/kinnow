// Base URL of the FastAPI backend.
// For local dev this points at uvicorn's default port.
// When packaging for the Android WebView, set VITE_API_URL at build time
// to your deployed backend's public URL.
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const TOKEN_KEY = "kinonow_token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// remember = true keeps the login on this device until the user logs out (localStorage);
// false keeps it only for the current session (sessionStorage).
export function setToken(token, remember = true) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable
  }
}

/* ---- Busy tracking ----
   Every save/update/delete (anything that is not a GET) is counted while it is in flight, so the app can show
   a full-screen loader that blocks the screen behind it. An identical request fired again while the first one
   is still running (a double tap) is not sent twice: it shares the first request's result. */
let pendingWrites = 0;
const busyListeners = new Set();
const inFlight = new Map();
export const busy = {
  subscribe(fn) {
    busyListeners.add(fn);
    return () => busyListeners.delete(fn);
  },
  getSnapshot() {
    return pendingWrites;
  },
};
function setPending(delta) {
  pendingWrites += delta;
  busyListeners.forEach((fn) => fn());
}

function request(path, opts = {}) {
  const method = opts.method || "GET";
  if (method === "GET") return rawRequest(path, opts);

  const key = opts.isForm ? null : `${method} ${path} ${JSON.stringify(opts.body ?? null)}`;
  if (key && inFlight.has(key)) return inFlight.get(key);

  setPending(1);
  const promise = rawRequest(path, opts).finally(() => {
    setPending(-1);
    if (key) inFlight.delete(key);
  });
  if (key) inFlight.set(key, promise);
  return promise;
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function rawRequest(path, { method = "GET", body, isForm = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let payload = body;
  if (body && !isForm) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload,
  });

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    // no JSON body
  }

  if (!res.ok) {
    let message = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
    if (Array.isArray(message)) {
      // Validation errors: show just the readable part, e.g. "Mobile number must be exactly 10 digits"
      message = message.map((m) => String(m.msg || "").replace(/^Value error, /, "")).filter(Boolean).join("; ") || "Please check the details and try again";
    }
    throw new ApiError(typeof message === "string" ? message : JSON.stringify(message), res.status);
  }

  return data;
}

function qs(params) {
  const clean = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (clean.length === 0) return "";
  return "?" + new URLSearchParams(clean).toString();
}

export const api = {
  // ---- Auth ----
  async login(mobile, password, remember = true) {
    const form = new URLSearchParams();
    form.set("username", mobile);
    form.set("password", password);
    const data = await request(`/auth/login${remember ? "?remember=true" : ""}`, { method: "POST", body: form, isForm: true });
    setToken(data.access_token, remember);
    return data;
  },
  logout() {
    setToken(null);
  },
  me() {
    return request("/auth/me");
  },

  // ---- Packhouses ----
  listPackhouses() {
    return request("/packhouses");
  },

  // ---- Growers ----
  listGrowers(params = {}) {
    return request(`/growers${qs(params)}`);
  },
  createGrower(payload, packhouseId) {
    return request(`/growers${qs({ packhouse_id: packhouseId })}`, { method: "POST", body: payload });
  },
  updateGrower(id, payload) {
    return request(`/growers/${id}`, { method: "PUT", body: payload });
  },
  deleteGrower(id) {
    return request(`/growers/${id}`, { method: "DELETE" });
  },

  // ---- Incoming ----
  listIncoming(params = {}) {
    return request(`/incoming${qs(params)}`);
  },
  createIncoming(payload, packhouseId) {
    return request(`/incoming${qs({ packhouse_id: packhouseId })}`, { method: "POST", body: payload });
  },
  updateIncoming(id, payload) {
    return request(`/incoming/${id}`, { method: "PUT", body: payload });
  },
  deleteIncoming(id) {
    return request(`/incoming/${id}`, { method: "DELETE" });
  },

  // ---- Day summary ----
  listDaySummaries(params = {}) {
    return request(`/day-summary${qs(params)}`);
  },
  getDaySummary(date, params = {}) {
    return request(`/day-summary/${date}${qs(params)}`);
  },
  saveDaySummary(payload, packhouseId) {
    return request(`/day-summary${qs({ packhouse_id: packhouseId })}`, { method: "PUT", body: payload });
  },

  // ---- Payments ----
  listPayments(params = {}) {
    return request(`/payments${qs(params)}`);
  },
  createPayment(payload, packhouseId) {
    return request(`/payments${qs({ packhouse_id: packhouseId })}`, { method: "POST", body: payload });
  },
  approvePayment(id) {
    return request(`/payments/${id}/approve`, { method: "POST" });
  },
  rejectPayment(id) {
    return request(`/payments/${id}/reject`, { method: "POST" });
  },

  // ---- Users (admin) ----
  listUsers() {
    return request("/users");
  },
  createUser(payload) {
    return request("/users", { method: "POST", body: payload });
  },
  updateUser(id, payload) {
    return request(`/users/${id}`, { method: "PUT", body: payload });
  },
  toggleUserStatus(id) {
    return request(`/users/${id}/toggle-status`, { method: "PATCH" });
  },
  deleteUser(id) {
    return request(`/users/${id}`, { method: "DELETE" });
  },

  // ---- Customers (admin) ----
  listCustomers() {
    return request("/customers");
  },
  createCustomer(payload) {
    return request("/customers", { method: "POST", body: payload });
  },
  updateCustomer(id, payload) {
    return request(`/customers/${id}`, { method: "PUT", body: payload });
  },

  // ---- Orders (admin) ----
  listOrders(params = {}) {
    return request(`/orders${qs(params)}`);
  },
  createOrder(payload, packhouseId) {
    return request(`/orders${qs({ packhouse_id: packhouseId })}`, { method: "POST", body: payload });
  },
  updateOrderStatus(id, status) {
    return request(`/orders/${id}/status`, { method: "PATCH", body: { status } });
  },
  updateOrderChallan(id, payload) {
    return request(`/orders/${id}/challan`, { method: "PATCH", body: payload });
  },
  updateOrder(id, payload, packhouseId) {
    return request(`/orders/${id}${qs({ packhouse_id: packhouseId })}`, { method: "PUT", body: payload });
  },
  deleteOrder(id) {
    return request(`/orders/${id}`, { method: "DELETE" });
  },
  async getChallanPdf(orderId, mode = "letterhead") {
    const token = getToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/challan-pdf?mode=${mode}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let message = `Could not create the PDF (${res.status})`;
      try {
        const data = await res.json();
        if (data && typeof data.detail === "string") message = data.detail;
      } catch {
        // no JSON body
      }
      throw new ApiError(message, res.status);
    }
    return res.blob();
  },
  updateOrderItems(orderId, items) {
    return request(`/orders/${orderId}/items`, { method: "PUT", body: { items } });
  },
  uploadCustomerCard(customerId, file) {
    const formData = new FormData();
    formData.append("file", file);
    return request(`/customers/${customerId}/card`, { method: "POST", body: formData, isForm: true });
  },
  deleteCustomerCard(customerId) {
    return request(`/customers/${customerId}/card`, { method: "DELETE" });
  },
  async getCustomerCard(customerId) {
    const token = getToken();
    const res = await fetch(`${API_URL}/customers/${customerId}/card`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(`Could not load the business card (${res.status})`, res.status);
    return res.blob();
  },
  async getPaymentsPdf({ date, status, packhouseId } = {}) {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (status) params.set("status", status);
    if (packhouseId) params.set("packhouse_id", packhouseId);
    const query = params.toString();
    const token = getToken();
    const res = await fetch(`${API_URL}/payments/pdf${query ? `?${query}` : ""}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(`Could not create the PDF (${res.status})`, res.status);
    return res.blob();
  },
  async getSummaryPdf(date) {
    const token = getToken();
    const res = await fetch(`${API_URL}/orders/summary-pdf?date=${encodeURIComponent(date)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(`Could not create the PDF (${res.status})`, res.status);
    return res.blob();
  },
  uploadOrderFile(orderId, field, file) {
    const formData = new FormData();
    formData.append("file", file);
    return request(`/orders/${orderId}/upload?field=${field}`, { method: "POST", body: formData, isForm: true });
  },

  // ---- Catalog: brands / varieties / qualities ----
  // Read-only from the app's perspective — new values are added directly
  // in the database for now, no in-app management screen.
  listItems() {
    return request("/items");
  },
  listBrands() {
    return request("/brands");
  },
  listVarieties() {
    return request("/varieties");
  },
  listQualities() {
    return request("/qualities");
  },
};

export { ApiError };

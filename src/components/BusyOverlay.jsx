import React, { useSyncExternalStore } from "react";
import { busy } from "../api";

// Full-screen loader shown while any save/update/delete is running. It sits on top of everything,
// so nothing behind it (including the Save / Submit buttons) can be tapped a second time.
export default function BusyOverlay() {
  const pending = useSyncExternalStore(busy.subscribe, busy.getSnapshot);
  if (!pending) return null;
  return (
    <div
      role="alert"
      aria-busy="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(255,255,255,0.65)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        touchAction: "none",
      }}
    >
      <style>{"@keyframes kinnow-spin{to{transform:rotate(360deg)}}"}</style>
      <div
        style={{
          width: 44,
          height: 44,
          border: "4px solid #d1fae5",
          borderTopColor: "#1a8f5c",
          borderRadius: "50%",
          animation: "kinnow-spin 0.8s linear infinite",
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 600, color: "#065f46" }}>Saving… please wait</div>
    </div>
  );
}

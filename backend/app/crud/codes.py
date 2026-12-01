"""
Generates human-friendly sequential codes (G001, IN0001, PAY0001, ORD-0001 ...).

The next number is one more than the HIGHEST existing code (not the row count), so
deleting orders/growers/payments never makes a new code collide with an existing one.
"""

import re

from sqlalchemy.orm import Session


def next_code(db: Session, model, prefix: str, width: int) -> str:
    pattern = re.compile(r"^" + re.escape(prefix) + r"(\d+)$")
    highest = 0
    for (code,) in db.query(model.code).filter(model.code.like(f"{prefix}%")).all():
        m = pattern.match(code or "")
        if m:
            highest = max(highest, int(m.group(1)))
    return f"{prefix}{str(highest + 1).zfill(width)}"

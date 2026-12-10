#!/usr/bin/env python3
"""Generate synthetic Endute Connect fixtures (documented response shapes, made-up data).

Writes supabase/fixtures/endute/*.json. Deterministic: same output every run.
Run with: python3 -I scripts/gen-endute-fixtures.py
"""
import json
import random
import uuid
from datetime import date, timedelta
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "supabase" / "fixtures" / "endute"
ANCHOR = date(2026, 12, 10)
NS = uuid.UUID("6f1b8f8e-0000-4000-8000-000000000000")
rng = random.Random(42)


def uid(name: str) -> str:
    return str(uuid.uuid5(NS, name))


CONN = uid("conn-sandbox")
CURRENT = uid("acc-current")
SAVINGS = uid("acc-savings")
CARD = uid("acc-card")

connections = [
    {"id": CONN, "institution": "Endute Sandbox Bank", "status": "linked", "expires_at": None, "sandbox": True}
]


def account(aid, name, kind, masked, count):
    return {
        "id": aid,
        "institution": "Endute Sandbox Bank",
        "name": name,
        "masked_identifier": masked,
        "account_type": kind,
        "currency": "GBP",
        "status": "enabled",
        "sandbox": True,
        "last_synced_at": f"{ANCHOR.isoformat()}T08:00:00Z",
        "oldest_booking_date": (ANCHOR - timedelta(days=60)).isoformat(),
        "transaction_count": count,
        "consent_renewal_due": None,
        "available_history_days": 730,
    }


def tx(name, account_id, day, amount, description, counterparty=None, merchant=None,
       category=None, domain=None, mcc=None, pending=False, btc=None):
    d = (ANCHOR - timedelta(days=day)).isoformat()
    return {
        "id": uid(f"tx-{name}"),
        "booking_date": d,
        "value_date": d,
        "amount": f"{amount:.2f}",
        "currency": "GBP",
        "description": description,
        "counterparty": counterparty,
        "enrichment": {
            "merchant_name": merchant,
            "category": category,
            "brand_domain": domain,
            "confidence": 0.95 if merchant else None,
            "source": "curated" if merchant else None,
        },
        "sandbox": True,
        "upstream_transaction_id": None if pending else "UP" + uid(f"up-{name}")[:10].upper(),
        "merchant_category_code": mcc,
        "bank_transaction_code": btc,
        "proprietary_bank_transaction_code": None,
        "end_to_end_id": None,
        "mandate_id": None,
        "entry_reference": None,
        "pending": pending,
    }


SHOPS = [
    ("Tesco", "TESCO STORES 2231", "Groceries", "tesco.com", "5411", (12, 65)),
    ("Sainsbury's", "SAINSBURYS S/MKT", "Groceries", "sainsburys.co.uk", "5411", (8, 48)),
    ("Pret A Manger", "PRET A MANGER", "Eating out", "pret.co.uk", "5814", (3, 9)),
    ("Costa Coffee", "COSTA COFFEE 41872", "Eating out", "costa.co.uk", "5814", (3, 6)),
    ("TfL", "TFL TRAVEL CH", "Transport", "tfl.gov.uk", "4111", (2, 9)),
    ("Shell", "SHELL KINGSTON", "Transport", "shell.co.uk", "5541", (30, 70)),
    ("Deliveroo", "DELIVEROO", "Takeaway", "deliveroo.co.uk", "5812", (15, 35)),
    ("Screwfix", "SCREWFIX DIRECT", "Home", "screwfix.com", "5251", (6, 80)),
    ("Corner Shop", "LONDIS 0091", None, None, "5499", (1, 6)),
]

current_tx, card_tx, savings_tx = [], [], []

for day in range(0, 60):
    for i in range(rng.choice([0, 1, 1, 2, 3])):
        merchant, desc, cat, dom, mcc, (lo, hi) = rng.choice(SHOPS)
        amount = -round(rng.uniform(lo, hi), 2)
        target = card_tx if rng.random() < 0.35 else current_tx
        acc = CARD if target is card_tx else CURRENT
        target.append(tx(f"shop-{day}-{i}", acc, day, amount, desc, None, merchant, cat, dom, mcc))

# Salary on the 25th of each month.
for month_day in [date(2026, 10, 25), date(2026, 11, 25)]:
    day = (ANCHOR - month_day).days
    current_tx.append(tx(f"salary-{month_day}", CURRENT, day, 2850.00, "SALARY ACME WIDGETS LTD", "Acme Widgets Ltd",
                         None, "Income", None, None, btc="PMNT-RCDT-ESCT"))

# Card repayment: both sides visible (pair rule).
current_tx.append(tx("repay-out", CURRENT, 12, -480.00, "AMERICAN EXPRESS", "American Express", None, "Transfers"))
card_tx.append(tx("repay-in", CARD, 11, 480.00, "PAYMENT RECEIVED - THANK YOU", None, None, "Transfers"))

# Savings move: both sides visible.
current_tx.append(tx("to-saver", CURRENT, 5, -250.00, "TO RAINY DAY SAVINGS", "Rainy Day Savings", None, "Transfers"))
savings_tx.append(tx("from-current", SAVINGS, 5, 250.00, "FROM EVERYDAY CURRENT", "Everyday Current", None, "Transfers"))
savings_tx.append(tx("interest", SAVINGS, 9, 4.12, "INTEREST PAID", None, None, "Income"))

# Pot move with only one side visible.
current_tx.append(tx("pot-move", CURRENT, 3, -100.00, "TO POT HOLIDAY", None, None, "Transfers"))

# A refund on the card for an earlier Screwfix purchase.
card_tx.append(tx("screwfix-buy", CARD, 20, -64.99, "SCREWFIX DIRECT", None, "Screwfix", "Home", "screwfix.com", "5251"))
card_tx.append(tx("screwfix-refund", CARD, 8, 24.99, "SCREWFIX DIRECT REFUND", None, "Screwfix", "Home", "screwfix.com", "5251"))

# Pending rows (ids are snapshots: Endute replaces them on booking).
current_tx.append(tx("pending-1", CURRENT, 0, -7.45, "PRET A MANGER", None, "Pret A Manger", "Eating out", "pret.co.uk", "5814", pending=True))
card_tx.append(tx("pending-2", CARD, 0, -42.10, "DELIVEROO", None, "Deliveroo", "Takeaway", "deliveroo.co.uk", "5812", pending=True))


# Endute pages hold 100 rows; fixtures use 40 so the cursor chain is exercised too.
PAGE_SIZE = 40


def pages(rows, account_id):
    booked = sorted([r for r in rows if not r["pending"]], key=lambda r: r["booking_date"], reverse=True)
    pending = [r for r in rows if r["pending"]]
    out = []
    for i in range(0, max(len(booked), 1), PAGE_SIZE):
        chunk = booked[i:i + PAGE_SIZE]
        if i == 0:
            chunk = pending + chunk  # pending rows only on the first page
        out.append(chunk)
    return [
        {
            "next": (f"https://api.endute.com/v1/accounts/{account_id}/transactions?cursor=page{n + 1}"
                     if n + 1 < len(out) else None),
            "previous": None,
            "results": chunk,
        }
        for n, chunk in enumerate(out)
    ]


accounts = [
    account(CURRENT, "Everyday Current", "current", "4821", len(current_tx)),
    account(SAVINGS, "Rainy Day Savings", "savings", "9930", len(savings_tx)),
    account(CARD, "Sandbox Credit Card", "credit_card", "1007", len(card_tx)),
]
balances = {
    CURRENT: {"account_id": CURRENT, "balance": "2410.6000", "currency": "GBP", "fetched_at": f"{ANCHOR}T08:00:00Z"},
    SAVINGS: {"account_id": SAVINGS, "balance": "5204.1200", "currency": "GBP", "fetched_at": f"{ANCHOR}T08:00:00Z"},
    CARD: {"account_id": CARD, "balance": "-612.4000", "currency": "GBP", "fetched_at": f"{ANCHOR}T08:00:00Z"},
}

OUT.mkdir(parents=True, exist_ok=True)
for f in OUT.glob("*.json"):
    f.unlink()
(OUT / "connections.json").write_text(json.dumps(connections, indent=2) + "\n")
(OUT / "accounts.json").write_text(json.dumps(accounts, indent=2) + "\n")
for aid, rows in [(CURRENT, current_tx), (SAVINGS, savings_tx), (CARD, card_tx)]:
    (OUT / f"balance-{aid}.json").write_text(json.dumps(balances[aid], indent=2) + "\n")
    for n, page in enumerate(pages(rows, aid)):
        (OUT / f"transactions-{aid}-{n}.json").write_text(json.dumps(page, indent=2) + "\n")

print(f"wrote fixtures to {OUT}: {len(current_tx)} current, {len(card_tx)} card, {len(savings_tx)} savings rows")

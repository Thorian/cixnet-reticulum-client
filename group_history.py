"""Reconcile hubs that replace a client's outgoing RRC message identifier."""

import re
import time


def message_kind(kind, body):
    """Recognise specific automatic notices sent as ordinary RRC chat/actions."""
    if not isinstance(body, str):
        return kind
    text = body.strip()
    if kind == 20 and (
        re.fullmatch(
            r"Welcome to #\S+, [^\r\n]+! Ask your question, and give people some time to answer\.",
            text,
        )
        or re.fullmatch(r"New on rmap\.world(?: \(\d+\))?: [^\r\n]+", text)
        and "https://rmap.world" in text
    ):
        return 21
    if kind == 22 and re.fullmatch(
        r"is (?:away|back) \(rBrowser2 Auto-away System\)", text
    ):
        return 21
    return kind


def confirm_echo(db, session, event, room, body):
    if event[1] not in (20, 21, 22) or event[4] != session.identity.hash:
        return False
    # ID-preserving hubs already use the normal primary-key confirmation path.
    if db.execute(
        "SELECT 1 FROM events WHERE owner=? AND hub=? AND mid=?",
        (session.owner, session.address, event[2].hex()),
    ).fetchone():
        return False
    candidates = db.execute(
        "SELECT rowid,body FROM events WHERE owner=? AND hub=? AND room=? AND sender=? AND kind=? AND confirmed=0 AND received>=? ORDER BY received,rowid LIMIT 100",
        (
            session.owner,
            session.address,
            room,
            event[4].hex(),
            event[1],
            time.time() - 120,
        ),
    )
    for rowid, pending_body in candidates:
        if pending_body.strip() == body.strip():
            db.execute(
                "UPDATE events SET mid=?,body=?,nick=?,confirmed=1 WHERE rowid=?",
                (
                    event[2].hex(),
                    body,
                    event.get(7, "") if isinstance(event.get(7, ""), str) else "",
                    rowid,
                ),
            )
            return True
    return False


def compact_echo_pairs(db):
    """Repair earlier pending/echo pairs one-to-one; never merge two real echoes."""
    pending = list(
        db.execute(
            "SELECT rowid,owner,hub,room,sender,kind,body,received FROM events WHERE confirmed=0 AND sender=owner AND kind IN (20,22) ORDER BY received,rowid"
        )
    )
    used = set()
    removed = 0
    for rowid, owner, hub, room, sender, kind, body, received in pending:
        candidates = db.execute(
            "SELECT rowid,body FROM events WHERE owner=? AND hub=? AND room=? AND sender=? AND kind=? AND confirmed=1 AND received BETWEEN ? AND ? ORDER BY received,rowid",
            (owner, hub, room, sender, kind, received, received + 120),
        )
        for echo_id, echo_body in candidates:
            if echo_id not in used and body.strip() == echo_body.strip():
                db.execute("DELETE FROM events WHERE rowid=?", (rowid,))
                used.add(echo_id)
                removed += 1
                break
    return removed

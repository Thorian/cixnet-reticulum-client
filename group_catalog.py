"""Persistent public room directories and a sequential, cancellable fetch job."""

import json
import re
import threading
import time

import RNS


class RoomCatalog:
    def __init__(self, groups):
        self.groups = groups
        self.jobs = {}
        groups.db.execute(
            "CREATE TABLE IF NOT EXISTS room_catalog(owner TEXT,address TEXT,name TEXT,rooms TEXT,checked REAL,PRIMARY KEY(owner,address))"
        )
        groups.db.commit()

    def save(self, session):
        with self.groups.lock:
            self.groups.db.execute(
                "INSERT OR REPLACE INTO room_catalog VALUES(?,?,?,?,?)",
                (
                    session.owner,
                    session.address,
                    session.name,
                    json.dumps(session.available_rooms),
                    time.time(),
                ),
            )
            self.groups.db.execute(
                "DELETE FROM room_catalog WHERE owner=? AND address NOT IN (SELECT address FROM room_catalog WHERE owner=? ORDER BY checked DESC LIMIT 256)",
                (session.owner, session.owner),
            )
            self.groups.db.commit()
        session.list_saved = session.list_updated

    def entries(self, owner):
        return [
            dict(
                address=address,
                name=name,
                availableRooms=json.loads(rooms),
                roomListChecked=checked,
                roomListLoaded=True,
                rooms=[],
                joined=[],
                phase="available",
                saved=False,
            )
            for address, name, rooms, checked in self.groups.db.execute(
                "SELECT address,name,rooms,checked FROM room_catalog WHERE owner=?",
                (owner,),
            )
        ]

    def status(self, owner):
        job = self.jobs.get(owner)
        keys = (
            "running",
            "total",
            "completed",
            "succeeded",
            "failed",
            "current",
            "cancelled",
            "error",
        )
        return {key: job.get(key) for key in keys} if job else None

    def cancel(self, owner):
        with self.groups.lock:
            job = self.jobs.get(owner)
            if job and job["running"]:
                job["cancel"].set()
            return self.status(owner)

    def start(self, owner, targets):
        self.groups._profile(owner)
        if self.groups.network.phase != "running":
            raise ValueError("Start Reticulum before fetching rooms")
        if not isinstance(targets, list) or len(targets) > 256:
            raise ValueError("Fetch up to 256 known hubs at a time")
        unique = {}
        for target in targets:
            if (
                not isinstance(target, dict)
                or not isinstance(target.get("address"), str)
                or not re.fullmatch("[0-9a-f]{32}", target["address"])
            ):
                raise ValueError("Invalid hub destination")
            name = target.get("name")
            unique[target["address"]] = (
                name.strip()[:128]
                if isinstance(name, str) and name.strip()
                else target["address"][:8]
            )
        with self.groups.lock:
            old = self.jobs.get(owner)
            if old and old["running"]:
                return self.status(owner)
            job = dict(
                running=True,
                total=len(unique),
                completed=0,
                succeeded=0,
                failed=0,
                current="",
                cancelled=False,
                cancel=threading.Event(),
            )
            self.jobs[owner] = job
        threading.Thread(
            target=self._fetch, args=(owner, unique, job), daemon=True
        ).start()
        return self.status(owner)

    def _fetch(self, owner, targets, job):
        try:
            profile = self.groups._profile(owner)
            identity = RNS.Identity.from_file(
                str(self.groups.profiles.directory / (owner + ".identity"))
            )
            for address, name in targets.items():
                if job["cancel"].is_set() or self.groups.stop_event.is_set():
                    break
                with self.groups.lock:
                    job["current"] = name
                    cached = self.groups.db.execute(
                        "SELECT checked FROM room_catalog WHERE owner=? AND address=?",
                        (owner, address),
                    ).fetchone()
                    session = self.groups.sessions.get((owner, address))
                # Repeated button presses must not continually query the same hubs.
                if cached and time.time() - cached[0] < 300:
                    job["succeeded"] += 1
                    job["completed"] += 1
                    continue
                try:
                    success = self._fetch_one(
                        owner, address, name, profile, identity, session, job
                    )
                except Exception as error:
                    RNS.log("Room list unavailable: " + str(error), RNS.LOG_DEBUG)
                    success = False
                if job["cancel"].is_set() or self.groups.stop_event.is_set():
                    break
                job["succeeded" if success else "failed"] += 1
                job["completed"] += 1
        except Exception as error:
            RNS.log("Room directory fetch failed: " + str(error), RNS.LOG_DEBUG)
            job["error"] = str(error)
        finally:
            job["cancelled"] = job["cancel"].is_set() or self.groups.stop_event.is_set()
            job["running"] = False
            job["current"] = ""

    def _fetch_one(self, owner, address, name, profile, identity, session, job):
        from groups import Session

        temporary = None
        try:
            if not session or session.phase != "connected":
                temporary = session = Session(
                    self.groups,
                    owner,
                    address,
                    identity,
                    profile.get("display_name") or profile["nickname"],
                )
                session.temporary = True
                session.name = name
                threading.Thread(target=session.connect, daemon=True).start()
            else:
                with self.groups.lock:
                    session.request_rooms()
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if job["cancel"].wait(0.2) or self.groups.stop_event.is_set():
                    return False
                with self.groups.lock:
                    if (
                        session.room_list_loaded
                        and time.monotonic() - session.list_updated >= 3
                    ):
                        self.save(session)
                        return True
                    if session.phase in ("failed", "disconnected"):
                        return False
            return False
        finally:
            if temporary:
                temporary.close()

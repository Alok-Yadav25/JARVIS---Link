import hashlib
import json
import sqlite3
import time
from datetime import UTC, datetime
from pathlib import Path


class Store:
    def __init__(self, path: Path):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS trusted(id TEXT PRIMARY KEY, pub TEXT NOT NULL, name TEXT, created REAL);
        CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, ts REAL, device TEXT, event TEXT, data TEXT);
        CREATE TABLE IF NOT EXISTS memory(key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS requests(device TEXT, request_id TEXT, created REAL,
                                            PRIMARY KEY(device, request_id));
        CREATE INDEX IF NOT EXISTS audit_device_event_ts ON audit(device,event,ts);
        """)

    def trust(self, id, pub, name):
        self.db.execute("INSERT OR REPLACE INTO trusted VALUES (?,?,?,?)", (id, pub, name[:80], time.time()))
        self.db.commit()

    def trusted(self, id, expiry=0):
        row = self.db.execute("SELECT * FROM trusted WHERE id=?", (id,)).fetchone()
        if row and (not expiry or time.time() - row["created"] < expiry * 86400):
            return dict(row)
        return None

    def devices(self):
        return [dict(r) for r in self.db.execute("SELECT id,name,created FROM trusted")]

    def revoke(self, id):
        self.db.execute("DELETE FROM trusted WHERE id=?", (id,))
        self.db.commit()

    def log(self, device, event, data):
        encoded = json.dumps(data, ensure_ascii=False, default=str)
        if len(encoded) > 100000:
            encoded = json.dumps(
                {
                    "truncated": True,
                    "original_characters": len(encoded),
                    "sha256": hashlib.sha256(encoded.encode("utf-8")).hexdigest(),
                    "preview": encoded[:6000],
                },
                ensure_ascii=False,
            )
        self.db.execute(
            "INSERT INTO audit(ts,device,event,data) VALUES(?,?,?,?)",
            (time.time(), device, event, encoded),
        )
        self.db.commit()

    def logs(self, search="", limit=100, max_bytes=None):
        rows, used = [], 0
        for r in self.db.execute(
            "SELECT * FROM audit WHERE data LIKE ? OR event LIKE ? ORDER BY id DESC LIMIT ?",
            (f"%{search[:100]}%", f"%{search[:100]}%", min(limit, 500)),
        ):
            row = {**dict(r), "data": self.decode_log(r["data"])}
            size = len(json.dumps(row, ensure_ascii=False).encode("utf-8"))
            if max_bytes is not None and used + size > max_bytes:
                break
            rows.append(row)
            used += size
        return rows

    @staticmethod
    def decode_log(encoded):
        try:
            return json.loads(encoded)
        except json.JSONDecodeError:
            return {"truncated": True, "legacy_invalid_json": True, "preview": encoded[:6000]}

    def claim_request(self, device, request_id):
        cursor = self.db.execute("INSERT OR IGNORE INTO requests VALUES(?,?,?)", (device, request_id, time.time()))
        claimed = cursor.rowcount == 1
        self.db.execute(
            "DELETE FROM requests WHERE rowid NOT IN (SELECT rowid FROM requests ORDER BY created DESC LIMIT 10000)"
        )
        self.db.commit()
        return claimed

    def actions_today(self, device):
        start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
        return self.db.execute(
            "SELECT count(*) FROM audit WHERE device=? AND event='tool.start' AND ts>=?", (device, start)
        ).fetchone()[0]

    def set(self, key, value):
        self.db.execute("INSERT OR REPLACE INTO meta VALUES (?,?)", (key, json.dumps(value)))
        self.db.commit()

    def get(self, key, default=None):
        row = self.db.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        return json.loads(row[0]) if row else default

    def facts(self):
        return {r["key"]: r["value"] for r in self.db.execute("SELECT * FROM memory")}

    def remember(self, key, value):
        self.db.execute("INSERT OR REPLACE INTO memory VALUES (?,?)", (key[:100], value[:2000]))
        self.db.commit()

    def forget(self, key):
        self.db.execute("DELETE FROM memory WHERE key=?", (key,))
        self.db.commit()

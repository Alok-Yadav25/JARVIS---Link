"""Account data only. Laptop relay packets never enter this database."""

import base64
import hashlib
import hmac
import os
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PASSWORD_WORK = threading.BoundedSemaphore(2)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    with PASSWORD_WORK:
        value = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1, maxmem=128 * 1024 * 1024)
    return salt + ":" + value.hex()


def password_matches(password, encoded):
    return hmac.compare_digest(password_hash(password, encoded.split(":")[0]), encoded)


class CloudStore:
    def __init__(self, url, vault_key):
        self.url = url
        self.postgres = url.startswith(("postgres://", "postgresql://"))
        raw_key = base64.urlsafe_b64decode(vault_key)
        if len(raw_key) != 32:
            raise ValueError("CLOUD_VAULT_KEY must decode to exactly 32 bytes")
        self.cipher = AESGCM(raw_key)
        if not self.postgres:
            if not url.startswith("sqlite:///"):
                raise ValueError("CLOUD_DATABASE_URL must use postgres or sqlite:///")
            path = Path(url.removeprefix("sqlite:///"))
            path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            path.touch(mode=0o600, exist_ok=True)
            os.chmod(path, 0o600)
            self.path = path
        with self.connect() as db:
            if self.postgres:
                # A private schema avoids Supabase's default public Data API exposure.
                db.execute("CREATE SCHEMA IF NOT EXISTS jarvis_private")
                db.execute("REVOKE ALL ON SCHEMA jarvis_private FROM PUBLIC")
            for statement in [
                "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL, vault TEXT, model TEXT NOT NULL, created BIGINT NOT NULL)",
                "CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires BIGINT NOT NULL)",
                "CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, hash TEXT UNIQUE NOT NULL, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, device TEXT NOT NULL, created BIGINT NOT NULL, expires BIGINT NOT NULL)",
            ]:
                self.execute(db, statement)

    @contextmanager
    def connect(self):
        if self.postgres:
            import psycopg
            from psycopg.rows import dict_row

            db = psycopg.connect(self.url, row_factory=dict_row, connect_timeout=10, prepare_threshold=None)
            db.execute("SET search_path TO jarvis_private")
        else:
            db = sqlite3.connect(self.path, timeout=10)
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def execute(self, db, sql, params=()):
        return db.execute(sql.replace("?", "%s") if self.postgres else sql, params)

    def one(self, sql, params=()):
        with self.connect() as db:
            row = self.execute(db, sql, params).fetchone()
            return dict(row) if row else None

    def run(self, sql, params=()):
        with self.connect() as db:
            self.execute(db, sql, params)

    def seal(self, account, value):
        nonce = secrets.token_bytes(12)
        return base64.urlsafe_b64encode(nonce + self.cipher.encrypt(nonce, value.encode(), account.encode())).decode()

    def key(self, account):
        value = base64.urlsafe_b64decode(account["vault"])
        return self.cipher.decrypt(value[:12], value[12:], account["id"].encode()).decode()

    def session(self, token):
        return self.one(
            "SELECT a.* FROM accounts a JOIN sessions s ON s.account=a.id WHERE s.hash=? AND s.expires>?",
            (digest(token), int(time.time())),
        )

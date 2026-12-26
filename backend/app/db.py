"""Postgres access and session verification (Neon).

`get_db()` returns a small table client with the query-builder calls the
routes use. It connects as the database owner, so every route must do its own
ownership checks.
"""

import json
import logging
import re
import threading
from dataclasses import dataclass
from typing import Any, Optional
from urllib.parse import urlparse

import jwt
from psycopg import sql
from psycopg_pool import ConnectionPool

from app.config import get_settings

log = logging.getLogger(__name__)

_client: Optional["Database"] = None
_client_lock = threading.Lock()
_jwks: Optional[jwt.PyJWKClient] = None
_claimed: set = set()


class DatabaseNotConfigured(RuntimeError):
    pass


@dataclass
class Result:
    data: Any
    count: Optional[int] = None


_JSON_PATH = re.compile(r"^(\w+)->>(\w+)$")


def _column(name: str) -> sql.Composable:
    """A column, or one text key inside a JSON column (`result->>is_harmful`)."""
    path = _JSON_PATH.match(name)
    if path:
        return sql.SQL("{}->>{}").format(sql.Identifier(path[1]), sql.Literal(path[2]))
    return sql.Identifier(name)


def _columns(spec: str) -> sql.Composable:
    if spec.strip() == "*":
        return sql.SQL("*")
    return sql.SQL(", ").join(sql.Identifier(c.strip()) for c in spec.split(","))


class Query:
    def __init__(self, database: "Database", table: str) -> None:
        self._db, self._name, self._table = database, table, sql.Identifier("public", table)
        self._op, self._spec, self._payload = "select", "*", None
        self._count, self._head, self._single = False, False, False
        self._where: list = []
        self._params: list = []
        self._order: list = []
        self._limit: Optional[int] = None
        self._offset = 0

    # ---- operations ----
    def select(self, columns: str = "*", count: Optional[str] = None, head: bool = False) -> "Query":
        self._op, self._spec, self._count, self._head = "select", columns, count is not None, head
        return self

    def insert(self, payload: dict) -> "Query":
        self._op, self._payload = "insert", payload
        return self

    def upsert(self, payload: dict) -> "Query":
        self._op, self._payload = "upsert", payload
        return self

    def update(self, payload: dict) -> "Query":
        self._op, self._payload = "update", payload
        return self

    def delete(self) -> "Query":
        self._op = "delete"
        return self

    # ---- filters ----
    def eq(self, column: str, value: Any) -> "Query":
        self._where.append(sql.SQL("{} = %s").format(_column(column)))
        self._params.append(value)
        return self

    def ilike(self, column: str, value: str) -> "Query":
        """Case-insensitive equality; wildcards in the value are not special."""
        self._where.append(sql.SQL("lower({}) = lower(%s)").format(_column(column)))
        self._params.append(value)
        return self

    def order(self, column: str, desc: bool = False) -> "Query":
        self._order.append(sql.SQL("{} {}").format(_column(column), sql.SQL("DESC" if desc else "ASC")))
        return self

    def limit(self, n: int) -> "Query":
        self._limit = n
        return self

    def range(self, start: int, end: int) -> "Query":
        self._offset, self._limit = start, end - start + 1
        return self

    def single(self) -> "Query":
        self._single, self._limit = True, 1
        return self

    # ---- execution ----
    def _filter(self) -> sql.Composable:
        if not self._where:
            return sql.SQL("")
        return sql.SQL(" WHERE ") + sql.SQL(" AND ").join(self._where)

    def _write(self) -> tuple:
        names = sql.SQL(", ").join(sql.Identifier(k) for k in self._payload)
        # jsonb_populate_record casts every value to its column's type.
        source = sql.SQL("jsonb_populate_record(NULL::{}, %s::jsonb) AS r").format(self._table)
        values = sql.SQL(", ").join(sql.SQL("r.{}").format(sql.Identifier(k)) for k in self._payload)
        body = json.dumps(self._payload, default=str)
        returning = sql.SQL(" RETURNING row_to_json(t)")
        if self._op == "update":
            assign = sql.SQL(", ").join(
                sql.SQL("{0} = (SELECT r.{0} FROM {1})").format(sql.Identifier(k), source) for k in self._payload
            )
            statement = sql.SQL("UPDATE {} AS t SET ").format(self._table) + assign + self._filter() + returning
            return statement, [body] * len(self._payload) + self._params
        statement = sql.SQL("INSERT INTO {} AS t ({}) SELECT {} FROM {}").format(self._table, names, values, source)
        if self._op == "upsert":
            changes = sql.SQL(", ").join(
                sql.SQL("{0} = EXCLUDED.{0}").format(sql.Identifier(k)) for k in self._payload if k != "key"
            )
            statement += sql.SQL(" ON CONFLICT (key) DO UPDATE SET ") + changes
        return statement + returning, [body]

    def execute(self) -> Result:
        if self._op in ("insert", "upsert", "update"):
            return Result([r[0] for r in self._db.run(*self._write())])
        if self._op == "delete":
            if not self._where:
                raise ValueError("Refusing to delete without a filter")
            statement = sql.SQL("DELETE FROM {} AS t").format(self._table) + self._filter()
            return Result([r[0] for r in self._db.run(statement + sql.SQL(" RETURNING row_to_json(t)"), self._params)])

        count = None
        if self._count:
            total = sql.SQL("SELECT count(*) FROM {}").format(self._table) + self._filter()
            count = self._db.run(total, self._params)[0][0]
        if self._head:
            return Result([], count)
        inner = sql.SQL("SELECT {} FROM {}").format(_columns(self._spec), self._table) + self._filter()
        if self._order:
            inner += sql.SQL(" ORDER BY ") + sql.SQL(", ").join(self._order)
        params = list(self._params)
        if self._limit is not None:
            inner += sql.SQL(" LIMIT %s OFFSET %s")
            params += [self._limit, self._offset]
        rows = [r[0] for r in self._db.run(sql.SQL("SELECT row_to_json(q) FROM ({}) q").format(inner), params)]
        if self._single:
            return Result(rows[0] if rows else None, count)
        return Result(rows, count)


class Database:
    def __init__(self, url: str) -> None:
        # The compute sleeps when idle and drops connections, so each one is
        # checked before use. prepare_threshold=None is needed by the pooler.
        self._pool = ConnectionPool(
            url,
            min_size=0,
            max_size=5,
            max_idle=120,
            timeout=20,
            open=True,
            check=ConnectionPool.check_connection,
            kwargs={"prepare_threshold": None, "connect_timeout": 15},
        )

    def table(self, name: str) -> Query:
        return Query(self, name)

    def run(self, statement, params=()) -> list:
        with self._pool.connection() as conn:
            cursor = conn.execute(statement, params)
            return cursor.fetchall() if cursor.description else []

    def claim_legacy_account(self, user_id: str, email: str) -> int:
        """Give a verified user the rows saved under the same email before the move to Neon."""
        with self._pool.connection() as conn:
            row = conn.execute(
                "UPDATE public.legacy_users SET claimed_by = %s, claimed_at = now() "
                "WHERE lower(email) = lower(%s) AND claimed_by IS NULL RETURNING id",
                (user_id, email),
            ).fetchone()
            if not row:
                return 0
            moved = 0
            for table in ("identification_history", "species_submissions"):
                moved += conn.execute(
                    sql.SQL("UPDATE {} SET user_id = %s WHERE user_id = %s").format(sql.Identifier("public", table)),
                    (user_id, row[0]),
                ).rowcount
            return moved


def get_db() -> Database:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                url = get_settings().database_url
                if not url:
                    raise DatabaseNotConfigured("DATABASE_URL must be set on the backend")
                _client = Database(url)
    return _client


def _decode(token: str) -> dict:
    global _jwks
    base = get_settings().neon_auth_url
    if not base:
        raise DatabaseNotConfigured("NEON_AUTH_BASE_URL must be set on the backend")
    if _jwks is None:
        _jwks = jwt.PyJWKClient(f"{base}/.well-known/jwks.json", cache_keys=True, lifespan=3600)
    parsed = urlparse(base)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    key = _jwks.get_signing_key_from_jwt(token).key
    return jwt.decode(
        token, key, algorithms=["EdDSA"], issuer=origin, audience=origin,
        options={"require": ["exp", "sub", "iss", "aud"]}, leeway=30,
    )


def verify_access_token(token: str) -> dict:
    """Return the user for a Neon Auth token, or raise.

    Reviewer rights and old records are matched by email address, so an
    address that has not been confirmed is never accepted.
    """
    claims = _decode(token)
    email = str(claims.get("email") or "").strip()
    if not email or claims.get("emailVerified") is not True or claims.get("banned"):
        raise PermissionError("Email address is not verified")
    user_id = str(claims["sub"])
    if user_id not in _claimed:
        try:
            moved = get_db().claim_legacy_account(user_id, email)
            _claimed.add(user_id)
            if moved:
                log.info("Moved %s earlier records to user %s", moved, user_id)
        except Exception as exc:  # signing in still works; retried on the next request
            log.warning("Could not check for earlier records: %s", exc)
    return {"id": user_id, "email": email, "user_metadata": {"display_name": claims.get("name") or ""}}

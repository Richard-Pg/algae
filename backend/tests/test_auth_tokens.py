"""Session tokens: only a correctly signed token with a verified email is accepted."""

import time
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

import app.db as db
from app.config import get_settings

BASE = "https://ep-test.neonauth.example/neondb/auth"
ORIGIN = "https://ep-test.neonauth.example"


class TokenTests(unittest.TestCase):
    def setUp(self):
        self.key = Ed25519PrivateKey.generate()
        self.claims = []
        public = SimpleNamespace(key=self.key.public_key())
        database = SimpleNamespace(claim_legacy_account=lambda *a: self.claims.append(a) or 0)
        self.patches = [
            patch.object(get_settings(), "neon_auth_url", BASE),
            patch.object(db, "_jwks", SimpleNamespace(get_signing_key_from_jwt=lambda _t: public)),
            patch.object(db, "_claimed", set()),
            patch.object(db, "get_db", return_value=database),
        ]
        for p in self.patches:
            p.start()
            self.addCleanup(p.stop)

    def token(self, key=None, algorithm="EdDSA", **changes):
        now = int(time.time())
        claims = {"sub": str(uuid.uuid4()), "email": "a@example.org", "emailVerified": True, "name": "A",
                  "iat": now, "exp": now + 600, "iss": ORIGIN, "aud": ORIGIN, **changes}
        return jwt.encode(claims, key or self.key, algorithm=algorithm)

    def test_valid_token(self):
        user = db.verify_access_token(self.token())
        self.assertEqual(user["email"], "a@example.org")
        self.assertEqual(user["user_metadata"]["display_name"], "A")

    def test_old_records_are_looked_up_once_per_user(self):
        token = self.token()
        db.verify_access_token(token)
        db.verify_access_token(token)
        self.assertEqual(len(self.claims), 1)

    def test_rejected_tokens(self):
        bad = {
            "unverified email": self.token(emailVerified=False, email="haiming.peng@outlook.com"),
            "verified as text": self.token(emailVerified="true"),
            "no email": self.token(email=""),
            "banned": self.token(banned=True),
            "expired": self.token(exp=int(time.time()) - 120),
            "other issuer": self.token(iss="https://evil.example"),
            "other audience": self.token(aud="https://evil.example"),
            "other key": self.token(key=Ed25519PrivateKey.generate()),
            "shared secret": self.token(key="x" * 40, algorithm="HS256"),
            "garbage": "abc.def.ghi",
        }
        for name, token in bad.items():
            with self.subTest(name), self.assertRaises(Exception):
                db.verify_access_token(token)
        self.assertEqual(self.claims, [])

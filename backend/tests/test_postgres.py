"""The table client against a real Postgres. Set TEST_DATABASE_URL to an empty scratch database to run."""

import os
import unittest
import uuid
from pathlib import Path

import psycopg

from app.db import Database

URL = os.environ.get("TEST_DATABASE_URL", "")
SCHEMA = Path(__file__).resolve().parents[2] / "neon" / "schema.sql"


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with psycopg.connect(URL, autocommit=True) as conn:
            conn.execute(SCHEMA.read_text())
        cls.db = Database(URL)

    def add(self, user=None, **result):
        return self.db.table("identification_history").insert(
            {"user_id": user, "filename": "a.png", "image_path": None, "result": {"identified": True, **result}}
        ).execute().data[0]

    def test_insert_returns_defaults_as_json(self):
        row = self.add()
        self.assertIsInstance(row["id"], str)
        self.assertIsInstance(row["created_at"], str)
        self.assertIsNone(row["user_id"])
        self.assertFalse(row["is_shared"])

    def test_history_filters_counts_and_pages(self):
        user = str(uuid.uuid4())
        for harmful in (True, False, True):
            self.add(user, is_harmful=harmful)
        table = lambda: self.db.table("identification_history")
        page = table().select("id, created_at, result", count="exact").eq("user_id", user).order(
            "created_at", desc=True).range(0, 1).execute()
        self.assertEqual((len(page.data), page.count), (2, 3))
        self.assertEqual(set(page.data[0]), {"id", "created_at", "result"})
        harmful = table().select("id", count="exact", head=True).eq("user_id", user).eq(
            "result->>is_harmful", "true").execute()
        self.assertEqual((harmful.data, harmful.count), ([], 2))

    def test_species_round_trip_update_and_case_insensitive_lookup(self):
        species = lambda: self.db.table("algae_species")
        species().insert({"genus": "Testella", "common_species": ["T. a", 'T. "b", c'], "taxonomy": {"phylum": "X"},
                          "references": [{"url": "u"}], "reference_images": []}).execute()
        row = species().select("*").ilike("genus", "TESTELLA").limit(1).execute().data[0]
        self.assertEqual(row["common_species"], ["T. a", 'T. "b", c'])
        self.assertEqual(row["references"], [{"url": "u"}])
        updated = species().update({"common_species": ["T. z"], "review_status": "draft"}).eq("id", row["id"]).execute().data
        self.assertEqual((updated[0]["common_species"], updated[0]["review_status"]), (["T. z"], "draft"))
        self.assertEqual(species().select("id").ilike("genus", "Test%").execute().data, [])

    def test_settings_upsert_and_single(self):
        for enabled in (True, False):
            self.db.table("admin_settings").upsert({"key": "k", "value": {"enabled": enabled}}).execute()
        self.assertEqual(self.db.table("admin_settings").select("value").eq("key", "k").single().execute().data,
                         {"value": {"enabled": False}})
        self.assertIsNone(self.db.table("admin_settings").select("value").eq("key", "none").single().execute().data)

    def test_values_are_never_run_as_sql(self):
        nasty = "'; DROP TABLE public.algae_species; --"
        self.assertEqual(self.db.table("algae_species").select("*").ilike("genus", nasty).execute().data, [])
        self.db.table("algae_species").select("id").limit(1).execute()

    def test_delete_needs_a_filter(self):
        row = self.add()
        self.db.table("identification_history").delete().eq("id", row["id"]).execute()
        self.assertEqual(self.db.table("identification_history").select("id").eq("id", row["id"]).execute().data, [])
        with self.assertRaises(ValueError):
            self.db.table("identification_history").delete().execute()

    def test_legacy_records_move_to_the_new_account_once(self):
        old, new, other = (str(uuid.uuid4()) for _ in range(3))
        self.db.run("INSERT INTO public.legacy_users (id, email) VALUES (%s, %s)", (old, "Old@Example.org"))
        self.add(old), self.add(old)
        self.assertEqual(self.db.claim_legacy_account(new, "old@example.org"), 2)
        self.assertEqual(self.db.claim_legacy_account(other, "old@example.org"), 0)
        count = self.db.table("identification_history").select("id", count="exact", head=True).eq("user_id", new)
        self.assertEqual(count.execute().count, 2)

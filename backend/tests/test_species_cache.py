from tests.test_api import ApiTestCase, auth


class SpeciesCacheTests(ApiTestCase):
    def test_species_list_is_cached_until_a_review_changes_it(self):
        self.db.store["algae_species"] = [
            {"id": "1", "genus": "Navicula", "taxonomy": {"phylum": "Bacillariophyta"}, "review_status": "draft"},
        ]
        first = self.client.get("/api/species")
        self.assertIn("max-age", first.headers["cache-control"])
        self.db.store["algae_species"].append({"id": "2", "genus": "Nitzschia", "taxonomy": {}})
        self.assertEqual(self.client.get("/api/species").json()["total"], 1)  # served from cache
        reviewed = self.client.put("/api/admin/species/Navicula/review", json={"review_status": "reviewed"},
                                   headers=auth("token-admin"))
        self.assertEqual(reviewed.status_code, 200)
        fresh = self.client.get("/api/species").json()
        self.assertEqual(fresh["total"], 2)
        self.assertEqual(fresh["items"][0]["review_status"], "reviewed")

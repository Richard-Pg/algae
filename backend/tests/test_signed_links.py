import hashlib
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import httpx

import app.db
import app.storage
from app.storage import SignedLinkClient
from tests.fakes import FakeDatabase


class SignedLinkTests(unittest.TestCase):
    """The backend side of the `images` function, with the network replaced."""

    def setUp(self):
        self.db = FakeDatabase()
        app.db._client = self.db
        self.addCleanup(setattr, app.db, "_client", None)
        self.objects, self.sign_calls = {}, 0
        self.client = SignedLinkClient("https://signer.example/")
        self.client._http = httpx.Client(transport=httpx.MockTransport(self.serve))

    def serve(self, request):
        if request.url.host == "signer.example":
            self.sign_calls += 1
            ticket = request.headers["authorization"].removeprefix("Bearer ")
            hashed = hashlib.sha256(ticket.encode()).hexdigest()
            rows = self.db.store["storage_tickets"]
            row = next(r for r in rows if r["hash"] == hashed)
            self.assertGreater(row["expires_at"], datetime.now(timezone.utc))
            self.assertNotIn(ticket, str(rows))
            rows.remove(row)
            return httpx.Response(200, json={"urls": [
                f"https://s3.example/{link['bucket']}/{link['key']}?m={link['method']}" for link in row["links"]
            ]})
        self.assertEqual(request.url.params["m"], request.method)
        path = request.url.path
        if request.method == "PUT":
            self.objects[path] = request.content
        elif request.method == "DELETE":
            self.objects.pop(path)
        elif path not in self.objects:
            return httpx.Response(404)
        return httpx.Response(200, content=self.objects.get(path, b""))

    def test_store_read_and_delete(self):
        self.client.put_object(Bucket="uploads", Key="a/b.jpg", Body=b"img", ContentType="image/jpeg")
        self.assertEqual(self.client.get_object(Bucket="uploads", Key="a/b.jpg")["Body"].read(), b"img")
        self.client.delete_object(Bucket="uploads", Key="a/b.jpg")
        with self.assertRaises(RuntimeError) as raised:
            self.client.get_object(Bucket="uploads", Key="a/b.jpg")
        self.assertNotIn("?", str(raised.exception))  # no signed link in the message
        self.assertEqual(self.db.store["storage_tickets"], [])

    def test_several_images_are_signed_in_one_call_and_reused(self):
        with patch.object(app.storage, "_client", return_value=self.client):
            first = app.storage.signed_urls(["x.jpg", None, "y.jpg", "x.jpg"])
            self.assertEqual(set(first), {"x.jpg", "y.jpg"})
            self.assertEqual(app.storage.signed_url("x.jpg"), first["x.jpg"])
        self.assertEqual(self.sign_calls, 1)

    def test_a_signer_outage_hides_images_but_not_the_page(self):
        self.client._http = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(500)))
        with patch.object(app.storage, "_client", return_value=self.client):
            self.assertEqual(app.storage.signed_urls(["x.jpg"]), {})
            self.assertIsNone(app.storage.signed_url("x.jpg"))


if __name__ == "__main__":
    unittest.main()

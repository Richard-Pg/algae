import os
import smtplib
import unittest
from unittest.mock import MagicMock, patch

import app.db
from app import notifications
from tests.fakes import FakeDatabase
from tests.test_api import ApiTestCase, auth

SMTP = {"SMTP_HOST": "mail.example", "SMTP_USERNAME": "u", "SMTP_PASSWORD": "p"}


class EmailStatusTests(unittest.TestCase):
    def setUp(self):
        app.db._client = FakeDatabase()
        self.addCleanup(setattr, app.db, "_client", None)
        self.server = MagicMock()
        self.server.__enter__.return_value = self.server
        for p in (patch.dict(os.environ, SMTP), patch.object(smtplib, "SMTP", return_value=self.server)):
            p.start()
            self.addCleanup(p.stop)

    def test_a_refused_login_is_remembered_and_not_retried_at_once(self):
        self.server.login.side_effect = smtplib.SMTPAuthenticationError(535, b"disabled")
        notifications._send("a@example.org", "Hi", "text")
        notifications._send("a@example.org", "Hi again", "text")
        self.assertEqual(self.server.login.call_count, 1)
        self.assertIsNotNone(notifications.login_refused_since())

    def test_a_successful_retry_clears_the_warning(self):
        self.server.login.side_effect = smtplib.SMTPAuthenticationError(535, b"disabled")
        notifications._send("a@example.org", "Hi", "text")
        self.server.login.side_effect = None
        with patch.object(notifications, "RETRY_AFTER", notifications.timedelta(0)):
            notifications._send("a@example.org", "Hi", "text")
        self.server.send_message.assert_called_once()
        self.assertIsNone(notifications.login_refused_since())


class WaitingCountTests(ApiTestCase):
    def test_counts_go_to_the_people_who_have_to_act(self):
        self.db.store["species_submissions"] = [
            {"id": "1", "user_id": "alice", "status": "pending"},
            {"id": "2", "user_id": "alice", "status": "needs_revision"},
            {"id": "3", "user_id": "bob", "status": "needs_revision"},
        ]
        me = lambda token: self.client.get("/api/me", headers=auth(token)).json()
        self.assertEqual((me("token-alice")["to_review"], me("token-alice")["to_revise"]), (0, 1))
        self.assertEqual((me("token-admin")["to_review"], me("token-admin")["to_revise"]), (1, 0))


if __name__ == "__main__":
    unittest.main()

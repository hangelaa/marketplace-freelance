"""تست‌های پیام‌رسانی و اعلان بلادرنگ (WebSocket): کدام رویداد، برای چه کسی، و فقط پس از commit."""
import asyncio

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator

from config.asgi import application

from .realtime import user_group
from .test_lifecycle import FREE, OWNER, LifecycleBase


class RealtimeEventTests(LifecycleBase):
    def setUp(self):
        super().setUp()
        self.layer = get_channel_layer()
        self.inboxes = {}
        for user_id in (self.owner, self.freelancer, self.other):  # یک «مرورگر» ساختگی برای هر کاربر
            channel = async_to_sync(self.layer.new_channel)()
            async_to_sync(self.layer.group_add)(user_group(user_id), channel)
            self.inboxes[user_id] = channel

    def tearDown(self):
        for user_id, channel in self.inboxes.items():
            async_to_sync(self.layer.group_discard)(user_group(user_id), channel)
        super().tearDown()

    def events(self, user_id):
        """همه‌ی رویدادهای رسیده به کاربر (بدون انتظار)."""
        async def drain():
            found = []
            while True:
                try:
                    found.append((await asyncio.wait_for(self.layer.receive(self.inboxes[user_id]), 0.05))["payload"])
                except asyncio.TimeoutError:
                    return found
        return async_to_sync(drain)()

    def act(self, method, url, data=None):
        with self.captureOnCommitCallbacks(execute=True):  # رویدادها فقط پس از commit ارسال می‌شوند
            return self.call(method, url, data)

    def test_new_message_is_pushed_to_both_parties_only(self):
        project_id = self.accepted_project()
        for user_id in self.inboxes:
            self.events(user_id)  # رویدادهای پذیرش پیشنهاد را کنار بگذار
        self.login(OWNER)
        self.assertEqual(self.act("post", f"/api/projects/{project_id}/messages/", {"body": "salam"}).status_code, 201)

        to_free = [e for e in self.events(self.freelancer) if e["type"] == "message.new"]
        to_owner = [e for e in self.events(self.owner) if e["type"] == "message.new"]
        self.assertEqual(len(to_free), 1)
        self.assertEqual(to_free[0]["message"]["body"], "salam")
        self.assertFalse(to_free[0]["message"]["is_mine"])
        self.assertTrue(to_owner[0]["message"]["is_mine"])
        self.assertEqual(self.events(self.other), [])  # کاربر غیرمرتبط چیزی نمی‌گیرد

    def test_reading_sends_read_receipt_to_sender(self):
        project_id = self.accepted_project()
        self.login(OWNER)
        self.act("post", f"/api/projects/{project_id}/messages/", {"body": "salam"})
        self.events(self.owner)
        self.login(FREE)
        self.act("get", f"/api/projects/{project_id}/messages/")
        self.assertIn({"type": "message.read", "project_id": project_id}, self.events(self.owner))

    def test_notifications_are_pushed_live(self):
        project_id = self.create_project()
        self.events(self.owner)
        self.login(FREE)
        with self.captureOnCommitCallbacks(execute=True):
            self.submit(project_id)
        kinds = [e["notification"]["kind"] for e in self.events(self.owner) if e["type"] == "notification.new"]
        self.assertEqual(kinds, ["proposal_received"])

    def test_failed_operation_pushes_nothing(self):
        project_id = self.accepted_project()
        for user_id in self.inboxes:
            self.events(user_id)
        self.login(OWNER)
        self.assertEqual(self.act("post", f"/api/projects/{project_id}/messages/", {"body": ""}).status_code, 400)
        self.assertEqual(self.events(self.freelancer), [])


class WebsocketAuthTests(LifecycleBase):
    def connect(self, origin="http://127.0.0.1:3000", cookie=None):
        headers = [(b"origin", origin.encode())]
        if cookie:
            headers.append((b"cookie", cookie.encode()))

        async def run():
            communicator = WebsocketCommunicator(application, "/ws/", headers=headers)
            connected, code = await communicator.connect()
            await communicator.disconnect()
            return connected, code
        return async_to_sync(run)()

    def test_anonymous_and_foreign_origin_are_rejected(self):
        connected, code = self.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4401)
        self.login(OWNER)
        cookie = f"sessionid={self.client.cookies['sessionid'].value}"
        connected, _ = self.connect(origin="https://evil.example", cookie=cookie)
        self.assertFalse(connected)

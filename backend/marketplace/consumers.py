"""
اتصال WebSocket هر کاربر (ws://<backend>/ws/): فقط کاربر واردشده‌ی عادی؛ سرور رویدادها را می‌فرستد.
ارسال پیام همچنان با POST /api/projects/<id>/messages/ است تا اعتبارسنجی و دسترسی فقط یک جا باشد.
"""
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from .common import fetch_one
from .realtime import user_group


@database_sync_to_async
def is_active_regular_user(user_id):
    row = fetch_one("SELECT UserType, AccountStatus FROM dbo.Users WHERE UserID = %s", [user_id])
    return bool(row) and row["UserType"] == "Regular" and row["AccountStatus"] == "Active"


class UserConsumer(AsyncJsonWebsocketConsumer):
    group = None

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)  # وارد نشده
            return
        if not await is_active_regular_user(user.pk):
            await self.close(code=4403)  # ادمین یا حساب غیرفعال
            return
        self.group = user_group(user.pk)
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        await self.send_json({"type": "ready"})

    async def disconnect(self, code):
        if self.group:
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if isinstance(content, dict) and content.get("type") == "ping":  # نگه‌داشتن اتصال از سمت مرورگر
            await self.send_json({"type": "pong"})

    async def push(self, event):
        """رویدادی که realtime.push به گروه این کاربر فرستاده است."""
        await self.send_json(event["payload"])

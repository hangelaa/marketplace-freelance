"""
ارسال رویدادهای بلادرنگ (WebSocket) به کاربران: پیام جدید، خوانده‌شدن پیام‌ها و اعلان‌ها.
هر کاربر متصل عضو گروه user_<id> است (consumers.py). رویداد فقط پس از commit تراکنش فرستاده می‌شود،
پس اگر عملیات لغو شود، چیزی به مرورگر نمی‌رسد. کنترل دسترسی و اعتبارسنجی همچنان در ویوهای HTTP است؛
سوکت فقط خبر می‌دهد و داده‌ی هر رویداد مخصوص همان گیرنده ساخته می‌شود.
"""
import json
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction

logger = logging.getLogger(__name__)


def user_group(user_id):
    return f"user_{user_id}"


def _send(user_id, payload):
    layer = get_channel_layer()
    if layer is None:
        return
    try:
        # تاریخ‌ها و Decimal را مثل پاسخ‌های JSON معمولی سریال می‌کنیم
        clean = json.loads(json.dumps(payload, cls=DjangoJSONEncoder))
        async_to_sync(layer.group_send)(user_group(user_id), {"type": "push", "payload": clean})
    except Exception:  # خطای سوکت نباید عملیات اصلی را خراب کند؛ کاربر با تازه‌سازی همان داده را می‌گیرد
        logger.exception("Realtime push failed")


def push(user_id, payload):
    """رویداد را پس از commit تراکنش جاری (یا بلافاصله، اگر تراکنشی باز نیست) برای کاربر می‌فرستد."""
    transaction.on_commit(lambda: _send(user_id, payload))

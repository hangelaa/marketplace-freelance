"""
ASGI: درخواست‌های HTTP به Django و اتصال‌های WebSocket (/ws/) به Channels.
WebSocket فقط از مبدأهای مجاز (فرانت‌اند) پذیرفته می‌شود و کاربر از کوکی نشست Django شناسایی می‌شود.
"""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django_asgi_app = get_asgi_application()

from channels.auth import AuthMiddlewareStack  # noqa: E402  (باید بعد از راه‌اندازی Django import شود)
from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import OriginValidator  # noqa: E402
from django.conf import settings  # noqa: E402
from django.urls import path  # noqa: E402

from marketplace.consumers import UserConsumer  # noqa: E402

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": OriginValidator(
        AuthMiddlewareStack(URLRouter([path("ws/", UserConsumer.as_asgi())])),
        settings.WEBSOCKET_ALLOWED_ORIGINS,
    ),
})

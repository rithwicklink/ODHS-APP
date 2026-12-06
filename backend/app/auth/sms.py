"""Sending OTP text messages.

Only a development sender exists so far: it writes the code to the server log.
A real provider (e.g. MSG91, which needs DLT registration in India) is added
by implementing `SmsSender` and selecting it with the SMS_PROVIDER setting.
Production refuses to start with the console sender (see config.py).
"""

from __future__ import annotations

import logging
from typing import Protocol

logger = logging.getLogger("need.sms")


class SmsSender(Protocol):
    async def send_otp(self, phone: str, code: str) -> None: ...


class ConsoleSmsSender:
    """Development only: logs the OTP instead of sending it."""

    async def send_otp(self, phone: str, code: str) -> None:
        logger.warning("DEV SMS to %s: your Need verification code is %s", phone, code)


def build_sms_sender(provider: str) -> SmsSender:
    if provider == "console":
        return ConsoleSmsSender()
    raise ValueError(f"unknown SMS provider {provider!r}")

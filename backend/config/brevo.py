"""Plain-text account email through Brevo HTTPS, with sanitized errors."""

from email.utils import parseaddr
from http.client import HTTPSConnection, HTTPException
import json

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail.backends.base import BaseEmailBackend
from django.core.validators import validate_email


class EmailDeliveryError(OSError):
    """Safe to report without provider response bodies, recipients or tokens."""


def address(value):
    name, email = parseaddr(value)
    validate_email(email)
    return {"email": email, **({"name": name} if name else {})}


class EmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages or []:
            if not message.recipients():
                continue
            connection = None
            try:
                if message.attachments or getattr(message, "alternatives", ()) or len(message.reply_to) > 1:
                    raise EmailDeliveryError("The account email backend accepts plain-text messages only.")
                payload = {"sender": address(message.from_email), "subject": message.subject,
                           "textContent": message.body}
                for field in ("to", "cc", "bcc"):
                    if getattr(message, field):
                        payload[field] = [address(value) for value in getattr(message, field)]
                if message.reply_to:
                    payload["replyTo"] = address(message.reply_to[0])
                connection = HTTPSConnection("api.brevo.com", timeout=settings.EMAIL_TIMEOUT)
                connection.request("POST", "/v3/smtp/email", body=json.dumps(payload).encode("utf-8"),
                                   headers={"api-key": settings.BREVO_API_KEY,
                                            "Content-Type": "application/json", "Accept": "application/json"})
                response = connection.getresponse()
                if response.status != 201:
                    raise EmailDeliveryError("Account email provider rejected the request.")
                sent += 1
            except (OSError, HTTPException, ValidationError, ValueError):
                if not self.fail_silently:
                    raise EmailDeliveryError("Account email delivery failed.") from None
            finally:
                if connection is not None:
                    connection.close()
        return sent

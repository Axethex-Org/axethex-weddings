"""Sending an email, through any SMTP service."""

import html
import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

import httpx

from backend.config import settings

log = logging.getLogger("axethex")
IMPLICIT_TLS = (465, 2465)
PAGE = """\
<!doctype html>
<html lang="en">
<body style="margin:0;background:#fff8ec;color:#0b1e4b;
font:16px/1.6 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 16px;font-size:20px;font-weight:800;
color:#6e1a37">AxeThex Weddings</p>
<div style="background:#ffffff;border:1px solid #efe0c8;border-radius:20px;
padding:24px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">{heading}</h1>
{lines}
<p style="margin:24px 0 8px"><a href="{url}" style="display:inline-block;
background:#0a6ad6;color:#ffffff;text-decoration:none;font-weight:700;
padding:12px 24px;border-radius:999px">{action}</a></p>
</div>
<p style="font-size:13px;color:#5a6785">{footer}</p>
</div>
</body>
</html>
"""


class NotSent(Exception):
    """The email didn't go. Trying again later may work."""


class NoSuchAddress(NotSent):
    """The service refused the address, so trying again won't help."""


@dataclass(frozen=True)
class Email:
    to: str
    subject: str
    lines: list[str]
    action: str
    url: str
    footer: str
    unsubscribe_page: str = ""
    unsubscribe_url: str = ""


def _message(email: Email) -> EmailMessage:
    """Write the email twice: as plain text, and as a simple page."""
    message = EmailMessage()
    message["From"] = settings.email_from
    message["To"] = email.to
    # A line break here would start another header.
    message["Subject"] = " ".join(email.subject.split())
    message["Date"] = formatdate()
    message["Message-ID"] = make_msgid(domain=settings.email_from.split("@")[-1][:-1])
    text = [*email.lines, f"{email.action}: {email.url}", "--", email.footer]
    footer = html.escape(email.footer)
    if email.unsubscribe_page:
        text.append(f"Turn these emails off: {email.unsubscribe_page}")
        link = html.escape(email.unsubscribe_page)
        footer += f' <a href="{link}" style="color:#5a6785">Turn these emails off</a>'
        message["List-Unsubscribe"] = f"<{email.unsubscribe_url}>"
        message["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
    message.set_content("\n\n".join(text))
    lines = "\n".join(
        f'<p style="margin:0 0 12px">{html.escape(line)}</p>' for line in email.lines
    )
    page = PAGE.format(
        heading=html.escape(email.subject),
        lines=lines,
        url=html.escape(email.url),
        action=html.escape(email.action),
        footer=footer,
    )
    message.add_alternative(page, subtype="html")
    return message


def _connect() -> smtplib.SMTP:
    host, port = settings.smtp_host, settings.smtp_port
    secure = ssl.create_default_context()
    if port in IMPLICIT_TLS:
        return smtplib.SMTP_SSL(host, port, timeout=15, context=secure)
    server = smtplib.SMTP(host, port, timeout=15)
    server.starttls(context=secure)
    return server


def _leave_in_outbox(email: Email) -> None:
    """Give the email to the local stand-in, which shows it at /outbox."""
    body = {"to": email.to, "kind": email.subject, "url": email.url}
    httpx.post(f"{settings.standins_url}/outbox", json=body, timeout=5)


def send(email: Email) -> None:
    """Send an email now, or raise NotSent."""
    try:
        if not settings.smtp_host:
            _leave_in_outbox(email)
            return
        with _connect() as server:
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(_message(email))
    except smtplib.SMTPRecipientsRefused as error:
        raise NoSuchAddress from error
    except (smtplib.SMTPException, OSError, ValueError, httpx.HTTPError) as error:
        log.warning("email failed", extra={"reason": type(error).__name__})
        raise NotSent from error

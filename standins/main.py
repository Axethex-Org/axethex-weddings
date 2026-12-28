"""Local stand-ins for Supabase Auth and OpenRouter.

They answer the requests this product makes, in the shape the real services use, so
the product needs no accounts on a laptop or in tests. They are never deployed.
"""

import hashlib
import hmac
import html
import json
import os
import secrets
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any, Literal
from uuid import uuid4

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from jwt.algorithms import ECAlgorithm
from pydantic import BaseModel

from standins.answers import answer, search

FOLDER = Path(os.getenv("STANDINS_DIR") or Path(__file__).parent.parent / ".local")
PUBLIC_URL = os.getenv("STANDINS_URL") or "http://127.0.0.1:8120"
SECRET_KEY = "local-secret"  # noqa: S105
ACCESS_SECONDS = 3600

app = FastAPI(title="Stand-ins", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


class Store:
    """Accounts and emails, kept in a file so a restart doesn't lose them."""

    def __init__(self) -> None:
        self.file = FOLDER / "weddings-standins.json"
        self.users: dict[str, dict[str, Any]] = {}
        self.refresh: dict[str, dict[str, str]] = {}
        self.links: dict[str, dict[str, str]] = {}
        self.outbox: list[dict[str, str]] = []
        self.pem = ""
        if self.file.is_file():
            self.__dict__.update(json.loads(self.file.read_text(encoding="utf-8")))
        if not self.pem:
            self.pem = (
                ec.generate_private_key(ec.SECP256R1())
                .private_bytes(
                    serialization.Encoding.PEM,
                    serialization.PrivateFormat.PKCS8,
                    serialization.NoEncryption(),
                )
                .decode()
            )
        self.key = serialization.load_pem_private_key(self.pem.encode(), None)

    def save(self) -> None:
        """Write everything to the file."""
        FOLDER.mkdir(parents=True, exist_ok=True)
        kept = {k: v for k, v in self.__dict__.items() if k not in ("file", "key")}
        self.file.write_text(json.dumps(kept), encoding="utf-8")


store = Store()
mode = {"openrouter": "ok"}


def refuse(status: int, code: str, message: str) -> HTTPException:
    """Return an error in Supabase Auth's shape."""
    detail = {"code": status, "error_code": code, "msg": message}
    return HTTPException(status, detail)


@app.exception_handler(HTTPException)
async def flat_errors(_: Request, error: HTTPException) -> JSONResponse:
    """Send the error itself, without FastAPI's wrapper."""
    body = error.detail if isinstance(error.detail, dict) else {"msg": error.detail}
    return JSONResponse(body, error.status_code)


def _password(password: str, salt: str) -> str:
    made = hashlib.scrypt(password.encode(), salt=salt.encode(), n=2**12, r=8, p=1)
    return made.hex()


def access_token(user: dict[str, Any], session_id: str, seconds: int = 3600) -> str:
    """Return a signed token with the claims Supabase includes."""
    issued = int(time.time())
    claims = {
        "iss": f"{PUBLIC_URL}/auth/v1",
        "aud": "authenticated",
        "role": "authenticated",
        "sub": user["id"],
        "email": user["email"],
        "user_metadata": user["user_metadata"],
        "session_id": session_id,
        "iat": issued,
        "exp": issued + seconds,
    }
    return jwt.encode(claims, store.key, "ES256", headers={"kid": "local"})  # type: ignore[arg-type]


def _public(user: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in user.items() if key not in ("salt", "hash")}


def _session(user: dict[str, Any], session_id: str | None = None) -> dict[str, Any]:
    session_id = session_id or str(uuid4())
    refresh = secrets.token_urlsafe(16)
    store.refresh[refresh] = {"user": user["id"], "session": session_id}
    store.save()
    return {
        "access_token": access_token(user, session_id),
        "token_type": "bearer",
        "expires_in": ACCESS_SECONDS,
        "expires_at": int(time.time()) + ACCESS_SECONDS,
        "refresh_token": refresh,
        "user": _public(user),
    }


def _send_link(user: dict[str, Any], kind: str, redirect_to: str) -> None:
    token = secrets.token_urlsafe(24)
    store.links[token] = {"user": user["id"], "kind": kind}
    # Our templates in docs/runbooks/emails send people to a page of the app.
    site = "/".join(redirect_to.split("/")[:3])
    word = "email" if kind == "signup" else kind
    url = f"{site}/confirm#token_hash={token}&type={word}"
    store.outbox.append({"to": user["email"], "kind": kind, "url": url})
    store.save()


def _by_email(email: str) -> dict[str, Any] | None:
    wanted = email.strip().lower()
    return next((u for u in store.users.values() if u["email"] == wanted), None)


def _bearer(authorization: str) -> dict[str, Any]:
    try:
        claims = jwt.decode(
            authorization.removeprefix("Bearer "),
            store.key.public_key(),  # type: ignore[arg-type]
            algorithms=["ES256"],
            audience="authenticated",
        )
        return {**claims, "user": store.users[claims["sub"]]}
    except (jwt.PyJWTError, KeyError) as error:
        raise refuse(401, "bad_jwt", "Invalid token") from error


@app.get("/auth/v1/.well-known/jwks.json")
def jwks() -> dict[str, Any]:
    """Serve the public key."""
    public = json.loads(ECAlgorithm.to_jwk(store.key.public_key()))  # type: ignore[arg-type]
    return {"keys": [{**public, "kid": "local", "alg": "ES256", "use": "sig"}]}


@app.post("/auth/v1/signup")
def sign_up(body: dict[str, Any], redirect_to: str = "") -> dict[str, Any]:
    """Create an account that needs its email address confirmed."""
    if len(body["password"]) < 8:  # noqa: PLR2004
        raise refuse(422, "weak_password", "Password should be at least 8 characters.")
    user = _by_email(body["email"])
    if not user:
        salt = secrets.token_hex(8)
        user = {
            "id": str(uuid4()),
            "aud": "authenticated",
            "email": body["email"].strip().lower(),
            "user_metadata": body.get("data") or {},
            "app_metadata": {"provider": "email"},
            "identities": [],
            "created_at": datetime.now(UTC).isoformat(),
            "confirmed": False,
            "salt": salt,
            "hash": _password(body["password"], salt),
        }
        store.users[user["id"]] = user
        _send_link(user, "signup", redirect_to)
    return _public(user)


@app.post("/auth/v1/token")
def token(
    body: dict[str, Any], grant_type: Literal["password", "refresh_token"]
) -> dict[str, Any]:
    """Sign in, or carry on a session."""
    if grant_type == "refresh_token":
        kept = store.refresh.pop(body["refresh_token"], None)
        if not kept or kept["user"] not in store.users:
            raise refuse(400, "refresh_token_not_found", "Invalid Refresh Token")
        return _session(store.users[kept["user"]], kept["session"])
    user = _by_email(body["email"])
    given = _password(body["password"], user["salt"]) if user else ""
    if not user or not hmac.compare_digest(given, user["hash"]):
        raise refuse(400, "invalid_credentials", "Invalid login credentials")
    if not user["confirmed"]:
        raise refuse(400, "email_not_confirmed", "Email not confirmed")
    return _session(user)


@app.post("/auth/v1/recover")
def recover(body: dict[str, Any], redirect_to: str = "") -> dict[str, Any]:
    """Send a link for choosing a new password."""
    if user := _by_email(body["email"]):
        _send_link(user, "recovery", redirect_to)
    return {}


@app.post("/auth/v1/resend")
def resend(body: dict[str, Any], redirect_to: str = "") -> dict[str, Any]:
    """Send the confirmation again."""
    user = _by_email(body["email"])
    if user and not user["confirmed"]:
        _send_link(user, "signup", redirect_to)
    return {}


@app.post("/auth/v1/verify")
def verify(body: dict[str, Any]) -> dict[str, Any]:
    """Take the secret from an email's link."""
    link = store.links.pop(body["token_hash"], None)
    if not link:
        raise refuse(403, "otp_expired", "Email link is invalid or has expired")
    user = store.users[link["user"]]
    user["confirmed"] = True
    return _session(user)


@app.get("/auth/v1/user")
def get_user(authorization: Annotated[str, Header()]) -> dict[str, Any]:
    """Return the signed-in user."""
    return _public(_bearer(authorization)["user"])


@app.put("/auth/v1/user")
def update_user(
    body: dict[str, Any], authorization: Annotated[str, Header()]
) -> dict[str, Any]:
    """Change the password."""
    user = _bearer(authorization)["user"]
    if password := body.get("password"):
        user["hash"] = _password(password, user["salt"])
        store.save()
    return _public(user)


@app.post("/auth/v1/logout", status_code=204)
def logout(authorization: Annotated[str, Header()], scope: str = "global") -> None:
    """End sessions."""
    claims = _bearer(authorization)
    for refresh, kept in list(store.refresh.items()):
        same = kept["session"] == claims["session_id"]
        chosen = {"global": True, "local": same, "others": not same}[scope]
        if kept["user"] == claims["sub"] and chosen:
            del store.refresh[refresh]
    store.save()


def _admin(authorization: str) -> None:
    if not hmac.compare_digest(authorization, f"Bearer {SECRET_KEY}"):
        raise refuse(401, "not_admin", "This needs the secret key")


@app.get("/auth/v1/admin/users/{user_id}")
def find_user(user_id: str, authorization: Annotated[str, Header()]) -> dict[str, Any]:
    """Return an account."""
    _admin(authorization)
    if user_id not in store.users:
        raise refuse(404, "user_not_found", "User not found")
    return _public(store.users[user_id])


@app.delete("/auth/v1/admin/users/{user_id}")
def delete_user(
    user_id: str, authorization: Annotated[str, Header()]
) -> dict[str, Any]:
    """Delete an account."""
    _admin(authorization)
    store.users.pop(user_id, None)
    store.save()
    return {}


@app.get("/outbox")
def outbox() -> HTMLResponse:
    """Show the emails that would have been sent, newest first."""
    names = {"signup": "Confirm your email", "recovery": "Choose a new password"}
    rows = "".join(
        f"<li>{html.escape(mail['to'])}: "
        f"<a href='{html.escape(mail['url'])}'>"
        f"{html.escape(names.get(mail['kind'], mail['kind']))}</a></li>"
        for mail in reversed(store.outbox[-50:])
    )
    return HTMLResponse(f"<h1>Emails (local stand-in)</h1><ul>{rows}</ul>")


class Mail(BaseModel):
    to: str
    kind: str
    url: str


@app.post("/outbox", status_code=204)
def take_email(mail: Mail) -> None:
    """Keep an email that the app would have sent."""
    store.outbox.append(mail.model_dump())
    store.save()


@app.get("/outbox.json")
def outbox_json() -> list[dict[str, str]]:
    """List the emails for the tests."""
    return store.outbox


# What every private provider of the model takes, from OpenRouter's own list, and what
# OpenRouter reads itself. With `require_parameters`, it refuses anything else.
TAKEN = {
    *("include_reasoning", "reasoning", "reasoning_effort", "response_format"),
    *("structured_outputs", "tool_choice", "tools", "verbosity"),
    *("messages", "model", "plugins", "provider", "stream", "usage"),
}


@app.post("/openrouter/chat/completions")
def chat(body: dict[str, Any]) -> dict[str, Any]:
    """Answer as a model would."""
    if body.get("provider", {}).get("require_parameters") and set(body) - TAKEN:
        raise HTTPException(404, "No endpoints found that can handle the parameters.")
    if mode["openrouter"] != "ok" or "[offline]" in str(body["messages"]):
        raise refuse(503, "down", "The stand-in is pretending to be down")
    provider = body.get("provider", {})
    if not provider.get("zdr") or provider.get("data_collection") != "deny":
        raise refuse(400, "retention", "Requests must ask for zero data retention")
    return search(body) if body.get("plugins") else answer(body)


@app.post("/openrouter/mode/{name}", status_code=204)
def set_mode(name: Literal["ok", "down"]) -> None:
    """Let a test turn the model off."""
    mode["openrouter"] = name

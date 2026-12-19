"""Server-only access logging without raw URLs, headers or request bodies."""

import logging

from starlette.types import Message, Receive, Scope, Send

from app.main import app

logger = logging.getLogger("uvicorn.error")


async def application(scope: Scope, receive: Receive, send: Send) -> None:
    if scope["type"] != "http":
        await app(scope, receive, send)
        return

    async def log_response(message: Message) -> None:
        if message["type"] == "http.response.start":
            # Included routers keep the full template in the FastAPI route context.
            context = scope.get("fastapi", {}).get("effective_route_context")
            route = getattr(context or scope.get("route"), "path", "<unmatched>")
            status = message["status"]
            if route != "/api/v1/health/ready" or status != 200:
                logger.info("%s %s %d", scope["method"], route, status)
        await send(message)

    await app(scope, receive, log_response)

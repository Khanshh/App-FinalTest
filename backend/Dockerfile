FROM python:3.12-slim AS dependencies
WORKDIR /srv/backend
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv==0.14.0 && uv sync --locked --no-dev --no-install-project

FROM python:3.12-slim AS runtime
WORKDIR /srv/backend
ENV PATH="/srv/backend/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --create-home --uid 10001 shuttle && install -d -o shuttle -m 700 /var/lib/shuttle/media
COPY --from=dependencies /srv/backend/.venv .venv
COPY app/ app/
COPY alembic/ alembic/
COPY alembic.ini server.py server_asgi.py import_venues.py san.json ./
USER shuttle
CMD ["sh", "-ec", "python server.py check && alembic upgrade head && exec uvicorn server_asgi:application --host 0.0.0.0 --port 8080 --no-access-log"]

FROM runtime AS schema
# Settings require DB fields, but OpenAPI generation never connects to a DB.
RUN --network=none APP_ENV=prod POSTGRES_HOST=localhost POSTGRES_PORT=5432 \
    POSTGRES_DB=unused POSTGRES_USER=unused POSTGRES_PASSWORD="$(python -c 'import secrets; print(secrets.token_hex())')" \
    python -c 'import json; from app.main import app; print(json.dumps(app.openapi()))' > /tmp/openapi.json

FROM swaggerapi/swagger-ui:v5.29.5 AS swagger
COPY --from=schema /tmp/openapi.json /usr/share/nginx/html/openapi.json
COPY swagger.conf /etc/nginx/nginx.conf
RUN echo 'window.onload = () => { window.ui = SwaggerUIBundle({url: "/openapi.json", dom_id: "#swagger-ui", validatorUrl: null}); };' > /usr/share/nginx/html/swagger-initializer.js
USER nginx
ENTRYPOINT ["nginx", "-g", "daemon off;"]

FROM runtime AS backend

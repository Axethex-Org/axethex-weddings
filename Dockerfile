# One image serves the API and the built pages from the same address.
FROM node:26-slim AS pages
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY angular.json tsconfig.json .postcssrc.json ./
COPY frontend frontend
RUN npx ng build

FROM python:3.12-slim-trixie
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /bin/
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY alembic.ini ./
COPY backend backend
COPY agent agent
COPY --from=pages /app/dist dist
RUN useradd --uid 10001 --no-create-home app
USER app
ENV PORT=10000
# There is one copy of the app, so it can bring the database up to date as it starts.
# PROXIES tells the app which forwarded address to believe, so uvicorn must not guess.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn backend.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers --no-server-header --no-access-log --timeout-graceful-shutdown 8"]

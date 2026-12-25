# Stage 1: Build the React dashboard
FROM node:20-slim AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Serve FastAPI + WebSocket + built React dashboard from one origin
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FRONTEND_DIST_DIR=/app/frontend/dist \
    PORT=8000

ARG INSTALL_YOLO=true

COPY fastapi-backend/requirements.txt fastapi-backend/requirements-vision.txt /app/fastapi-backend/
RUN pip install --no-cache-dir -r /app/fastapi-backend/requirements.txt && \
    if [ "$INSTALL_YOLO" = "true" ]; then \
      apt-get update && apt-get install -y --no-install-recommends libglib2.0-0 libgl1 && \
      rm -rf /var/lib/apt/lists/* && \
      pip install --no-cache-dir -r /app/fastapi-backend/requirements-vision.txt; \
    fi

COPY fastapi-backend/ /app/fastapi-backend/
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

WORKDIR /app/fastapi-backend
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

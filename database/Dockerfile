FROM python:3.11-slim

WORKDIR /app
ENV PORTAL_DATA_DIR=/app/data \
    PORTAL_DB_PATH=/app/data/portal.db \
    PORTAL_SEED_PATH=/app/data/seed.json \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN pip install --no-cache-dir pydantic==2.9.2

COPY backend/schemas.py backend/database.py /app/
COPY data/seed.json /app/seed/seed.json
COPY database/init_db.py /app/

CMD ["python", "/app/init_db.py"]


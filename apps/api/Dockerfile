FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml ./
COPY src ./src

RUN pip install --upgrade pip && pip install .

# Single Uvicorn worker keeps peak RAM well below Render Free's 512 MB ceiling.
CMD ["sh", "-c", "uvicorn cadence_sat.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]

FROM python:3.11.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --gid 10001 appgroup && useradd --uid 10002 --gid 10001 --shell /usr/sbin/nologin --create-home worker

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=worker:appgroup src/ ./src/

RUN mkdir -p /var/run/kynang-locks && chown 10002:10001 /var/run/kynang-locks && chmod 2775 /var/run/kynang-locks

USER 10002:10001

CMD ["python", "src/main.py"]

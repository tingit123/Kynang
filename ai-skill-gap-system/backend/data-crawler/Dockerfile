FROM python:3.11.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --gid 10001 appgroup && useradd --uid 10003 --gid 10001 --shell /usr/sbin/nologin --create-home crawler

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=crawler:appgroup src/ ./src/

RUN mkdir -p /var/run/kynang-locks && chown 10003:10001 /var/run/kynang-locks && chmod 2775 /var/run/kynang-locks

USER 10003:10001

CMD ["python", "src/scheduler.py"]

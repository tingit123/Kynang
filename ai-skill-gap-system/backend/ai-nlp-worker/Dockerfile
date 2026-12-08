FROM python:3.11.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --gid 10002 worker && useradd --uid 10002 --gid worker --shell /usr/sbin/nologin --create-home worker

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=worker:worker src/ ./src/

USER 10002:10002

CMD ["python", "src/main.py"]

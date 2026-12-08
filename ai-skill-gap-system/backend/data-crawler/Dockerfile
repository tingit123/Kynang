FROM python:3.11.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --gid 10003 crawler && useradd --uid 10003 --gid crawler --shell /usr/sbin/nologin --create-home crawler

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=crawler:crawler src/ ./src/

USER 10003:10003

CMD ["python", "src/scheduler.py"]

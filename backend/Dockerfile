# FlowPay API: Django served by gunicorn.

# ---- Build stage: compile mysqlclient and install packages --------------------
FROM python:3.13-slim AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc pkg-config default-libmysqlclient-dev \
    && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ---- Runtime stage: only what is needed to run --------------------------------
FROM python:3.13-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends libmariadb3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY . .

# Collect the admin's static files into the image. Settings refuse to load
# without a SECRET_KEY, so this one step gets a placeholder; the real key is
# only ever given to the running container.
RUN SECRET_KEY=collectstatic-placeholder python manage.py collectstatic --noinput \
    && python -c "import MySQLdb"

# Never run as root. The user gets a home folder because gunicorn writes its
# control socket there.
RUN useradd --system --create-home flowpay
USER flowpay

EXPOSE 8000
ENTRYPOINT ["./entrypoint.sh"]

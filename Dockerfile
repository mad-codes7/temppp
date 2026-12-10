FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py predictor.py ./
COPY static static
ARG APP_VERSION=v1
ENV APP_VERSION=$APP_VERSION
EXPOSE 8000
CMD ["gunicorn","--bind","0.0.0.0:8000","--workers","2","--threads","4","app:app"]

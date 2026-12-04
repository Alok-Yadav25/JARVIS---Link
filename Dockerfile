FROM node:22-alpine AS phone
WORKDIR /build
COPY package.json package-lock.json ./
COPY apps/phone/package.json apps/phone/package.json
RUN npm ci
COPY apps/phone apps/phone
RUN npm run build --workspace apps/phone

FROM python:3.11-slim
WORKDIR /app
COPY apps/relay/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/relay/app ./app
COPY --from=phone /build/apps/phone/dist ./phone
RUN useradd --create-home jarvis
USER jarvis
ENV PHONE_DIST=/app/phone
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --ws-max-size 2000000 --no-access-log"]

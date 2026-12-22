FROM --platform=$BUILDPLATFORM node:25-alpine AS builder
WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ .
RUN npm run build

FROM nginx:1.29-alpine AS runner

COPY --from=builder /app/build /usr/share/nginx/html
# Ship the standalone damage-calc bundle alongside the React build.
COPY damage-calc /usr/share/nginx/html/damage-calc

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
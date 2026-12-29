# Stage 1: Build React frontend
FROM node:20-alpine AS frontend-builder

WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ .
RUN npm run build

# Stage 2: Merge the official journal catalog with metrics and conference data
FROM node:20-alpine AS catalog-builder

WORKDIR /catalog
COPY scraper/import_data.js scraper/journal_abbr_overrides.json /catalog/scraper/
COPY scraper/ccf_title_aliases.json /catalog/scraper/ccf_title_aliases.json
COPY scraper/ccf_identity_hints.json /catalog/scraper/ccf_identity_hints.json
COPY scraper/lib/journal_fields.js scraper/lib/journal_abbreviations.js scraper/lib/catalog_merge.js scraper/lib/identity.js scraper/lib/snapshot_digest.js /catalog/scraper/lib/
COPY data/all_journals_correct.json /catalog/data/all_journals_correct.json
COPY data/ccf_catalog_meta.json /catalog/data/ccf_catalog_meta.json
COPY data/journal_identity_corrections.json /catalog/data/journal_identity_corrections.json
COPY data/letpub_full.json* /catalog/data/
COPY data/all_conferences_correct.json /catalog/data/all_conferences_correct.json
RUN node /catalog/scraper/import_data.js \
    /catalog/data/letpub_full.json \
    /catalog/data/all_conferences_correct.json \
    /catalog/import_data.json

# Stage 3: Build Go server
FROM golang:1.22-alpine AS go-builder

# RUN apk add --no-cache gcc musl-dev git
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.tuna.tsinghua.edu.cn/g' /etc/apk/repositories && apk add --no-cache gcc musl-dev git

WORKDIR /app
COPY server/ .
ENV GOPROXY=https://goproxy.cn,direct
RUN go mod tidy && \
    go mod download && \
    CGO_ENABLED=1 GOOS=linux go build -ldflags="-s -w" -o /ccf-server ./cmd/server

# Stage 4: Runtime
FROM alpine:3.19

RUN apk add --no-cache ca-certificates tzdata su-exec && \
    addgroup -S ccf && adduser -S -G ccf -h /app ccf && \
    mkdir -p /app/data && chown -R ccf:ccf /app

WORKDIR /app

# Copy Go binary
COPY --from=go-builder /ccf-server /app/ccf-server

# Copy database files
COPY server/db/schema.sql /app/db/schema.sql
COPY --from=catalog-builder /catalog/import_data.json /app/db/import_data.json

# Copy React build output as the frontend
COPY --from=frontend-builder /web/dist/ /app/frontend/

# Drop privileges after ensuring bind-mounted /app/data is writable by ccf
RUN printf '#!/bin/sh\nset -e\nif [ "$(id -u)" = "0" ]; then\n  chown -R ccf:ccf /app/data 2>/dev/null || true\n  exec su-exec ccf "$@"\nfi\nexec "$@"\n' > /app/entrypoint.sh && \
    chmod +x /app/entrypoint.sh && \
    chown -R ccf:ccf /app

EXPOSE 8080

ENV DB_PATH=/app/data/ccf.db \
    PORT=8080 \
    FRONTEND_DIR=/app/frontend \
    SCHEMA_PATH=/app/db/schema.sql \
    IMPORT_PATH=/app/db/import_data.json \
    JWT_SECRET_FILE=/app/data/jwt_secret

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["/app/ccf-server"]

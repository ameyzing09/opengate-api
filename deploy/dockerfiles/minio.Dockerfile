# syntax=docker/dockerfile:1
# MinIO CE — built from upstream git tag (Docker Hub minio/minio removed).

FROM golang:1.23.4-bookworm AS build
ARG MINIO_REF=RELEASE.2024-12-18T13-15-44Z
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch "${MINIO_REF}" https://github.com/minio/minio.git /src
WORKDIR /src
ENV CGO_ENABLED=0
RUN go build -trimpath -ldflags="-s -w" -o /minio .

FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates curl util-linux \
  && rm -rf /var/lib/apt/lists/* \
  && useradd -r -u 1000 -s /sbin/nologin minio \
  && mkdir -p /data && chown minio:minio /data
COPY --from=build /minio /usr/local/bin/minio
COPY minio-entrypoint.sh /usr/local/bin/minio-entrypoint.sh
RUN chmod 0755 /usr/local/bin/minio-entrypoint.sh
USER root
EXPOSE 9000 9001
ENTRYPOINT ["/usr/local/bin/minio-entrypoint.sh"]
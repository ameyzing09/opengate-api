# syntax=docker/dockerfile:1
# MinIO Client (mc) — built from upstream git tag (Docker Hub minio/mc removed).

FROM golang:1.23.4-bookworm AS build
ARG MC_REF=RELEASE.2024-11-21T17-21-54Z
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch "${MC_REF}" https://github.com/minio/mc.git /src
WORKDIR /src
ENV CGO_ENABLED=0
RUN go build -trimpath -ldflags="-s -w" -o /mc .

FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd -r -u 1000 -m -d /home/mcuser -s /bin/bash mcuser
COPY --from=build /mc /usr/local/bin/mc
USER mcuser
ENTRYPOINT ["/usr/local/bin/mc"]
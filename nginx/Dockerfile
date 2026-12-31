# Tenstorrent CableGen Nginx Dockerfile
# The official image ships the native ACME module (ngx_http_acme_module.so, from
# the nginx-module-acme package), which nginx.conf loads with load_module.
FROM nginx:1.31.11@sha256:b7045cf4e8f06ed868be035be6769cf74868104a44c0f137edb65385c9ebbae1 AS nginx-acme

LABEL org.opencontainers.image.authors="it@tenstorrent.com"
LABEL maintainer="Tenstorrent IT <it@tenstorrent.com>"
LABEL description="Nginx with native ACME module support for TT-CableGen"

# Install required runtime dependencies
RUN apt-get update && apt-get install --yes --no-install-recommends --no-install-suggests \
        libssl-dev \
        ca-certificates \
        curl \
 && rm -rf /var/lib/apt/lists/*

# Copy main nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

# Copy custom nginx configuration template
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Expose HTTP and HTTPS ports
EXPOSE 80/tcp 443/tcp

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/ || exit 1

# Start Nginx in the foreground
CMD ["nginx", "-g", "daemon off;"]

# TT-CableGen Dockerfile (slim, multi-stage)
#
# builder: compiles scaleout tools using the heavy tt-metal image (discarded).
# release: minimal ubuntu carrying only the runtime closure the app uses.
# dev:     release + npm for in-container Jest/pytest checks.

#############################################################
# Builder
#############################################################
FROM ghcr.io/tenstorrent/tt-metal/tt-metalium-ubuntu-22.04-release-amd64:latest AS builder

ENV TT_METAL_HOME=/tt-metal
ARG TT_METAL_HASH=3bcff5abb296ac03c6ce14b2e8c69e02fb9f0e7e

RUN apt-get update \
    && apt-get install -y --no-install-recommends protobuf-compiler git \
    && rm -rf /var/lib/apt/lists/*

RUN git clone --filter=blob:none --tags https://github.com/tenstorrent/tt-metal.git ${TT_METAL_HOME}
WORKDIR ${TT_METAL_HOME}
RUN git fetch origin ${TT_METAL_HASH} \
    && git checkout ${TT_METAL_HASH} \
    && git submodule update --init --recursive

COPY build_scaleout.sh ${TT_METAL_HOME}/build_scaleout.sh
RUN chmod +x build_scaleout.sh && ./build_scaleout.sh --build-dir build

#############################################################
# Release (minimal runtime)
#############################################################
FROM ubuntu:22.04 AS release

ENV TT_METAL_HOME=/tt-metal
ENV APP_HOME=/app
ENV PYTHON_ENV_DIR=/opt/venv
ENV PATH=/opt/venv/bin:${PATH}

# Runtime shared-lib deps of run_cabling_generator (see ldd closure) + python.
# glibc/libstdc++/libgcc/krb5 sub-libs come transitively or from the base.
# curl is for the compose healthcheck (both local and prod).
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        python3 python3-venv curl \
        libhwloc15 libtirpc3 libudev1 libnsl2 libatomic1 zlib1g libgssapi-krb5-2 \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv ${PYTHON_ENV_DIR}
COPY requirements.txt requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Built artifacts. Paths are preserved verbatim: the binary's RUNPATH points at
# /tt-metal/build/tt_stl and /tt-metal/build/tt_metal/third_party/umd/lib, and
# server.py/import_cabling.py/export_descriptors.py resolve everything under
# $TT_METAL_HOME/build/tools/scaleout.
COPY --from=builder /tt-metal/build/tools/scaleout/run_cabling_generator /tt-metal/build/tools/scaleout/run_cabling_generator
COPY --from=builder /tt-metal/build/tt_stl/libtt_stl.so /tt-metal/build/tt_stl/libtt_stl.so
COPY --from=builder /tt-metal/build/tt_metal/third_party/umd/lib/ /tt-metal/build/tt_metal/third_party/umd/lib/
COPY --from=builder /tt-metal/build/tools/scaleout/protobuf/cluster_config_pb2.py /tt-metal/build/tools/scaleout/protobuf/cluster_config_pb2.py
COPY --from=builder /tt-metal/build/tools/scaleout/protobuf/node_config_pb2.py /tt-metal/build/tools/scaleout/protobuf/node_config_pb2.py
COPY --from=builder /tt-metal/build/tools/scaleout/protobuf/deployment_pb2.py /tt-metal/build/tools/scaleout/protobuf/deployment_pb2.py

WORKDIR ${APP_HOME}
COPY templates/ ${APP_HOME}/templates/
COPY server.py ${APP_HOME}/server.py
COPY import_cabling.py ${APP_HOME}/import_cabling.py
COPY export_descriptors.py ${APP_HOME}/export_descriptors.py
# The editor imports descriptor_apply; the read-only viewer app (viewer_app.py) needs the rest.
COPY descriptor_apply.py ${APP_HOME}/descriptor_apply.py
COPY descriptor_view.py ${APP_HOME}/descriptor_view.py
COPY module_manifest.py ${APP_HOME}/module_manifest.py
COPY viewer_app.py ${APP_HOME}/viewer_app.py
COPY static/ ${APP_HOME}/static/

EXPOSE 5000
ENTRYPOINT ["/bin/bash", "-c", "python3 ${APP_HOME}/server.py -p 5000"]

#############################################################
# Dev / test (adds npm for in-container checks)
#############################################################
FROM node:22-bookworm-slim AS node-runtime

FROM release AS dev
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && node --version && npm --version

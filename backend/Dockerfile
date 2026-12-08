# Pragya backend: Node (Express API) + Python (NLLB-200 translation server)
# Multi-arch: builds on x86_64 and ARM64 (e.g. Oracle Cloud Ampere A1).
FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# Python deps in a venv. CPU-only PyTorch keeps the image small (no CUDA).
ENV VIRTUAL_ENV=/opt/venv
RUN python3 -m venv $VIRTUAL_ENV
ENV PATH="$VIRTUAL_ENV/bin:$PATH" \
    PYTHON_EXECUTABLE=/opt/venv/bin/python
COPY proxy/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
 && pip install --no-cache-dir torch \
      --index-url https://download.pytorch.org/whl/cpu \
      --extra-index-url https://pypi.org/simple \
 && pip install --no-cache-dir -r /tmp/requirements.txt

WORKDIR /app

# Node deps (includes tsx, which runs the TypeScript source in production)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .
RUN chmod +x docker-entrypoint.sh \
 && mkdir -p uploads/files proxy/models

ENV NODE_ENV=production \
    PORT=5001
EXPOSE 5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://localhost:5001/ >/dev/null || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["npm", "start"]

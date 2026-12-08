#!/bin/sh
# Downloads the NLLB-200 translation model (~2.5 GB) into the mounted volume on
# first start, so it isn't baked into the image. Set NLLB_ENABLED=false to skip.
set -e

MODEL_DIR=/app/proxy/models/nllb-200-distilled-600M

if [ "${NLLB_ENABLED:-true}" != "false" ] && [ ! -f "$MODEL_DIR/config.json" ]; then
  echo "Downloading NLLB-200 translation model (first start only, ~2.5 GB)..."
  if ! python /app/proxy/setup_models.py; then
    echo "WARNING: NLLB model download failed; translation will be unavailable."
  fi
fi

exec "$@"

#!/bin/sh
set -eu

root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
model="$root/models/qwen3.5-9b-Q4_K_M.gguf"
if [ ! -f "$model" ]; then
    echo "GGUF file not found at $model" >&2
    exit 1
fi

exec "${LLAMA_SERVER:-llama-server}" --model "$model" \
    --alias stas-qwen --host 127.0.0.1 --port 18080 --ctx-size 16384 --parallel 1

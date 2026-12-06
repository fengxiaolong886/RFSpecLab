#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case "$(uname -m)" in
  x86_64) arch=x86_64; checksum=a7b9f5e38408941003c73ac877152ce102158025051ce5d9a8c42d355c057016 ;;
  aarch64|arm64) arch=arm64; checksum=6f650f23ac53603e335643fc4a9e68a819163ab154d02d0d18b8119f40819184 ;;
  *) printf 'Unsupported Linux architecture: %s\n' "$(uname -m)" >&2; exit 1 ;;
esac

binary_dir=work/upstream/3gpp-mcp-v1.3.0
if [[ ! -x "$binary_dir/3gpp-mcp" ]]; then
  asset="3gpp-mcp_Linux_${arch}.tar.gz"
  staging="$(mktemp -d)"
  trap 'rm -rf -- "$staging"' EXIT
  curl -fsSL "https://github.com/higebu/3gpp-mcp/releases/download/v1.3.0/$asset" -o "$staging/$asset"
  printf '%s  %s\n' "$checksum" "$staging/$asset" | sha256sum -c -
  mkdir -p "$binary_dir"
  tar -xzf "$staging/$asset" -C "$binary_dir"
fi

if [[ ! -x work/strictdoc/.venv/bin/strictdoc ]]; then
  python3 -m venv work/strictdoc/.venv
  work/strictdoc/.venv/bin/python -m pip install 'strictdoc==0.32.1'
fi

node --version
node version-review/review.cjs

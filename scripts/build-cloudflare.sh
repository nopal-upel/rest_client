#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Workers Builds starts with a fresh Linux environment.
if ! command -v rustup >/dev/null; then
  curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs |
    sh -s -- -y --profile minimal --default-toolchain stable
  source "$HOME/.cargo/env"
fi
if ! rustup target list --installed | grep -qx wasm32-unknown-unknown; then
  rustup target add wasm32-unknown-unknown
fi

tools="${CARGO_TARGET_DIR:-target}/tools"
if [[ ! -x "$tools/wasm-bindgen" ]] && ! command -v wasm-bindgen >/dev/null; then
  cargo install wasm-bindgen-cli --version 0.2.130 --locked
fi
if [[ ! -f node_modules/hls.js/dist/hls.min.js ]]; then
  pnpm install --frozen-lockfile --ignore-scripts
fi
npm run build

cargo build --locked -p plix-worker --target wasm32-unknown-unknown --release
bindgen=wasm-bindgen
if [[ -x "$tools/wasm-bindgen" ]]; then
  bindgen="$tools/wasm-bindgen"
fi
"$bindgen" --target web --no-typescript --out-dir cloudflare/generated --out-name api \
  "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/plix_worker.wasm"

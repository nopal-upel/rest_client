FROM node:22-bookworm-slim AS media
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm@10 && pnpm install --frozen-lockfile --ignore-scripts

FROM rust:1-bookworm AS builder
WORKDIR /app
RUN rustup target add wasm32-unknown-unknown \
    && cargo install wasm-bindgen-cli --version 0.2.130 --locked
COPY Cargo.toml Cargo.lock ./
COPY cloudflare/Cargo.toml ./cloudflare/
COPY cloudflare/src ./cloudflare/src
COPY plix-server ./plix-server
COPY plix-web ./plix-web
COPY src-tauri ./src-tauri
COPY xtask ./xtask
COPY index.html ./
COPY public ./public
COPY --from=media /app/node_modules ./node_modules
RUN cargo run --locked -p xtask && cargo build --release --locked -p plix-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production BIND_ALL=1 PORT=3000
COPY --from=builder /app/target/release/plix-server ./plix-server
COPY --from=builder /app/dist ./dist
COPY server/providers.json ./server/providers.json
USER 65534:65534
EXPOSE 3000
CMD ["./plix-server"]

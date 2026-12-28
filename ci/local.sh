#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if [[ ! -e .env ]]; then
  (set -C
   sed -e "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" \
       -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 24)/" .env.example >.env)
fi
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 300
curl -fsS http://localhost:8082/api/v1/products | python3 -c 'import json,sys; print("Catalogue accessible, produits =",json.load(sys.stdin)["totalElements"])'
echo 'http://localhost:8082'

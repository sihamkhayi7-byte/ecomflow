#!/usr/bin/env bash
set -euo pipefail
app=${1:?} ns=${2:?}
[[ $app =~ ^(backend|frontend)$ && $ns =~ ^(dev|recette|prod)$ ]] || exit 2
export KUBECONFIG="${ACCESS_DIR:-.local/release}/$ns.config"
start=$SECONDS
k=(kubectl -n "$ns")
before=$("${k[@]}" get deploy "$app" -o jsonpath='{.spec.template.spec.containers[0].image}' --request-timeout=10s)
timeout 20 "${k[@]}" rollout undo "deploy/$app"
timeout 240 "${k[@]}" rollout status "deploy/$app" --timeout=230s
after=$("${k[@]}" get deploy "$app" -o jsonpath='{.spec.template.spec.containers[0].image}' --request-timeout=10s)
echo "$ns/$app : $before -> $after en $((SECONDS-start)) secondes"
(( SECONDS-start < 300 ))

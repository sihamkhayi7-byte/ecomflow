#!/usr/bin/env bash
set -euo pipefail
app=${1:?} image=${2:?} ns=${3:?}
[[ $app =~ ^(backend|frontend)$ && $ns =~ ^(dev|recette|prod)$ ]] || exit 2
export KUBECONFIG="${ACCESS_DIR:-.local/release}/$ns.config"
ip=$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | cut -d/ -f3 | cut -d: -f1)
k=(kubectl -n "$ns")
for i in {1..12}; do
  if "${k[@]}" get deployments --request-timeout=8s >/dev/null; then break; fi
  if [[ $i == 12 ]]; then exit 1; fi
  sleep 5
done
old=$("${k[@]}" get deployment "$app" --ignore-not-found -o jsonpath='{.spec.template.spec.containers[0].image}')
bash ci/render.sh "$app" "$image" "$ns" "$ip" | "${k[@]}" apply -f -
for i in 1 2 3; do
  if "${k[@]}" rollout status "deployment/$app" --timeout=90s; then exit 0; fi
done
if [[ -n $old && $old != "$image" ]]; then bash ci/rollback.sh "$app" "$ns"; fi
exit 1

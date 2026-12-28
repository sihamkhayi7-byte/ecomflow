#!/usr/bin/env bash
set -euo pipefail
ns=${1:?} backend=${2:?} frontend=${3:?}
[[ $ns =~ ^(dev|recette|prod)$ ]] || exit 2
access=${ACCESS_DIR:-.local/release}
export KUBECONFIG="$access/$ns.config"
ip=$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | cut -d/ -f3 | cut -d: -f1)
base="https://$ns.$ip.nip.io"
old=$(kubectl -n "$ns" get deploy backend --ignore-not-found -o jsonpath='{.spec.template.spec.containers[0].image}')
previous=$(kubectl -n "$ns" get deploy frontend --ignore-not-found -o jsonpath='{.spec.template.spec.containers[0].image}')
bash ci/deploy.sh backend "$backend" "$ns"
check_site() {
  curl --cacert "$access/$ns.crt" --retry 5 --retry-all-errors --max-time 10 -fsS "$base/health" | grep -qx ok &&
  curl --cacert "$access/$ns.crt" --retry 5 --retry-all-errors --max-time 10 -fsS "$base/api/v1/products" | grep -q '"content"'
}
if bash ci/deploy.sh frontend "$frontend" "$ns" && check_site; then
  echo "Validé $base"
else
  for app in frontend backend; do
    current=$(kubectl -n "$ns" get deploy "$app" --ignore-not-found -o jsonpath='{.spec.template.spec.containers[0].image}')
    prior=$old
    if [[ $app == frontend ]]; then prior=$previous; fi
    if [[ -n $prior && $prior != "$current" ]]; then bash ci/rollback.sh "$app" "$ns"; fi
  done
  exit 1
fi

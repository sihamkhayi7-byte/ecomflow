#!/usr/bin/env bash
# Collecte en lecture seule. Les jetons et les objets Secret sont exclus.
set -euo pipefail
umask 077
export KUBECONFIG="$PWD/.local/admin.config"
test -s "$KUBECONFIG"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="reports/cloud-$stamp"
mkdir -p "$out"
ip=$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | cut -d/ -f3 | cut -d: -f1)
git rev-parse HEAD >"$out/commit-local.txt"
kubectl get nodes >"$out/nodes.txt"
kubectl -n monitoring get pods,prometheusrules >"$out/monitoring.txt"
for env in dev recette prod; do
  kubectl -n "$env" get deploy,svc,ingress,pvc,hpa,certificate,networkpolicy >"$out/$env.txt"
  for app in frontend backend; do
    kubectl -n "$env" rollout history "deploy/$app" >>"$out/$env.txt"
    kubectl -n "$env" get deploy "$app" -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}' >>"$out/$env.txt"
  done
  for path in /health /api/v1/products; do
    curl -fsS --max-time 15 --cacert ".local/release/$env.crt" "https://$env.$ip.nip.io$path" -o /dev/null -w "$env $path %{http_code} %{time_total}s\n" | tee -a "$out/http.txt"
  done
done
echo "$out"

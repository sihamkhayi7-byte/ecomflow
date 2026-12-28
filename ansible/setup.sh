#!/bin/bash
set -euo pipefail
umask 077
cd /opt/ecomflow
apply() { kubectl create "$@" --dry-run=client -o yaml | kubectl apply -f -; }
for repo in jetstack=https://charts.jetstack.io prometheus-community=https://prometheus-community.github.io/helm-charts grafana=https://grafana.github.io/helm-charts grafana-community=https://grafana-community.github.io/helm-charts; do
  helm repo add "${repo%%=*}" "${repo#*=}" --force-update
done
helm repo update
helm upgrade --install cert-manager jetstack/cert-manager --version v1.22.0 -n cert-manager --create-namespace --set crds.enabled=true --wait --timeout 8m
kubectl apply -f k8s/issuer.yaml
kubectl wait clusterissuer/selfsigned --for=condition=Ready --timeout=120s
kubectl wait crd/serverstransports.traefik.io --for=condition=Established --timeout=120s
apply namespace monitoring
printf %s "${SLACK_WEBHOOK_URL:?}" | apply -n monitoring secret generic slack --from-file=url=/dev/stdin
for chart in monitoring:prometheus-community/kube-prometheus-stack:96.11.1:values loki:grafana-community/loki:22.8.0:loki alloy:grafana/alloy:1.17.0:alloy; do
  IFS=: read -r name repo version config <<<"$chart"
  helm upgrade --install "$name" "$repo" --version "$version" -n monitoring -f "monitoring/$config.yaml" --wait --timeout 12m
done
kubectl apply -f monitoring/alerts.yaml -f monitoring/dashboard.yaml
for env in dev recette prod; do
  apply namespace "$env"
  k=(kubectl -n "$env")
  "${k[@]}" apply -f k8s/policies.yaml
  sed -e "s/__ENV__/$env/g" -e "s/__IP__/${PUBLIC_IP:?}/g" k8s/certificates.yaml | "${k[@]}" apply -f -
  "${k[@]}" wait --for=condition=Ready certificate --all --timeout=180s
  ca=$("${k[@]}" get secret ecomflow-ca -o jsonpath='{.data.tls\.crt}' | base64 -d)
  printf '%s\n' "$ca" | apply -n "$env" configmap trusted-ca --from-file=ca.crt=/dev/stdin
  if [[ -z $("${k[@]}" get secret app-secrets --ignore-not-found -o name) ]]; then
    pw=$(openssl rand -hex 24)
    printf 'DB_USERNAME=ecommerce\nPOSTGRES_USER=ecommerce\nDB_PASSWORD=%s\nPOSTGRES_PASSWORD=%s\nJWT_SECRET=%s\n' "$pw" "$pw" "$(openssl rand -hex 32)" |
      "${k[@]}" create secret generic app-secrets --from-env-file=/dev/stdin
  fi
  "${k[@]}" apply -f k8s/data.yaml
  for db in postgres redis; do "${k[@]}" rollout status "deploy/$db" --timeout=240s; done
done

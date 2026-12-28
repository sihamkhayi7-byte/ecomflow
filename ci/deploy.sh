#!/bin/sh
# Usage: deploy.sh <backend|frontend> <image> <dev|recette|prod>
set -eu
APP=$1 IMAGE=$2 ENV=$3
IP=$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}' | sed -E 's#https://([^:]+).*#\1#')
i=0; until kubectl get --raw=/readyz --request-timeout=10s >/dev/null 2>&1; do i=$((i+1)); [ $i -ge 30 ] && break; echo "API Kubernetes injoignable, nouvel essai"; sleep 10; done
MIN=1; [ "$ENV" = prod ] && MIN=2
[ "$APP" = backend ] && kubectl -n "$ENV" apply --validate=false -f k8s/data.yaml
sed -e "s#__IMAGE__#$IMAGE#g" -e "s#__ENV__#$ENV#g" -e "s#__IP__#$IP#g" -e "s#__MIN__#$MIN#g" "k8s/$APP.yaml" | kubectl -n "$ENV" apply --validate=false -f -
ok=0; for try in 1 2 3 4 5 6 7 8; do if kubectl -n "$ENV" rollout status "deploy/$APP" --timeout=240s; then ok=1; break; fi; sleep 15; done
if [ $ok -eq 0 ]; then
  kubectl -n "$ENV" rollout undo "deploy/$APP"
  exit 1
fi

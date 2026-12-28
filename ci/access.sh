#!/usr/bin/env bash
# Generates short-lived, namespace-scoped kubeconfigs. No admin key goes to Jenkins.
set -euo pipefail
umask 077
export KUBECONFIG="$PWD/.local/admin.config"
out=.local/release
mkdir -p "$out"
server=$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')
ca=$(kubectl config view --minify --raw -o jsonpath='{.clusters[0].cluster.certificate-authority-data}')
for ns in dev recette prod; do
  token=$(kubectl -n "$ns" create token deployer --duration=12h)
  cat >"$out/$ns.config.tmp" <<CONFIG
apiVersion: v1
kind: Config
clusters:
- name: k3s
  cluster:
    server: $server
    certificate-authority-data: $ca
users:
- name: deployer
  user:
    token: $token
contexts:
- name: release
  context: {cluster: k3s, namespace: $ns, user: deployer}
current-context: release
CONFIG
  mv "$out/$ns.config.tmp" "$out/$ns.config"
  kubectl -n "$ns" get configmap trusted-ca -o jsonpath='{.data.ca\.crt}' >"$out/$ns.crt"
done

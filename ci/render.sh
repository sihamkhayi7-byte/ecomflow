#!/usr/bin/env bash
set -euo pipefail
app=${1:?} image=${2:?} ns=${3:?} ip=${4:?}
[[ $app =~ ^(backend|frontend)$ && $ns =~ ^(dev|recette|prod)$ ]] || exit 2
[[ $image =~ ^ghcr.io/[a-z0-9._-]+/ecomflow-$app(:[a-zA-Z0-9._-]+|@sha256:[0-9a-f]{64})$ ]] || exit 2
[[ $ip =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || exit 2
min=1; seed=false
if [[ $ns == prod ]]; then min=2; fi
if [[ $ns == dev ]]; then seed=true; fi
sed -e "s#__IMAGE__#$image#g" -e "s#__ENV__#$ns#g" -e "s#__IP__#$ip#g" -e "s#__MIN__#$min#g" -e "s#__SEED__#$seed#g" "k8s/$app.yaml"

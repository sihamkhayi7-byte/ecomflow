#!/usr/bin/env bash
set -euo pipefail
umask 077
cmd=${1:?}
: "${AZ_LOCATION:?}" "${TF_STATE_ACCOUNT:?}" "${ADMIN_CIDR:?}"
[[ $ADMIN_CIDR =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/32$ && $TF_STATE_ACCOUNT =~ ^[a-z0-9]{3,24}$ ]] || exit 2
ARM_SUBSCRIPTION_ID=$(az account show --query id -o tsv)
export ARM_SUBSCRIPTION_ID TF_VAR_location="$AZ_LOCATION" TF_VAR_admin_cidr="$ADMIN_CIDR"
export TF_VAR_public_key_path="${SSH_KEY:-$HOME/.ssh/id_rsa}.pub"
tf=(terraform -chdir=terraform)
if [[ $cmd == bootstrap ]]; then
  az group create -n rg-ecomflow-state -l "$AZ_LOCATION" -o none
  az storage account show -g rg-ecomflow-state -n "$TF_STATE_ACCOUNT" -o none 2>/dev/null ||
    az storage account create -n "$TF_STATE_ACCOUNT" -g rg-ecomflow-state -l "$AZ_LOCATION" --sku Standard_LRS --allow-blob-public-access false --min-tls-version TLS1_2 -o none
  az storage container create -n tfstate --account-name "$TF_STATE_ACCOUNT" -o none
  exit
fi
"${tf[@]}" init -reconfigure -input=false -backend-config="storage_account_name=$TF_STATE_ACCOUNT"
"${tf[@]}" validate
case "$cmd" in
 init) exit ;;
 plan) "${tf[@]}" plan -input=false -lock-timeout=3m; exit ;;
 up|rebuild)
    for tool in ansible-playbook kubectl ssh openssl; do command -v "$tool" >/dev/null; done
    : "${SLACK_WEBHOOK_URL:?}"
    test -s "$TF_VAR_public_key_path"; test -s "${SSH_KEY:-$HOME/.ssh/id_rsa}"
    ansible-playbook --syntax-check -i localhost, ansible/site.yml
    ;;
 down) ;;
 *) exit 2;;
esac
if [[ $cmd == rebuild ]]; then
  : "${APPROVED_BACKEND:?}" "${APPROVED_FRONTEND:?}"
  for app in backend frontend; do
    img=$APPROVED_BACKEND; if [[ $app == frontend ]]; then img=$APPROVED_FRONTEND; fi
    [[ $img == *@sha256:* ]] || exit 2
    bash ci/render.sh "$app" "$img" prod 192.0.2.1 >/dev/null
    docker manifest inspect "$img" >/dev/null
  done
fi
if [[ $cmd == down || $cmd == rebuild ]]; then
  [[ ${CONFIRM_DESTROY:-} == rg-ecomflow-emsi ]] || { echo 'Destruction non confirmée du laboratoire et de ses données'; exit 2; }
  "${tf[@]}" destroy -auto-approve -input=false -lock-timeout=3m
  if [[ $cmd == down ]]; then exit; fi
fi
"${tf[@]}" apply -auto-approve -input=false -lock-timeout=3m
ip=$("${tf[@]}" output -raw public_ip)
mkdir -p .local
export ANSIBLE_SSH_COMMON_ARGS="-o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=$PWD/.local/hosts"
ansible-playbook -i "$ip," -u ubuntu --private-key "${SSH_KEY:-$HOME/.ssh/id_rsa}" ansible/site.yml
bash ci/access.sh
if [[ $cmd == rebuild ]]; then
  for env in dev recette prod; do bash ci/release.sh "$env" "$APPROVED_BACKEND" "$APPROVED_FRONTEND"; done
fi

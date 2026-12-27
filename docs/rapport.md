# Rapport d'avancement — EcomFlow (parties vérifiées)

## Déploiement & Infrastructure Azure / k3s
- VM `ecomflow-k3s` (RG `rg-ecomflow`, IP publique `9.205.252.169`) vérifiée via Terraform (0 changement) et provisionnée via Ansible (`site.yml` : `ok=8`, `failed=0`).
- Cluster `k3s` sain : pods `Running` (ou `Completed` pour les jobs Helm), 0 redémarrage récent, sur `dev`, `recette`, `prod`, `monitoring` et `cert-manager`.

## Accès applicatif en production
- Frontend EcomFlow accessible en HTTPS sur `https://prod.9.205.252.169.nip.io` (certificat auto-signé à remplacer par Let's Encrypt en production réelle).

## Observabilité (Grafana)
- Accès via port-forward SSH (`localhost:3000`), `Firing alerts: 0`, stack activée (`ENABLED 3`).
- Dashboard `EcomFlow` actif sur 6h (`dev`, `recette`, `prod`) : CPU faible/stable (`0.01–0.03`), mémoire `prod` ~700 MB (`dev`/`recette` plus bas), pas d'anomalie visible sur latence p95 / erreurs 5xx.

## Résilience / Rollback
- Test `rollout restart` + `rollout undo` sur `dev` (`deploy/frontend`) réussi en **3,314 s** (`successfully rolled out`).

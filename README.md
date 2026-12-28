# EcomFlow · Projet DevOps individuel EMSI

**Décembre 2026**
Application de gestion commerciale. Le projet porte sur la livraison d’une boutique React et de son API Spring Boot, depuis le commit jusqu’aux alertes. Le code de départ provient de [main au commit ad74272](https://github.com/sihamkhayi7-byte/ecomflow/tree/ad74272dc684aead0616c3015d63d6c466a0058a). La licence initiale est conservée.

## Lancer la boutique

Ouvrir Ubuntu WSL dans le dossier contenant ce README. Démarrer Docker Desktop avec intégration WSL et disposer de Bash, OpenSSL, curl, Python 3 et Docker Compose v2 récent.

```bash
bash ci/local.sh
```

Consulter [la boutique](http://localhost:8082), [le catalogue JSON](http://localhost:8082/api/v1/products) et [la santé de l’API](http://localhost:8080/actuator/health). Créer un compte client pour tester le panier. Le premier démarrage télécharge les images et crée des secrets locaux uniquement si le fichier .env est absent. Ne pas publier ce fichier. Un compte administrateur est facultatif, voir le guide.

```bash
docker compose ps
docker compose logs --tail 80 app
docker compose down
```

Le démarrage local ne crée aucune ressource cloud. Le volume PostgreSQL distinct protège les données d’une installation antérieure. Aucun import automatique depuis une base ancienne.

## Livrables

| Besoin | Où commencer |
|---|---|
| Préparer Windows, Azure, Jenkins et les accès | [Installation](docs/installation.md) |
| Comprendre les composants | [Schéma et flux](docs/architecture.md) |
| Vérifier chaque exigence et ses limites | [matrice des exigences](docs/rapport.md) et [résultats mesurés](docs/preuves/) |
| Préparer les quinze pour cent de soutenance | [Démonstration](docs/soutenance.md) |
| CI de branche et livraison | [.github/workflows/ci.yml](.github/workflows/ci.yml) et [Jenkinsfile](Jenkinsfile) |
| Infrastructure | [Terraform](terraform/main.tf), [Ansible](ansible/site.yml) et [Makefile](Makefile) |
| Sécurité et supervision | [Kubernetes](k8s/), [Prometheus et Grafana](monitoring/) |

## Travail individuel et Git

Les modifications de la branche `feat/emsi-devops` ont été préparées avec assistance de Codex, identifiées par leurs propres commits. Conserver l’historique, relire les changements, reproduire les tests et documenter personnellement les résultats avant remise. Utiliser une branche courte par évolution et une pull request vers `main`. Les validations de branches et les protections du dépôt se règlent sur GitHub.

## Vérifications reproductibles

```bash
mvn -B clean verify
(cd ecommerce-frontend && npm ci && npm run lint && npm test && npm run build)
make check
make alerts
make notifications
```

Utiliser un JDK 21 et Maven 3.9, Node 24, Python 3 avec PyYAML, promtool et alertmanager. Les rapports se trouvent dans `target/site/jacoco/` et `ecommerce-frontend/coverage/`. Les preuves locales fournies ne certifient ni l’exécution de Jenkins ni le déploiement de cette version sur Azure.

# Guide d’installation et d’exploitation

## 1. Poste Windows et lancement local

Démarrer Docker Desktop et son intégration Ubuntu. Extraire l’archive complète. Depuis l’explorateur, ouvrir le dossier EcomFlow dans le terminal puis lancer `wsl`. Le dossier courant doit contenir le Makefile. Pour le cloud, préférer un clone sous le dossier personnel Linux afin de conserver les permissions des clés. Ne pas mélanger les commandes PowerShell et Bash.

```bash
docker info --format '{{.ServerVersion}}'
docker compose version
bash ci/local.sh
docker compose ps
curl -fsS http://localhost:8082/api/v1/products
```

La boutique écoute sur 8082, l’API sur 8080, PostgreSQL sur 5432 et Redis sur 6379, sur la boucle locale. Libérer les ports utilisés par un autre projet. Si le fichier .env existe déjà, vérifier DB_PASSWORD, JWT_SECRET (au moins 32 octets aléatoires) et SPRING_PROFILES_ACTIVE=dev. Conserver le mot de passe associé au volume existant. Les clés se créent localement avec OpenSSL. Ne jamais les coller dans une capture ou dans Git.

Pour un administrateur de démonstration, avant toute inscription, choisir dans .env des valeurs uniques pour ADMIN_USERNAME, ADMIN_EMAIL et ADMIN_PASSWORD, puis activer SEED_ADMIN=true. Relancer le service app, vérifier le compte puis remettre SEED_ADMIN=false et vider les trois champs avant de relancer. Ce mécanisme est réservé au profil dev. Démonstration client possible sans administrateur.

Flyway crée le schéma V1 et les deux rôles. Hibernate valide la structure au démarrage. Utiliser une base vide ou déjà gérée par ces migrations. Ne jamais activer automatiquement une baseline sur une base inconnue. Pour l’ancien déploiement, faire une sauvegarde restaurable et comparer le schéma avant de planifier une migration séparée.

## 2. Branche et CI

Pour travailler sur la version publiée, cloner la branche dans un nouveau répertoire depuis Ubuntu WSL.

```bash
git clone -b feat/emsi-devops https://github.com/sihamkhayi7-byte/ecomflow.git EcomFlow-git
cd EcomFlow-git
git log --oneline origin/main..HEAD
git diff --stat origin/main...HEAD
```

Après revue, ouvrir une pull request vers main. Si main a évolué, intégrer ses changements puis relancer les tests. Ne pas forcer la mise à jour du dépôt. Dans les règles de branche, exiger une pull request et le contrôle `validation` après sa première exécution. Interdire la suppression et le force-push. Éviter une exigence d’approbation par un second étudiant pour un travail individuel.

## 3. Azure et K3s

Installer Azure CLI, Make, Terraform 1.10 ou supérieur, kubectl, Ansible, OpenSSH, Docker, OpenSSL et Python 3 dans WSL. Activer uniquement un abonnement et une région autorisés. Vérifier les coûts et quotas avant de provisionner. Le laboratoire utilise une nouvelle VM Standard_B2as_v2, un disque Standard SSD de 64 Gio et une IP publique. L’ensemble de la supervision peut nécessiter une VM plus grande. Le disque système héberge les volumes locaux K3s. Le groupe `rg-ecomflow-emsi` et la clé d’état `emsi.tfstate` isolent le laboratoire de l’ancien groupe `rg-ecomflow`. Un second déploiement consomme des ressources supplémentaires.

Le compte de stockage peut être celui déjà utilisé pour les états. Le groupe d’état est `rg-ecomflow-state`, le conteneur est `tfstate`. Le backend AzureRM gère la concurrence par bail de blob. Le compte Azure doit avoir les droits de provisionnement et d’accès au stockage nécessaires. Ne pas forcer le déverrouillage sans avoir identifié le propriétaire du verrou.

```bash
az login
az account show --query '{nom:name,etat:state}' -o table
read -rp "Région autorisée : " AZ_LOCATION
read -rp "Compte de stockage Azure : " TF_STATE_ACCOUNT
read -rp "Adresse IPv4 publique du poste suivie de /32 : " ADMIN_CIDR
read -rsp "Webhook Slack du canal de test : " SLACK_WEBHOOK_URL
echo
export AZ_LOCATION TF_STATE_ACCOUNT ADMIN_CIDR SLACK_WEBHOOK_URL
export SSH_KEY="$HOME/.ssh/id_rsa"
test -s "$SSH_KEY" || ssh-keygen -t rsa -b 4096 -f "$SSH_KEY"
make bootstrap
make plan
```

La commande bootstrap est utile pour le premier amorçage et peut réutiliser le compte existant. Vérifier le plan, les noms et les coûts. Utiliser un agent SSH pour une clé protégée par phrase secrète. La commande suivante applique le plan recalculé sans nouvelle demande de confirmation.

```bash
make up
export KUBECONFIG="$PWD/.local/admin.config"
kubectl get nodes
kubectl get pods -A
kubectl auth can-i get secrets -n recette --as=system:serviceaccount:recette:deployer
```

Le dernier contrôle doit répondre no. La configuration administrateur reste en dehors de Jenkins. `make access` régénère les trois jetons temporaires demandés pour 12 h, sous réserve du plafond du serveur. Renouveler avant un pipeline si nécessaire. Une nouvelle adresse de sortie réseau impose de corriger ADMIN_CIDR puis de revoir le plan. Ne pas ouvrir le port 6443 au monde.

## 4. Jenkins, SonarQube et GHCR

Le job lit la branche main publique. Installer cette révision sur main après validation de la pull request avant de lancer le job. Utiliser un poste de confiance dédié. Le montage du socket Docker donne des droits élevés au contrôleur Jenkins local. Ne jamais y exécuter le code d’une branche non approuvée. Arrêter toute autre pile qui occupe 8090 ou 9000, sans supprimer ses volumes.

Dans jenkins-local, copier .env.example vers .env uniquement s’il n’existe pas. Renseigner REGISTRY_USER en minuscules et REGISTRY_TOKEN avec un jeton de publication GHCR limité aux besoins du projet. Ne pas y mettre de clé Azure. Les deux paquets ecomflow-backend et ecomflow-frontend doivent être lisibles par le cluster. Le montage proposé suppose des paquets publics. Pour garder les images privées, créer dans chaque namespace un Secret de lecture GHCR distinct et le référencer par imagePullSecrets dans les deux Deployment avant le déploiement.

Depuis PowerShell, à la racine du même clone, exécuter le script d’amorçage sur des volumes Jenkins et SonarQube neufs.

```powershell
.\jenkins-local\start.ps1
```

Le script crée les mots de passe locaux et un jeton SonarQube pour le laboratoire. Restreindre ensuite ce jeton à l’analyse des deux projets. Vérifier le job ecomflow-release sur http://localhost:8090 et SonarQube sur http://localhost:9000. Si Docker Desktop ne partage pas le chemin WSL, exécuter Compose depuis le même dossier WSL avec un fichier jenkins-local/.env déjà initialisé. Vérifier que le répertoire .local/release est monté. Le premier lancement peut être manuel pour amorcer le job. Après chaque mise à jour de main, Jenkins interroge Git toutes les deux minutes. Chaque push et chaque pull request déclenchent aussi GitHub Actions.

Les scans critiques et la Quality Gate interrompent la livraison en cas d’échec. Les images portent le SHA court et le numéro du build. Les fichiers backend.ref et frontend.ref archivés par Jenkins donnent les références exactes. Après validation des URL de recette, approuver la promotion sous 20 minutes. Un refus ou un délai dépassé laisse la production inchangée.

## 5. Vérifier et collecter

```bash
export KUBECONFIG="$PWD/.local/admin.config"
ip=$(terraform -chdir=terraform output -raw public_ip)
curl --cacert .local/release/recette.crt "https://recette.$ip.nip.io/api/v1/products"
curl --cacert .local/release/prod.crt "https://prod.$ip.nip.io/health"
bash ci/evidence.sh
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
```

Ouvrir Grafana sur http://localhost:3000. Utiliser le compte admin et récupérer en privé la clé admin-password du Secret monitoring-grafana. Vérifier le tableau EcomFlow et explorer Loki avec la requête `{namespace="recette",app="backend"}`. Les certificats de laboratoire sont émis par une autorité privée. Utiliser le fichier de confiance correspondant au namespace. Un navigateur sans cette autorité peut signaler un certificat inconnu.

## 6. Retour arrière et recréation

Vérifier d’abord que deux révisions différentes sont disponibles dans dev. Le retour arrière modifie le modèle du pod. Les volumes et migrations de base ne reviennent pas en arrière. Conserver des migrations compatibles avec les deux versions.

```bash
kubectl -n dev rollout history deploy/frontend
bash ci/rollback.sh frontend dev
curl --cacert .local/release/dev.crt "https://dev.$ip.nip.io/health"
```

Pour la démonstration de reconstruction, réserver le laboratoire à des données jetables. Les commandes suivantes sont destructives. Elles suppriment la VM et ses volumes locaux, y compris les trois namespaces. Le stockage d’état reste séparé. Sauvegarder les données utiles. Préparer les deux références par digest déjà approuvées en production et accessibles depuis GHCR. Ne jamais relancer un ancien tag mutable.

```bash
export APPROVED_BACKEND=$(cat backend.ref)
export APPROVED_FRONTEND=$(cat frontend.ref)
CONFIRM_DESTROY=rg-ecomflow-emsi make rebuild
```

L’opération valide les références, détruit le laboratoire, recrée la plateforme puis remet les mêmes images approuvées. Elle ne restaure pas les anciennes données. Pour supprimer uniquement le laboratoire en fin de démonstration, utiliser séparément `CONFIRM_DESTROY=rg-ecomflow-emsi make down`. Contrôler ensuite les ressources restantes sur le compte Azure.

### Écritures HTTP et protection CSRF

Déployer le backend et le frontend de cette même révision ensemble.
Le client React demande un jeton avant chaque écriture, y compris avant
la connexion et l’inscription. Les requêtes simultanées partagent cette
demande. Aucun changement de configuration du Quality Gate n’est requis.

Pour un autre client, appeler `GET /api/v1/auth/csrf` avant l’écriture.
Conserver le cookie HttpOnly `ECOMFLOW-CSRF` et renvoyer le champ JSON
`token` dans l’en-tête `X-XSRF-TOKEN` avec ce même cookie. Sur une route
privée, transmettre également le JWT dans `Authorization: Bearer …`.
Garder le gestionnaire de cookies activé dans Postman et réimporter
la collection mise à jour. Utiliser le même hôte pour les deux appels.
En HTTPS, définir `APP_ORIGIN` sur l’origine exacte du site.

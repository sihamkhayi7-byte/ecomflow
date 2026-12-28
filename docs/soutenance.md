# Démonstration proposée sur huit minutes

| Durée | À montrer | Point à expliquer |
|---|---|---|
| 0 à 1 min | Catalogue local et schéma | Une seule origine web, API sous /api et données persistantes. |
| 1 à 3 min | Diff d’une pull request, workflow et Jenkins | Une faille critique arrête la publication. Le digest fixe le contenu à promouvoir. |
| 3 à 4 min | Plan Terraform et deuxième passage Ansible | Comparer le plan, les ressources recréées et les changements de configuration. |
| 4 à 5 min | Recette puis validation manuelle | Vérifier la santé et le catalogue avant d’approuver les mêmes images. |
| 5 à 6 min | Deux révisions dans dev | Mesurer le retour arrière et comparer les images. |
| 6 à 7 min | Grafana et Loki | Filtrer par namespace, examiner une erreur, distinguer p95 et moyenne. |
| 7 à 8 min | Alertes et limites | Montrer les preuves locales, les notifications réelles disponibles et le risque du nœud unique. |

## Trois démonstrations sans perturber le cluster

Exécuter `make alerts` puis `make notifications`. Présenter au moins trois cas. La première commande emploie promtool, la seconde un véritable processus Alertmanager et un récepteur local compatible avec le format Slack. Aucun secret n’est nécessaire.

| Cas | Série de test dans dev | Réaction attendue |
|---|---|---|
| Backend indisponible | Aucun réplica disponible | Critique après 1 minute |
| Taux d’erreurs | 10 réponses 500 pour 90 réponses 200 | Critique au-delà de 5 % pendant 2 minutes |
| Latence | Le p95 dépasse 0,3 s | Avertissement après 2 minutes |
| Mémoire | 700 millions d’octets pour le pod API | Avertissement au-delà de 650 millions pendant 2 minutes |

Le test vérifie aussi une série saine dans prod. Ne pas présenter ces sorties comme des captures du canal Slack.

## Preuves à constituer sur la plateforme

1. Conserver le lien de la pull request et le résultat des contrôles. Montrer la protection de main sans afficher de secret.
2. Capturer le build, la couverture, les Quality Gates, les scans d’images et les deux digests.
3. Montrer le plan puis le récapitulatif Ansible. Pour tester la reproductibilité, utiliser uniquement le laboratoire jetable décrit dans le guide.
4. Après livraison, lancer `bash ci/evidence.sh`. Examiner les fichiers dans reports et masquer les renseignements d’administration avant partage.
5. Dans dev, comparer deux images distinctes, lancer le rollback, relever sa durée et ouvrir le catalogue. Un simple redémarrage ne démontre pas la restauration de l’ancienne version.
6. Montrer un intervalle Grafana avec trafic et une recherche Loki. Vérifier la réception sur le canal Slack autorisé, puis le retour à la normale.

## Questions probables

**Pourquoi Flyway si Hibernate est déjà présent ?** Flyway applique des changements SQL ordonnés sur une base vide. Hibernate contrôle ensuite que les tables correspondent aux entités.

**Pourquoi ne pas reconstruire en production ?** Une reconstruction peut tirer de nouvelles dépendances. Le digest garantit que les octets publiés en recette sont réutilisés.

**Pourquoi deux réplicas ne garantissent-ils pas 99,5 % ?** Ils peuvent tous deux tomber avec l’unique VM. Il faut plusieurs nœuds et une mesure externe avant d’annoncer cette disponibilité.

**Que protège le verrou Terraform ?** Il sérialise les écritures concurrentes dans l’état distant. Il ne sauvegarde ni la base PostgreSQL ni les fichiers de la boutique.

# Rapport technique · EcomFlow

**EMSI · Projet DevOps individuel · Décembre 2026**

## Problème traité

Le même code pouvait être lancé sous le profil dev en production et une base vierge rendait la validation Hibernate impossible. Les deux pipelines pouvaient aussi publier des versions du front et du back à des moments différents. La solution associe une migration Flyway, un profil par environnement et une promotion commune des images identifiées par leur digest. Les ajouts métier restent hors périmètre.

## Correspondance avec le cahier des charges

| Exigence | Mise en œuvre et preuve | Validation restante |
|---|---|---|
| CI-01 | Push et pull request dans GitHub Actions, surveillance de main par Jenkins. Workflow vérifié par actionlint. | Exécuter la branche et rendre le contrôle obligatoire. |
| CI-02 | Maven, JUnit et JaCoCo. Vitest, V8, ESLint et Vite. 16 tests réussis. | Archiver les rapports du runner distant. |
| CI-03 | SonarQube sur les deux composants avec attente de la Quality Gate. | Capturer les résultats des deux analyses. |
| CI-04 | Deux Dockerfiles, tags SHA et numéro de build, Trivy puis publication GHCR. | Construire et scanner les images finales avec Docker. |
| CD-01 | Déploiement dev puis recette. Le test de santé et le catalogue sont contrôlés avant approbation de prod. | Tester les URL sur la nouvelle VM. |
| CD-02 | Retour à la révision précédente, chronométré et limité dans le script. | Prouver une vraie bascule de version sous 300 s. |
| IaC-01 à 05 | Deux modules Terraform, VNet, NSG, VM et stockage Azure. État distant, verrou par bail, configuration Ansible et reprise en une commande. | Validation fournisseur, plan, deux passages Ansible et reconstruction réelle du laboratoire. |
| Cloud | K3s, Ingress, HPA, sondes HTTPS, profils distincts, stockage PostgreSQL et fichiers. | Contrôler les PVC, les certificats, les règles réseau et le HPA sous charge. |
| Monitoring | Six graphiques et un panneau de logs. Quatre règles Prometheus et quatre notifications locales testées. | Vérifier les métriques du cluster et les notifications dans le canal Slack de test. |
| Sécurité | Secrets hors Git, RBAC par namespace, TLS applicatif, aucun filtre d’exception Trivy. | Contrôler les conteneurs, les droits effectifs, les renouvellements et le TLS de supervision. |

## Résultats locaux

Les [extraits d’exécution](preuves/) distinguent les sorties mesurées et les limites. JaCoCo mesure 375 lignes couvertes sur 1 501, soit 24,98 %. V8 mesure 90 sur 1 944, soit 4,62 % sur l’ensemble des sources React. La couverture globale est faible. Les prochains tests prioritaires concernent les écrans de commande, les erreurs d’API et les droits d’administration. Aucun seuil de couverture n’a été abaissé pour annoncer un succès SonarQube.

L’API a été exécutée avec PostgreSQL 17 et Redis 7 en local. Les images prévues utilisent PostgreSQL 15. Pour chaque profil, huit contrôles ont vérifié la santé, le catalogue, l’accès anonyme refusé, l’inscription, la connexion, le profil authentifié, le refus administrateur et les métriques. Le test HTTPS supplémentaire relie Nginx à Spring puis à PostgreSQL et Redis sous TLS, avec des certificats de test. Le catalogue renvoie cinq produits. Ce test ne fait pas intervenir Traefik.

Sur 66 objets rendus, Kubeconform a vérifié 40 objets Kubernetes standards. Les 26 ressources spécifiques ont été contrôlées séparément contre les schémas fournis par les opérateurs. Les quatre charts Helm ont été rendus. Terraform init sans backend et fmt ont abouti. La création du socket Unix local du fournisseur AzureRM a été refusée lors de validate. La syntaxe Ansible a été vérifiée. Ces vérifications ne mesurent ni la capacité réelle de la VM ni le comportement d’un cluster sous charge.

## Observabilité et acceptation

Les objectifs sont 99,5 % de disponibilité, une latence inférieure à 300 ms et une détection en moins de cinq minutes. La latence est évaluée au p95. Le panneau de disponibilité utilise la présence d’au moins un réplica API prêt, qui reste un indicateur indirect. Une sonde HTTP externe est nécessaire pour mesurer la disponibilité de bout en bout. Les séries simulées vérifient la temporisation, le déclenchement et le retour à la normale. Le test de routage utilise un récepteur local avec une attente réduite à une seconde. Il ne mesure pas le délai Slack réel.

## Résultats historiques et limites

Le [compte rendu d’origine](observations-initiales.md) mentionne un déploiement Azure antérieur et un redémarrage suivi d’une annulation en 3,314 secondes dans dev. Cette durée ne démontre pas un changement de version de cette branche. La procédure de soutenance prévoit une nouvelle mesure. Aucun compte Azure, jeton du dépôt, webhook ou secret réel ne figure dans la livraison.

La VM unique limite la disponibilité. Les volumes K3s survivent à la recréation des pods mais disparaissent avec la VM. La reconstruction est réservée au laboratoire jetable. Le profil prod se limite aux conditions du projet pédagogique. Les opérations de publication, de protection des branches et de déploiement restent à réaliser sur les comptes autorisés.

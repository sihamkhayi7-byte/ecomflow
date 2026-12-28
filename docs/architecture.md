# Architecture de livraison

```mermaid
flowchart TD
  A["GitHub • push ou PR"] --> B["Actions • tests, couverture et scans"]
  B --> C["Fusion contrôlée vers main"]
  C --> D["Jenkins • SonarQube, Gitleaks et Trivy"]
  D --> E["GHCR • deux images par commit"]
  E --> F["Dev puis recette • contrôle HTTPS"]
  F --> G{"Accord manuel"}
  G -->|Oui| H["Production • mêmes digests"]
  G -->|Non| I["Version courante conservée"]
  J["Terraform • Azure"] --> K["Ansible • K3s, stockage et accès"]
  K --> F
  K --> H
```

GitHub Actions valide les branches sans accès au cluster. Jenkins ne suit que main. Le registre sépare la construction des images de leur déploiement. La production reçoit le même contenu que la recette.

## Chemin d’une requête et supervision

```mermaid
flowchart TD
  A["Navigateur"] -->|HTTPS| B["Traefik"]
  B -->|HTTPS| C["Nginx • React"]
  C -->|HTTPS • /api| D["Spring Boot"]
  D -->|TLS| E["PostgreSQL • PVC"]
  D -->|TLS| F["Redis • cache"]
  D -->|Actuator HTTPS| G["Prometheus"]
  G --> H["Alertmanager"]
  H -->|Webhook| I["Slack"]
  J["Pods • journaux"] --> K["Alloy"]
  K --> L["Loki"]
  L --> M["Grafana"]
  G --> M
```

La VM Azure porte un seul nœud K3s. Les namespaces dev, recette et prod disposent chacun de leurs services, certificats, secrets et volumes. Seuls les flux entrants explicitement autorisés traversent les politiques réseau. Le contrôle de sortie n’est pas généralisé. Un seul nœud reste un point de panne commun, même si le HPA augmente les réplicas. Le port public 443 sert la boutique. SSH et l’API du cluster sont réservés à l’adresse d’administration. Le contrôle TLS couvre la chaîne applicative. Les flux internes de supervision, notamment Alloy vers Loki, utilisent encore HTTP sur le réseau du cluster.

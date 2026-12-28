# Jenkins · Livraison commune

Le Jenkinsfile racine pilote les deux composants pour une même révision. Suivre le [guide de configuration](docs/installation.md). Le job ecomflow-release ne construit que main. Les tests des branches et des pull requests sont dans GitHub Actions. La promotion prod est manuelle. Les deux rapports de couverture et les références par digest sont archivés.

# Interface EcomFlow

Depuis ce dossier, exécuter npm ci puis npm run dev avec Node 24. Vite redirige /api vers localhost sur le port 8080. Pour tester exactement cette origine depuis un navigateur, configurer APP_ORIGIN=http://localhost:5173 côté API. Le guide à la racine décrit la pile Compose complète sur 8082. npm test exécute Vitest avec couverture V8. npm run lint analyse les sources et npm run build compile le client.

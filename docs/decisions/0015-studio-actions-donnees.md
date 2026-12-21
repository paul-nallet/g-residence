# 0015 — Actions de données depuis le Studio

Statut : proposé, 21 décembre 2026.

## Choix

- Les outils `donnees_*` du Studio sont construits à partir des endpoints d’écriture du contrat `src/api/Api.ts` : les schémas de `params`, `query` et `payload` sont repris tels quels et validés avant d’enregistrer une proposition `action`.
- Le catalogue couvre les rubriques métier (bâtiments, lots et mouvements, séjours, préavis, états des lieux, relevés, visites, stocks, prestations, ménage, technique, boîte à idées). Les groupes système, authentification, équipe, synchronisation, compétences et Studio sont exclus.
- Une proposition générique affiche sa synthèse et la requête exacte avant le clic **Appliquer**. Le front l’exécute par le client API typé (`ApiClient`), jamais par du SQL direct : les middlewares, les contrôles de rôle, les schémas et les traces métier restent inchangés.
- Le panneau **Données** du Studio propose le même catalogue sans modèle pour permettre une manipulation directe par le gestionnaire. Il est masqué aux comptes ménage et ne fonctionne pas sans les droits du serveur.
- Le catalogue est exposé dans `GET /api/studio` afin que les actions visibles par le modèle soient celles que l’interface peut exécuter. Aucun traitement de fond, aucun script généré, aucun accès supplémentaire aux tables.

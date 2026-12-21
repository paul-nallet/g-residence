# 0015 — Actions de données depuis le Studio

Statut : proposé, 21 décembre 2026.

## Choix

- Les outils `donnees_*` du Studio sont construits à partir d’une liste explicite d’endpoints d’écriture du contrat `src/api/Api.ts` : création, modification, préparation et enregistrement. Les décisions, suppressions, archivages, retraits et oublis ne sont pas exposés au modèle. Les schémas de `params`, `query` et `payload` sont repris tels quels et validés avant d’enregistrer une proposition `action`.
- Le panneau **Données** expose aussi les endpoints de lecture du même catalogue, pour les consulter directement sans modèle. Les lectures génériques ne sont pas proposées au modèle dans les outils `donnees_*`, afin de ne pas transmettre de données privées supplémentaires au fournisseur.
- Le catalogue couvre les rubriques métier (bâtiments, lots et mouvements, séjours, préavis, états des lieux, relevés, visites, stocks, prestations, ménage, technique, calendrier, rapports, boîte à idées). Les groupes système, authentification, équipe, synchronisation, compétences et Studio sont exclus.
- Une proposition générique affiche sa synthèse et la requête exacte **toujours visible** avant le clic **Appliquer**. Le front l’exécute par le client API typé (`ApiClient`), jamais par du SQL direct : les middlewares, les contrôles de rôle, les schémas et les traces métier restent inchangés.
- Le panneau **Données** du Studio propose le même catalogue sans modèle pour permettre une manipulation directe par le gestionnaire. Il est masqué aux comptes ménage et ne fonctionne pas sans les droits du serveur.
- Le catalogue est exposé dans `GET /api/studio` afin que les actions visibles par le modèle soient celles que l’interface peut exécuter. Aucun traitement de fond, aucun script généré, aucun accès supplémentaire aux tables.

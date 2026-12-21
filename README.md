# GResidence

Gestionnaire d’une résidence étudiante : comptes, lots, séjours, préavis, états des lieux, calendrier, bilan hebdomadaire, relevés des compteurs des communs, stocks, ménage, chiffre d’affaires des prestations et suivi technique. effect/ui, Panda CSS, Effect et Workers avec D1 local.

## Démarrer

Node >= 24.11.1 et pnpm.

```bash
rtk pnpm install
rtk pnpm dev
```

Ouvrir http://127.0.0.1:8790 et créer la résidence et son premier administrateur. Le démarrage applique les migrations locales puis compile le front. Les données sont conservées dans `.wrangler/state`. Aucun compte Cloudflare nécessaire.

Pour le rechargement du front, garder le backend actif et lancer `rtk pnpm frontend`, puis ouvrir http://127.0.0.1:5174.

## Parcours V1

- Connexion et déconnexion, invitations par lien copiable, rôles administrateur, gestionnaire et ménage.
- Lots avec recherche, filtres et pagination côté API ; détail et historique.
- Séjours successifs sans chevauchement, confirmations explicites d’entrée et de sortie.
- Préavis avec dates manuelles, correction et retrait tracés.
- États des lieux prévus, réalisés ou annulés, déplaçables, indépendants des confirmations des mouvements.
- Calendrier semaine/mois et liste quotidienne compacte, fuseau Europe/Paris.
- Compteurs d’eau, d’électricité et de gaz des communs : suivi mensuel, index datés, historique paginé et corrections tracées.
- Ménage : fiches modèles (tâches à faire, points à vérifier, fiche par défaut ou par lot), planning jour/semaine par agent, checklist cochée par l’agent, anomalies et réalisation.
- Stocks : articles, catégories et vues, entrées, sorties et inventaires tracés, alertes de stock faible.
- Prestations : sources configurables, chiffre d’affaires mensuel, récapitulatif annuel et copie Excel.
- Technique : lieux, fournisseurs, signalements, travaux avec journal et interventions au calendrier.
- Boîte à idées, barre d’actions ⌘K et synchronisation automatique des pages ouvertes.
- Bilan lundi-dimanche des événements réalisés et préavis reçus actifs, aperçu et copie tabulée pour Excel. Sélection manuelle si le presse-papiers est indisponible.

Le ménage consulte les lots et les mouvements sans noms, commentaires ni rapports, et ne voit que ses propres tâches de ménage. Les permissions sont contrôlées côté serveur. Les lots ayant un historique sont archivés ; les corrections et annulations sont tracées.

## Stockage et installation

`rtk pnpm db:local` applique uniquement les migrations locales. La base principale est vierge pour la première installation. La validation manuelle utilise une base séparée `.wrangler/v1-validation`, sans remplir la base principale. Pour reprendre uniquement cette validation après compilation :

```bash
rtk proxy npx wrangler dev --port 8791 --persist-to .wrangler/v1-validation
```

`wrangler.jsonc` pointe vers la base D1 `gresidence-production` ; en local, Wrangler travaille sur sa copie dans `.wrangler/state`. Sur un hôte public, la première installation est limitée à `ADMIN_EMAIL`. Mise en production par GitHub Actions et Alchemy (`alchemy.run.ts`) : chaque push sur `main` déploie la production, chaque PR un aperçu sur base neuve, chargé avec le jeu de démonstration (`admin@gresidence.test`, `gestion@gresidence.test`, mot de passe `Demo-GResidence-2026`). `rtk pnpm run plan` montre ce que la production recevrait. Procédure dans `docs/decisions/0012-alchemy.md`, vérifications dans `docs/decisions/0009-deploiement.md`. Sessions par cookie HttpOnly, mots de passe hachés, limitation des tentatives et protection des mutations intersites.

## AI Studio

Pour [vérifier les signalements d’un lot](AI_NATIVE.md), ouvrir sa fiche dans **Lots et mouvements**. Les gestionnaires et administrateurs y retrouvent les signalements ouverts et les chantiers associés, même sans fournisseur IA.

Panneau latéral (icône ✦ de la barre supérieure) pour questionner l’état de la résidence et préparer des actions sur les données. Le modèle lit et propose via des outils bornés au rôle de l’utilisateur ; toute écriture est une proposition appliquée seulement après confirmation. Le panneau **Données** permet aussi au gestionnaire d’exécuter directement les actions et les lectures du contrat API sans modèle.

Dans **Stocks**, consulter les ruptures et les stocks faibles. Sur une fiche, choisir la courbe de stock ou les mouvements mensuels. Dans **AI Studio → Stocks**, la [compétence Stocks](skills/stocks/SKILL.md) reprend la sélection active. Demander « Montre les mouvements de cet article » ou « Prépare une sortie de 2 ». Les actions du gestionnaire peuvent proposer une nouvelle version de la compétence, à valider dans le panneau avant publication. Chaque jour à 6 h, les mouvements de stock refusés la veille apparaissent dans une notification interne, sans e-mail. Consulter les [graphiques Unovis et les mouvements à confirmer](AI_NATIVE.md#suivre-les-stocks) dans le panneau. Le parcours direct reste disponible sans fournisseur.

Dans **Lots et mouvements**, ajouter directement un lot ou reprendre un brouillon préparé dans le formulaire ou le Studio. La création du lot libre requiert une confirmation du gestionnaire.

Depuis un chantier, préparer une intervention puis la confirmer sur la fiche. Les propositions restent accessibles après fermeture. La durée et le fournisseur habituels sont déduits des trois dernières interventions du gestionnaire. Voir [le parcours supervisé](AI_NATIVE.md) et [l’identité de l’assistant](SOUL.md), intégrée au Worker par `rtk pnpm build`.

Le modèle est désactivé par défaut. Pour l’activer en local, créer `.dev.vars` :

```
AI_PROVIDER=anthropic
AI_API_KEY=...
AI_MODEL=claude-sonnet-5-5
```

`AI_MODEL` est facultatif. Le fournisseur est un port (`src/services/AiProvider.ts`) : un autre fournisseur s’ajoute par un adaptateur, sans toucher au studio. Pour activer le modèle en production et sur les aperçus de PR, créer le secret GitHub `AI_API_KEY` ; sans ce secret, le fournisseur reste désactivé. Le Studio limite chaque utilisateur à 30 demandes par jour.

## Vérifier

```bash
rtk pnpm check
```

Build, types, lint, format, tests et bundle Worker sans déploiement. Les tests utilisent SQLite en mémoire avec toutes les migrations. `rtk pnpm types` régénère les bindings Wrangler.

## Suite

Périmètre livré et questions ouvertes : voir `PRODUCT.md`. Restent hors périmètre : import Excel, portail résident, documents signés, photos, emails automatiques et récupération de mot de passe en libre-service. L’équipement par lot conserve sa page de cadrage.

## Références

`PRODUCT.md`, `DESIGN.md`, `docs/decisions/0001-socle.md`, `docs/decisions/0002-v1.md`, `AGENTS.md` et `CLAUDE.md`.

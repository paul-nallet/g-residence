# 0012 — Déploiement par Alchemy depuis GitHub Actions

Statut : proposé, 10 décembre 2026. Modifie la décision 0009 : outil, connexion, procédure, et déploiement par la CI désormais autorisé.

## Choix

- Alchemy v2 (`alchemy`, `@alchemy.run/cloudflare`, `@alchemy.run/github`, versions bêta épinglées) décrit l’infrastructure dans `alchemy.run.ts` : Worker (entrée `src/index.ts` inchangée, assets `public/` en SPA, `/api` d’abord au Worker, traces à 5 %), base D1 et ses migrations, variables `ADMIN_EMAIL`, `AI_PROVIDER`, `AI_MODEL`.
- Plus aucun déploiement manuel. `.github/workflows/deploy.yml` déploie :
  - **production** à chaque push sur `main` : Worker `gresidence`, base `gresidence-production` (noms fixes, base reprise par `AdoptPolicy`) ;
  - **un aperçu par PR** (stage `pr-<numéro>`) : Worker et base D1 neuve aux noms générés, adresse publiée en commentaire de la PR, détruits à la fermeture de la PR. Les PR venant d’un fork ne sont ni déployées ni détruites (pas d’accès aux secrets).
- Chaque déploiement passe d’abord par `pnpm check`.
- La pile refuse tout stage autre que `production` et `pr-<numéro>`, et tout compte Cloudflare autre que celui de GResidence (`stacks/config.ts`).
- Wrangler reste l’outil local : `dev`, migrations locales, `types`, bundle à blanc de `check`. `wrangler.jsonc` doit rester aligné sur `alchemy.run.ts`. `wrangler deploy` et les migrations `--remote` ne servent plus.
- pnpm remplace npm. Node 24.11.1 minimum, exigé par Alchemy.

## Identifiants

- La CI lit `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` dans les secrets du dépôt. Le jeton est limité au compte GResidence (Workers Scripts, D1, Secrets Store, Account Settings en écriture, Workers Tail en lecture). Il est créé et poussé dans GitHub par `stacks/github.ts`, sans jamais passer par un terminal.
- `stacks/github.ts` se déploie à la main, une fois, et de nouveau seulement pour changer ou renouveler le jeton : `rtk pnpm ci:secrets`. Ce déploiement utilise un profil Alchemy `admin` (jeton Cloudflare avec « API Tokens Write » ou clé globale, et accès GitHub par `gh`). L’OAuth Cloudflare ne permet pas de créer de jeton. Ce profil équivaut à un accès total au compte et ne sert qu’à cela.
- Sur le poste, le profil `default` (OAuth) suffit à `rtk pnpm run plan`, aperçu sans modification.

## Stockage d’état

`Cloudflare.state()` garde l’état des piles dans un Worker `alchemy-state-store` adossé à un Durable Object SQLite, créé sur le compte au premier `plan` le 10 décembre 2026. La CI et le poste partagent cet état ; un état local ne serait pas visible de GitHub Actions. Coût : quelques requêtes et quelques Ko par déploiement, dans les quotas inclus du plan Workers Paid (décision 0006). Aucun traitement en arrière-plan.

## Migrations

Alchemy applique les migrations en attente pendant le déploiement, avant le nouveau code (le Worker dépend de la base). Si une migration échoue, le déploiement s’arrête et l’ancien code reste en place ; elles doivent donc rester compatibles avec la version précédente. Au premier contact avec `gresidence-production`, l’historique `d1_migrations` de Wrangler est copié dans `__alchemy_migrations`, à sens unique. Les aperçus rejouent toutes les migrations sur une base neuve.

Un fichier déjà appliqué en production ne se modifie ni ne se supprime (`RewrittenMigrationHistoryError`). Un nouveau fichier doit se ranger après tous ceux déjà appliqués (`NonLinearMigrationHistoryError`) : renuméroter une migration de PR dépassée par une autre avant le merge.

## Premier déploiement

1. `rtk pnpm alchemy profile create admin`, puis `rtk pnpm alchemy profile edit --profile admin --add Cloudflare` (jeton ou clé globale) et `--add GitHub` (`gh-cli`).
2. `rtk pnpm ci:secrets` : vérifier dans GitHub, Settings › Secrets and variables › Actions, la présence de `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.
3. Ouvrir la PR : son aperçu valide la chaîne complète sur une base neuve.
4. Merger : la CI crée le Worker `gresidence`, reprend la base et applique les migrations. Créer aussitôt le compte administrateur avec `ADMIN_EMAIL` (décision 0009, « Première installation »).

## Points d’attention

- Les aperçus sont publics en `*.workers.dev` et `ADMIN_EMAIL` figure dans le dépôt public : n’importe qui peut y créer l’administrateur d’un aperçu. Ils ne contiennent aucune donnée réelle ; ne jamais y en saisir.
- Toute personne ayant les droits d’écriture sur le dépôt peut déployer en production en modifiant le workflow ou la pile.
- Alchemy ajoute le drapeau de compatibilité `new_module_registry`. À surveiller à la première vérification ; `legacy_module_registry` le retire.
- Un secret futur (`AI_API_KEY`) se déclare dans `alchemy.run.ts` par `effect/Config` et un secret GitHub, et non par `wrangler secret put` : un secret absent de la pile risque d’être retiré au déploiement suivant.
- Retour arrière du code : revert sur `main`, qui redéploie. Données : Time Travel D1, inchangé.

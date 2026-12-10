# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# GResidence

@AGENTS.md

Gestion opérationnelle d'une résidence étudiante. Le produit est distinct du précédent projet de traitement d'emails. Lire `README.md` pour démarrer, `PRODUCT.md` pour les besoins et questions ouvertes, `DESIGN.md` pour les règles d'interface, `docs/decisions/0001-socle.md` pour les choix techniques.

La V1 livre comptes, lots, séjours, préavis, états des lieux, calendrier, bilan hebdomadaire, relevés des compteurs des communs, stocks, ménage (fiches, planning, checklists), chiffre d’affaires des prestations et suivi technique (lieux, fournisseurs, signalements, travaux, interventions) sur D1 local. Lire `docs/decisions/0002-v1.md`. Seul l’équipement par lot reste une page de cadrage ; boîte à idées, barre d’actions ⌘K, synchronisation, application installable (PWA) et AI Studio complètent la V1. Déploiement uniquement par GitHub Actions avec Alchemy (`.github/workflows/deploy.yml`, `alchemy.run.ts`, `docs/decisions/0012-alchemy.md`) : production au push sur `main`, aperçu par PR. Jamais de déploiement depuis une session d’agent : ni `alchemy deploy` ni `alchemy destroy`, ni `wrangler deploy` sans `--dry-run`, ni migration `--remote`. `pnpm ci:secrets` reste une action de Paul.

## Commandes

- `rtk pnpm dev` : migrations D1 locales, build du front, puis `wrangler dev` sur http://127.0.0.1:8790. Données dans `.wrangler/state`.
- `rtk pnpm frontend` : Vite avec rechargement sur http://127.0.0.1:5174, proxy `/api` vers 8790 (garder `dev` actif).
- `rtk pnpm check` : build, typecheck, oxlint, oxfmt `--check`, tests, `wrangler deploy --dry-run`.
- `rtk pnpm lint:fix` : correctifs oxlint puis oxfmt.
- `rtk pnpm test` ; un seul fichier : `rtk node --test test/api.test.ts` ; un seul test : ajouter `--test-name-pattern "<nom>"`.
- `rtk pnpm format` pour corriger le format ; `rtk pnpm types` régénère `worker-configuration.d.ts` après un changement de `wrangler.jsonc`.
- `rtk pnpm run plan` : aperçu du déploiement de production, sans modification (profil Alchemy `default`).
- Validation manuelle sur base séparée, sans toucher la base principale : `rtk proxy npx wrangler dev --port 8791 --persist-to .wrangler/v1-validation`. Dans le navigateur intégré, réutiliser l'unique entrée `validation` de `.claude/launch.json` ; ne jamais y ajouter d'entrée ni créer d'autre dossier `.wrangler/*-validation`.

## Architecture

- `src/index.ts` : Worker. `/api/*` va au handler Effect, le reste aux assets statiques (`public/`, généré par Vite depuis `frontend/`, SPA).
- `src/api/Api.ts` : contrat HttpApi unique (groupes, schémas, erreurs HTTP typées, `CurrentUser`, middlewares `SameOrigin` et `Authorization`, ce dernier lié au cookie de session `Session` déclaré par `HttpApiSecurity.apiKey`). Consommé par le serveur et par le client typé du front (`frontend/lib/api.ts`).
- `src/domain/` : un fichier par domaine (`accounts.ts`, `lots.ts`, `stays.ts`, `agenda.ts`, `meters.ts`, `stock.ts`, `cleaning.ts`, `revenue.ts`, `technical.ts`) avec ses schémas d'échange (entrées validées par Schema, messages français), ses erreurs métier `Schema.TaggedError` sans statut HTTP et ses règles propres. `shared.ts` porte les briques de schéma communes (`RequiredText`, `OptionalText`, `CivilDate`, `PageNumber`, `Email`, `Ok`…), `rules.ts` les règles pures transverses, `clock.ts` l'heure via `Clock`, `CurrentUser.ts` le rôle courant. `InvalidInput` (`errors.ts`) porte les contrôles croisés impossibles à exprimer dans un schéma.
- `src/services/` : `Database` est le port minimal (`all`, `first`, `batch` sur des `Statement` construits par `sql(...)`), avec l'adaptateur D1 ; `Sql` l'expose en Effect avec une `SqlError` typée. Chaque service (`Accounts`, `Lots`, `Stays`, `Agenda`, `Meters`, `Stock`, `Cleaning`, `Revenue`, `Technical`) est un `Context.Service` avec `static layer`, des méthodes `Effect.fn`, lit `CurrentUser` dans le contexte et reste borné au `residence_id`. Les violations de contraintes et triggers sont traduites en erreurs métier dans le service, via `onViolation('<trigger ou contrainte>', ...)`.
- Le port `Database` reste préféré à `effect/sql` (voir `docs/decisions/0007-acces-sql.md`). `AiProvider` est le port IA abstrait (`AiProviderPort`, adaptateur `anthropicProvider.ts`, `unavailableAi` par défaut) ; `Studio` mène la boucle d’outils de l’AI Studio sur les services existants et ne produit que des propositions, appliquées par le front après confirmation. Lire `docs/decisions/0003-ai-studio.md`.
- `src/server/` : un fichier `*Http.ts` par domaine, handlers d'une ligne. `errors.ts` fournit `httpErrors<DomainError>({...})`, une table exhaustive (vérifiée par le typage) des erreurs métier vers les erreurs HTTP ; seules les violations SQL génériques (UNIQUE, CHECK, FOREIGN KEY) y restent. `AccountsHttp.ts` porte les sessions (lecture par `securityDecode`, pose et effacement par `securitySetCookie` : HttpOnly, SameSite=Lax, Secure en https), le contrôle d'origine et les middlewares. `Http.ts` compose les Layers ; `createApiHandler(port)` permet d'injecter n'importe quel `DatabasePort`.
- `src/server/ReadCache.ts` enveloppe l'API : lectures GET authentifiées mises en cache par utilisateur et par version de résidence (`residence_sync`, incrémentée par triggers sur toute table à `residence_id`) ; `frontend/lib/sync.ts` sonde `/api/sync` toutes les 10 s et relance les `useQuery` affichés quand la version change. Toute nouvelle table de résidence doit avoir ses triggers `sync_*` (voir `docs/decisions/0005-synchronisation-cache.md`).
- `alchemy.run.ts` : pile Alchemy (Worker, D1, assets, variables) ; stage `production` aux noms fixes `g-residence` (domaine `residence.mamora.fr`) et `gresidence-production`, repris par `AdoptPolicy`, stages `pr-<numéro>` aux noms générés avec commentaire de PR ; tout autre stage ou compte refusé. `stacks/github.ts` crée le jeton Cloudflare de la CI et les secrets GitHub ; `stacks/config.ts` porte compte, dépôt et zone. `wrangler.jsonc` sert au local et doit rester aligné.
- `migrations/` : SQL numéroté, appliqué par Wrangler en local, par Alchemy en production, et rejoué intégralement par les tests. Les invariants (chevauchement de séjours, archivage, occupant unique, dernier admin) vivent dans des triggers et index ; les mutations et leurs traces d'historique partent en un seul `batch` atomique.
- `test/` : `node --test` sur TypeScript natif. `test/helpers/database.ts` crée un SQLite en mémoire (`node:sqlite`) avec toutes les migrations (paramètre `through` pour tester une migration intermédiaire) ; `api.test.ts` exerce le contrat HTTP via `createApiHandler`.
- `frontend/` : `main.tsx` (thème Astryx, i18n fr-FR), `app/` (cadre, navigation `sections.ts`, pages chargées à la demande dans `pages.tsx`), `command/` (barre d’actions ⌘K à plugins, voir `docs/decisions/0004-barre-actions.md`), `features/` (une page par domaine), `lib/` (client API, données, presse-papiers).

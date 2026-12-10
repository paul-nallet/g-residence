# Instructions du projet

Utiliser les conventions Commitizen : `fix|feat|chore|doc|refactor(subject): description`, puis le lien de carte lorsqu'il est fourni. Ne pas inventer de lien. Suivre `/Users/paul/.codex/RTK.md` : préfixer les commandes shell par `rtk`.

## Références

Lire `PRODUCT.md`, `DESIGN.md` et `docs/decisions/0001-socle.md` avant de modifier le produit. L'initialisation ne vaut pas validation du périmètre V1. Code, interface et documentation métier en français ; identifiants techniques en anglais.

## Architecture

Front en migration de React 19 + Astryx Neutral vers `effect/ui` + Panda CSS, servi par Vite ; Effect 4 (HttpApi, Schema, services et Layers), TypeScript strict et Cloudflare Workers pour le serveur. Contrat partagé dans `src/api/Api.ts`, domaine pur dans `src/domain/`, handlers dans `src/server/`, ports et adaptateurs futurs dans `src/services/`. Le front consomme le client HttpApi typé. Filtrage, tri et pagination des données persistées côté API.

D1 sera le stockage relationnel de la V1 ; R2 seulement quand les fichiers seront nécessaires. Aucune donnée privée ni aucun endpoint métier public avant l'authentification et le contrôle des permissions. La résidence porte le périmètre des données. Toute future requête métier doit être bornée à la résidence autorisée.

## Coûts

Aucun traitement en arrière-plan (Cron, Durable Object, Queue, Workflow, WebSocket) sans décision écrite et chiffrée. Un seul sondeur côté front, `frontend/lib/sync.ts` : jamais de rechargement périodique dans une page. Lire `docs/decisions/0006-couts-cloudflare.md`.

## Interface effect/ui et Panda CSS

Le front migre de React 19 + Astryx vers `effect/ui` (composants headless du kit `effect/ui/kit`) et Panda CSS pour le style. Tout nouveau code d'interface s'écrit en `effect/ui` ; une page React existante ne reçoit que des correctifs jusqu'à sa migration, page par page. Ordre, pont entre React et effect/ui et critères de fin : `docs/decisions/0013-migration-effect-ui.md`. Lire `node_modules/effect/ai-docs/src/90_ui/01_basics/LLMS.md`, puis le guide du sujet traité (`03_headless`, `04_data`, `06_forms`, `08_routing`, `10_testing`, `11_kit`) et la JSDoc du module du kit utilisé (parties, attributs `data-*`, touches).

Les composants sont les machines à états : Model, messages et événements en Schema, `update` pur, effets en Commands et Subscriptions. Les comportements et l'ARIA viennent du kit ; chaque partie est dessinée une seule fois dans les fonctions de vue de l'application (`frontend/components/`), jamais restylée page par page. Les vues n'émettent que des classes Panda et des attributs `data-*` ; tout l'aspect vit dans Panda : tokens et thème (charte de `DESIGN.md`, clair et sombre) dans `panda.config.ts`, recettes et recettes à emplacements pour les parties du kit, états par conditions sur les attributs `data-*`. Une vue ne pose en propriété personnalisée que des nombres calculés. Aucune couleur ni dimension codée en dur hors des tokens.

Les règles de composition restent : données denses en tableau ou liste, carte pour un widget autonome, états lisibles sans la seule couleur, actions utilisables au clavier et sur mobile, libellés accessibles, erreurs et confirmations explicites.

## Vérification

`pnpm check` : build, types, lint, format, tests, bundle Worker sans déploiement. `public/` est généré. Imports relatifs avec extension `.ts` ou `.tsx`. Lint, format et tsconfig partent des presets `@julr/tooling-configs` (`oxlint.config.ts` avec `antiSlop` et `perfectionist`, `oxfmt.config.ts`, `tsconfig.json`), complétés par les règles de systemcontrol : `oxlint-plugin-effect` (aucun import `node:` ni global remplacé par Effect hors adaptateurs de plateforme) et `gresidence/schema-data` (`tools/oxlint-plugin-gresidence.mjs`), catégories correctness et suspicious en erreur. La dette antérieure est listée dans une surcharge en avertissement de `oxlint.config.ts` ; on n'y ajoute jamais de fichier, on en retire chaque fichier corrigé ou migré : 120 colonnes, sans point-virgule, guillemets simples, parenthèses de flèche omises, corps de flèche multiligne entre accolades avec `return`, imports triés. `pnpm lint:fix` applique les correctifs automatiques. `no-em-dash` est désactivée (tiret cadratin utilisé comme valeur vide). Pas de commentaires redondants dans le code. Consulter `node_modules/effect/AGENTS.md` et `node_modules/effect/ai-docs/` pour les APIs Effect.

## Standards TypeScript

`pnpm check` avant chaque commit ; `pnpm lint:fix` et `pnpm format` appliquent les correctifs. Cible de la migration : `typecheck` passe par le service de langage Effect (`effect-tsgo tsc`) avec ses diagnostics en erreur, les éditeurs l'obtenant par `effect-tsgo tsc --lsp --stdio` ; `effect/ui` impose `exactOptionalPropertyTypes: true` dans `tsconfig.json`.

- Node 24 exécute directement les sources `.ts` (scripts, tests) ; Vite et Wrangler regroupent le front et le Worker, sans autre étape de compilation. `noEmit`, syntaxe effaçable seulement, extensions `.ts` explicites, aucun fichier baril.
- Les entrées-sorties de plateforme passent par des services Effect : JSON par Schema (`src/domain/json.ts`), `Config` pour l'environnement, le service `Dates` (sur `Clock`) pour l'heure et `DateTime` pour le calcul de dates, le service `Ids` pour les identifiants et jetons, `Digest` et `Kdf` d'`effect/crypto` pour le hachage, `HttpClient` pour le réseau, `Console` pour les traces ; jamais `JSON`, `process.env`, minuteries, `fetch` ou `console` directement. Seuls les adaptateurs touchent la plateforme : `src/index.ts` (Worker), `src/server/ReadCache.ts`, l'entrée du front, `scripts/` et `test/helpers/`. `oxlint-plugin-effect` interdit ces imports `node:` et globaux.
- Une donnée se déclare une seule fois, en Schema, et son type en dérive (`type X = typeof X.Type`) ; la forme d'un service s'infère de son implémentation (`Effect.Success<typeof make>`). La règle `gresidence/schema-data` signale les formes de données écrites à la main ; une forme qu'aucun Schema ne peut exprimer le justifie dans son commentaire de désactivation.
- Toute action d'un utilisateur est un endpoint du contrat `src/api/Api.ts` avec ses Schemas ; formulaires, actions de la barre ⌘K et outils de l'AI Studio en dérivent plutôt que de redéclarer les champs.
- Code organisé par fonctionnalité. Pour le nouveau code, chaque test est à côté de son code en `*.test.ts`, les faux partagés dans un dossier `testing/` ; la suite de `test/` reste en place jusqu'à son déplacement.
- Composants testés par `Story` (pour `update`), `Scene` (pour la vue) et quelques `Play` (`effect/ui/testing`) ; services testés sur de faux transports (`createApiHandler` sur SQLite en mémoire, `Ids.sequence()` et `Dates.fixed(instant)` pour des identifiants et une heure déterministes). Cible : `@effect/vitest` remplace `node --test`.

# 0013 — Migration du front vers effect/ui et Panda CSS

Statut : accepté, 11 décembre 2026. Remplace le choix React 19 + Astryx de la décision 0001 pour le front : la migration est achevée (voir « Bilan »).

## Besoin

Le front (environ 14 400 lignes, 30 pages) repose sur React 19, Astryx (StyleX), recharts et lucide-react. Le serveur est déjà en Effect : contrat `HttpApi`, Schemas partagés, services. Le front doit suivre les mêmes règles (`AGENTS.md`, « Standards TypeScript ») : composants en machines à états Effect, données en Schema, effets en Commands, tests en `Story` et `Scene`. Le style passe à Panda CSS, sans dépendance à un design system tiers.

Contraintes à garder pendant toute la migration :

- l'application reste livrable à chaque PR (production au push sur `main`, aperçu par PR) ;
- les adresses `#rubrique/<id>?…` restent valides (favoris, liens copiés, retour du navigateur) ;
- un seul sondeur de synchronisation (`0005`, `0006`) ;
- le ménage hors ligne et la PWA restent opérationnels (`0010`, `0011`) ;
- les règles de `DESIGN.md` (parcours, mobile, accessibilité, charte) restent la référence fonctionnelle.

## Ce qu'apporte effect/ui (effect 4.2.1, déjà installé)

| Besoin actuel | Remplacement |
| --- | --- |
| `useQuery` / `useMutation` + `call()` (138 usages) | `UiHttpApi.QueryService` et `CommandService` dérivés de `Api` : types, erreurs typées, `invalidates` |
| `useHashParam`, routage maison dans `App.tsx` | `Route.union` + `BrowserRouter.layerHash`, état de recherche par `Router.patchSearch` |
| `React.lazy` dans `pages.tsx` | `Component.lazy` (une page par chunk) |
| Composants Astryx (Dialog, AlertDialog, MoreMenu, Selector, MultiSelector, Typeahead, Tabs, Switch, Checkbox, Popover, Tooltip, Collapsible, DateInput, NumberInput, ProgressBar, Toolbar…) | Kit headless `effect/ui/kit` : `Dialog`, `AlertDialog`, `Menu`, `Select`, `Combobox`, `Typeahead`, `Tabs`, `Switch`, `Checkbox`, `Popover`, `Tooltip`, `Collapsible`, `DatePicker`, `DateField`, `NumberField`, `Progress`, `Toolbar`, `Toast`, `Field`, `Form` |
| Stack, Grid, Layout, Card, Table, List, Token, Badge, Banner, EmptyState, Heading, Text | Éléments HTML sémantiques + patterns et recettes Panda, dans `frontend/components/` |
| recharts (`charts.tsx`, Meters, Revenue, Stock) | SVG dessiné par `h.svg` (barres et courbes simples, libellés accessibles) |
| lucide-react | Icônes SVG de `lucide` (paquet sans React) rendues par `h.svg` |
| `localStorage` direct (`cleaningOffline.ts`, session, thème) | `KeyValueStore.layerStorage` |
| ⌘K (`command/`) | Composant + `HtmlSubscription.keySequences`, moteur `engine.ts` repris tel quel (pur) |

Tous les modules effect/ui sont marqués `@stability experimental` : la version d'`effect` reste épinglée et chaque montée de version se fait dans une PR dédiée.

## Stratégie : étrangleur par îlots

Pas de réécriture d'un bloc. Les pages migrent une par une dans le cadre React existant, puis le cadre migre en dernier.

1. Le cadre React (`App.tsx`) reste maître du routage, de la session et du sondeur pendant la migration.
2. Une page migrée est un composant effect/ui monté par un pont `EffectPage` (React → `BrowserHost.mount` sur un élément, démonté au changement de page). Le pont lui passe en props la route courante et l'utilisateur.
3. Toutes les pages effect/ui partagent un seul runtime (client `Api`, cache de requêtes, `KeyValueStore`), créé une fois par le pont.
4. Le sondeur `frontend/lib/sync.ts` reste l'unique sondeur : à chaque changement de version, le pont invalide le cache des requêtes effect/ui en plus de relancer les `useQuery` React.
5. Quand plus aucune page n'est en React, le cadre passe en effect/ui, le sondeur devient une Subscription du composant racine, et React, Astryx, StyleX, recharts et lucide-react sont retirés.

Repli si le pont ne tient pas à l'étape 0 (cache non partagé, fuites au démontage, conflit de styles) : inverser le sens, avec un cadre effect/ui d'abord et les pages React encore montées par `Mount`.

## Étapes

### Étape 0 — Socle et preuve du pont (1 PR)

- `tsconfig.json` : `exactOptionalPropertyTypes: true` (exigé par effect/ui), corrections dans `src/` et `frontend/`.
- Panda CSS : `@pandacss/dev`, `panda.config.ts`, génération dans `styled-system/` (ignoré par git, oxfmt et oxlint ; régénéré par `pnpm build` et `pnpm check`), PostCSS dans Vite. `preflight: false` tant qu'Astryx et son reset sont chargés.
- Thème Panda depuis `DESIGN.md` : bleu nuit `#032230`, beige `#f9f8f0`, accent `#004666` en clair et `#ffcc00` en sombre, Lato et Oswald, rayons de 2 px, modes clair, sombre et système pilotés par le même attribut que le sélecteur actuel, adaptation `pointer: coarse`.
- `frontend/effect/` : runtime partagé, client `Api` en service, `QueryService` et `CommandService` générés pour les endpoints utilisés, pont `EffectPage`, branchement du sondeur sur l'invalidation.
- Tests du front : `Story` et `Scene` (`effect/ui/testing`, `effect/ui/html/testing`) sans DOM. Décider à cette étape entre `node --test` et `@effect/vitest` (cible de `AGENTS.md`) selon ce que les Scenes exigent.
- Preuve : la page Idées (158 lignes) migrée de bout en bout derrière le pont, validée dans le navigateur, mesure du poids des chunks avant et après.

### Étape 1 — Composants de l'application (1 à 2 PR)

`frontend/components/` : une fonction de vue ou un composant headless enveloppé par élément visuel, stylé une seule fois. Bouton, champ (texte, zone, nombre, date, date et heure), sélecteur simple et multiple, recherche, case, interrupteur, groupe segmenté, dialogue et confirmation, menu d'actions (ex-`MoreMenu`), onglets, infobulle, toasts, bandeau, état vide, jeton d'état, pastille, compteur, carte, tableau (tri, pagination, lignes dépliables, ligne cliquable), liste, barre de progression, en-tête de page (ex-`PageLayout`), graphiques SVG (barres, courbes). Chaque composant a sa Story ou sa Scene et une page de démonstration interne non routée en production.

### Étape 2 — Pages, des plus simples aux plus critiques (1 PR par ligne)

| Ordre | Pages | Lignes | Point d'attention |
| --- | --- | --- | --- |
| 1 | Équipe, Rapports | 360 | formulaires, copie Excel |
| 2 | Relevés (liste, fiche, année) | 605 | premier graphique SVG, saisie décimale française |
| 3 | Calendrier | 310 | vues semaine et mois, liste mobile |
| 4 | Lots, fiche du lot, occupations, éditeurs de séjour | 1 050 | lignes dépliables, onglets réservés aux gestionnaires |
| 5 | Prestations (liste, source, année) | 830 | montants HT/TTC, graphique |
| 6 | Stocks (liste, fiche, vues) | 1 040 | actions ⌘K du stock (`command/plugins/stock.ts`) |
| 7 | Visites techniques, éditeur de modèle | 1 070 | |
| 8 | Technique (travaux en Kanban et liste, signalements, fournisseurs, lieux) | 1 910 | Kanban : `SortableGroup` du kit |
| 9 | Vue d'ensemble | 590 | agrège presque tous les domaines, à faire quand ceux-ci sont migrés |
| 10 | Ménage (planning, fiches, tâche) + hors ligne | 2 990 + 370 | file locale, `KeyValueStore`, validation agent à 375 px sans réseau |
| 11 | AI Studio | 225 | discussion, Markdown (`effect/ui/html` Markdown), propositions confirmées |
| 12 | Connexion et invitations | 125 | session gardée pour le hors ligne |

Pour chaque page : mêmes adresses et paramètres, Schemas existants réutilisés, tests `Story`/`Scene`, validation dans le navigateur sur la base séparée (entrée `validation` de `.claude/launch.json`) au clavier, à 390 px et en mode sombre, retrait des fichiers React et de leurs entrées dans la liste de dette d'`oxlint.config.ts`.

### Étape 3 — Cadre et nettoyage (1 à 2 PR)

- Cadre en effect/ui : navigation latérale repliable, barre supérieure, fil d'Ariane, menu du compte, sélecteur de thème, barre ⌘K, installation PWA, mise en page mobile. Routes en `Route.union` sur `BrowserRouter.layerHash`.
- Sondeur : Subscription du composant racine (mêmes intervalles : 10 s actif, 60 s inactif, pause en arrière-plan) ; suppression de `sync.ts`, `data.ts`, `hashParams.ts`, du pont.
- Retrait de React, Astryx, StyleX, recharts, lucide-react, des plugins oxlint `react`, et de la liste de dette ; `preflight` Panda activé.
- Service worker : vérifier que la liste des fichiers mis en cache suit les nouveaux chunks.
- Mise à jour de `DESIGN.md` (section Construction), `CLAUDE.md`, `README.md` ; statut de cette décision passé à « accepté ».

## Règles pendant la migration

- Aucune nouvelle fonctionnalité en React : une évolution d'une page non migrée attend sa migration ou la déclenche.
- Une PR ne mélange pas migration et changement de comportement ; un écart voulu est listé dans la PR.
- Pas de style hors Panda dans le code migré, pas de composant Astryx dans un îlot effect/ui.
- Le code migré respecte entièrement oxlint (aucun ajout à la liste de dette).

## Risques

- **Maturité d'effect/ui** (expérimental) : version épinglée, montées isolées, contournements notés dans la PR.
- **Coexistence des styles** : reset Astryx et Panda chargés ensemble jusqu'à l'étape 3 ; préfixe ou couche CSS Panda si un conflit apparaît à l'étape 0.
- **Poids du bundle** : deux frameworks chargés pendant la transition ; suivre le poids des chunks à chaque PR, React reste chargé à la demande dès qu'aucune page affichée n'en dépend plus.
- **Hors ligne** : migré en dernier parmi les pages métier, avec une validation sans réseau aussi complète qu'en `0010`.
- **Accessibilité** : le kit fournit l'ARIA, mais les libellés, le focus visible et les erreurs proches de la saisie restent à vérifier page par page.

## Coûts

Aucun coût Cloudflare supplémentaire : même Worker, mêmes requêtes, toujours un seul sondeur. Le coût est le temps de développement, réparti en une vingtaine de PR livrables séparément.

## Bilan

Migration achevée le 11 décembre 2026 : plus aucune dépendance à React, Astryx, StyleX, recharts ni lucide-react ; la liste de dette d'`oxlint.config.ts` et les plugins `react` sont retirés, `preflight` Panda est activé.

Écarts avec le plan, voulus :

- **Routage** : pas de `Route.union` ni de `BrowserRouter.layerHash`. Les adresses `#rubrique/<id>?…` existantes, leurs paramètres réécrits par `replaceState` et les liens copiés sont repris tels quels par une Subscription du composant racine (`hashChanges` dans `frontend/effect/browser.ts`) ; `frontend/app/routes.ts` associe chaque route à sa page chargée par `Component.lazy`, avec une clé faite du chemin et de la recherche pour remonter la page quand l'adresse change.
- **Sondeur** : `frontend/effect/sync.ts` reste l'unique sondeur (mêmes intervalles) ; le composant racine s'y abonne par le flux `residenceChanges` et invalide le cache des requêtes.
- **Stockage local** : `cleaningOffline.ts`, la session gardée hors ligne et le thème utilisent encore `localStorage` ; ces fichiers sont déclarés comme adaptateurs de plateforme dans `oxlint.config.ts`. Le passage à `KeyValueStore` reste à faire dans une PR dédiée.
- **Besoins des pages** : `Component.lazy` infère des besoins `any` pour les pages ; `frontend/main.ts` les ramène à `Layer.Layer<never>` après avoir fourni le client `Api`, le cache de requêtes et l'hôte navigateur, qui couvrent tous les besoins des pages.
- **Tests** : `node --test` reste le lanceur ; les composants sont testés par `Story` sans DOM.
- **Barre d'actions** : le moteur à plugins (`engine.ts`) et ses plugins restent fondés sur des promesses ; le composant `CommandBar.ts` les appelle par des Commands.

## Revue du recours au kit

Revue du 11 décembre 2026 : chaque partie dessinée à la main qu'un module du kit couvre passe par ce module.

- Barre d'actions : `Combobox` en mode `inline` (liste, surbrillance, `aria-activedescendant`) ; les touches propres à la barre (Tab, Shift+Tab, Retour arrière, ⌘K) restent dans son `keydown`.
- Choix multiples avec recherche (lots, lieux, fournisseurs) : `Picker`/`MultiPicker` sur `Combobox` (`multiple`, puces) ; le filtrage maison et les champs `*Search` des Models disparaissent. Article d'une sortie de stock : `Picker` à recherche serveur (`remote`).
- `CheckboxList` sans recherche : `CheckboxGroup` dans `field.group` et `field.legend`.
- Onglets du lot : `Tabs`, portés par `Page` (option `tabs`) ; liens de vues du stock et barre latérale : `NavigationLinks` (`NavLinks`) ; `NavTabs` est retiré. Tableau/Liste des travaux : `Segmented`.
- Boutons à état : `Toggle` (`ToggleButton`) ; jours de répétition : `ToggleGroup` multiple (`MultiSegmented`) ; « Ménages à valider » : `Collapsible`. `ActionButton` n'a plus d'option `pressed`.
- Confirmations et dialogues `danger` : `AlertDialog`. Tiroir de navigation mobile : `Drawer` (glissement vers la gauche).
- Quantités et durées entières : `NumberField` (`IntegerField`, `fr-FR`). Les dates restent des champs natifs.
- `PeriodNav` et actions groupées du planning : `Toolbar`.

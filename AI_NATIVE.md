# AI Studio — Suivre un dossier dans GResidence

Le gestionnaire doit pouvoir vérifier ce qui a déjà été fait, ouvrir la source, corriger une proposition et reprendre le dossier. Il décide de chaque engagement. Le premier parcours concerne les signalements techniques dans une résidence étudiante.

## Parcours disponible

> Mme Martin signale une fuite au plafond de sa salle de bains. Peux-tu t’en occuper ?

1. Dans **Lots et mouvements**, rechercher Martin. Si plusieurs séjours correspondent, vérifier le prénom, le bâtiment et le numéro du lot avec la personne qui a signalé la fuite. Un séjour prévu peut aussi apparaître dans les résultats.
2. Ouvrir le lot. La **Vue d’ensemble** présente jusqu’à cinq signalements ouverts, par priorité puis par date de constat décroissante. Le lien sous la liste ouvre tous les signalements ouverts de ce lot.
3. Vérifier le lieu, la date et la description dans **Signalements**. Si la fuite est déjà suivie, ouvrir le chantier lié ou utiliser **Créer des travaux** sur la ligne existante. Deux titres proches ne prouvent pas qu’il s’agit du même incident.
4. Si nécessaire, élargir le filtre d’état aux dossiers clos. Une fuite peut aussi avoir été enregistrée dans les parties communes. Retirer le filtre de lot pour les consulter.
5. Pour un nouveau problème, utiliser **Signaler un problème** depuis la liste filtrée. Le formulaire propose le lot actif. Vérifier le lieu, la date et la priorité avant d’enregistrer.

Ce parcours fonctionne sans modèle, y compris sur téléphone. Sur ordinateur, avec un fournisseur configuré, le gestionnaire peut demander depuis la fiche « Y a-t-il déjà des travaux associés à cette fuite ? ». Lorsque le Studio consulte les signalements, il affiche les résultats du service métier sous la réponse. Les liens permettent de vérifier l’état actuel. Une lecture vide concerne uniquement les signalements ouverts directement rattachés au lot.

## Ajouter un lot

Le gestionnaire peut demander « Prépare le lot 205, bâtiment A, étage 2 » au Studio. Les outils `batiments_lot` et `proposer_lot` vérifient le bâtiment et enregistrent un brouillon privé. Sans IA, ouvrir **Lots et mouvements → Ajouter un lot** et choisir **Garder en brouillon** ou **Enregistrer** pour créer directement le lot.

Les brouillons se reprennent dans **Lots et mouvements**. Une correction remplace la version précédente. Après 24 heures ou un changement du bâtiment, revoir et mettre à jour le brouillon. Un numéro déjà attribué, y compris à un lot archivé, bloque la création. La confirmation crée une fois le lot libre et sa trace dans l’historique. Voir [le service](src/services/LotProposals.ts) et [la migration 0025](migrations/0025_lot_proposals.sql).

Si les trois derniers lots actifs créés par le gestionnaire dans ce bâtiment ont le même type, le formulaire le suggère. Les corrections d’un autre gestionnaire excluent le lot du calcul. **Oublier les types habituels de cette résidence** écarte les créations précédentes du calcul sans supprimer l’historique.

## Préparer, reprendre et confirmer

Dans **Technique → Travaux**, ouvrir le chantier et choisir **Planifier une intervention**. Depuis la même fiche sur ordinateur, on peut aussi demander au Studio « Prépare une intervention demain à 14 h ». Le modèle utilise `chantier_intervention` pour identifier les fournisseurs actifs et les habitudes, puis `proposer_intervention` pour enregistrer une proposition privée. Le formulaire direct permet de faire le même travail sans modèle.

Le serveur conserve une proposition en attente par gestionnaire et par chantier. Pour reprendre après fermeture, rouvrir le chantier. À l’ouverture d’une conversation, le Studio affiche aussi les dix dernières propositions en attente. L’heure est celle de Paris. L’échéance est la première des deux limites entre le début du rendez-vous et 24 heures après la préparation.

- **Modifier la proposition** crée une nouvelle référence et rend l’ancienne inutilisable. Une proposition périmée peut servir de base à une nouvelle préparation.
- **Refuser** clôt la proposition sans créer de rendez-vous.
- **Confirmer l’intervention** ajoute le rendez-vous au calendrier interne. Le serveur renvoie sa référence. Aucun prestataire ne reçoit de message. Vérifier sa disponibilité séparément.
- Après une coupure, consulter le chantier. En cas de double confirmation, le serveur restitue la même référence. Une fois créée, l’intervention se modifie ou s’annule avec les actions habituelles du chantier.

Le [service de propositions](src/services/InterventionProposals.ts) reçoit uniquement la référence et la décision à la confirmation. Il vérifie l’auteur, la résidence, le rôle, l’échéance, le chantier, ses lieux et le fournisseur. Il bloque un autre rendez-vous non annulé à la même heure de début sur ce chantier. La réservation, la création et la trace technique partagent un lot de requêtes D1 atomique. La [migration 0024](migrations/0024_intervention_proposals.sql) contient les index et les trois déclencheurs de synchronisation.

## Suivre les stocks

Dans **Stocks**, la répartition compte les articles en rupture, en stock faible ou au-dessus du seuil. Elle tient compte de la recherche, de la catégorie et de la vue sur toutes les pages. Le filtre de niveau réduit ensuite la liste. Une référence appartenant à plusieurs catégories compte une seule fois.

Sur la fiche, choisir **Niveau de stock** ou **Mouvements**, puis l’année. La courbe représente le solde de chaque mois écoulé et le solde à date du mois en cours. La ligne de seuil utilise le seuil actuel. Les barres distinguent entrées, sorties et écarts d’inventaire, stock initial compris. **Consulter les chiffres par mois** donne les valeurs au clavier et sur mobile. Les [graphiques Unovis](frontend/features/stock/plots.ts) se chargent à l’affichage.

### Depuis AI Studio

Ouvrir **AI Studio → Stocks** depuis n’importe quelle page. Sur téléphone, ouvrir le menu de navigation puis **AI Studio**. Ce mode limite le modèle aux trois outils de la [compétence Stocks et mouvements](skills/stocks/SKILL.md). Dans le Studio généraliste, la procédure est aussi chargée sur la page Stocks, pour les demandes de stock reconnues ou après une première lecture de stock. Sa version est intégrée à la construction du Worker avec l’identité. Le modèle ne peut ni éditer la procédure ni ajouter un outil.

Le [service de la compétence](src/services/StockSkill.ts) relit la sélection dans la résidence autorisée à chaque envoi. Sur la liste, la recherche conserve la vue, la catégorie, le niveau et la page. Changer de recherche ou de niveau revient par défaut à la première page. Sur une fiche, « cet article » reprend la référence, l’unité, le seuil, la quantité, l’année et le type de graphique. La date de consultation est fournie par le serveur. Une référence introuvable bloque l’appel. Les libellés de la page restent des données sans autorité.

Dans le Studio, demander « Quels articles sont en rupture ? » ou « Montre les mouvements de couettes cette année ». Les outils `stocks` et `evolution_stock` renvoient les chiffres vérifiés et l’heure de consultation. Le panneau affiche au maximum cinq articles par résultat et un lien vers la sélection complète. La fiche liée à une courbe reprend l’année et le type de graphique. Les commentaires des mouvements et les noms des auteurs sont exclus des lectures du modèle.

Si plusieurs articles correspondent, cliquer sur **Choisir** dans les résultats ou ouvrir une fiche. **Retirer la sélection** rend la main au contexte de la page. Les raccourcis envoient directement leur demande dans la conversation. Par exemple, **Préparer une sortie** demande au modèle la quantité avant de préparer le mouvement. Le serveur exige une fiche vérifiée ou un résultat unique pendant ce tour. Il bloque une substitution d’article ou plusieurs propositions de mouvement simultanées.

Le Studio affiche le texte au fil du flux du fournisseur, puis remplace le message en cours par la réponse vérifiée avec ses étapes et propositions. En cas de panne après une lecture, les résultats déjà vérifiés restent affichés.

### Reprendre un mouvement

**Mes mouvements à confirmer** retrouve les brouillons du gestionnaire dans le Studio, même après fermeture et sans fournisseur IA. Sur une fiche ou après sélection, la liste concerne uniquement cet article.

Chaque jour à 6 h, heure de Paris, la cron vérifie les propositions de stock refusées la veille et crée une notification dans **Stocks** pour les gestionnaires et administrateurs actifs. La notification ne change pas le stock et peut être marquée comme lue. Voir la [décision de coûts et d’exécution](docs/decisions/0016-cron-stocks.md).

Pour une entrée, une sortie ou un inventaire, choisir **Enregistrer** ou **Préparer sans appliquer**. Le Studio peut aussi préparer un mouvement avec `proposer_mouvement_stock`. Un brouillon privé par article reste accessible dans **Stocks** et sur la fiche. Vérifier la quantité avant et après, la date et le commentaire. Modifier renouvelle la proposition, refuser laisse la quantité inchangée. Après 24 heures, un changement de nom ou d’unité ou un mouvement intermédiaire, la proposition doit être revue.

La [confirmation](src/services/StockProposals.ts) reçoit la référence et la décision. Le serveur vérifie le gestionnaire, la résidence et le dernier mouvement, même si la quantité est revenue à sa valeur initiale. Il applique la variation et enregistre le mouvement dans la même transaction D1. Répéter la confirmation retourne la même référence. La suppression définitive d’un article supprime également ses propositions via la [migration 0026](migrations/0026_stock_proposals.sql).

## Identité et apprentissage

[SOUL.md](SOUL.md) définit la mission et le ton du Studio. Le build régénère `src/services/soul.gen.ts` avec [ce script](scripts/generate-soul.ts). Les données privées restent dans la résidence. Les outils ne peuvent modifier ni l’identité, ni les permissions, ni une procédure.

Le formulaire et le Studio réutilisent les trois dernières interventions non annulées créées par le gestionnaire dans cette résidence, dont la dernière modification lui appartient. Une durée identique sur les trois devient la durée proposée. Un même fournisseur peut être proposé s’il est actif et rattaché au chantier. Ces deux critères sont indépendants. Une modification explicite prime et les propositions refusées ne participent jamais à l’apprentissage.

**Oublier ces habitudes** place un repère après les interventions existantes. L’historique métier est conservé et seules de nouvelles créations peuvent rétablir une habitude. Le calcul se fait à la demande, sans entraînement du modèle, stockage de conversation ni traitement de fond.

### Compétences versionnées

Les actions du gestionnaire sur les propositions de mouvements de stock (confirmation, refus, correction ou saisie directe) sont consignées dans `skill_observations`. Lorsque les trois dernières actions non refusées d’un même type partagent le même commentaire, le serveur prépare automatiquement une nouvelle version de la compétence Stocks avec la règle correspondante. Les propositions refusées ne participent jamais au calcul. Aucun modèle n’est appelé pour rédiger la règle et aucun script généré ne s’exécute dans le Worker.

La version proposée reste séparée de la version publiée. Dans **AI Studio → Stocks**, le gestionnaire peut lire la procédure proposée, la publier ou la refuser. Tant qu’elle n’est pas publiée, les conversations continuent d’utiliser la version précédente. Après publication, le numéro de version et les règles apprises sont chargés dans la consigne du modèle pour cette résidence. Voir la [migration 0028](migrations/0028_skill_versions.sql) et la décision [0014](docs/decisions/0014-competences-versionnees.md).

## Manipuler toutes les données

En plus des outils de lecture et des propositions métier, le Studio généraliste expose des outils `donnees_*` construits à partir des endpoints d’écriture du contrat `Api.ts` : lots, séjours, préavis, états des lieux, relevés, visites, stocks, prestations, ménage, technique et boîte à idées. Le modèle fournit l’action et ses champs ; le serveur valide les schémas avant d’enregistrer la proposition, et rien n’est écrit avant le clic **Appliquer**. Les comptes, l’équipe, les sessions, la synchronisation, les compétences et le Studio sont exclus.

Le panneau **Données** du Studio permet aussi au gestionnaire d’appeler directement ces actions sans modèle, avec une requête JSON `params` / `query` / `payload`. Il expose également les lectures du catalogue pour consulter les données, sans les proposer au modèle dans les outils génériques. Le catalogue est fourni par `GET /api/studio` ; l’exécution passe par le client API typé avec les mêmes droits et validations côté serveur.

## Ce que le serveur vérifie

- Le contrat [HttpApi](src/api/Api.ts) expose `GET /api/technical/issues`. Le filtre facultatif `lotId` est indépendant de la recherche textuelle. Le service [Technical](src/services/Technical.ts) vérifie le rôle de gestion et résout le lot dans `CurrentUser.residenceId`. Un lot introuvable produit une erreur. La migration [0023](migrations/0023_issues_lot.sql) indexe les lectures par résidence et lot.
- La fiche et l’outil `signalements_lot` utilisent le même filtre et la même [sélection de champs](src/domain/technical.ts). L’outil transmet la référence, le numéro et l’état d’archivage du lot, le total, puis les identifiants, titres, dates, priorités et références des travaux. Il exclut les descriptions, les auteurs et les noms des occupants. Les titres restent du texte libre potentiellement sensible. D’autres outils, dont la recherche des lots, peuvent renvoyer des données personnelles.
- [Studio](src/services/Studio.ts) accepte uniquement les outils déclarés et décode leurs arguments. Le rôle ménage ne dispose pas des outils techniques, des stocks ou de la préparation de lots. Le modèle reçoit au plus les seize derniers messages. Le serveur ne transmet ni la chaîne de paramètres de navigation ni le texte du filtre de recherche. Il fournit les noms vérifiés de la vue et de la catégorie, le niveau, la page et la présence éventuelle d’une recherche. Un résultat d’outil ou un message utilisateur ne peut pas conférer de droits.
- La consigne demande au modèle de faire préciser un lot ambigu. Le choix reste à vérifier par le gestionnaire. Le modèle peut préparer une proposition privée et des actions sur les données avec les outils `donnees_*`, limités aux créations, modifications, préparations et enregistrements de [Api.ts](src/api/Api.ts). Les décisions, suppressions, archivages, retraits et oublis ne sont pas exposés au modèle. Chaque action reste une proposition : seule la requête exacte toujours visible puis le clic **Appliquer** du gestionnaire l’exécutent via le client API typé, avec les mêmes validations et contrôles de droits que les formulaires. Les comptes, l’équipe, les sessions, la synchronisation, les compétences et le Studio lui-même restent exclus des outils. Les envois à des tiers, paiements et changements de droits sont également exclus.
- Le panneau **Données** du Studio, réservé aux gestionnaires, utilise le même catalogue d’actions sans modèle : choisir une action, saisir la requête JSON `params` / `query` / `payload` et l’exécuter directement par le client API. Le parcours reste disponible sans fournisseur IA et ne contourne aucun contrôle serveur.
- Une demande est limitée à huit appels modèle et douze appels d’outils cumulés. Si le modèle échoue après une lecture des signalements ou des stocks, les sources obtenues restent visibles. La reprise porte sur les propositions enregistrées. Les échanges du chat restent temporaires.

## Étapes proposées

| Étape | Condition pour la livrer |
| --- | --- |
| Choix du lot | Présenter les correspondances vérifiées et recueillir explicitement le choix avant de préparer une action. Tester deux résidentes Martin et un changement de résidence. |
| Missions sur plusieurs tours | Une attente termine la requête. À la reprise, relire les droits et les données. Distinguer travail terminé, décision attendue et échec. Conserver les preuves d’une opération déjà exécutée après annulation. |
| Mémoire | Décider de la rétention, de l’export et de l’effacement avant de persister les messages. Séparer préférences individuelles, règles de résidence et journal métier. Permettre la correction et l’oubli durable. |
| Suggestions | À l’ouverture, repérer en SQL les signalements à revoir selon un seuil validé. Dédupliquer, respecter les reports et garder le silence sans fait nouveau. |
| Procédures | Versionner les procédures déclaratives, rejouer les cas avec de faux outils et faire valider la publication. Aucun script généré ne s’exécute dans le Worker. |

Avant tout usage payant, valider la transmission et la conservation des données, réserver les dépenses par utilisateur et par mission, puis mesurer l’usage réel, les erreurs, les corrections et les délais. Les limites par demande ne constituent pas un quota financier.

Conserver le [sondeur unique](frontend/effect/sync.ts). Aucun réveil programmé ni traitement après la requête sans [décision chiffrée](docs/decisions/0006-couts-cloudflare.md). Les contrats d’assurance, tarifs, disponibilités externes et courriels restent hors du [périmètre actuel](PRODUCT.md).

## Vérification

Les [tests du Studio](test/studio.test.ts) emploient SQLite en mémoire, une horloge fixe et un modèle simulé. Ils couvrent notamment les lots 101 et 1010, un signalement clos, une liste partielle, un chantier existant, une perte de droits, une coupure du modèle et la limite d’outils. Les tests de [fiche](frontend/features/lots/Lots.test.ts), de [filtrage](frontend/features/technical/Technical.test.ts) et du [panneau](frontend/features/studio/Studio.test.ts) vérifient les parcours directs et assistés. Lancer `rtk pnpm check` avant un commit.

## Repères

- [Décision AI Studio](docs/decisions/0003-ai-studio.md) et [migration effect/ui](docs/decisions/0013-migration-effect-ui.md).
- Orca — [Bots et veilles](https://orca.dev/docs/bots), [permissions et stockage](https://orca.dev/docs/bots/security), [assemblage du contexte](https://github.com/stablyai/orca/blob/339563e2c27f74a9f192fd25eefae05da58dd322/src/main/bots/bot-preamble.ts), [consolidation](https://github.com/stablyai/orca/blob/339563e2c27f74a9f192fd25eefae05da58dd322/src/main/bots/bot-memory-tidy-up.ts), [révisions](https://github.com/stablyai/orca/blob/339563e2c27f74a9f192fd25eefae05da58dd322/src/main/bots/bot-memory-tidy-up-draft.ts), [veille](https://github.com/stablyai/orca/blob/339563e2c27f74a9f192fd25eefae05da58dd322/src/main/bots/bot-look-around-prompt.ts) et [compétences](https://github.com/stablyai/orca/blob/339563e2c27f74a9f192fd25eefae05da58dd322/src/main/bots/bot-own-skills.ts).

# 0016 — Cron quotidienne des mouvements de stock refusés

Statut : accepté, 21 décembre 2026.

## Demande et décision

À **6 h, heure de Paris**, le Worker vérifie les propositions de mouvement de stock refusées la veille et crée une notification dans l’application pour chaque gestionnaire et administrateur actif de la résidence. La notification renvoie vers l’article concerned ; elle ne modifie ni le stock ni la proposition.

Il n’y a **aucun e-mail** et aucun service externe. Les notifications sont visibles dans **Stocks** et peuvent être marquées comme lues.

## Exécution

Cloudflare reçoit deux déclencheurs UTC, à 04 h et 05 h. Le handler utilise `scheduledTime` pour vérifier que le déclencheur programmé est bien à 6 h Paris, même si son exécution réelle est retardée : une seule exécution effective par jour, y compris aux changements d’heure. La date traitée est la veille civile à Paris.

La génération est idempotente : `UNIQUE(user_id, proposal_id)` empêche une notification en double si le handler est rejoué. Les notifications sont bornées à 20 lignes dans l’API et la lecture d’une notification est réservée à son destinataire.

## Coûts estimés

- Deux invocations planifiées par jour, soit environ 60 par mois, dont une sans travail selon le fuseau. Cela reste très inférieur aux 10 millions de requêtes mensuelles incluses du plan Workers Paid.
- Une résidence actuelle : quelques lectures D1 et quelques insertions par jour. Le CPU reste très inférieur à la limite de 30 secondes.
- Environ une à deux lignes de logs par jour. Aucun token de modèle, aucune requête vers un fournisseur IA et aucun coût d’e-mail.
- Si le nombre de résidences ou de propositions augmente fortement, le coût D1 et les logs seront réévalués avant d’élargir la cron.

## Limites et retour arrière

Aucun `waitUntil`, aucune Queue, aucun Durable Object et aucun autre traitement de fond. La cron est la seule exécution planifiée autorisée par cette décision. La suppression des déclencheurs arrête les nouvelles notifications ; les notifications déjà enregistrées restent consultables.

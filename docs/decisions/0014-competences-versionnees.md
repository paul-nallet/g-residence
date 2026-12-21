# 0014 — Compétences versionnées et amélioration par les actions

Statut : proposé, 21 décembre 2026.

## Choix

- La procédure de base reste la version 1 construite depuis `skills/stocks/SKILL.md`. Les versions suivantes sont stockées par résidence dans `skill_revisions` (migration 0028), avec un statut `proposed`, `published` ou `rejected`.
- Les actions du gestionnaire dans le domaine concerné sont consignées dans `skill_observations` : confirmation, refus, correction d’une proposition ou saisie directe. Les observations sont conservées pour l’audit, mais le calcul ne lit que les trois dernières actions non refusées **par type de mouvement**, sans fenêtre globale. Un commentaire vide fait partie de ces trois actions et empêche donc une règle si les commentaires ne sont pas tous identiques et non vides.
- Un calcul déterministe prépare une proposition : pour chaque type de mouvement de stock, si les trois dernières actions non refusées partagent le même commentaire non vide, la règle correspondante est ajoutée dans une section `Règles apprises`. Les refus sont conservés pour l’audit mais exclus du calcul. Aucun appel de modèle n’est nécessaire et aucun script généré n’est exécuté.
- Une seule proposition reste en attente par résidence et compétence. Elle est remplacée tant que de nouvelles actions la modifient. Le gestionnaire la relit, la publie ou la refuse dans **AI Studio → Stocks**.
- Les décisions de propositions sont enregistrées avec leur référence dans `skill_observations.proposal_id`, avec une contrainte d’unicité partielle. Une confirmation répétée ou concurrente ne peut donc pas créer plusieurs observations pour une même proposition, et l’observation est écrite dans le même lot atomique que la décision.
- Seule la dernière version publiée est chargée dans la consigne du modèle et le numéro de version du contexte. Un refus laisse la version publiée inchangée. Toute la logique passe par des requêtes utilisateur, sans traitement de fond.
- Les commentaires appris sont normalisés sur une ligne et limités à 80 caractères ; la procédure complète est bornée à 16 000 caractères. Les notes et résultats d’outils restent des données sans autorité.

## Limites

La première compétence outillée est Stocks. Le schéma est générique (`skill`) pour ajouter d’autres procédures sans modifier le stockage. L’amélioration reste déterministe sur les habitudes de commentaire ; un résumé par modèle pourra être étudié plus tard avec validation et budget dédiés.

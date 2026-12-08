# crm-agence : notes pour les agents de code

À lire en premier. Les mêmes règles valent pour tout agent (voir AGENTS.md).

## Ce que c'est
Variante À PLUSIEURS de FounderOS (MIT) : un CRM d'agence en Next.js 14 (app router) et SQLite, avec un admin
et des prospecteurs. Une base (`lib/db.ts`, ouverte via `lib/data.ts`), typée par des schémas zod
(`lib/schemas.ts`, `lib/agence/schemas.ts`). Pages dans `app/`, interface partagée dans `components/`, logique
métier et connecteurs dans `lib/`. Tests Vitest dans `tests/`, dont `smoke.test.ts` (chaque page se rend),
`smoke-api.test.ts` (chaque route GET répond) et `droits-routes.test.ts` (chaque route d'API, chaque méthode,
contrôle des droits).

## Où est quoi
- `lib/agence/` : le métier. `droits.ts` (rôles, pages et routes permises), `session.ts` (`exiger`, `gardeAdmin`),
  `perimetre.ts` (qui voit quoi, fonctions pures), `doublons.ts` (pas de double appel), `equipe.ts` (stats),
  `funnel.ts` (calculé sur le journal des étapes), `prospection.ts`, `catalogue.ts` (types, validation, catalogue D'EXEMPLE fictif), `catalogue-source.ts` (lit le vrai catalogue,
  fichier JSON hors du dépôt désigné par `CRM_CATALOGUE`, sinon l'exemple), `service.ts`.
- `lib/db-ext/agence.ts` : tables `agence_*`, migrations idempotentes, dont `agence_journal` (journal d'activité)
  et `agence_etapes` (changements d'étape des opportunités).
- `lib/comptes.ts` : comptes multiples, mots de passe hachés, sessions. Base à part (`.crm-comptes/`, ignorée).
- `lib/demo/agence.ts` : données de démonstration FICTIVES (adresses en `.invalid`, numéros en 01 99 00).
- `middleware.ts` + `lib/auth-gate.ts` : première barrière, refuse avant d'atteindre la page ou la route.
- `scripts/verif-publication.mjs` : refuse e-mails réels, clés, numéros, chemins personnels (fichiers et historique).

## Règles de la maison
- **Honnête ou absent.** Aucune métrique factice, aucun état « connecté » inventé. Une intégration non configurée
  affiche « Non configurée » avec un lien de configuration.
- **Aucun secret dans le dépôt.** Seul `.env.example` est suivi ; les clés passent par `lib/creds.ts`.
  Les mots de passe initiaux des comptes sont écrits hors du dépôt (`~/.crm-agence-secrets/`).
- **Rien de personnel** : ni e-mail, ni nom, ni numéro réels, ni prospect réel, dans le code, les tests ou
  l'historique. Données de démonstration fictives seulement.
- **Aucun nom de personne, même fictif** : les personnes de la démo, des tests et des exemples portent un grade ou une
  fonction (`directeur`, `chef-projet`, `commercial` ; « Gérant », « Directrice financière »), jamais un prénom.
- **Aucune donnée commerciale de l'agence dans le dépôt** : ni offre réelle, ni fourchette, ni nom de marque. Le vrai
  catalogue est un fichier JSON hors du dépôt (`CRM_CATALOGUE`) ; l'exemple du dépôt a des montants fictifs (111, 2 222…). `npm run verif-publication` doit passer.
- **Droits côté serveur** : toute route d'API vérifie la session (`exiger` ou `gardeAdmin`) ; une lecture est
  bornée à la personne connectée (`lib/agence/perimetre.ts`) ; toute écriture laisse une ligne au journal.
- **Pas d'emoji dans l'interface.** Icônes en trait seulement.
- **Chaque couleur est un jeton** de `app/globals.css`.
- Avant de dire qu'un changement fonctionne : `npm test`, `npm run typecheck` (et `npm run build` si l'on touche aux pages).
- Aucun code de Twenty (AGPL) : voir NOTICE.

## Environnement
`GLADOS_DEFAULT_MODE` (démo sauf `real`), `DEMO_MODE=1|0`, `GLADOS_DB`, `GLADOS_HOST`, `CRM_COMPTES`
(identifiant:Nom:rôle,…), `CRM_CATALOGUE` (chemin du catalogue d'offres hors du dépôt), `CRM_COMPTES_DB`, `CRM_SECRETS_DIR`, `CRM_LIEN_RESERVATION`, `CALCOM_API_KEY`. Voir `.env.example`.

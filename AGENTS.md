# crm-agence : règles pour les agents de code

Les notes complètes sont dans **CLAUDE.md** (même dossier) : à lire en premier.

## Non négociable
- **Ne jamais committer ni copier de secret.** Les identifiants vivent dans `.env.local` (ignoré par Git) ;
  `lib/creds.ts` les lit.
- **Rien de personnel dans le dépôt ni dans l'historique** : ni e-mail, ni nom, ni numéro réels ; données de
  démonstration fictives seulement. `npm run verif-publication` doit passer.
- **Aucun nom de personne, même fictif, et aucune donnée commerciale de l'agence** : grades et fonctions dans la démo ;
  le vrai catalogue d'offres vit hors du dépôt (`CRM_CATALOGUE`), l'exemple du dépôt a des montants fictifs.
- **Ne pas pousser sans accord explicite de l'opérateur.** Commits locaux, petits, souvent.
- **Honnête ou absent.** L'interface ne dit jamais qu'un état est atteint s'il ne l'est pas.
- **Les tests avant les affirmations.** `npm test`, `npm run typecheck` et `npm run build` doivent passer.
- **Droits vérifiés côté serveur**, jamais seulement masqués dans l'interface.

# API : demandes « Entreprise » envoyées par le site

Le site de l'agence peut envoyer au CRM la demande d'un visiteur (formulaire « Entreprise »). Le CRM crée l'entreprise, le
contact et l'opportunité, et signale la demande dans « Aujourd'hui ».

Rien n'est branché aujourd'hui : cette route est **fermée tant que `CRM_JETON_DEMANDES` n'est pas réglé** (réponse 503), et le
site ne l'appelle pas encore. Ce document est le contrat que le site devra respecter.

## Appel

```
POST /api/agence/demandes
Authorization: Bearer <CRM_JETON_DEMANDES>
Content-Type: application/json
```

- **À appeler depuis le serveur du site**, jamais depuis le navigateur du visiteur (le jeton ne doit pas quitter le serveur).
- Le CRM tourne en local (voir `HEBERGEMENT.md`) : le serveur du site ne peut l'atteindre que si l'agence le décide (par exemple un
  appel passant par Tailscale). Tant que rien de tel n'est mis en place, la route ne reçoit rien.
- Le jeton est aussi accepté dans l'en-tête `x-crm-jeton`.

## Corps (JSON, 8 Ko au plus)

| Champ | Obligatoire | Limite | Remarque |
|---|---|---|---|
| `entreprise` | oui | 200 | nom de l'entreprise |
| `nom` | oui | 120 | nom de la personne |
| `email` | oui | 200 | adresse valide ; mise en minuscules |
| `prenom` | non | 120 | |
| `fonction` | non | 120 | |
| `telephone` | non | 40 | |
| `niche` | non | 120 | artisans, grossistes et fabricants… |
| `taille` | non | 60 | |
| `ville` | non | 120 | |
| `site` | non | 300 | site de l'entreprise |
| `message` | non | 2000 | |
| `origine` | non | 80 | page ou formulaire d'où vient la demande ; « site » par défaut |

Tout autre champ est **refusé** (400, « champ inattendu »). Une chaîne vide équivaut à un champ absent.

## Ce que le CRM fait

1. Retrouve ou crée l'**entreprise** (par son nom) et le **contact** (par son e-mail) : aucun doublon si la demande est renvoyée.
2. Crée l'**opportunité** à l'étape « Qualification », attribuée à l'admin, auteur « site », prochaine action « Répondre à la demande
   reçue du site ». Si le contact a déjà une opportunité ouverte, aucune nouvelle n'est créée : elle est marquée « réponse en attente ».
3. Enregistre la **demande** (message, origine) : elle apparaît comme alerte dans « Aujourd'hui » tant que l'opportunité est en
   qualification.
4. Écrit une ligne au **journal**.
5. Un contact en **opposition** (jamais rappelé) le reste : la demande est enregistrée, l'alerte le dit, aucun rappel téléphonique
   n'est programmé.

## Réponses

| Code | Sens |
|---|---|
| 201 | enregistrée : `{ ok, demandeId, entrepriseId, contactId, opportuniteId, entrepriseCreee, contactCree, opportuniteCreee, enOpposition }` |
| 400 | JSON invalide, champ manquant, invalide ou inattendu ; `details` liste les chemins fautifs (jamais les valeurs) |
| 401 | jeton absent ou faux |
| 413 | corps de plus de 8 Ko |
| 415 | `Content-Type` n'est pas `application/json` |
| 429 | trop d'appels (10 par minute et par client, 120 par heure en tout) ; en-tête `Retry-After` en secondes |
| 503 | `CRM_JETON_DEMANDES` absent : la réception est fermée |

## Réglage du jeton

Dans le fichier d'environnement du CRM (`crm.env` monté dans le conteneur, ou `.env.local`), jamais dans le dépôt :

```
CRM_JETON_DEMANDES=<au moins 16 caractères aléatoires>
```

Un jeton de moins de 16 caractères est refusé (échec fermé). Pour en générer un : `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`.
Pour le changer, modifier le fichier et redémarrer le CRM.

## Exemple (donnée fictive)

```
curl -X POST http://<adresse-du-crm>:4100/api/agence/demandes \
  -H "Authorization: Bearer $CRM_JETON_DEMANDES" \
  -H "Content-Type: application/json" \
  -d '{"entreprise":"Exemple SARL","nom":"Gérant","email":"contact@exemple.example","niche":"artisans","message":"Bonjour, nous voudrions en parler."}'
```

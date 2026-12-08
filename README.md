# crm-agence

CRM d'agence **à plusieurs** : un admin et des prospecteurs qui phonent, prennent des rendez-vous, suivent leurs
opportunités et gèrent leurs clients, chacun dans son périmètre, avec un journal d'activité commun et un funnel
calculé sur ce qui s'est vraiment passé.

C'est une variante de [FounderOS](https://github.com/Bennettxai/FounderOS) (licence MIT) : même socle (Next.js 14,
SQLite, mode démo, intégrations), mais pensée pour une équipe. Aucun service payant n'est nécessaire.

## Différence avec FounderOS : seul ou à plusieurs

| | FounderOS | crm-agence |
| --- | --- | --- |
| Pour qui | un fondateur seul | une équipe : un admin et des prospecteurs |
| Comptes | un mot de passe d'opérateur | un compte par personne, rôles vérifiés côté serveur |
| Qui voit quoi | tout, pour tous | chacun ne voit que ses prospects, ses appels, ses RDV et ses clients ; l'admin voit tout |
| Prospects | à soi | attribués à une personne ; l'admin réattribue ; aucun double appel |
| Traçabilité | aucune | journal d'activité : qui a fait quoi et quand |
| Funnel | projection sur l'état actuel | calculé sur le journal réel des changements d'étape |
| Modules | trading, publicité, laboratoire, réseaux sociaux… | retirés : seul le CRM reste |

## Rôles

| Rôle | Ce qu'il peut faire |
| --- | --- |
| **Admin** | Tout : équipe, attribution et réattribution, journal complet, fourchettes de prix internes, finances, réglages, intégrations, comptes. Filtre n'importe quelle vue par personne. |
| **Prospection et RDV** (les prospecteurs) | Ses prospects, ses appels, ses RDV, ses opportunités et ses clients : lecture, création et modification. Lit les offres et les projets, sans fourchettes de prix. Voit son propre journal. Ne voit ni les finances, ni les réglages, ni les autres prospecteurs. |

Les droits sont appliqués à deux endroits, côté serveur : le middleware refuse avant d'atteindre la page, puis
chaque route d'API revérifie la session. Masquer un bouton ne suffit jamais. Un test parcourt **chaque route de
l'API et chaque méthode** pour s'en assurer (`tests/droits-routes.test.ts`).

Écrans de l'équipe : **Aujourd'hui**, **Prospection** (la liste d'appels du jour), **Mes appels**, **Entreprises**,
**Contacts**, **Opportunités**, **RDV**, **Funnel**, **Journal** ; pour l'admin en plus : **Équipe** (activité de
chacun, attribution), **Offres** (le catalogue et ses fourchettes, voir « Catalogue d'offres »), **Projets**, **Finances**, **Intégrations**.

## Installation

Prérequis : [Node.js 22](https://nodejs.org/en/download) (avec npm) et Git. Sans binaire `better-sqlite3`
précompilé pour votre système, installez la chaîne C/C++ décrite par
[node-gyp](https://github.com/nodejs/node-gyp#installation).

```bash
git clone <ce dépôt> crm-agence && cd crm-agence
node --version        # v22.x
npm ci
npm run comptes:init
npm run dev
```

Ouvrez http://127.0.0.1:4100.

### Comptes

`npm run comptes:init` crée les comptes manquants. Sans configuration, il crée trois comptes de démonstration :
`directeur` (admin), `chef-projet` et `commercial` (prospecteurs) : les personnes sont désignées par leur grade, jamais
par un prénom. Pour une vraie équipe, donnez la liste (`identifiant:Nom:rôle`, rôle `admin` ou `prospection-rdv`) :

```bash
CRM_COMPTES="direction:Direction:admin,equipe-1:Commercial:prospection-rdv,equipe-2:Stagiaire:prospection-rdv" npm run comptes:init
```

Les mots de passe initiaux sont générés et écrits **hors du dépôt**, dans
`~/.crm-agence-secrets/comptes-initiaux.txt` (ou `CRM_SECRETS_DIR`), sans être affichés. Chaque personne change le
sien à la première connexion. L'admin peut réinitialiser un compte dans **Réglages**. Les hachages et les sessions
sont dans `.crm-comptes/comptes.db` (ignoré par Git).

### Production locale

```bash
npm run build
npm start
```

### Installation pour l'équipe (Docker, en local)

Le CRM s'installe sur une machine de l'agence (PC ou mini-PC, x86 ou ARM64) avec `docker compose`, et l'équipe l'ouvre par le
réseau local ou par Tailscale. Il n'est jamais exposé sur Internet. Pas à pas, sauvegarde, restauration et risques :
[`docs/HEBERGEMENT.md`](docs/HEBERGEMENT.md).

```bash
mkdir secrets && docker compose build
docker compose run --rm comptes    # mots de passe initiaux écrits dans ./secrets
docker compose up -d               # http://127.0.0.1:4100
```

## Automatisations

Sans n8n : elles tournent dans l'application (ordonnanceur `GLADOS_CRON=1`, un seul hôte) et écrivent au journal.

- **Cal.com vers opportunité** : une réservation lue crée ou met à jour l'entreprise, le contact et l'opportunité (« Découverte »),
  sans doublon si elle est relue ; le RDV reste relié à la personne qui l'a pris.
- **Demande « Entreprise » du site** : `POST /api/agence/demandes`, protégée par un jeton partagé, schéma strict et limite de débit ;
  elle crée l'opportunité à « Qualification » et une alerte dans « Aujourd'hui ». Contrat : [`docs/API-DEMANDES.md`](docs/API-DEMANDES.md).
- **3 jours sans action** : une tâche pour le responsable de l'opportunité ouverte sans prochaine action.
- **Brief du matin** (page « Aujourd'hui ») : rappels en retard, RDV du jour, opportunités sans prochaine action, demandes reçues,
  selon le périmètre de chacun. Aucun modèle de langage.

Les vues de **Suivi** (sans prochaine action, réponses non traitées, devis en attente, paiements à vérifier, projets bloqués,
incidents ouverts) sont bornées au périmètre du rôle ; les **Projets** suivent un pipeline de livraison (prérequis, plan, prototype,
tests, recette, production, stabilisation, maintenance ou transfert) avec jalons et journal des changements d'étape.

## Mode démo

Une copie neuve s'ouvre en **mode démo** : des entreprises, contacts, appels, RDV, opportunités, projets et
paiements **entièrement fictifs** (adresses en `.invalid`, numéros en `01 99 00`), répartis entre `directeur`, `chef-projet` et
`commercial`, avec un journal d'activité et un historique d'étapes plausibles. Ces données sont écrites uniquement dans
`demo-data/` (ignoré par Git) et jamais mélangées aux vraies.

- `DEMO_MODE=1` force la démo (instance de visite) ; `DEMO_MODE=0` force le mode réel.
- Pour démarrer à blanc : `GLADOS_DEFAULT_MODE=real`, ou quittez la démo dans **Réglages**. Les fiches commencent
  vides dans `data/` ; seuls le catalogue d'offres (celui d'exemple, ou le vôtre : voir ci-dessous) et les structures nécessaires sont préinstallés.

## Catalogue d'offres

Le dépôt est public : il ne contient **aucune offre réelle ni aucun montant réel**. Il livre un **catalogue d'exemple**
(`lib/agence/catalogue.ts`) : « Offre d'entrée », « Offre phare », « Sur mesure », pour deux niches d'exemple, avec des
montants manifestement fictifs (111, 2 222…). L'écran **Offres** le signale « exemple », avec la raison.

Pour utiliser le catalogue de votre agence, écrivez-le dans un fichier JSON **hors du dépôt** et indiquez son chemin :

```bash
# .env.local (ignoré par Git)
CRM_CATALOGUE=/chemin/hors/du/depot/catalogue.json
```

```json
{
  "offres": [
    {
      "code": "phare-v1", "palier": "sur_mesure", "niche": "Ma niche", "niveau": "Offre phare", "nom": "Mon offre",
      "version": "v1", "validation": "hypothese", "source": "ma source",
      "fourchettes": { "initialMin": 8000, "initialMax": 15000, "mensuelMin": 500, "mensuelMax": 800, "note": null }
    }
  ]
}
```

`palier` vaut `outil` ou `sur_mesure` ; `validation`, `hypothese` ou `validee` ; un montant absent s'écrit `null`, et un sur
mesure sans fourchette porte la note `sur devis selon le besoin`. Le fichier est lu et validé au démarrage (zod). Absent
ou invalide, le CRM retombe sur l'exemple **et le dit** sur l'écran Offres. Les fourchettes restent réservées à l'admin :
un prospecteur ne les reçoit jamais, et aucun montant d'une proposition ne vient d'un modèle de langage.

## Configuration de Cal.com

Cal.com sert à prendre les rendez-vous ; le CRM les **lit** par l'API publique, sans webhook ni exposition publique.

1. Dans `.env.local` (ignoré par Git), renseignez `CRM_LIEN_RESERVATION` avec le lien public de réservation de
   l'agence : il s'affiche sur la fiche contact.
2. Renseignez `CALCOM_API_KEY` dans **Intégrations → Clés API** ou dans `.env.local`
   (Cal.com → Settings → Developer → API keys) pour autoriser la lecture des réservations.
3. **Intégrations → Lire les réservations Cal.com** importe les réservations, une seule fois chacune.

Sans clé, Cal.com reste « Non configuré » : le CRM ne simule jamais une connexion. En démo, la même commande
utilise des réservations fictives, sans accès à Cal.com. Les autres intégrations sont facultatives
(voir [`.env.example`](.env.example)). Ne versionnez aucune clé.

## Captures (données de démonstration)

Le jeu de démonstration, vu par le `directeur` (admin) puis par un prospecteur (le `chef-projet`). Les captures sont dans
[`docs/captures/`](docs/captures/).

| | |
| --- | --- |
| ![Aujourd'hui, vu par l'admin](docs/captures/admin-aujourdhui.png) | ![Équipe, vue réservée à l'admin](docs/captures/admin-equipe.png) |
| Aujourd'hui (admin) | Équipe : activité de chacun et attribution |
| ![Funnel](docs/captures/admin-funnel.png) | ![Journal](docs/captures/admin-journal.png) |
| Funnel calculé sur le journal des étapes | Journal d'activité de l'équipe |
| ![Prospection, vue d'un prospecteur](docs/captures/prospecteur-prospection.png) | ![Mes appels](docs/captures/prospecteur-appels.png) |
| Prospection (un prospecteur ne voit que ses prospects) | Mes appels |
| ![Accès refusé](docs/captures/prospecteur-interdit.png) | ![RDV](docs/captures/prospecteur-rdv.png) |
| Un prospecteur sur une page d'admin : accès refusé | Mes RDV |
| ![Offres, vue de l'admin](docs/captures/admin-offres.png) | ![Offres, vue d'un prospecteur](docs/captures/prospecteur-offres.png) |
| Offres : catalogue d'exemple (« EXEMPLE »), fourchettes fictives réservées à l'admin | Offres : le prospecteur ne reçoit aucun montant |
| ![Brief du matin](docs/captures/admin-brief-du-matin.png) | ![Brief du matin, vue d'un prospecteur](docs/captures/prospecteur-brief-du-matin.png) |
| Aujourd'hui : brief du matin (admin) | Aujourd'hui : le même brief, borné au périmètre du prospecteur |
| ![Suivi : sans prochaine action](docs/captures/admin-suivi-sans-action.png) | ![Suivi : paiements à vérifier](docs/captures/admin-suivi-paiements.png) |
| Suivi : sans prochaine action | Suivi : paiements à vérifier (admin seulement) |
| ![Suivi : réponses non traitées](docs/captures/admin-suivi-reponses.png) | ![Suivi : devis en attente](docs/captures/admin-suivi-devis.png) |
| Suivi : réponses non traitées | Suivi : devis en attente |
| ![Suivi : projets bloqués](docs/captures/admin-suivi-projets-bloques.png) | ![Suivi : incidents ouverts](docs/captures/admin-suivi-incidents.png) |
| Suivi : projets bloqués | Suivi : incidents ouverts |
| ![Projets : pipeline de livraison](docs/captures/admin-projets-livraison.png) | ![Projets, vue d'un prospecteur](docs/captures/prospecteur-projets-lecture.png) |
| Projets : un tableau par étape, jalons, journal des étapes | Projets : lecture seule, limités à ses dossiers |

## Limites connues

- Les écrans hérités de FounderOS (Tâches, Clients, Réglages, Intégrations, Boîte de réception) sont traduits dans l'apparence par
  défaut. Restent en anglais : l'apparence « glados » (choisissable dans Réglages), certains panneaux de la boîte de réception, les
  messages d'état des connecteurs, les messages d'erreur renvoyés par l'API et le contenu de démonstration hérité de FounderOS
  (titres de tâches, agents, conversations d'exemple).
- Le socle FounderOS garde des modules sans écran dans la navigation (laboratoire, base de connaissances,
  graphe d'agents) parce que la couche de stockage (`lib/db.ts`) les instancie : les retirer demande de la
  réécrire. Leurs routes d'API sont refusées aux prospecteurs.
- Le funnel ne compte que les opportunités qui ont un historique d'étapes. Celles reprises d'avant le journal sont
  comptées à part, sans entrer dans les taux de passage.

## Vérifier

```bash
npm run typecheck
npm test
npm run build
npm run verif-publication   # e-mails réels, clés, numéros, chemins personnels, fichiers et historique
```

La suite de référence tourne sur Linux avec Node 22 (c'est aussi ce que fait l'intégration continue,
`.github/workflows/ci.yml`, sur un runner gratuit). Sous Windows, quelques tests hérités dépendent des séparateurs
POSIX ou de la suppression de fichiers SQLite ouverts : exécutez-les dans une copie Linux jetable.

## Origine et licence

Licence [MIT](LICENSE) : copyright de FounderOS conservé, copyright de crm-agence ajouté. [NOTICE](NOTICE)
détaille ce qui vient de FounderOS et ce qui est ajouté ici. **Aucun code de Twenty** (licence AGPL) n'est
incorporé.

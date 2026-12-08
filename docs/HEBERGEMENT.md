# Installer le CRM en local pour l'équipe

Le CRM tourne **sur une machine de l'agence** (un PC ou un mini-PC), dans un conteneur Docker. L'équipe l'ouvre dans son
navigateur, depuis le réseau local ou par Tailscale. **Il n'est jamais exposé sur Internet** : ce guide ne décrit aucun serveur
public, aucun nom de domaine, aucun certificat.

Rien ici n'est un déploiement : ce sont les étapes que le directeur (ou la personne qui administre la machine) exécute lui-même.
Tout ce qui est décrit comme « vérifié » l'a été dans un projet Compose jetable (voir « Ce qui a été vérifié, et ce qui ne l'a pas été »).

## 1. Ce qu'il faut

- Une machine allumée quand l'équipe travaille : PC Windows, Linux ou macOS, ou un mini-PC. **x86 (amd64) ou ARM64** : l'image
  est construite pour la machine où l'on lance `docker compose build`.
- Docker avec Compose v2 : Docker Desktop (Windows, macOS) ou Docker Engine et le plugin Compose (Linux).
- Ce dépôt : `git clone https://github.com/benjaminfiliot-wq/crm-agence-equipe`.
- Pour l'accès à distance (option B ci-dessous) : un compte Tailscale, créé par le directeur.

Ordre de grandeur mesuré : image ≈ 1,3 Go, 100 Mo de mémoire au repos (voir « Mesures »).

> Les automatisations (lecture des réservations Cal.com, tâches « 3 jours sans action », brief du matin) tournent **dans** le
> conteneur : tant que la machine est éteinte ou en veille, elles ne tournent pas, et personne ne peut ouvrir le CRM.
> Réglez la machine pour qu'elle ne se mette pas en veille pendant les heures de travail.

## 2. Installation, pas à pas

Dans le dossier du dépôt :

```bash
# 1. Un dossier pour les secrets, HORS du dépôt versionné (il est ignoré par Git, mais ne le partagez jamais).
mkdir secrets

# 2. (facultatif) Le vrai catalogue d'offres et les clés : voir « Secrets et réglages » plus bas.

# 3. Construire l'image (quelques minutes la première fois).
docker compose build

# 4. Créer les comptes. Les mots de passe initiaux sont écrits dans ./secrets/comptes-initiaux.txt, jamais affichés.
docker compose run --rm comptes

# 5. Démarrer.
docker compose up -d
```

Ouvrez ensuite http://127.0.0.1:4100 **sur cette machine**. L'état se lit avec `docker compose ps` (la colonne « healthy » vient
de la sonde de santé) et `docker compose logs crm`.

### Les comptes

Sans réglage, l'étape 4 crée trois comptes de démonstration : `directeur` (admin), `chef-projet` et `commercial` (rôle « Prospection
et RDV »). Pour une vraie équipe, donnez la liste (`identifiant:Nom:rôle`, rôle `admin` ou `prospection-rdv`) :

```bash
CRM_COMPTES="direction:Direction:admin,equipe-1:Commercial:prospection-rdv" docker compose run --rm comptes
```

Seuls les comptes qui n'existent pas encore sont créés ; relancer la commande pour en ajouter un est sans danger. Chaque personne
**change son mot de passe à la première connexion** (le CRM l'impose). Un admin réinitialise le mot de passe d'un compte dans
**Réglages**. Les mots de passe initiaux ne passent par aucun message : remettez-les en main propre, puis supprimez
`secrets/comptes-initiaux.txt`.

### Secrets et réglages (facultatifs)

Tout ce qui est secret reste dans `./secrets` (monté **en lecture seule** dans le conteneur, jamais copié dans l'image) :

| Fichier | Contenu |
|---|---|
| `secrets/catalogue.json` | Le vrai catalogue d'offres de l'agence (`{ "offres": [...] }`). Absent : le CRM affiche le catalogue d'exemple fictif et le dit sur la page Offres. |
| `secrets/crm.env` | Les réglages, une ligne `NOM=valeur` : `CALCOM_API_KEY` (lecture des réservations Cal.com), `CRM_LIEN_RESERVATION` (le lien public de réservation), `CRM_JETON_DEMANDES` (le jeton de l'API des demandes du site, voir `API-DEMANDES.md`). |

Après avoir modifié l'un de ces fichiers : `docker compose restart crm`. Sans `CRM_JETON_DEMANDES`, la route des demandes du site reste
fermée (503) ; sans `CALCOM_API_KEY`, la synchronisation Cal.com se déclare « non configurée » au lieu de faire semblant.

## 3. Donner accès à l'équipe

Par défaut, le CRM n'écoute que sur `127.0.0.1` de la machine. La variable `CRM_BIND` choisit l'adresse sur laquelle il est publié ;
`CRM_PORT` le port (4100 par défaut). Dans les deux options, l'équipe se connecte avec **son compte** : le CRM refuse de démarrer
sur le réseau tant qu'aucun compte n'existe, et chaque page et chaque route vérifient la session et le rôle côté serveur.

### Option A : le réseau local de l'agence

1. Donnez à la machine une **adresse fixe** (réservation DHCP dans la box ou le routeur, de préférence). Sinon l'adresse change et
   le CRM ne démarre plus, ou plus à la bonne adresse.
2. Démarrez avec cette adresse : `CRM_BIND=192.168.1.20 docker compose up -d` (remplacez par l'adresse réelle ; pour que ce réglage
   survive aux redémarrages, mettez `CRM_BIND=192.168.1.20` dans un fichier `.env` à côté de `compose.yaml`, ignoré par Git).
3. Autorisez le port 4100 dans le pare-feu de la machine, **pour le réseau privé seulement** (Windows : choisissez « Réseau privé »
   quand le pare-feu pose la question).
4. Chaque personne ouvre `http://192.168.1.20:4100` sur le même réseau.

À savoir : sur le réseau local, la connexion est en **HTTP non chiffré**. Mots de passe et données circulent en clair pour quiconque
est branché sur ce réseau (Wi-Fi invités compris, si la machine y est). Acceptable sur un réseau de bureau que l'on maîtrise ;
à éviter sur un Wi-Fi partagé. Ne mettez pas `CRM_BIND=0.0.0.0` sauf si la machine n'a que ce réseau.

### Option B : Tailscale (équipe à distance, chiffré)

Tailscale relie les appareils de l'équipe dans un réseau privé chiffré (WireGuard), sans ouvrir de port sur la box. Le CRM n'est
visible que par les appareils de ce réseau.

1. **Le directeur** crée le compte Tailscale (tailscale.com) et le réseau privé (« tailnet »). Au 8 décembre 2026, la documentation de
   Tailscale indique que son forfait gratuit « Personal » admet 6 utilisateurs dans un tailnet ; vérifiez sur tailscale.com/pricing
   le forfait et ses conditions d'usage (usage professionnel) au moment de vous inscrire, car ils peuvent changer.
2. Installez Tailscale sur la machine du CRM et connectez-la. Relevez son adresse : `tailscale ip -4` (une adresse en `100.x.y.z`).
3. **Le directeur invite** chaque membre de l'équipe depuis la console d'administration Tailscale ; chaque personne installe Tailscale sur
   son poste et accepte l'invitation.
4. Démarrez le CRM sur l'adresse Tailscale : `CRM_BIND=100.x.y.z docker compose up -d` (là aussi, un fichier `.env` rend le réglage durable).
5. L'équipe ouvre `http://100.x.y.z:4100`, ou le nom de la machine si le « MagicDNS » de Tailscale est actif.

À savoir : le trafic est chiffré par Tailscale, mais l'adresse du CRM reste en `http` pour le navigateur. Si Tailscale n'est pas encore
connecté quand Docker démarre (au démarrage de la machine), la publication sur cette adresse peut échouer : relancez alors
`docker compose up -d` une fois Tailscale connecté (ce cas n'a pas été essayé, voir la fin du document).

### Comparaison

| | A. Réseau local | B. Tailscale |
|---|---|---|
| Coût | aucun | gratuit dans les limites du forfait « Personal » (à vérifier) |
| Accès à distance | non : il faut être sur le réseau de l'agence | oui, de partout, par un appareil enrôlé |
| Chiffrement | aucun (HTTP) | oui, entre les appareils |
| Ce que le directeur fait | réserver une adresse, régler le pare-feu | créer le compte Tailscale, inviter, installer sur chaque poste |
| Compte chez un tiers | non | oui (Tailscale) |
| Risque principal | un appareil malveillant du réseau lit les mots de passe | dépendance à Tailscale ; un appareil enrôlé et volé voit la page de connexion |
| Reste protégé par | les comptes du CRM | les comptes du CRM, plus l'invitation Tailscale |

Les deux peuvent coexister (publier sur l'adresse Tailscale suffit à l'équipe distante ; le réseau local n'a alors pas besoin d'être ouvert).
Le choix revient au directeur.

## 4. Sauvegarde et restauration

Les données sont dans **deux bases SQLite** : celle du CRM (entreprises, contacts, opportunités, journal, projets…) et celle des
comptes (identifiants, mots de passe hachés, sessions). Elles vivent dans les volumes Docker `crm-data` et `crm-comptes`.
**Un volume Docker n'est pas une sauvegarde** : si le disque tombe, tout tombe avec.

Le script `scripts/sauvegarde.mjs` copie les deux bases **à chaud** (le CRM peut continuer à servir pendant la copie) avec l'API de
sauvegarde de SQLite, contrôle chaque copie (`integrity_check`) et écrit un `MANIFESTE.json` (taille et empreinte SHA-256).

### Sauvegarder

```bash
docker compose exec -T crm node scripts/sauvegarde.mjs sauvegarder /sauvegardes
```

La sauvegarde est écrite dans le volume `crm-sauvegardes`, dans un dossier daté (`sauvegarde-AAAAMMJJ-HHMMSS`). **Copiez-la ensuite hors
de la machine** (disque externe, autre ordinateur) :

```bash
docker compose cp crm:/sauvegardes/. ./sauvegardes-hote
```

Pour planifier : une tâche (planificateur de tâches Windows, `cron` sous Linux) qui lance ces deux commandes chaque nuit, depuis le dossier
du dépôt. Rien n'efface les anciennes sauvegardes ; supprimez les plus vieilles de temps en temps.

### Vérifier une sauvegarde (sans rien modifier)

```bash
docker compose exec -T crm node scripts/sauvegarde.mjs verifier /sauvegardes/sauvegarde-AAAAMMJJ-HHMMSS
```

### Restaurer

La restauration **remplace les deux bases** (donc aussi les comptes et mots de passe, tels qu'ils étaient à l'heure de la sauvegarde). Le
CRM doit être **arrêté** :

```bash
docker compose stop crm
docker compose run --rm --no-deps --entrypoint node crm scripts/sauvegarde.mjs restaurer /sauvegardes/sauvegarde-AAAAMMJJ-HHMMSS --oui
docker compose up -d
```

Le script vérifie tout avant de toucher à quoi que ce soit (empreintes, intégrité) et refuse une sauvegarde altérée. L'ancien contenu est
conservé à côté des bases, dans un dossier `avant-restauration-<date>/` (dans `/app/data` et `/app/.crm-comptes` du conteneur), au cas où.
Pour restaurer une sauvegarde qui vient d'ailleurs, remettez d'abord le dossier dans le volume :
`docker compose cp ./sauvegardes-hote/sauvegarde-AAAAMMJJ-HHMMSS crm:/sauvegardes/`.

Hors Docker (`npm start`) : `npm run sauvegarde -- sauvegarder <dossier>` fait la même chose, avec les chemins habituels (`data/glados.db`,
`.crm-comptes/comptes.db`).

## 5. Vivre avec

- **Arrêter / relancer** : `docker compose stop`, puis `docker compose up -d`. Les données et les mots de passe survivent, y compris à
  `docker compose down`. **N'utilisez jamais `docker compose down -v`** : `-v` supprime les volumes, donc toutes les données.
- **Mettre à jour** : faites une sauvegarde, puis `git pull`, `docker compose build`, `docker compose up -d`. Les migrations de bases
  s'appliquent seules au démarrage.
- **Logs** : `docker compose logs -f crm`. Si le conteneur redémarre en boucle avec le message « Le CRM refuse d'écouter… » : aucun compte
  n'existe encore (étape 4).
- **Mot de passe oublié** : un admin le réinitialise dans Réglages. Si c'est le seul admin qui l'a perdu : restaurez une sauvegarde, ou
  recréez un compte avec un autre identifiant (`CRM_COMPTES=... docker compose run --rm comptes`).

## 6. Risques à connaître

1. **La machine est le point unique de défaillance** : panne, vol, disque mort. Seule la sauvegarde copiée ailleurs protège les données.
2. **HTTP sur le réseau local** (option A) : voir plus haut.
3. **Limite de tentatives de connexion partagée** : derrière Docker, le CRM voit toutes les connexions comme venant d'un seul poste
   (aucun proxy ne lui transmet l'adresse du client). Huit essais ratés en une minute bloquent donc la connexion pour tout le monde
   jusqu'à la fin de cette minute. Gênant, pas dangereux.
4. **Une seule instance** : les automatisations (Cal.com, 3 jours sans action, brief) tournent avec `GLADOS_CRON=1` ; ne lancez jamais deux
   conteneurs sur les mêmes données.
5. **Secrets** : `secrets/` contient les mots de passe initiaux et les clés. Ne le copiez pas dans un dépôt, un message ou un nuage non
   chiffré. Les sauvegardes contiennent les données de prospection et les comptes : protégez-les de la même façon.
6. **Les demandes du site** ne peuvent atteindre le CRM que si vous décidez de leur ouvrir un chemin (par exemple Tailscale). Tant que
   rien n'est fait, le CRM ne reçoit aucune demande du site.

## 7. Ce que le directeur doit faire lui-même

- Choisir la machine, et la régler pour qu'elle reste allumée.
- Installer Docker et lancer les commandes de la section 2.
- Option A : réserver une adresse fixe, régler le pare-feu. Option B : créer le compte Tailscale, inviter l'équipe.
- Remettre leur mot de passe initial aux personnes, puis supprimer `secrets/comptes-initiaux.txt`.
- Déposer, s'il le veut, `secrets/catalogue.json` (le vrai catalogue) et `secrets/crm.env` (clés).
- Planifier la sauvegarde et la copier hors de la machine.

## Ce qui a été vérifié, et ce qui ne l'a pas été

Vérifié (projet Compose jetable, port libre, comptes de démonstration, rien d'existant touché ; journaux dans `livrables/` de l'agent) :
construction de l'image ; création des 3 comptes ; démarrage et sonde de santé ; connexion des 3 rôles avec changement de mot de passe
imposé ; droits (403 sur `/equipe`, `/finances`, `/setup` et leurs routes pour « Prospection et RDV », 200 pour l'admin ; aucun montant
d'offre livré à un prospecteur) ; arrêt par `down` puis relance sans perte (données et mots de passe changés) ; sauvegarde à chaud,
écriture après la sauvegarde, arrêt, restauration, relance : la donnée écrite après la sauvegarde disparaît, celle d'avant reste ;
publication sur une adresse du réseau local (connexion par cette adresse depuis la machine elle-même) ; refus de démarrer sans compte ;
lecture de `crm.env` monté en lecture seule (route des demandes du site : 401, 400, 201, rejeu sans doublon) ; construction et
démarrage de l'image ARM64 (émulée).

**Non vérifié** : Tailscale (rien n'est installé ni créé chez un tiers) ; l'accès depuis un autre appareil du réseau local (pare-feu
de la machine) ; un démarrage à froid de la machine avec Tailscale lent à se connecter ; un ARM64 matériel (seule l'émulation a été essayée).

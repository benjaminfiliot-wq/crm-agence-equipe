/**
 * L'agence fictive du mode démo : une équipe de
 * trois personnes désignées par leur grade (un directeur, admin, un chef de projet et un commercial, prospecteurs), vingt
 * prospects de deux niches d'exemple inventés, des appels, des RDV, un journal d'activité et un journal des étapes, deux
 * projets et des paiements. Tout est marqué « DÉMO » : colonne `demo = 1` et nom suffixé
 * « (DÉMO) ». Les numéros sont dans la plage 01 99 00 xx xx réservée par l'ARCEP aux
 * œuvres de fiction, les adresses en `.invalid`, les montants manifestement fictifs (1 111, 2 222…). Aucune personne ni
 * entreprise réelle, et AUCUN nom de personne, même fictif : les personnes portent un grade (équipe) ou une fonction (contacts).
 *
 * L'équipe de la démo : les comptes du CRM quand il y en a (le premier admin et les deux
 * premiers prospecteurs), sinon `directeur`, `chef-projet` et `commercial`. Ainsi la démo marche avec les
 * vrais comptes de l'installation sans qu'aucun nom réel soit écrit dans le dépôt.
 *
 * Toutes les dates sont relatives à `now` : la démo est reconstruite chaque
 * semaine (lib/demo/store.ts), la liste du jour a donc toujours des lignes.
 * N'écrit que dans demo-data/ (assertSeedTarget dans buildDemoStore).
 */
import type { GladosDb } from '@/lib/db';
import type { ActionJournal, EtapeLivraison, EtapeVente, ObjetJournal, StatutProspection, StatutRdv, ResultatAppel } from '@/lib/agence/referentiel';
import { ETAPES_LIVRAISON_LABELS, ETAPES_VENTE_LABELS, RESULTATS_APPEL_LABELS } from '@/lib/agence/referentiel';
import { listerComptes } from '@/lib/comptes';
import { catalogueActif } from '@/lib/agence/catalogue-source';

/**
 * Un emplacement du catalogue en service : `A1`…`A5` = niveaux 1 à 5 de la première niche « sur mesure », `B1`…`B5` ceux de la
 * seconde, `outil` = l'offre phare de l'outil. La démo suit ainsi le catalogue de l'agence (CRM_CATALOGUE) comme l'exemple.
 */
type Emplacement = `${'A' | 'B'}${1 | 2 | 3 | 4 | 5}` | 'outil';
function codeOffre(e: Emplacement | null): string | null {
  if (!e) return null;
  const offres = catalogueActif().offres;
  if (e === 'outil') return offres.filter((o) => o.palier === 'outil')[1]?.code ?? null;
  const sm = offres.filter((o) => o.palier === 'sur_mesure');
  return sm[(e[0] === 'A' ? 0 : 5) + Number(e[1]) - 1]?.code ?? null;
}

const D = ' (DÉMO)';
const JOUR = 86_400_000;

type E = [id: string, nom: string, niche: 'Niche A' | 'Niche B', ville: string, taille: string, statut: StatutProspection, proprietaire: string];

const ENTREPRISES: E[] = [
  ['e01', 'Menuiserie Delorme', 'Niche A', 'Annecy', '8 salariés', 'interesse', 'chef-projet'],
  ['e02', 'Plomberie Arnaud', 'Niche A', 'Chambéry', '4 salariés', 'a_appeler', 'chef-projet'],
  ['e03', 'Charpentes Ribeiro', 'Niche A', 'Grenoble', '12 salariés', 'rappel', 'chef-projet'],
  ['e04', 'Électricité Fabre', 'Niche A', 'Valence', '6 salariés', 'a_appeler', 'commercial'],
  ['e05', 'Maçonnerie Lemaire', 'Niche A', 'Lyon', '15 salariés', 'appele', 'commercial'],
  ['e06', 'Couverture Benoît', 'Niche A', 'Annemasse', '3 salariés', 'pas_interesse', 'chef-projet'],
  ['e07', 'Peinture Carpentier', 'Niche A', 'Aix-les-Bains', '5 salariés', 'a_appeler', 'commercial'],
  ['e08', 'Carrelage Moulin', 'Niche A', 'Bourg-en-Bresse', '7 salariés', 'ne_plus_appeler', 'chef-projet'],
  ['e09', 'Chauffage Perrin', 'Niche A', 'Voiron', '9 salariés', 'rappel', 'commercial'],
  ['e10', 'Paysages Garnier', 'Niche A', 'Thonon', '6 salariés', 'a_appeler', 'chef-projet'],
  ['e11', 'Négoce Vasseur', 'Niche B', 'Saint-Étienne', '40 salariés', 'interesse', 'commercial'],
  ['e12', 'Quincaillerie Brunet', 'Niche B', 'Clermont-Ferrand', '22 salariés', 'a_appeler', 'commercial'],
  ['e13', 'Fabrications Marchand', 'Niche B', 'Oyonnax', '35 salariés', 'rappel', 'chef-projet'],
  ['e14', 'Distribution Royer', 'Niche B', 'Mâcon', '18 salariés', 'appele', 'chef-projet'],
  ['e15', 'Emballages Rolland', 'Niche B', 'Roanne', '28 salariés', 'a_appeler', 'commercial'],
  ['e16', 'Ferronnerie Picard', 'Niche B', 'Vienne', '11 salariés', 'a_appeler', 'chef-projet'],
  ['e17', 'Matériaux Gauthier', 'Niche B', 'Albertville', '24 salariés', 'interesse', 'directeur'],
  ['e18', 'Bois Fontaine', 'Niche B', 'Cluses', '16 salariés', 'pas_interesse', 'commercial'],
  ['e19', 'Outillage Chevalier', 'Niche B', 'Romans', '20 salariés', 'a_appeler', 'commercial'],
  ['e20', 'Pièces Lambert', 'Niche B', 'Bellegarde', '13 salariés', 'rappel', 'chef-projet'],
];

/** [id, entreprise, fonction, statut, propriétaire, prochain rappel en jours (négatif = passé), tentatives]. Aucun nom de personne, même fictif : un contact est désigné par sa fonction et son entreprise. */
type C = [string, string, string, StatutProspection, string, number | null, number];

const CONTACTS: C[] = [
  ['c01', 'e01', 'Gérante', 'interesse', 'chef-projet', null, 3],
  ['c02', 'e02', 'Artisan plombier', 'a_appeler', 'chef-projet', null, 0],
  ['c03', 'e03', 'Co-gérante', 'rappel', 'chef-projet', -2, 2],
  ['c04', 'e03', 'Chef de chantier', 'rappel', 'chef-projet', 0, 1],
  ['c05', 'e04', 'Gérant', 'a_appeler', 'commercial', null, 0],
  ['c06', 'e05', 'Assistante de direction', 'appele', 'commercial', null, 1],
  ['c07', 'e06', 'Artisan couvreur', 'pas_interesse', 'chef-projet', null, 2],
  ['c08', 'e07', 'Gérante', 'a_appeler', 'commercial', null, 0],
  ['c09', 'e08', 'Gérant', 'a_appeler', 'chef-projet', null, 1],
  ['c10', 'e08', 'Secrétariat', 'a_appeler', 'chef-projet', null, 0],
  ['c11', 'e09', 'Gérant', 'rappel', 'commercial', -1, 2],
  ['c12', 'e10', 'Gérante', 'a_appeler', 'chef-projet', null, 0],
  ['c13', 'e11', 'Responsable achats', 'interesse', 'commercial', null, 4],
  ['c14', 'e12', 'Directrice', 'a_appeler', 'commercial', null, 0],
  ['c15', 'e13', 'Directeur commercial', 'rappel', 'chef-projet', 1, 1],
  ['c16', 'e14', 'Responsable ADV', 'appele', 'chef-projet', null, 2],
  ['c17', 'e15', 'Gérant', 'a_appeler', 'commercial', null, 0],
  ['c18', 'e16', 'Gérante', 'a_appeler', 'chef-projet', null, 0],
  ['c19', 'e16', 'Atelier', 'ne_plus_appeler', 'chef-projet', null, 2],
  ['c20', 'e17', 'Directrice financière', 'interesse', 'directeur', null, 2],
  ['c21', 'e18', 'Gérant', 'pas_interesse', 'commercial', null, 3],
  ['c22', 'e19', 'Responsable logistique', 'a_appeler', 'commercial', null, 0],
  ['c23', 'e20', 'Gérant', 'rappel', 'chef-projet', -3, 3],
  ['c24', 'e05', 'Gérant', 'a_appeler', 'commercial', null, 0],
];

/** [id, contact, emplacement d'offre (voir `codeOffre`), étape, montant estimé, prochaine action, dans n jours (null = aucune), réponse en attente] */
type O = [string, string, Emplacement | null, EtapeVente, number | null, string | null, number | null, boolean];
const OPPORTUNITES: O[] = [
  ['o01', 'c01', 'A2', 'proposition', 2222, 'Relancer sur la proposition', 0, false],
  ['o02', 'c13', 'B2', 'cadrage', 1111, 'Atelier de cadrage avec l’ADV', 2, true],
  ['o03', 'c20', 'B3', 'decision', 3333, 'Réponse du comité de direction', 5, false],
  ['o04', 'c06', 'A1', 'echange', null, null, null, false],
  ['o05', 'c16', 'B1', 'decouverte', null, 'Rendez-vous de découverte', 1, true],
  ['o06', 'c03', 'A3', 'contact', null, 'Rappeler après le chantier', -2, false],
  ['o07', 'c07', 'A1', 'perdu', null, null, null, false],
  ['o08', 'c21', 'B2', 'pas_maintenant', null, 'Recontacter au printemps', 120, false],
  ['o09', 'c01', 'outil', 'gagne', 444, null, null, false],
  ['o10', 'c13', 'A4', 'qualification', null, null, null, false],
];

/** [id, contact, opportunité, titre, début en jours (+ heure), statut, pris par, pris il y a n jours] */
type R = [string, string, string | null, string, number, number, StatutRdv, string, number];
const RDV: R[] = [
  ['r01', 'c16', 'o05', 'Découverte : commandes et ADV', 1, 10, 'prevu', 'chef-projet', 1],
  ['r02', 'c13', 'o02', 'Cadrage commandes vers ERP', 2, 14, 'prevu', 'commercial', 0],
  ['r03', 'c01', 'o01', 'Présentation de la proposition', -3, 9, 'honore', 'chef-projet', 6],
  ['r04', 'c11', null, 'Découverte : chauffage et devis', -1, 16, 'absent', 'commercial', 2],
  ['r05', 'c20', 'o03', 'Comité de direction', 5, 11, 'prevu', 'directeur', 0],
  ['r06', 'c06', 'o04', 'Échange téléphonique', -6, 15, 'annule', 'commercial', 8],
];

const RESULTATS: ResultatAppel[] = ['sans_reponse', 'messagerie', 'barrage', 'echange', 'sans_reponse', 'messagerie'];

/** L'équipe de la démo : les comptes du CRM quand il y en a, sinon des identifiants fictifs. */
export function equipeDemo(): Record<'directeur' | 'chef-projet' | 'commercial', string> {
  const actifs = listerComptes().filter((c) => c.actif);
  const admin = actifs.find((c) => c.role === 'admin')?.identifiant;
  const prospecteurs = actifs.filter((c) => c.role === 'prospection-rdv').map((c) => c.identifiant);
  return { directeur: admin ?? 'directeur', 'chef-projet': prospecteurs[0] ?? 'chef-projet', commercial: prospecteurs[1] ?? prospecteurs[0] ?? 'commercial' };
}

const CHEMIN_VENTE: EtapeVente[] = ['qualification', 'contact', 'echange', 'decouverte', 'cadrage', 'proposition', 'decision', 'gagne'];

/** Les étapes que traverse une opportunité fictive pour arriver à son étape actuelle (le journal des étapes de la démo). */
function cheminDemo(etape: EtapeVente): EtapeVente[] {
  const cible = etape === 'perdu' ? 'echange' : etape === 'pas_maintenant' ? 'contact' : etape;
  const chemin = CHEMIN_VENTE.slice(0, CHEMIN_VENTE.indexOf(cible) + 1);
  if (etape === 'perdu' || etape === 'pas_maintenant') chemin.push(etape);
  return chemin;
}

export function seedAgenceDemo(db: GladosDb, now = new Date(), equipe: Record<'directeur' | 'chef-projet' | 'commercial', string> = equipeDemo()): { entreprises: number; contacts: number } {
  const a = db.agence;
  const W = (k: string) => (equipe as Record<string, string>)[k] ?? k;
  let jn = 0;
  const journal = (acteur: string, action: ActionJournal, objetType: ObjetJournal, objetId: string | null, resume: string, le: string) => {
    jn += 1;
    a.journal.upsert({ id: `demo-j${String(jn).padStart(4, '0')}`, le, acteur, action, objetType, objetId, resume, demo: true });
  };
  const iso = (jours: number, heure = 9) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + jours, heure, 0, 0).toISOString();
  const tel = (n: number) => `01 99 00 ${String(10 + n).padStart(2, '0')} ${String(20 + n).padStart(2, '0')}`;
  const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  a.transaction(() => {
    ENTREPRISES.forEach(([id, nom, niche, ville, taille, statut, proprietaire], i) => {
      a.entreprises.upsert({
        id: `demo-${id}`, nom: `${nom}${D}`, niche, taille, ville, telephone: tel(i), site: `https://${slug(nom)}.invalid`,
        palier: 'sur_mesure', notes: statut === 'ne_plus_appeler' ? 'A demandé à ne plus être démarchée (opposition sur toute l’entreprise).' : '',
        statutProspection: statut, proprietaire: W(proprietaire), tentatives: statut === 'a_appeler' ? 0 : 1 + (i % 3), prochainRappel: null,
        sourceListe: niche === 'Niche A' ? 'Annuaire de la niche A (fictif)' : 'Salon de la niche B (fictif)',
        demo: true, creeLe: iso(-30 + i), majLe: iso(-(i % 7)),
      });
    });
    CONTACTS.forEach(([id, ent, fonction, statut, proprietaire, rappel, tentatives], i) => {
      const e = ENTREPRISES.find((x) => x[0] === ent)!;
      // Pas de prénom ni de nom de personne : la fonction tient lieu de prénom, l'entreprise de nom.
      a.contacts.upsert({
        id: `demo-${id}`, entrepriseId: `demo-${ent}`, prenom: fonction, nom: `${e[1]}${D}`, fonction, telephone: tel(30 + i),
        email: `${slug(fonction)}@${slug(e[1])}.invalid`, notes: '', statutProspection: statut, proprietaire: W(proprietaire), tentatives,
        prochainRappel: rappel == null ? null : iso(rappel, rappel <= 0 ? 10 : 9), sourceListe: e[2] === 'Niche A' ? 'Annuaire de la niche A (fictif)' : 'Salon de la niche B (fictif)',
        demo: true, creeLe: iso(-28 + (i % 10)), majLe: iso(-(i % 5)),
      });
    });
    for (const [id, contact, offre, etape, montant, action, dans, attente] of OPPORTUNITES) {
      const c = CONTACTS.find((x) => x[0] === contact)!;
      const e = ENTREPRISES.find((x) => x[0] === c[1])!;
      const auteurOpp = W(c[4]);
      const majJours = -(Number(id.slice(1)) % 6);
      const opp = a.opportunites.upsert({
        id: `demo-${id}`, titre: `${e[1]}${D}`, entrepriseId: `demo-${c[1]}`, contactId: `demo-${contact}`, offreCode: codeOffre(offre), etape,
        montantEstime: montant, prochaineAction: action, prochaineActionLe: dans == null ? null : iso(dans, 11), reponseEnAttente: attente,
        proprietaire: W('directeur'), auteur: auteurOpp, source: 'Prospection téléphonique', demo: true, creeLe: iso(-25), majLe: iso(majJours),
      });
      // Journal des étapes : une ligne par étape traversée, du jour de création au dernier changement.
      const chemin = cheminDemo(etape);
      const debut = Date.parse(iso(-25));
      const fin = Date.parse(iso(majJours));
      chemin.forEach((vers, k) => {
        const le = new Date(debut + ((fin - debut) * k) / Math.max(1, chemin.length - 1)).toISOString();
        const par = k < 3 ? auteurOpp : W('directeur');
        a.etapes.upsert({ id: `demo-et-${id}-${k}`, opportuniteId: opp.id, de: k === 0 ? null : chemin[k - 1], vers, par, le, origine: 'reel', demo: true });
        journal(par, k === 0 ? 'opportunite_cree' : 'opportunite_etape', 'opportunite', opp.id,
          k === 0 ? `Opportunité « ${opp.titre} » créée à l’étape ${ETAPES_VENTE_LABELS[vers]}` : `« ${opp.titre} » : ${ETAPES_VENTE_LABELS[chemin[k - 1]]} → ${ETAPES_VENTE_LABELS[vers]}`, le);
      });
    }
    // Une demande « Entreprise » reçue du site : opportunité en qualification attribuée au directeur, auteur « site » (le prospecteur du contact ne la voit pas).
    {
      const e = ENTREPRISES.find((x) => x[0] === 'e12')!;
      const recue = iso(0, 8);
      const opp = a.opportunites.upsert({
        id: 'demo-o11', titre: `${e[1]}${D}`, entrepriseId: 'demo-e12', contactId: 'demo-c14', offreCode: null, etape: 'qualification', montantEstime: null,
        prochaineAction: 'Répondre à la demande reçue du site', prochaineActionLe: recue, reponseEnAttente: true, proprietaire: W('directeur'), auteur: 'site',
        source: 'Demande du site', demo: true, creeLe: recue, majLe: recue,
      });
      a.etapes.upsert({ id: 'demo-et-o11-0', opportuniteId: opp.id, de: null, vers: 'qualification', par: 'site', le: recue, origine: 'reel', demo: true });
      a.demandes.upsert({
        id: 'demo-d1', recueLe: recue, entrepriseId: 'demo-e12', contactId: 'demo-c14', opportuniteId: opp.id, origine: 'site-entreprise',
        message: 'Nous recevons nos commandes par e-mail et les ressaisissons à la main : pouvez-vous nous rappeler ? (message fictif)', demo: true,
      });
      journal('site', 'demande', 'demande', 'demo-d1', `Demande du site : « ${opp.titre} »`, recue);
    }
    // Deux tâches de suivi : une automatique (3 jours sans action) pour le directeur, une saisie à la main par le chef de projet.
    a.taches.upsert({ id: 'demo-t1', titre: `Relancer « Maçonnerie Lemaire${D} » : aucune prochaine action depuis 4 jours`, responsable: W('directeur'), opportuniteId: 'demo-o04', origine: 'sans_action_3j', creeLe: iso(-1, 8), echeance: null, faiteLe: null, demo: true });
    a.taches.upsert({ id: 'demo-t2', titre: 'Préparer la relance de la proposition', responsable: W('chef-projet'), opportuniteId: 'demo-o01', origine: 'manuelle', creeLe: iso(-1, 14), echeance: iso(1, 10), faiteLe: null, demo: true });
    journal('systeme', 'tache_cree', 'tache', 'demo-t1', 'Tâche pour le directeur : « Maçonnerie Lemaire » sans prochaine action depuis 4 jours', iso(-1, 8));
    for (const [id, contact, opp, titre, jours, heure, statut, par, prisIlYa] of RDV) {
      a.rdv.upsert({
        id: `demo-${id}`, contactId: `demo-${contact}`, opportuniteId: opp ? `demo-${opp}` : null, titre: `${titre}${D}`,
        debut: iso(jours, heure), statut, prisPar: W(par), prisLe: iso(-prisIlYa, 15), responsable: W('directeur'), source: 'manuel', uidCalcom: null, notes: '', demo: true,
      });
      journal(W(par), 'rdv_cree', 'rdv', `demo-${id}`, `RDV « ${titre}${D} » le ${iso(jours, heure).slice(0, 10)}`, iso(-prisIlYa, 15));
    }
    // Un historique d'appels sur deux semaines, par les deux prospecteurs.
    let n = 0;
    CONTACTS.filter((c) => c[6] > 0).forEach(([id, ent, , statut, proprietaire, , tentatives]) => {
      for (let t = 0; t < tentatives; t += 1) {
        n += 1;
        const dernier = t === tentatives - 1;
        const resultat: ResultatAppel = dernier && statut === 'interesse' ? 'rdv'
          : dernier && statut === 'pas_interesse' ? 'pas_interesse'
          : dernier && statut === 'ne_plus_appeler' ? 'ne_plus_appeler'
          : dernier && statut === 'appele' ? 'echange' : RESULTATS[n % RESULTATS.length];
        const leAppel = iso(-(tentatives - t) * 2 - (n % 2), 9 + (n % 8));
        const c0 = CONTACTS.find((x) => x[0] === id)!;
        journal(W(proprietaire), 'appel', 'contact', `demo-${id}`, `Appel à ${c0[2]} de ${ENTREPRISES.find((x) => x[0] === ent)![1]}${D} : ${RESULTATS_APPEL_LABELS[resultat]}`, leAppel);
        a.activites.upsert({
          id: `demo-a${String(n).padStart(3, '0')}`, type: 'appel', contactId: `demo-${id}`, entrepriseId: `demo-${ent}`, opportuniteId: null,
          auteur: W(proprietaire), responsable: W(proprietaire), resultat, dureeMinutes: resultat === 'echange' || resultat === 'rdv' ? 6 + (n % 9) : 1,
          notes: resultat === 'barrage' ? 'Standard : rappeler en fin de matinée.' : '', rappelLe: null,
          le: leAppel, demo: true,
        });
      }
    });
    // Deux appels passés aujourd'hui, pour que « Aujourd'hui » ait de l'activité.
    a.activites.upsert({ id: 'demo-a900', type: 'appel', contactId: 'demo-c16', entrepriseId: 'demo-e14', opportuniteId: 'demo-o05', auteur: W('chef-projet'), responsable: W('chef-projet'), resultat: 'echange', dureeMinutes: 8, notes: 'Intéressée par l’audit des bons de commande.', rappelLe: null, le: iso(0, 9), demo: true });
    a.activites.upsert({ id: 'demo-a901', type: 'appel', contactId: 'demo-c09', entrepriseId: 'demo-e08', opportuniteId: null, auteur: W('chef-projet'), responsable: W('chef-projet'), resultat: 'ne_plus_appeler', dureeMinutes: 1, notes: 'Opposition de l’entreprise : plus aucun appel.', rappelLe: null, le: iso(-1, 11), demo: true });

    // Livraison : deux projets , dont un bloqué.
    const projets: [string, string, string, Emplacement, EtapeLivraison, boolean, string | null][] = [
      ['p01', 'Assistant d’accueil des demandes', 'e01', 'A2', 'prototype', false, null],
      ['p02', 'Connexion des commandes au logiciel de gestion', 'e11', 'B2', 'recette', true, 'En attente des accès au logiciel du client'],
    ];
    for (const [id, nom, ent, offre, etape, bloque, motif] of projets) {
      a.projets.upsert({
        id: `demo-${id}`, nom: `${nom}${D}`, entrepriseId: `demo-${ent}`, opportuniteId: null, offreCode: codeOffre(offre), etape, bloque, motifBlocage: motif,
        debut: iso(-40), finPrevue: iso(30), demo: true, creeLe: iso(-40), majLe: iso(-1),
      });
    }
    // Journal des changements d'étape des projets : une ligne par étape traversée, du début à l'étape actuelle.
    const CHEMIN_LIVRAISON: EtapeLivraison[] = ['prerequis', 'plan', 'prototype', 'tests', 'recette', 'production', 'stabilisation', 'maintenance'];
    for (const [id, nom, , , etape] of projets) {
      const chemin = CHEMIN_LIVRAISON.slice(0, CHEMIN_LIVRAISON.indexOf(etape) + 1);
      chemin.forEach((vers, k) => {
        const le = iso(-40 + Math.round((39 * k) / Math.max(1, chemin.length)), 10);
        const par = W('directeur');
        a.etapesProjet.upsert({ id: `demo-ep-${id}-${k}`, projetId: `demo-${id}`, de: k === 0 ? null : chemin[k - 1], vers, par, le, origine: 'reel', demo: true });
        journal(par, k === 0 ? 'projet_cree' : 'projet_etape', 'projet', `demo-${id}`, k === 0 ? `Projet « ${nom}${D} » créé à l’étape ${ETAPES_LIVRAISON_LABELS[vers]}` : `« ${nom}${D} » : ${ETAPES_LIVRAISON_LABELS[chemin[k - 1]]} → ${ETAPES_LIVRAISON_LABELS[vers]}`, le);
      });
    }
    const jalons: [string, string, string, number, boolean][] = [
      ['j01', 'p01', 'Plan validé', -20, true], ['j02', 'p01', 'Prototype en test chez le client', 5, false], ['j03', 'p01', 'Recette', 20, false],
      ['j04', 'p02', 'Connecteur ERP en préproduction', -10, true], ['j05', 'p02', 'Recette des 50 bons de commande', 3, false], ['j06', 'p02', 'Mise en production', 25, false],
    ];
    for (const [id, p, titre, jours, fait] of jalons) a.jalons.upsert({ id: `demo-${id}`, projetId: `demo-${p}`, titre, echeance: iso(jours), fait, demo: true });

    // Finances (admin seulement) : paiements, abonnements, coûts.
    const paiements: [string, string | null, string, string, number, number, number | null, boolean][] = [
      ['pa1', 'p01', 'e01', 'Acompte', 1111, -35, -33, false],
      ['pa2', 'p01', 'e01', 'Deuxième échéance', 2222, -5, null, true],
      ['pa3', 'p02', 'e11', 'Acompte', 3333, -30, -29, false],
      ['pa4', null, 'e01', 'Abonnement de l’outil (mois)', 111, -2, -2, false],
    ];
    for (const [id, p, ent, libelle, montant, du, paye, verif] of paiements) {
      a.paiements.upsert({ id: `demo-${id}`, projetId: p ? `demo-${p}` : null, entrepriseId: `demo-${ent}`, libelle: `${libelle}${D}`, montant, duLe: iso(du), payeLe: paye == null ? null : iso(paye), aVerifier: verif, demo: true });
    }
    a.abonnements.upsert({ id: 'demo-ab1', entrepriseId: 'demo-e01', offreCode: codeOffre('outil'), mensuel: 111, debut: iso(-60), fin: null, statut: 'actif', demo: true });
    a.abonnements.upsert({ id: 'demo-ab2', entrepriseId: 'demo-e11', offreCode: codeOffre('B2'), mensuel: 2222, debut: iso(-20), fin: null, statut: 'actif', demo: true });
    const couts: [string, string | null, string, number, number][] = [
      ['co1', 'p01', 'Téléphonie et numéro dédié', 111, -30], ['co2', 'p01', 'Modèle de langage (consommation)', 222, -3],
      ['co3', 'p02', 'Hébergement de l’automatisation', 333, -15], ['co4', null, 'Outils de l’agence', 444, -10],
    ];
    for (const [id, p, libelle, montant, le] of couts) a.couts.upsert({ id: `demo-${id}`, projetId: p ? `demo-${p}` : null, libelle: `${libelle}${D}`, montant, le: iso(le), demo: true });
    a.incidents.upsert({ id: 'demo-i1', projetId: 'demo-p02', titre: `Doublon de bon de commande${D}`, gravite: 'moyenne', details: 'Un bon reçu deux fois par e-mail a créé deux lignes ; contrôle d’unicité ajouté.', ouvertLe: iso(-4), closLe: null, demo: true });
    a.partenaires.upsert({ id: 'demo-pt1', nom: `Intégrateur ERP Alpin${D}`, type: 'Intégrateur ERP', entrepriseId: null, notes: 'Accès ERP du négoce.', demo: true });
    a.partenaires.upsert({ id: 'demo-pt2', nom: `Studio Graphique Nord${D}`, type: 'Sous-traitant design', entrepriseId: null, notes: '', demo: true });
    a.diagnostics.upsert({ id: 'demo-dg1', opportuniteId: 'demo-o02', conclusions: 'Les bons arrivent par e-mail en PDF ; 60 % de saisie manuelle dans l’ERP.', le: iso(-6), demo: true });
    // Connaissances : provenance, date, statut et révision .
    const connaissances: [string, string, string, string, 'declaration' | 'hypothese' | 'decision'][] = [
      ['k1', 'Les artisans rappellent surtout entre 12 h et 14 h', 'Notes d’appels de l’équipe, deux semaines (fictif)', 'Constat sur 40 appels ; à confirmer.', 'hypothese'],
      ['k2', 'Le sur mesure se chiffre sur devis', 'Catalogue de l’agence', 'Pas de fourchette pour le sur mesure : « sur devis selon le besoin ».', 'decision'],
      ['k3', 'Les négoces reçoivent leurs bons en PDF par e-mail', 'Diagnostic Négoce Vasseur (fictif)', 'Point d’entrée d’une offre sur mesure de la niche B.', 'declaration'],
      ['k4', 'Les montants des propositions ne viennent pas d’un modèle', 'Règle de l’agence', 'Jamais un montant généré par un modèle.', 'decision'],
    ];
    connaissances.forEach(([id, titre, provenance, contenu, statut], i) => {
      a.connaissances.upsert({ id: `demo-${id}`, titre: `${titre}${D}`, contenu, provenance, observeLe: iso(-10 + i), statut, couverture: null, revision: 1, demo: true });
    });
  });
  return { entreprises: ENTREPRISES.length, contacts: CONTACTS.length };
}

/**
 * Les automatisations de l'agence (phase A2), dans l'application : pas de n8n obligatoire.
 * Chacune écrit au journal (`agence_journal`) et se lance par l'ordonnanceur existant (lib/cron-runner.ts, via
 * `JOBS_AGENCE`) ou par une route protégée. Aucun modèle de langage : des règles lisibles, des montants jamais devinés.
 *
 *   - demande « Entreprise » du site  → entreprise + contact + opportunité en « Qualification » (admin), alerte dans « Aujourd'hui »
 *   - 3 jours sans prochaine action   → une tâche pour le responsable de l'opportunité
 *   - brief du matin                  → une ligne de journal par personne et par jour (la page le recalcule en direct)
 *   - Cal.com                         → appliquerReservations (lib/agence/service.ts)
 */
import { listerComptes } from '@/lib/comptes';
import { isFilming } from '@/lib/demo-mode';
import { calcomKey, pullReservations, reservationsDemo } from '@/lib/connectors/calcom';
import type { AgenceRepo } from '@/lib/db-ext/agence';
import { enOpposition } from './prospection';
import { adminParDefaut, appliquerReservations, creerOpportunite, journaliser, nouvelId, repo, trouverOuCreerContact, trouverOuCreerEntreprise } from './service';
import { dePersonne, contactEstA, estAdmin, opportuniteEstA, rdvEstA, tacheEstA, type Acteur } from './perimetre';
import { ETAPES_VENTE_OUVERTES } from './referentiel';
import { aRelancer, composerBrief, derniereActivite, resumeBrief, type Brief } from './suivi';
import type { Demande, Opportunite } from './schemas';

const JOUR = 86_400_000;

/** Les jours entiers écoulés entre deux instants. */
const joursEntre = (de: number, a: number) => Math.floor((a - de) / JOUR);

/* ── Demande « Entreprise » du site ───────────────────────────────────────── */

export type DemandeEntrante = {
  entreprise: string; prenom?: string; nom: string; fonction?: string; email: string; telephone?: string;
  niche?: string; taille?: string; ville?: string; site?: string; message?: string; origine?: string;
};

export type BilanDemande = { demandeId: string; entrepriseId: string; contactId: string; opportuniteId: string; entrepriseCreee: boolean; contactCree: boolean; opportuniteCreee: boolean; enOpposition: boolean };

/**
 * Une demande du site : retrouve ou crée l'entreprise et le contact (pas de doublon), puis crée l'opportunité à l'étape
 * « Qualification », attribuée à l'admin, avec auteur « site ». Si le contact a déjà une opportunité ouverte, elle est
 * conservée (aucun doublon) et marquée « réponse en attente ». L'alerte de « Aujourd'hui » vient de la ligne `agence_demandes`.
 * Un contact en opposition n'est PAS rappelé par ce biais : la demande est enregistrée, l'opposition reste (`enOpposition`).
 */
export function enregistrerDemande(d: DemandeEntrante, opts: { now?: Date; demo?: boolean } = {}, r: AgenceRepo = repo()): BilanDemande {
  const now = opts.now ?? new Date();
  const demo = opts.demo ?? isFilming();
  const admin = adminParDefaut();
  const prov = { acteur: 'site', now, demo, proprietaire: admin, sourceListe: 'Demande du site' };
  return r.transaction(() => {
    const e = trouverOuCreerEntreprise(r, { nom: d.entreprise, ville: d.ville ?? null, telephone: d.telephone ?? null, site: d.site ?? null, niche: d.niche ?? null, taille: d.taille ?? null }, prov);
    const c = trouverOuCreerContact(r, { entrepriseId: e.entreprise.id, prenom: d.prenom ?? '', nom: d.nom, fonction: d.fonction ?? null, email: d.email, telephone: d.telephone ?? null }, prov);
    const ouverte = r.opportunites.all('WHERE contact_id = ?', c.contact.id).find((o) => ETAPES_VENTE_OUVERTES.includes(o.etape));
    let opp: Opportunite;
    let creee = false;
    if (ouverte) {
      opp = r.opportunites.update(ouverte.id, { reponseEnAttente: true, majLe: now.toISOString() })!;
    } else {
      opp = creerOpportunite(r, {
        titre: e.entreprise.nom.slice(0, 200), entrepriseId: e.entreprise.id, contactId: c.contact.id, offreCode: null, etape: 'qualification', montantEstime: null,
        prochaineAction: 'Répondre à la demande reçue du site', prochaineActionLe: now.toISOString(), proprietaire: admin, auteur: 'site', source: 'Demande du site',
        reponseEnAttente: true, now, demo,
      });
      creee = true;
    }
    const entreprises = new Map(r.entreprises.all().map((x) => [x.id, x]));
    const opposition = enOpposition(c.contact, entreprises);
    const demande: Demande = r.demandes.upsert({
      id: nouvelId('dem'), recueLe: now.toISOString(), entrepriseId: e.entreprise.id, contactId: c.contact.id, opportuniteId: opp.id,
      origine: (d.origine ?? 'site').slice(0, 80), message: (d.message ?? '').slice(0, 2000), demo,
    });
    journaliser(r, {
      acteur: 'site', action: 'demande', objetType: 'demande', objetId: demande.id, now, demo,
      resume: `Demande du site : « ${e.entreprise.nom} »${creee ? '' : ' (opportunité déjà ouverte, marquée « réponse en attente »)'}${opposition ? ' ; opposition enregistrée : aucun rappel téléphonique sans accord' : ''}`,
    });
    return { demandeId: demande.id, entrepriseId: e.entreprise.id, contactId: c.contact.id, opportuniteId: opp.id, entrepriseCreee: e.creee, contactCree: c.cree, opportuniteCreee: creee, enOpposition: opposition };
  });
}

/* ── 3 jours sans action ──────────────────────────────────────────────────── */

/**
 * Pour chaque opportunité ouverte sans prochaine action depuis 3 jours (et sans tâche automatique déjà ouverte) : une tâche
 * pour son responsable. Rejouée, elle ne crée rien de plus. Une tâche faite compte comme une action : l'opportunité repart pour 3 jours.
 */
export function creerTachesSansAction(r: AgenceRepo = repo(), now = new Date()): { creees: number; tacheIds: string[] } {
  const ctx = { activites: r.activites.all(), etapes: r.etapes.all(), taches: r.taches.all() };
  const tacheIds: string[] = [];
  r.transaction(() => {
    for (const o of aRelancer(r.opportunites.all(), ctx, now)) {
      const jours = joursEntre(derniereActivite(o, ctx), now.getTime());
      const t = r.taches.upsert({
        id: nouvelId('tch'), titre: `Relancer « ${o.titre} » : aucune prochaine action depuis ${jours} jours`.slice(0, 300), responsable: o.proprietaire ?? adminParDefaut(),
        opportuniteId: o.id, origine: 'sans_action_3j', creeLe: now.toISOString(), echeance: null, faiteLe: null, demo: o.demo,
      });
      journaliser(r, { acteur: 'systeme', action: 'tache_cree', objetType: 'tache', objetId: t.id, resume: `Tâche pour ${t.responsable} : « ${o.titre} » sans prochaine action depuis ${jours} jours`, now, demo: o.demo });
      tacheIds.push(t.id);
    }
  });
  return { creees: tacheIds.length, tacheIds };
}

/* ── Brief du matin ───────────────────────────────────────────────────────── */

/** Le brief de `personne` dans le périmètre de `acteur` (l'admin : toute l'équipe ou une personne ; un prospecteur : lui seul). */
export function briefDe(r: AgenceRepo, acteur: Acteur, personne: string | null, now = new Date()): Brief {
  const portee = estAdmin(acteur) ? personne : acteur.identifiant;
  const opportunites = dePersonne(r.opportunites.all(), portee, opportuniteEstA);
  const ids = new Set(opportunites.map((o) => o.id));
  return composerBrief({
    contacts: dePersonne(r.contacts.all(), portee, contactEstA), entreprises: r.entreprises.all(), rdv: dePersonne(r.rdv.all(), portee, rdvEstA),
    opportunites, demandes: r.demandes.all().filter((d) => !portee || ids.has(d.opportuniteId)), taches: dePersonne(r.taches.all(), portee, tacheEstA),
  }, now);
}

/** Les personnes qui reçoivent un brief : les comptes actifs, sinon l'admin par défaut seul (CRM encore sans comptes). */
export function destinatairesBrief(): Acteur[] {
  const actifs = listerComptes().filter((c) => c.actif);
  return actifs.length ? actifs.map((c) => ({ identifiant: c.identifiant, role: c.role })) : [{ identifiant: adminParDefaut(), role: 'admin' }];
}

/** Une ligne de journal par personne et par jour : le résumé chiffré de son brief. Rejouée le même jour, elle n'écrit rien de plus. */
export function journaliserBriefs(r: AgenceRepo = repo(), now = new Date()): { ecrits: number } {
  const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const deja = new Set(r.journal.all("WHERE action = 'brief' AND le >= ?", debutJour).map((j) => j.objetId));
  let ecrits = 0;
  r.transaction(() => {
    for (const a of destinatairesBrief()) {
      if (deja.has(a.identifiant)) continue;
      const b = briefDe(r, a, null, now);
      journaliser(r, { acteur: 'systeme', action: 'brief', objetType: 'systeme', objetId: a.identifiant, resume: `Brief du matin de ${a.identifiant} : ${resumeBrief(b)}`, now, demo: isFilming() });
      ecrits += 1;
    }
  });
  return { ecrits };
}

/* ── Cal.com ──────────────────────────────────────────────────────────────── */

/** Lecture périodique des réservations. En démo : réservations fictives, aucun réseau. Sans clé : « non configuré », honnêtement. */
export async function lireCalcom(r: AgenceRepo = repo(), now = new Date()): Promise<{ ok: boolean; configure: boolean; resume: string }> {
  if (isFilming()) {
    const b = appliquerReservations(reservationsDemo(now), { demo: true, now, acteur: 'calcom' }, r);
    return { ok: true, configure: true, resume: `Cal.com (démo) : ${b.crees} créé(s), ${b.majs} mis à jour` };
  }
  if (!calcomKey()) return { ok: true, configure: false, resume: 'Cal.com non configuré (CALCOM_API_KEY absente) : rien lu' };
  const b = appliquerReservations(await pullReservations(), { demo: false, now, acteur: 'calcom' }, r);
  return { ok: true, configure: true, resume: `Cal.com : ${b.crees} RDV créé(s), ${b.majs} mis à jour, ${b.opportunitesCreees} opportunité(s) créée(s), ${b.opportunitesAvancees} avancée(s)` };
}

/* ── Planification : ce que l'ordonnanceur lance ──────────────────────────── */

export type JobAgence = { id: string; agentId: string; schedule: string; description: string; run: (now: Date) => Promise<{ ok: boolean; summary: string }> };

export const JOBS_AGENCE: readonly JobAgence[] = [
  {
    id: 'agence:calcom', agentId: 'agence', schedule: '*/15 * * * *', description: 'Cal.com : lire les réservations (RDV, contact, opportunité « Découverte »)',
    run: async (now) => { const x = await lireCalcom(repo(), now); return { ok: x.ok, summary: x.resume }; },
  },
  {
    id: 'agence:sans-action', agentId: 'agence', schedule: '30 7 * * *', description: '3 jours sans prochaine action : une tâche pour le responsable',
    run: async (now) => { const x = creerTachesSansAction(repo(), now); return { ok: true, summary: `${x.creees} tâche(s) créée(s)` }; },
  },
  {
    id: 'agence:brief', agentId: 'agence', schedule: '0 8 * * 1-5', description: 'Brief du matin : une ligne de journal par personne',
    run: async (now) => { const x = journaliserBriefs(repo(), now); return { ok: true, summary: `${x.ecrits} brief(s) écrit(s)` }; },
  },
];

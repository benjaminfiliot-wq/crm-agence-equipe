/**
 * Opérations du CRM qui touchent plusieurs tables (côté serveur). Les routes
 * d'API et les pages passent par ici ; la logique pure est dans prospection.ts,
 * perimetre.ts et doublons.ts.
 *
 * Variante d'équipe : chaque écriture porte son auteur et son responsable,
 * laisse une ligne dans le journal d'activité et, pour une opportunité, une
 * ligne dans le journal des étapes (ce que le funnel lit).
 */
import { randomUUID } from 'node:crypto';
import { getDb } from '@/lib/data';
import { listerComptes } from '@/lib/comptes';
import { isFilming } from '@/lib/demo-mode';
import type { AgenceRepo } from '@/lib/db-ext/agence';
import { trouverContact, trouverEntreprise } from './doublons';
import { apresAppel, enOpposition } from './prospection';
import { ETAPES_VENTE_LABELS, type ActionJournal, type EtapeVente, type ObjetJournal, type ResultatAppel } from './referentiel';
import type { Contact, Entreprise, Opportunite, Rdv } from './schemas';
import type { Reservation } from '@/lib/connectors/calcom';
import { aPermission, type Role } from './droits';
import { contactEstA, entrepriseEstA, estAdmin, opportuniteEstA, type Acteur } from './perimetre';

export const repo = (): AgenceRepo => getDb().agence;

export const nouvelId = (prefixe: string) => `${prefixe}-${randomUUID().slice(0, 8)}`;

export class RefusMetier extends Error {
  constructor(message: string, public readonly status = 409, public readonly details?: Record<string, unknown>) {
    super(message);
  }
}

/** L'opportunité telle qu'un rôle la voit : le montant estimé interne est retiré sans la permission « fourchettes ». */
export function opportunitePour(role: Role, o: Opportunite): Opportunite {
  return aPermission(role, 'fourchettes') ? o : { ...o, montantEstime: null };
}

/** Le responsable par défaut des dossiers : le premier compte admin actif (à défaut `directeur`). */
export function adminParDefaut(): string {
  return listerComptes().find((c) => c.role === 'admin' && c.actif)?.identifiant ?? 'directeur';
}

/** Nom affichable d'un identifiant, pour les phrases du journal (le compte, sinon l'identifiant). */
function nomDe(id: string | null | undefined): string {
  if (!id) return 'personne';
  return listerComptes().find((c) => c.identifiant === id)?.nom ?? id;
}

/* ── Journal d'activité de l'équipe ───────────────────────────────────────── */

/** Une ligne du journal : qui a fait quoi, et quand. Appelée dans la même transaction que l'écriture. */
export function journaliser(
  r: AgenceRepo,
  e: { acteur: string; action: ActionJournal; objetType: ObjetJournal; objetId?: string | null; resume: string; now?: Date; demo?: boolean },
) {
  return r.journal.upsert({
    id: nouvelId('jrn'), le: (e.now ?? new Date()).toISOString(), acteur: e.acteur, action: e.action, objetType: e.objetType,
    objetId: e.objetId ?? null, resume: e.resume.slice(0, 500), demo: e.demo ?? isFilming(),
  });
}

const nomContact = (c: Pick<Contact, 'prenom' | 'nom'>) => `${c.prenom} ${c.nom}`.trim();

/* ── Opportunités et journal des étapes ───────────────────────────────────── */

export function enregistrerEtape(
  r: AgenceRepo,
  e: { opportuniteId: string; de: EtapeVente | null; vers: EtapeVente; par: string; now?: Date; demo?: boolean },
) {
  return r.etapes.upsert({
    id: nouvelId('etp'), opportuniteId: e.opportuniteId, de: e.de, vers: e.vers, par: e.par, le: (e.now ?? new Date()).toISOString(),
    origine: 'reel', demo: e.demo ?? isFilming(),
  });
}

/** Crée une opportunité : son auteur, son responsable, sa première ligne d'étape et le journal, d'un seul bloc. */
export function creerOpportunite(
  r: AgenceRepo,
  input: Omit<Opportunite, 'id' | 'creeLe' | 'majLe' | 'demo' | 'reponseEnAttente'> & { now?: Date; demo?: boolean; reponseEnAttente?: boolean },
): Opportunite {
  const now = input.now ?? new Date();
  const { now: _now, ...champs } = input;
  return r.transaction(() => {
    const o = r.opportunites.upsert({
      ...champs, id: nouvelId('opp'), reponseEnAttente: input.reponseEnAttente ?? false, demo: input.demo ?? isFilming(),
      creeLe: now.toISOString(), majLe: now.toISOString(),
    });
    const par = input.auteur ?? input.proprietaire ?? 'inconnu';
    enregistrerEtape(r, { opportuniteId: o.id, de: null, vers: o.etape, par, now, demo: o.demo });
    journaliser(r, { acteur: par, action: 'opportunite_cree', objetType: 'opportunite', objetId: o.id, resume: `Opportunité « ${o.titre} » créée à l’étape ${ETAPES_VENTE_LABELS[o.etape]}`, now, demo: o.demo });
    return o;
  });
}

/** Change l'étape d'une opportunité : une ligne dans le journal des étapes et une dans le journal d'activité. */
export function changerEtape(r: AgenceRepo, o: Opportunite, vers: EtapeVente, par: string, now = new Date()): Opportunite {
  if (o.etape === vers) return o;
  return r.transaction(() => {
    const maj = r.opportunites.update(o.id, { etape: vers, majLe: now.toISOString() })!;
    enregistrerEtape(r, { opportuniteId: o.id, de: o.etape, vers, par, now, demo: o.demo });
    journaliser(r, {
      acteur: par, action: 'opportunite_etape', objetType: 'opportunite', objetId: o.id,
      resume: `« ${o.titre} » : ${ETAPES_VENTE_LABELS[o.etape]} → ${ETAPES_VENTE_LABELS[vers]}`, now, demo: o.demo,
    });
    return maj;
  });
}

/* ── Appels ───────────────────────────────────────────────────────────────── */

/**
 * Enregistre un résultat d'appel : une activité « Appel » (auteur = qui appelle, responsable = le
 * propriétaire du contact), le statut du contact mis à jour et, pour « RDV pris », un RDV relié au
 * contact et à son opportunité ouverte (créée à l'étape « découverte » s'il n'y en a pas).
 * Refuse tout appel vers un contact en opposition (le sien ou celui de son entreprise), et tout
 * appel d'un prospecteur vers un contact attribué à quelqu'un d'autre.
 */
export function enregistrerAppel(input: {
  contactId: string;
  resultat: ResultatAppel;
  auteur: string;
  role?: Role;
  notes?: string;
  rappelLe?: string | null;
  rdvDebut?: string | null;
  dureeMinutes?: number | null;
  now?: Date;
}, r: AgenceRepo = repo()) {
  const now = input.now ?? new Date();
  const contact = r.contacts.get(input.contactId);
  if (!contact) throw new RefusMetier('contact inconnu', 404);
  if ((input.role ?? 'prospection-rdv') !== 'admin' && !contactEstA(contact, input.auteur)) {
    throw new RefusMetier(`ce contact est attribué à ${nomDe(contact.proprietaire)} : seul l’admin peut le réattribuer`, 403);
  }
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  if (enOpposition(contact, entreprises)) throw new RefusMetier('ce contact ne doit plus être appelé (opposition)');
  if (input.resultat === 'rdv' && (!input.rdvDebut || Number.isNaN(Date.parse(input.rdvDebut)))) {
    throw new RefusMetier('« RDV pris » demande la date et l’heure du rendez-vous', 400);
  }
  return r.transaction(() => {
    const suite = apresAppel(contact, input.resultat, now, input.rappelLe ?? null);
    const majContact = r.contacts.update(contact.id, { ...suite, majLe: now.toISOString() })!;
    let opportuniteId: string | null = null;
    let rdv: Rdv | null = null;
    const responsable = contact.proprietaire ?? input.auteur;
    if (input.resultat === 'rdv') {
      const ouverte = r.opportunites
        .all('WHERE contact_id = ?', contact.id)
        .find((o) => !['gagne', 'perdu', 'pas_maintenant'].includes(o.etape));
      const debut = new Date(input.rdvDebut!).toISOString();
      let opp: Opportunite;
      if (ouverte) {
        const vers: EtapeVente = ['qualification', 'contact', 'echange'].includes(ouverte.etape) ? 'decouverte' : ouverte.etape;
        const avance = changerEtape(r, ouverte, vers, input.auteur, now);
        opp = r.opportunites.update(avance.id, { prochaineAction: 'Rendez-vous de découverte', prochaineActionLe: debut, majLe: now.toISOString() })!;
      } else {
        opp = creerOpportunite(r, {
          titre: nomContact(contact), entrepriseId: contact.entrepriseId, contactId: contact.id, offreCode: null, etape: 'decouverte',
          montantEstime: null, prochaineAction: 'Rendez-vous de découverte', prochaineActionLe: debut, proprietaire: adminParDefaut(),
          auteur: input.auteur, source: 'Prospection téléphonique', now, demo: contact.demo,
        });
      }
      opportuniteId = opp.id;
      rdv = r.rdv.upsert({
        id: nouvelId('rdv'), contactId: contact.id, opportuniteId: opp.id, titre: 'Rendez-vous de découverte', debut, statut: 'prevu',
        prisPar: input.auteur, prisLe: now.toISOString(), responsable: opp.proprietaire ?? adminParDefaut(), source: 'manuel', uidCalcom: null,
        notes: '', demo: contact.demo,
      });
      journaliser(r, { acteur: input.auteur, action: 'rdv_cree', objetType: 'rdv', objetId: rdv.id, resume: `RDV pris avec ${nomContact(contact)} le ${debut.slice(0, 10)}`, now, demo: contact.demo });
    }
    const activite = r.activites.upsert({
      id: nouvelId('act'), type: 'appel', contactId: contact.id, entrepriseId: contact.entrepriseId, opportuniteId,
      auteur: input.auteur, responsable, resultat: input.resultat, dureeMinutes: input.dureeMinutes ?? null, notes: input.notes ?? '',
      rappelLe: suite.prochainRappel, le: now.toISOString(), demo: contact.demo,
    });
    journaliser(r, { acteur: input.auteur, action: 'appel', objetType: 'contact', objetId: contact.id, resume: `Appel à ${nomContact(contact)} : ${input.resultat}`, now, demo: contact.demo });
    return { contact: majContact, activite, rdv };
  });
}

/* ── Entreprises et contacts créés par une automatisation ─────────────────── */

type Provenance = { acteur: string; now: Date; demo: boolean; proprietaire: string; sourceListe: string };

/** L'entreprise existante (même nom, même ville ou même téléphone), sinon une nouvelle, attribuée à `proprietaire`. */
export function trouverOuCreerEntreprise(
  r: AgenceRepo,
  c: { nom: string; ville?: string | null; telephone?: string | null; site?: string | null; niche?: string | null; taille?: string | null },
  p: Provenance,
): { entreprise: Entreprise; creee: boolean } {
  const existante = trouverEntreprise(r.entreprises.all(), c);
  if (existante) return { entreprise: existante, creee: false };
  const at = p.now.toISOString();
  const entreprise = r.entreprises.upsert({
    id: nouvelId('ent'), nom: c.nom.trim().slice(0, 200), niche: c.niche ?? null, taille: c.taille ?? null, ville: c.ville ?? null, telephone: c.telephone ?? null,
    site: c.site ?? null, palier: null, notes: '', statutProspection: 'interesse', proprietaire: p.proprietaire, tentatives: 0, prochainRappel: null,
    sourceListe: p.sourceListe, demo: p.demo, creeLe: at, majLe: at,
  });
  journaliser(r, { acteur: p.acteur, action: 'entreprise_cree', objetType: 'entreprise', objetId: entreprise.id, resume: `Entreprise « ${entreprise.nom} » créée (${p.sourceListe})`, now: p.now, demo: p.demo });
  return { entreprise, creee: true };
}

/** Le contact existant (même e-mail ou téléphone), sinon un nouveau. « Intéressé » : la personne a demandé à être contactée. */
export function trouverOuCreerContact(
  r: AgenceRepo,
  c: { entrepriseId: string | null; prenom: string; nom: string; fonction?: string | null; email?: string | null; telephone?: string | null },
  p: Provenance,
): { contact: Contact; cree: boolean } {
  const existant = trouverContact(r.contacts.all(), c);
  if (existant) return { contact: existant, cree: false };
  const at = p.now.toISOString();
  const contact = r.contacts.upsert({
    id: nouvelId('ctc'), entrepriseId: c.entrepriseId, prenom: c.prenom.trim().slice(0, 120), nom: (c.nom.trim() || 'Contact').slice(0, 120), fonction: c.fonction ?? null,
    telephone: c.telephone ?? null, email: c.email ?? null, notes: '', statutProspection: 'interesse', proprietaire: p.proprietaire, tentatives: 0, prochainRappel: null,
    sourceListe: p.sourceListe, demo: p.demo, creeLe: at, majLe: at,
  });
  journaliser(r, { acteur: p.acteur, action: 'contact_cree', objetType: 'contact', objetId: contact.id, resume: `Contact « ${nomContact(contact)} » créé (${p.sourceListe})`, now: p.now, demo: p.demo });
  return { contact, cree: true };
}

/* ── Cal.com ──────────────────────────────────────────────────────────────── */

const WEBMAILS = /(^|\.)(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|orange|wanadoo|free|sfr|neuf|laposte|bbox|gmx|aol|proton|protonmail|pm)\.[a-z.]+$/i;

/** Le domaine d'une adresse professionnelle ; null pour une messagerie grand public (rien à en tirer sur l'entreprise). */
export function domaineProfessionnel(email: string): string | null {
  const d = email.split('@')[1]?.trim().toLowerCase();
  return d && !WEBMAILS.test(d) ? d : null;
}

/** « Prénom Nom » → { prenom, nom } ; un seul mot reste le nom. */
function scinderNom(nomInvite: string | null, email: string): { prenom: string; nom: string } {
  const mots = (nomInvite ?? '').trim().split(/\s+/).filter(Boolean);
  if (mots.length >= 2) return { prenom: mots[0], nom: mots.slice(1).join(' ') };
  return { prenom: '', nom: mots[0] ?? email.split('@')[0] };
}

export type BilanReservations = { crees: number; majs: number; contactsCrees: number; entreprisesCreees: number; opportunitesCreees: number; opportunitesAvancees: number };

/**
 * Applique des réservations Cal.com. Une réservation = au plus un RDV (clé `uid`) : relue, elle ne met à jour que la date et le statut.
 * Une réservation nouvelle crée ou retrouve l'entreprise (nom donné par le formulaire, sinon domaine professionnel de l'invité), le contact
 * (par e-mail) et l'opportunité : une opportunité ouverte du contact passe à « Découverte » si elle était avant, sinon une opportunité est
 * créée à « Découverte ». « Pris par » est le prospecteur propriétaire du contact (« calcom » quand l'invité s'est inscrit seul) ;
 * le responsable est celui de l'opportunité (l'admin par défaut). Une réservation annulée qu'on ne connaît pas ne crée rien.
 */
export function appliquerReservations(reservations: readonly Reservation[], opts: { demo: boolean; now?: Date; acteur?: string }, r: AgenceRepo = repo()): BilanReservations {
  const now = opts.now ?? new Date();
  const acteur = opts.acteur ?? 'calcom';
  const bilan: BilanReservations = { crees: 0, majs: 0, contactsCrees: 0, entreprisesCreees: 0, opportunitesCreees: 0, opportunitesAvancees: 0 };
  r.transaction(() => {
    for (const b of reservations) {
      const existant = r.rdv.all('WHERE uid_calcom = ?', b.uid)[0];
      if (existant) {
        r.rdv.update(existant.id, { debut: b.debut, statut: b.statut });
        bilan.majs += 1;
        continue;
      }
      if (b.statut === 'annule') continue;
      const admin = adminParDefaut();
      let contact = b.emailInvite ? trouverContact(r.contacts.all(), { nom: '', email: b.emailInvite }) : null;
      const prisPar = contact?.proprietaire ?? 'calcom';
      if (!contact && b.emailInvite) {
        const nomEntreprise = b.entreprise ?? (domaineProfessionnel(b.emailInvite) ? `${domaineProfessionnel(b.emailInvite)} (à qualifier)` : null);
        const prov: Provenance = { acteur, now, demo: opts.demo, proprietaire: admin, sourceListe: 'Réservation Cal.com' };
        let entrepriseId: string | null = null;
        if (nomEntreprise) {
          const e = trouverOuCreerEntreprise(r, { nom: nomEntreprise }, prov);
          entrepriseId = e.entreprise.id;
          if (e.creee) bilan.entreprisesCreees += 1;
        }
        const { prenom, nom } = scinderNom(b.nomInvite, b.emailInvite);
        const c = trouverOuCreerContact(r, { entrepriseId, prenom, nom, email: b.emailInvite }, prov);
        contact = c.contact;
        if (c.cree) bilan.contactsCrees += 1;
      }
      let opp: Opportunite | undefined;
      if (contact) {
        const ouverte = r.opportunites.all('WHERE contact_id = ?', contact.id).find((o) => !['gagne', 'perdu', 'pas_maintenant'].includes(o.etape));
        if (ouverte) {
          const avant = ['qualification', 'contact', 'echange'].includes(ouverte.etape);
          opp = avant ? changerEtape(r, ouverte, 'decouverte', acteur, now) : ouverte;
          if (avant || !ouverte.prochaineAction) {
            opp = r.opportunites.update(opp.id, { prochaineAction: 'Rendez-vous de découverte', prochaineActionLe: b.debut, majLe: now.toISOString() })!;
          }
          if (avant) bilan.opportunitesAvancees += 1;
        } else {
          opp = creerOpportunite(r, {
            titre: nomContact(contact).slice(0, 200) || 'Réservation Cal.com', entrepriseId: contact.entrepriseId, contactId: contact.id, offreCode: null, etape: 'decouverte',
            montantEstime: null, prochaineAction: 'Rendez-vous de découverte', prochaineActionLe: b.debut, proprietaire: admin, auteur: prisPar, source: 'Cal.com', now, demo: opts.demo,
          });
          bilan.opportunitesCreees += 1;
        }
      }
      const rdv = r.rdv.upsert({
        id: nouvelId('rdv'), contactId: contact?.id ?? null, opportuniteId: opp?.id ?? null,
        titre: contact ? b.titre : `${b.titre}${b.nomInvite ? ` · ${b.nomInvite}` : ''}`,
        debut: b.debut, statut: b.statut, prisPar, prisLe: now.toISOString(), responsable: opp?.proprietaire ?? admin,
        source: 'calcom', uidCalcom: b.uid, notes: contact ? '' : 'Invité non retrouvé parmi les contacts', demo: opts.demo,
      });
      journaliser(r, { acteur: prisPar, action: 'rdv_cree', objetType: 'rdv', objetId: rdv.id, resume: `RDV Cal.com le ${b.debut.slice(0, 10)}${contact ? ` avec ${nomContact(contact)}` : ''}`, now, demo: opts.demo });
      bilan.crees += 1;
    }
    if (bilan.crees + bilan.majs > 0) {
      journaliser(r, {
        acteur, action: 'calcom', objetType: 'rdv',
        resume: `Cal.com : ${bilan.crees} RDV créé(s), ${bilan.majs} déjà connu(s) mis à jour, ${bilan.contactsCrees} contact(s), ${bilan.entreprisesCreees} entreprise(s) et ${bilan.opportunitesCreees} opportunité(s) créé(s), ${bilan.opportunitesAvancees} avancée(s) à Découverte`,
        now, demo: opts.demo,
      });
    }
  });
  return bilan;
}

/* ── Attribution ──────────────────────────────────────────────────────────── */

export type ObjetAttribuable = 'contact' | 'entreprise' | 'opportunite';

/**
 * Réattribue des prospects (admin). Pour une entreprise, ses contacts suivent : une entreprise n'a
 * qu'un seul prospecteur, c'est ce qui évite un deuxième appel. Le nouveau responsable doit être un
 * compte actif quand le CRM a des comptes.
 */
export function reattribuer(
  r: AgenceRepo,
  input: { objet: ObjetAttribuable; ids: readonly string[]; proprietaire: string; acteur: string; now?: Date },
): { modifies: number; contacts: number } {
  const now = input.now ?? new Date();
  const comptes = listerComptes();
  if (comptes.length > 0 && !comptes.some((c) => c.identifiant === input.proprietaire && c.actif)) {
    throw new RefusMetier('compte inconnu ou désactivé', 400);
  }
  let modifies = 0;
  let contactsSuivis = 0;
  r.transaction(() => {
    for (const id of input.ids) {
      if (input.objet === 'contact') {
        const c = r.contacts.get(id);
        if (!c) throw new RefusMetier(`contact inconnu : ${id}`, 404);
        if (c.proprietaire === input.proprietaire) continue;
        r.contacts.update(id, { proprietaire: input.proprietaire, majLe: now.toISOString() });
        journaliser(r, { acteur: input.acteur, action: 'attribution', objetType: 'contact', objetId: id, resume: `${nomContact(c)} : ${nomDe(c.proprietaire)} → ${nomDe(input.proprietaire)}`, now, demo: c.demo });
        modifies += 1;
      } else if (input.objet === 'entreprise') {
        const e = r.entreprises.get(id);
        if (!e) throw new RefusMetier(`entreprise inconnue : ${id}`, 404);
        const suivis = r.contacts.all('WHERE entreprise_id = ?', id).filter((c) => c.proprietaire !== input.proprietaire);
        if (e.proprietaire === input.proprietaire && suivis.length === 0) continue;
        r.entreprises.update(id, { proprietaire: input.proprietaire, majLe: now.toISOString() });
        for (const c of suivis) r.contacts.update(c.id, { proprietaire: input.proprietaire, majLe: now.toISOString() });
        contactsSuivis += suivis.length;
        journaliser(r, {
          acteur: input.acteur, action: 'attribution', objetType: 'entreprise', objetId: id,
          resume: `${e.nom} : ${nomDe(e.proprietaire)} → ${nomDe(input.proprietaire)} (${suivis.length} contact${suivis.length > 1 ? 's' : ''} avec elle)`, now, demo: e.demo,
        });
        modifies += 1;
      } else {
        const o = r.opportunites.get(id);
        if (!o) throw new RefusMetier(`opportunité inconnue : ${id}`, 404);
        if (o.proprietaire === input.proprietaire) continue;
        r.opportunites.update(id, { proprietaire: input.proprietaire, majLe: now.toISOString() });
        journaliser(r, { acteur: input.acteur, action: 'attribution', objetType: 'opportunite', objetId: id, resume: `« ${o.titre} » : ${nomDe(o.proprietaire)} → ${nomDe(input.proprietaire)}`, now, demo: o.demo });
        modifies += 1;
      }
    }
  });
  return { modifies, contacts: contactsSuivis };
}

/* ── Garde d'accès sur une ligne ──────────────────────────────────────────── */

/** Refuse (403) quand un prospecteur touche un objet qui n'est pas à lui. L'admin passe. */
export function exigerPropre(a: Acteur, objet: ObjetAttribuable, ligne: Contact | Entreprise | Opportunite): void {
  if (estAdmin(a)) return;
  const ok = objet === 'contact'
    ? contactEstA(ligne as Contact, a.identifiant)
    : objet === 'entreprise'
      ? entrepriseEstA(ligne as Entreprise, a.identifiant)
      : opportuniteEstA(ligne as Opportunite, a.identifiant);
  if (!ok) throw new RefusMetier(`ceci est attribué à ${nomDe((ligne as { proprietaire: string | null }).proprietaire)} : seul l’admin peut le réattribuer`, 403);
}

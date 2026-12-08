/**
 * Livraison (M5 §3) : pipeline des projets (prérequis → plan → prototype → tests → recette → production → stabilisation →
 * maintenance ou transfert), jalons et journal des changements d'étape. Même règle que les opportunités : un changement d'étape
 * laisse une ligne dans `agence_etapes_projet` ET dans le journal d'activité, dans la même transaction.
 * Et les vues du suivi bornées au périmètre du rôle (donneesSuivi, projetsVisibles).
 */
import type { AgenceRepo } from '@/lib/db-ext/agence';
import { aPermission } from './droits';
import { dePersonne, entrepriseEstA, estAdmin, opportuniteEstA, projetEstA, type Acteur } from './perimetre';
import { ETAPES_LIVRAISON_LABELS, type EtapeLivraison } from './referentiel';
import type { Incident, Jalon, Paiement, Projet } from './schemas';
import { isFilming } from '@/lib/demo-mode';
import { journaliser, nouvelId, RefusMetier } from './service';
import type { DonneesSuivi } from './suivi';

/* ── Périmètre ────────────────────────────────────────────────────────────── */

/** La personne dont on lit les données : l'admin choisit (null = toute l'équipe), les autres sont eux-mêmes. */
const portee = (a: Acteur, personne: string | null) => (estAdmin(a) ? personne : a.identifiant);

export type DonneesLivraison = { projets: Projet[]; jalons: Jalon[]; incidents: Incident[] };

/** Les projets, jalons et incidents visibles : l'admin voit tout (ou une personne), les autres seulement les projets de leurs dossiers. */
export function projetsVisibles(r: AgenceRepo, a: Acteur, personne: string | null = null): DonneesLivraison {
  const qui = portee(a, personne);
  const projets = r.projets.all();
  if (!qui) return { projets, jalons: r.jalons.all(), incidents: r.incidents.all() };
  const liens = { opportunites: new Map(r.opportunites.all().map((o) => [o.id, o])), entreprises: new Map(r.entreprises.all().map((e) => [e.id, e])) };
  const mes = projets.filter((p) => projetEstA(p, qui, liens));
  const ids = new Set(mes.map((p) => p.id));
  return { projets: mes, jalons: r.jalons.all().filter((j) => ids.has(j.projetId)), incidents: r.incidents.all().filter((i) => !!i.projetId && ids.has(i.projetId)) };
}

/** Les lignes des vues de suivi, bornées au rôle : paiements seulement pour la permission « finances ». */
export function donneesSuivi(r: AgenceRepo, a: Acteur, personne: string | null = null): DonneesSuivi {
  const qui = portee(a, personne);
  const { projets, incidents } = projetsVisibles(r, a, personne);
  const opportunites = dePersonne(r.opportunites.all(), qui, opportuniteEstA);
  let paiements: Paiement[] = [];
  if (aPermission(a.role, 'finances')) {
    const ids = new Set(projets.map((p) => p.id));
    const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
    paiements = r.paiements.all().filter((p) => !qui || (!!p.projetId && ids.has(p.projetId)) || (!!p.entrepriseId && !!entreprises.get(p.entrepriseId) && entrepriseEstA(entreprises.get(p.entrepriseId)!, qui)));
  }
  return { opportunites, projets, incidents, paiements };
}

/* ── Écritures (admin) ────────────────────────────────────────────────────── */

function enregistrerEtapeProjet(r: AgenceRepo, e: { projetId: string; de: EtapeLivraison | null; vers: EtapeLivraison; par: string; now: Date; demo: boolean }) {
  return r.etapesProjet.upsert({ id: nouvelId('epj'), projetId: e.projetId, de: e.de, vers: e.vers, par: e.par, le: e.now.toISOString(), origine: 'reel', demo: e.demo });
}

export function creerProjet(
  r: AgenceRepo,
  input: { nom: string; entrepriseId: string | null; opportuniteId: string | null; offreCode: string | null; debut: string | null; finPrevue: string | null; par: string; now?: Date },
): Projet {
  const now = input.now ?? new Date();
  const demo = isFilming();
  return r.transaction(() => {
    const p = r.projets.upsert({
      id: nouvelId('prj'), nom: input.nom, entrepriseId: input.entrepriseId, opportuniteId: input.opportuniteId, offreCode: input.offreCode, etape: 'prerequis',
      bloque: false, motifBlocage: null, debut: input.debut, finPrevue: input.finPrevue, demo, creeLe: now.toISOString(), majLe: now.toISOString(),
    });
    enregistrerEtapeProjet(r, { projetId: p.id, de: null, vers: 'prerequis', par: input.par, now, demo });
    journaliser(r, { acteur: input.par, action: 'projet_cree', objetType: 'projet', objetId: p.id, resume: `Projet « ${p.nom} » créé à l’étape ${ETAPES_LIVRAISON_LABELS.prerequis}`, now, demo });
    return p;
  });
}

/** Change l'étape, le blocage ou les deux ; chaque changement est journalisé. Rien à faire = projet inchangé, aucune ligne. */
export function modifierProjet(
  r: AgenceRepo,
  projet: Projet,
  patch: { etape?: EtapeLivraison; bloque?: boolean; motifBlocage?: string | null },
  par: string,
  now = new Date(),
): Projet {
  if (patch.bloque === true && !(patch.motifBlocage ?? projet.motifBlocage)?.trim()) throw new RefusMetier('un projet bloqué demande son motif', 400);
  return r.transaction(() => {
    let p = projet;
    if (patch.etape && patch.etape !== p.etape) {
      p = r.projets.update(p.id, { etape: patch.etape, majLe: now.toISOString() })!;
      enregistrerEtapeProjet(r, { projetId: p.id, de: projet.etape, vers: patch.etape, par, now, demo: p.demo });
      journaliser(r, { acteur: par, action: 'projet_etape', objetType: 'projet', objetId: p.id, resume: `« ${p.nom} » : ${ETAPES_LIVRAISON_LABELS[projet.etape]} → ${ETAPES_LIVRAISON_LABELS[patch.etape]}`, now, demo: p.demo });
    }
    if (patch.bloque !== undefined && (patch.bloque !== p.bloque || (patch.bloque && patch.motifBlocage && patch.motifBlocage !== p.motifBlocage))) {
      p = r.projets.update(p.id, { bloque: patch.bloque, motifBlocage: patch.bloque ? (patch.motifBlocage ?? p.motifBlocage) : null, majLe: now.toISOString() })!;
      journaliser(r, { acteur: par, action: 'projet_maj', objetType: 'projet', objetId: p.id, resume: patch.bloque ? `« ${p.nom} » bloqué : ${p.motifBlocage}` : `« ${p.nom} » débloqué`, now, demo: p.demo });
    }
    return p;
  });
}

export function creerJalon(r: AgenceRepo, projet: Projet, input: { titre: string; echeance: string | null }, par: string, now = new Date()): Jalon {
  return r.transaction(() => {
    const j = r.jalons.upsert({ id: nouvelId('jal'), projetId: projet.id, titre: input.titre, echeance: input.echeance, fait: false, demo: projet.demo });
    journaliser(r, { acteur: par, action: 'jalon', objetType: 'jalon', objetId: j.id, resume: `Jalon « ${j.titre} » ajouté à « ${projet.nom} »`, now, demo: projet.demo });
    return j;
  });
}

export function cocherJalon(r: AgenceRepo, jalon: Jalon, fait: boolean, par: string, now = new Date()): Jalon {
  if (jalon.fait === fait) return jalon;
  return r.transaction(() => {
    const j = r.jalons.update(jalon.id, { fait })!;
    journaliser(r, { acteur: par, action: 'jalon', objetType: 'jalon', objetId: j.id, resume: `Jalon « ${j.titre} » ${fait ? 'fait' : 'rouvert'}`, now, demo: j.demo });
    return j;
  });
}

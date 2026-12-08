/**
 * Connecteur Cal.com cloud : lecture des réservations du lien de réservation de l’agence pour
 * créer ou mettre à jour les RDV du CRM (Cal.com cloud gratuit
 * validé ; lecture périodique sans webhook public).
 *
 * API réelle (cal.com/docs/api-reference/v2) :
 *   GET https://api.cal.com/v2/bookings   en-têtes Authorization: Bearer <clé>, cal-api-version: 2024-08-13
 *
 * Honnête : pas de clé ⇒ « non configuré » ; clé refusée ou réseau coupé ⇒ erreur.
 * Jamais un faux « connecté ». En démo, des réservations fictives marquées DÉMO,
 * aucun appel réseau. Aucun webhook n'est exposé : la lecture est déclenchée à la
 * main (Intégrations, admin) ou par un planificateur local (n8n, cron).
 */
import { readEnvLocal, resolveCred, safeHttpUrl } from '@/lib/creds';
import type { ConnectorStatus } from '@/lib/connectors/types';

export const CALCOM_KEY = 'CALCOM_API_KEY';
export const CALCOM_API = 'https://api.cal.com/v2';
const API_VERSION = '2024-08-13';

type Fetch = typeof fetch;

export function calcomKey(): string | undefined {
  return resolveCred(CALCOM_KEY, []);
}

/**
 * Le lien de réservation public de l’agence (CRM_LIEN_RESERVATION dans .env.local).
 * Il est public et se copie depuis la fiche contact, mais il porte un nom : il
 * reste hors des fichiers versionnés. Null s'il n'est pas réglé (la fiche le dit).
 */
export function lienReservation(): string | null {
  return safeHttpUrl(readEnvLocal().CRM_LIEN_RESERVATION || process.env.CRM_LIEN_RESERVATION);
}

export type Reservation = {
  uid: string;
  debut: string;
  statut: 'prevu' | 'annule' | 'honore' | 'absent';
  titre: string;
  emailInvite: string | null;
  nomInvite: string | null;
  /** Nom d'entreprise donné dans le formulaire de réservation, quand il existe (champ facultatif, jamais deviné). */
  entreprise: string | null;
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Le champ « entreprise » du formulaire de réservation, sous l'un des noms usuels ; null s'il n'existe pas. */
function champEntreprise(b: Record<string, unknown>): string | null {
  for (const bloc of [b.bookingFieldsResponses, b.responses]) {
    const r = (bloc ?? {}) as Record<string, unknown>;
    const v = str(r.company) ?? str(r.entreprise) ?? str(r.organization) ?? str(r.organisation);
    if (v) return v;
  }
  return null;
}

/** Réponse de l'API → réservations. Tolérant : une forme inconnue donne une liste vide, rien n'est inventé. */
export function lireReservations(body: unknown): Reservation[] {
  const data = (body as { data?: unknown })?.data;
  const items = Array.isArray(data) ? data : Array.isArray((data as { bookings?: unknown })?.bookings) ? (data as { bookings: unknown[] }).bookings : [];
  const out: Reservation[] = [];
  for (const raw of items) {
    const b = (raw ?? {}) as Record<string, unknown>;
    const uid = str(b.uid) ?? (typeof b.id === 'number' ? String(b.id) : str(b.id));
    const debut = str(b.start) ?? str(b.startTime);
    if (!uid || !debut || Number.isNaN(Date.parse(debut))) continue;
    const attendees = Array.isArray(b.attendees) ? (b.attendees as Record<string, unknown>[]) : [];
    const s = String(b.status ?? '').toLowerCase();
    const absent = b.absentHost === true || attendees.some((a) => a?.absent === true);
    out.push({
      uid,
      debut: new Date(debut).toISOString(),
      statut: s === 'cancelled' || s === 'rejected' ? 'annule' : absent ? 'absent' : s === 'past' ? 'honore' : 'prevu',
      titre: str(b.title) ?? 'Rendez-vous Cal.com',
      emailInvite: str(attendees[0]?.email),
      nomInvite: str(attendees[0]?.name),
      entreprise: champEntreprise(b),
    });
  }
  return out;
}

/** Une lecture réelle de l'API (les réservations récentes et à venir). */
export async function pullReservations(opts: { fetchFn?: Fetch; key?: string } = {}): Promise<Reservation[]> {
  const key = opts.key ?? calcomKey();
  if (!key) throw new Error('clé API Cal.com absente');
  const res = await (opts.fetchFn ?? fetch)(`${CALCOM_API}/bookings?take=100&sortStart=desc`, {
    headers: { Authorization: `Bearer ${key}`, 'cal-api-version': API_VERSION },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Cal.com a répondu ${res.status}`);
  return lireReservations(await res.json());
}

/** Réservations fictives de la démo (aucun appel réseau), relatives à maintenant. */
export function reservationsDemo(now = new Date()): Reservation[] {
  const at = (jours: number, h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + jours, h, 0, 0).toISOString();
  return [
    { uid: 'demo-cal-1', debut: at(1, 10), statut: 'prevu', titre: 'Parlons de votre activité (DÉMO)', emailInvite: 'gerante@menuiserie-delorme.invalid', nomInvite: 'Gérante de Menuiserie Delorme (DÉMO)', entreprise: null },
    { uid: 'demo-cal-2', debut: at(3, 14), statut: 'prevu', titre: 'Parlons de votre activité (DÉMO)', emailInvite: 'responsable-achats@negoce-vasseur.invalid', nomInvite: 'Responsable achats de Négoce Vasseur (DÉMO)', entreprise: null },
  ];
}

export async function calcomStatus(fetchFn: Fetch = fetch): Promise<ConnectorStatus> {
  const base = { id: 'calcom', name: 'Cal.com', kind: 'calendar' } as const;
  if (!calcomKey()) {
    return {
      ...base,
      state: 'not_configured',
      detail: 'Non configuré : ajoutez CALCOM_API_KEY (Cal.com → Settings → Developer → API keys) pour lire les réservations du lien de réservation de l’agence. Aucun webhook public.',
    };
  }
  try {
    const r = await pullReservations({ fetchFn });
    return { ...base, state: 'connected', detail: `Cal.com joignable · ${r.length} réservation${r.length > 1 ? 's' : ''} lisible${r.length > 1 ? 's' : ''} avec cette clé`, meta: { reservations: r.length } };
  } catch (err) {
    return { ...base, state: 'error', detail: `CALCOM_API_KEY est réglée mais la lecture a échoué : ${err instanceof Error ? err.message : String(err)}` };
  }
}

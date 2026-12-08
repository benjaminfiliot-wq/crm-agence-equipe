'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Pressable } from '@/components/legacy';
import {
  ETAPES_VENTE, ETAPES_VENTE_LABELS, STATUTS_RDV, STATUTS_RDV_LABELS, type EtapeVente, type StatutRdv,
} from '@/lib/agence/referentiel';
import { useEnvoi } from './useEnvoi';

/** Étape d'une opportunité, modifiable en place (pipeline de vente). */
export function ChampEtape({ id, etape }: { id: string; etape: EtapeVente }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span>
      <select
        aria-label="Étape"
        className="l-select"
        style={{ height: 28, fontSize: 11.5 }}
        defaultValue={etape}
        disabled={occupe}
        onChange={(e) => envoyer('/api/agence/opportunites', 'PATCH', { id, etape: e.target.value })}
      >
        {ETAPES_VENTE.map((k) => (
          <option key={k} value={k}>
            {ETAPES_VENTE_LABELS[k]}
          </option>
        ))}
      </select>
      {erreur && <span className="l-login-error"> {erreur}</span>}
    </span>
  );
}

/** Statut d'un RDV : prévu, honoré, annulé, absent. */
export function ChampStatutRdv({ id, statut }: { id: string; statut: StatutRdv }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  return (
    <span>
      <select
        aria-label="Statut du rendez-vous"
        className="l-select"
        style={{ height: 28, fontSize: 11.5 }}
        defaultValue={statut}
        disabled={occupe}
        onChange={(e) => envoyer('/api/agence/rdv', 'PATCH', { id, statut: e.target.value })}
      >
        {STATUTS_RDV.map((k) => (
          <option key={k} value={k}>
            {STATUTS_RDV_LABELS[k]}
          </option>
        ))}
      </select>
      {erreur && <span className="l-login-error"> {erreur}</span>}
    </span>
  );
}

/** « Ne plus appeler » sur un contact ou une entreprise (l'entreprise couvre tous ses contacts). */
export function BoutonOpposition({ cible, id, actif }: { cible: 'contacts' | 'entreprises'; id: string; actif: boolean }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  if (actif) return <span className="l-tag">Opposition enregistrée</span>;
  const quoi = cible === 'entreprises' ? 'cette entreprise et tous ses contacts' : 'ce contact';
  return (
    <span className="l-ag-actions">
      <Pressable
        disabled={occupe}
        onClick={() => {
          if (window.confirm(`Ne plus jamais appeler ${quoi} ?`)) void envoyer(`/api/agence/${cible}`, 'PATCH', { id, statutProspection: 'ne_plus_appeler' });
        }}
      >
        Ne plus appeler
      </Pressable>
      {erreur && <span className="l-login-error">{erreur}</span>}
    </span>
  );
}

/** Le lien de réservation public, affiché et copiable depuis la fiche contact. */
export function CopierLien({ lien }: { lien: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <span className="l-ag-actions">
      <a className="l-link" href={lien} target="_blank" rel="noreferrer">
        {lien.replace(/^https?:\/\//, '')}
      </a>
      <Pressable
        tone="ghost"
        aria-label="Copier le lien de réservation"
        title="Copier le lien"
        onClick={async () => {
          await navigator.clipboard?.writeText(lien).catch(() => null);
          setCopie(true);
          setTimeout(() => setCopie(false), 1500);
        }}
      >
        {copie ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
      </Pressable>
    </span>
  );
}

/** Lecture des réservations Cal.com (admin) : réelle avec une clé, fictive en démo. */
export function SynchroCalcom() {
  const { envoyer, occupe, erreur } = useEnvoi();
  const [res, setRes] = useState<string | null>(null);
  return (
    <span className="l-ag-actions">
      <Pressable
        disabled={occupe}
        onClick={async () => {
          const r = await envoyer('/api/agence/calcom', 'POST', {});
          if (r) setRes(`${r.crees ?? 0} RDV créés, ${r.majs ?? 0} mis à jour${r.demo ? ' (DÉMO)' : ''}`);
        }}
      >
        Lire les réservations Cal.com
      </Pressable>
      {res && <span className="l-muted">{res}</span>}
      {erreur && <span className="l-login-error">{erreur}</span>}
    </span>
  );
}

'use client';

import { useState } from 'react';
import { Pressable } from '@/components/legacy';
import { RESULTATS_APPEL, RESULTATS_APPEL_LABELS, type ResultatAppel } from '@/lib/agence/referentiel';
import { useEnvoi } from './useEnvoi';

/**
 * Les boutons de résultat d'appel, un clic chacun. Le résultat crée une activité « Appel » et met le statut du
 * contact à jour côté serveur ; « RDV pris » demande d'abord la date et l'heure.
 */
export function ActionsAppel({ contactId }: { contactId: string }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  const [rdv, setRdv] = useState(false);
  const [debut, setDebut] = useState('');
  const [fait, setFait] = useState<string | null>(null);

  const noter = async (resultat: ResultatAppel) => {
    if (resultat === 'rdv' && !rdv) {
      setRdv(true);
      return;
    }
    if (resultat === 'ne_plus_appeler' && !window.confirm('Ne plus jamais appeler ce contact ? (opposition définitive)')) return;
    const ok = await envoyer('/api/agence/appels', 'POST', {
      contactId,
      resultat,
      rdvDebut: resultat === 'rdv' && debut ? new Date(debut).toISOString() : null,
    });
    if (ok) {
      setFait(RESULTATS_APPEL_LABELS[resultat]);
      setRdv(false);
    }
  };

  return (
    <div className="l-ag-actions" data-l="ActionsAppel">
      {RESULTATS_APPEL.map((r) => (
        <Pressable key={r} tone={r === 'rdv' ? 'primary' : 'secondary'} disabled={occupe} onClick={() => noter(r)} data-resultat={r}>
          {RESULTATS_APPEL_LABELS[r]}
        </Pressable>
      ))}
      {rdv && (
        <span className="l-ag-actions">
          <label className="sr-only" htmlFor={`rdv-${contactId}`}>
            Date et heure du rendez-vous
          </label>
          <input id={`rdv-${contactId}`} type="datetime-local" className="l-input" style={{ width: 210 }} value={debut} onChange={(e) => setDebut(e.target.value)} />
          <Pressable tone="primary" disabled={occupe || !debut} onClick={() => noter('rdv')}>
            Enregistrer le RDV
          </Pressable>
        </span>
      )}
      {fait && !erreur && <span className="l-muted">Noté : {fait}</span>}
      {erreur && (
        <span role="alert" className="l-login-error">
          {erreur}
        </span>
      )}
    </div>
  );
}

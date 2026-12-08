'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pressable } from '@/components/legacy';
import { useEnvoi } from './useEnvoi';

/** Ajout d'une entreprise (mode réel : la base démarre vide). */
export function NouvelleEntreprise({ niches }: { niches: string[] }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  const [f, setF] = useState({ nom: '', niche: niches[0] ?? '', ville: '', telephone: '', sourceListe: '' });
  const champ = (k: keyof typeof f, label: string, type = 'text') => (
    <label>
      <span className="l-field-label">{label}</span>
      <input className="l-input mt-1.5" type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <form
      className="l-ag-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await envoyer('/api/agence/entreprises', 'POST', {
          nom: f.nom, niche: f.niche || null, ville: f.ville || null, telephone: f.telephone || null, sourceListe: f.sourceListe || null, palier: 'sur_mesure',
        });
        if (ok) setF({ ...f, nom: '', ville: '', telephone: '' });
      }}
    >
      {champ('nom', 'Nom')}
      <label>
        <span className="l-field-label">Niche</span>
        <select className="l-select mt-1.5" value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })}>
          {niches.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {champ('ville', 'Ville')}
      {champ('telephone', 'Téléphone', 'tel')}
      {champ('sourceListe', 'Source de la liste')}
      <Pressable tone="primary" type="submit" disabled={occupe || !f.nom.trim()}>
        Ajouter l’entreprise
      </Pressable>
      {erreur && <p className="l-login-error">{erreur}</p>}
    </form>
  );
}

/** Ajout d'un contact, rattaché à une entreprise ; il entre « à appeler » dans la liste de son propriétaire. */
export function NouveauContact({ entreprises, proprietaires }: { entreprises: { id: string; nom: string }[]; proprietaires: string[] }) {
  const { envoyer, occupe, erreur } = useEnvoi();
  const [f, setF] = useState({ prenom: '', nom: '', entrepriseId: entreprises[0]?.id ?? '', fonction: '', telephone: '', email: '', proprietaire: proprietaires[0] ?? '' });
  const champ = (k: keyof typeof f, label: string, type = 'text') => (
    <label>
      <span className="l-field-label">{label}</span>
      <input className="l-input mt-1.5" type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <form
      className="l-ag-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await envoyer('/api/agence/contacts', 'POST', {
          prenom: f.prenom, nom: f.nom, entrepriseId: f.entrepriseId || null, fonction: f.fonction || null, telephone: f.telephone || null,
          email: f.email || null, proprietaire: f.proprietaire || undefined,
        });
        if (ok) setF({ ...f, prenom: '', nom: '', fonction: '', telephone: '', email: '' });
      }}
    >
      {champ('prenom', 'Prénom')}
      {champ('nom', 'Nom')}
      <label>
        <span className="l-field-label">Entreprise</span>
        <select className="l-select mt-1.5" value={f.entrepriseId} onChange={(e) => setF({ ...f, entrepriseId: e.target.value })}>
          <option value="">Aucune</option>
          {entreprises.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nom}
            </option>
          ))}
        </select>
      </label>
      {champ('fonction', 'Fonction')}
      {champ('telephone', 'Téléphone', 'tel')}
      {champ('email', 'E-mail', 'email')}
      <label>
        <span className="l-field-label">Propriétaire</span>
        <select className="l-select mt-1.5" value={f.proprietaire} onChange={(e) => setF({ ...f, proprietaire: e.target.value })}>
          {proprietaires.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </label>
      <Pressable tone="primary" type="submit" disabled={occupe || !f.nom.trim()}>
        Ajouter le contact
      </Pressable>
      {erreur && <p className="l-login-error">{erreur}</p>}
    </form>
  );
}

/** Changement du mot de passe (imposé à la première connexion). */
export function FormulaireMotDePasse({ impose }: { impose: boolean }) {
  const router = useRouter();
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirme, setConfirme] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const pareil = nouveau.length > 0 && nouveau === confirme;
  return (
    <form
      className="l-login-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setOccupe(true);
        setErreur(null);
        try {
          const res = await fetch('/api/compte/mot-de-passe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actuel, nouveau }) });
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          if (!res.ok) {
            setErreur(body?.error ?? `refusé (${res.status})`);
            return;
          }
          router.replace('/');
          router.refresh();
        } catch {
          setErreur('serveur injoignable');
        } finally {
          setOccupe(false);
        }
      }}
    >
      {impose && <p className="l-login-note">Votre mot de passe initial a été généré pour vous : choisissez le vôtre avant de continuer (8 caractères au moins).</p>}
      <label htmlFor="mdp-actuel" className="l-login-label">Mot de passe actuel</label>
      <input id="mdp-actuel" type="password" className="l-login-input" autoComplete="current-password" value={actuel} onChange={(e) => setActuel(e.target.value)} />
      <label htmlFor="mdp-nouveau" className="l-login-label">Nouveau mot de passe</label>
      <input id="mdp-nouveau" type="password" className="l-login-input" autoComplete="new-password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
      <label htmlFor="mdp-confirme" className="l-login-label">Confirmation</label>
      <input id="mdp-confirme" type="password" className="l-login-input" autoComplete="new-password" value={confirme} onChange={(e) => setConfirme(e.target.value)} />
      <Pressable tone="primary" type="submit" disabled={occupe || !actuel || !pareil} className="l-login-submit">
        Changer le mot de passe
      </Pressable>
      {confirme && !pareil && <p className="l-login-error">Les deux saisies diffèrent.</p>}
      {erreur && <p role="alert" className="l-login-error">{erreur}</p>}
    </form>
  );
}

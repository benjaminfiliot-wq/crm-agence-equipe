import { redirect } from 'next/navigation';
import { OsMark } from '@/components/legacy';
import { FormulaireMotDePasse } from '@/components/agence/Formulaires';
import { utilisateurCourant } from '@/lib/agence/session';

export const dynamic = 'force-dynamic';

/** Changement de mot de passe d'un compte du CRM ; imposé à la première connexion. */
export default function MotDePassePage() {
  const u = utilisateurCourant();
  if (!u) redirect('/login');
  if (u.origine !== 'compte') redirect('/setup#security');
  return (
    <main data-l="MotDePasse" className="l-login">
      <div className="l-login-head l-rise">
        <OsMark size={40} />
        <div className="l-eyebrow">{'// CRM DE L’AGENCE'}</div>
        <h1 className="l-login-title">{u.doitChanger ? 'Nouveau mot de passe' : 'Changer de mot de passe'}</h1>
      </div>
      <section data-l="SlabCard" className="l-card l-login-card l-rise" aria-label="Changement du mot de passe">
        <FormulaireMotDePasse impose={u.doitChanger} />
      </section>
      <p className="l-login-foot">{u.nom}</p>
    </main>
  );
}

import { Badge, BigStat, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { contextePage } from '@/lib/agence/page';
import { dateCourte, euros } from '@/lib/agence/referentiel';

/**
 * Finances de l'agence (admin seulement) : paiements (dont
 * « à vérifier », vue du CRM), abonnements, coûts et marge
 * par projet. Montants de démo fictifs.
 */
export function FinancesAgence() {
  const { r, demo } = contextePage('finances');
  const now = new Date();
  const mois = (iso: string | null) => !!iso && new Date(iso).getMonth() === now.getMonth() && new Date(iso).getFullYear() === now.getFullYear();
  const paiements = r.paiements.all();
  const abonnements = r.abonnements.all().filter((a) => a.statut === 'actif');
  const couts = r.couts.all();
  const projets = r.projets.all();
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const encaisse = paiements.filter((p) => p.payeLe).reduce((s, p) => s + p.montant, 0);
  const encaisseMois = paiements.filter((p) => mois(p.payeLe)).reduce((s, p) => s + p.montant, 0);
  const attendu = paiements.filter((p) => !p.payeLe).reduce((s, p) => s + p.montant, 0);
  const mensuel = abonnements.reduce((s, a) => s + a.mensuel, 0);
  const coutTotal = couts.reduce((s, c) => s + c.montant, 0);
  const cols = 'minmax(0, 1.4fr) minmax(0, 1fr) 110px 120px 120px';
  return (
    <div data-l="FinancesAgence" className="l-page">
      <SlabTitle
        eyebrow="PILOTAGE · FINANCES DE L’AGENCE"
        title="Finances"
        meta={`réservé à l’admin · ${paiements.filter((p) => p.aVerifier).length} paiement(s) à vérifier · ${abonnements.length} abonnement(s) actif(s)`}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <dl className="l-strip" style={{ margin: '0 24px' }}>
          <div><dt>Encaissé ce mois</dt><dd>{euros(encaisseMois)}</dd></div>
          <div><dt>À encaisser</dt><dd>{euros(attendu)}</dd></div>
          <div><dt>Abonnements / mois</dt><dd>{euros(mensuel)}</dd></div>
          <div><dt>Coûts</dt><dd>{euros(coutTotal)}</dd></div>
        </dl>
        <div className="l-row l-row-hero">
          <SlabCard title="Paiements" sub="« à vérifier » : contrôle humain avant de compter" i={1}>
            {paiements.length === 0 ? (
              <LEmpty>Aucun paiement enregistré.</LEmpty>
            ) : (
              <div className="l-ag-table" style={{ ['--l-ag-cols' as string]: cols }}>
                <div className="l-ag-tr l-ag-th"><span>Libellé</span><span>Client</span><span>Montant</span><span>Échéance</span><span>État</span></div>
                {paiements.map((p) => (
                  <div key={p.id} className="l-ag-tr">
                    <span className="l-ag-cell">{p.libelle}</span>
                    <span className="l-ag-cell">{p.entrepriseId ? entreprises.get(p.entrepriseId)?.nom ?? '—' : '—'}</span>
                    <span className="l-num">{euros(p.montant)}</span>
                    <span className="l-muted">{dateCourte(p.duLe)}</span>
                    <span>{p.aVerifier ? <Badge tone="warn">À vérifier</Badge> : p.payeLe ? <Badge tone="ok">Payé</Badge> : <Badge>Attendu</Badge>}</span>
                  </div>
                ))}
              </div>
            )}
          </SlabCard>
          <SlabCard title="Marge par projet" sub="encaissé moins coûts · interne" i={2}>
            <div className="l-card-body pb-2">
              <BigStat display={euros(encaisse - coutTotal)} size={30} caption="marge brute cumulée (encaissé − coûts saisis)" />
            </div>
            {projets.length === 0 ? (
              <LEmpty>Aucun projet.</LEmpty>
            ) : (
              <dl className="l-kv l-card-body">
                {projets.map((p) => {
                  const ent = paiements.filter((x) => x.projetId === p.id && x.payeLe).reduce((s, x) => s + x.montant, 0);
                  const cout = couts.filter((x) => x.projetId === p.id).reduce((s, x) => s + x.montant, 0);
                  return (
                    <div key={p.id}>
                      <dt>{p.nom}</dt>
                      <dd>{euros(ent - cout)} <span className="l-muted">({euros(ent)} − {euros(cout)})</span></dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </SlabCard>
        </div>
        <div className="l-row l-row-hero">
          <SlabCard title="Abonnements" sub="actifs" i={3}>
            {abonnements.length === 0 ? (
              <LEmpty>Aucun abonnement actif.</LEmpty>
            ) : (
              <dl className="l-kv l-card-body">
                {abonnements.map((a) => (
                  <div key={a.id}>
                    <dt>{a.entrepriseId ? entreprises.get(a.entrepriseId)?.nom ?? '—' : '—'} · {a.offreCode ?? '—'}</dt>
                    <dd>{euros(a.mensuel)} / mois</dd>
                  </div>
                ))}
              </dl>
            )}
          </SlabCard>
          <SlabCard title="Coûts" sub="outils, consommation, hébergement" i={4}>
            {couts.length === 0 ? (
              <LEmpty>Aucun coût saisi.</LEmpty>
            ) : (
              <dl className="l-kv l-card-body">
                {couts.map((c) => (
                  <div key={c.id}>
                    <dt>{c.libelle} <span className="l-muted">· {dateCourte(c.le)}</span></dt>
                    <dd>{euros(c.montant)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </SlabCard>
        </div>
      </div>
    </div>
  );
}

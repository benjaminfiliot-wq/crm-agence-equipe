import Link from 'next/link';
import { Badge, Chip, LEmpty, LSampleChip, SlabCard, SlabTitle } from '@/components/legacy';
import { FiltrePersonne } from '@/components/agence/FiltrePersonne';
import { aPermission } from '@/lib/agence/droits';
import { donneesSuivi } from '@/lib/agence/livraison';
import { contextePage, nomsPersonnes, personneDePage } from '@/lib/agence/page';
import { opportunitePour } from '@/lib/agence/service';
import { ETAPES_VENTE_LABELS, dateCourte, euros } from '@/lib/agence/referentiel';
import { compterVues, FILTRES_SUIVI, VUES_SUIVI, type VueSuivi } from '@/lib/agence/suivi';
import type { Incident, Opportunite, Paiement, Projet } from '@/lib/agence/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Suivi : les six vues qui disent quoi traiter. Chacune est bornée au périmètre du rôle côté serveur (lib/agence/livraison.ts) ;
 * « Paiements à vérifier » demande la permission « finances » et n'apparaît pas aux autres rôles.
 */
export default function SuiviPage(props: { searchParams?: Record<string, string | string[] | undefined> }) {
  // `props?` : le test de fumée rend chaque page sans aucun argument (un paramètre par défaut fausserait les types de page de Next).
  const searchParams = props?.searchParams ?? {};
  const { u, r, demo } = contextePage('crm');
  const nom = nomsPersonnes();
  const personne = personneDePage(u, searchParams);
  const d = donneesSuivi(r, { identifiant: u.identifiant, role: u.role }, personne);
  const visibles = VUES_SUIVI.filter((v) => aPermission(u.role, v.permission));
  const courante = visibles.find((v) => v.id === searchParams.vue) ?? visibles[0];
  const compteurs = compterVues(d, visibles.map((v) => v.id));
  const entreprises = new Map(r.entreprises.all().map((e) => [e.id, e]));
  const projets = new Map(r.projets.all().map((p) => [p.id, p]));
  const lignes = FILTRES_SUIVI[courante.id as VueSuivi](d);
  const lien = (v: string) => `/suivi?vue=${v}${personne ? `&personne=${personne}` : ''}`;
  return (
    <div data-l="Suivi" className="l-page">
      <SlabTitle
        eyebrow="SUIVI · CE QU’IL FAUT TRAITER"
        title="Suivi"
        meta={visibles.map((v) => `${v.label} ${compteurs[v.id]}`).join(' · ')}
        right={demo ? <LSampleChip label="DÉMO" /> : undefined}
      />
      <div className="l-stack">
        <SlabCard title={courante.label} sub={u.role === 'admin' ? (personne ? `de ${nom(personne)}` : 'toute l’équipe') : 'votre périmètre'} i={1}>
          <FiltrePersonne chemin="/suivi" courante={personne} params={searchParams} />
          <div className="l-ag-tabs">
            {visibles.map((v) => (
              <Link key={v.id} className="l-link" href={lien(v.id)} aria-current={v.id === courante.id ? 'page' : undefined} style={v.id === courante.id ? { fontWeight: 700 } : undefined}>
                {v.label} ({compteurs[v.id]})
              </Link>
            ))}
          </div>
          {lignes.length === 0 ? (
            <LEmpty>Rien à traiter dans cette vue.</LEmpty>
          ) : (
            <ul className="l-rows l-card-body">
              {courante.id === 'paiements' && (lignes as Paiement[]).map((p) => (
                <li key={p.id} className="l-ag-tile">
                  <strong>{p.libelle}</strong> <Chip tone="warn">{euros(p.montant)}</Chip>
                  <span className="l-sub-line">{p.entrepriseId ? entreprises.get(p.entrepriseId)?.nom : '—'} · dû le {dateCourte(p.duLe)} · à vérifier</span>
                </li>
              ))}
              {courante.id === 'projets-bloques' && (lignes as Projet[]).map((p) => (
                <li key={p.id} className="l-ag-tile">
                  <Link className="l-link" href="/projets">{p.nom}</Link> <Badge>{p.etape}</Badge>
                  <span className="l-sub-line">{p.entrepriseId ? entreprises.get(p.entrepriseId)?.nom : '—'} · {p.motifBlocage ?? 'motif non précisé'}</span>
                </li>
              ))}
              {courante.id === 'incidents' && (lignes as Incident[]).map((i) => (
                <li key={i.id} className="l-ag-tile">
                  <Chip tone={i.gravite === 'haute' ? 'err' : 'warn'}>Gravité {i.gravite}</Chip> {i.titre}
                  <span className="l-sub-line">{i.projetId ? projets.get(i.projetId)?.nom : 'sans projet'} · ouvert le {dateCourte(i.ouvertLe)} · {i.details}</span>
                </li>
              ))}
              {['sans-action', 'reponses', 'devis'].includes(courante.id) && (lignes as Opportunite[]).map((o0) => {
                const o = opportunitePour(u.role, o0);
                return (
                  <li key={o.id} className="l-ag-tile">
                    <Link className="l-link" href={`/opportunites?vue=toutes#${o.id}`}>{o.titre}</Link> <Badge>{ETAPES_VENTE_LABELS[o.etape]}</Badge>
                    <span className="l-sub-line">
                      responsable {nom(o.proprietaire)}{o.auteur && o.auteur !== o.proprietaire ? ` · créée par ${nom(o.auteur)}` : ''} · modifiée le {dateCourte(o.majLe)}
                      {o.prochaineAction ? ` · prochaine action : ${o.prochaineAction}` : ' · aucune prochaine action'}
                      {o.montantEstime != null ? ` · ${euros(o.montantEstime)}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </SlabCard>
      </div>
    </div>
  );
}

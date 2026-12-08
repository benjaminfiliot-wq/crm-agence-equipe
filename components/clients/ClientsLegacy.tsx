'use client';

/**
 * /clients under the Bennett Legacy style (pages/clients.md §8): FounderOS's
 * ClientsView. Hero 2fr/1fr (Request Activity step line, Request Volume
 * meters), then Request Rhythm dot matrix, the Roster and the busiest-day
 * insight, then the inline draft-first request and the work board. Same view
 * model (lib/clients-view.ts) and actions (use-clients.ts) as the other trees;
 * Legacy kit and --l-* tokens only. No fee, term or revenue anywhere (CL-4).
 */
import { useMemo, useState } from 'react';
import { CalendarDays, Plus, UserPlus } from 'lucide-react';
import {
  Badge,
  BigStat,
  Chip,
  DotMatrix,
  InsightCard,
  LDialog,
  LEmpty,
  LSampleChip,
  LUnconfigured,
  MeterStack,
  Pressable,
  SlabCard,
  SlabTitle,
  StepLine,
  type BadgeTone,
  type Meter,
} from '@/components/legacy';
import { launchBlockedReason, writeBlockedReason, type ClientRosterRow, type ClientWorkRow, type ClientsView } from '@/lib/clients-view';
import type { ClientWorkStatus } from '@/lib/schemas';
import { BRIEF_PLACEHOLDER, LAUNCH_DIALOG_BODY, LAUNCH_DIALOG_TITLE, useClients } from './use-clients';
import type { ClientsSetup } from './ClientsG';

const TONE: Record<ClientWorkStatus, BadgeTone> = { draft: 'default', queued: 'default', running: 'accent', done: 'ok', failed: 'err' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n < 2 ? one : many}`;
const frac = (n: number, of: number) => (of > 0 ? n / of : 0);

type Actions = ReturnType<typeof useClients>;

export function ClientsLegacy({ view, setup }: { view: ClientsView; setup: ClientsSetup }) {
  const c = useClients();
  const [modal, setModal] = useState<'confirm' | null>(null);
  const [openWork, setOpenWork] = useState<string | null>(null);
  const [openClient, setOpenClient] = useState<string | null>(null);
  const [launchId, setLaunchId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const readOnly = writeBlockedReason(view);
  const newRequestBlocked = readOnly ?? (view.sample ? 'Données d’exemple : ajoutez un client pour rédiger une vraie demande' : view.roster.length === 0 ? 'Confirmez ou ajoutez d’abord un client' : null);
  const rows = useMemo(() => (view.selected ? view.work.filter((w) => w.clientId === view.selected) : view.work), [view.work, view.selected]);
  const selectedName = view.roster.find((r) => r.clientId === view.selected)?.name ?? null;
  const work = view.work.find((w) => w.id === openWork) ?? null;
  const client = view.roster.find((r) => r.clientId === openClient) ?? null;
  const launchRow = view.work.find((w) => w.id === launchId) ?? null;
  const v = view.volume;
  const busiest = view.busiestDay ? (view.rhythm.find((r) => r.day === view.busiestDay)?.count ?? 0) : 0;

  const doLaunch = async () => {
    if (!launchRow) return;
    const r = await c.launch(launchRow.id);
    setLaunchId(null);
    if (!r.ok) {
      setLaunchError(r.error);
      setOpenWork(launchRow.id);
    }
  };

  const meters: Meter[] = [
    { label: `Terminées ce mois-ci (${v.doneThisMonth}/${v.thisMonth})`, frac: frac(v.doneThisMonth, v.thisMonth), display: `${v.doneThisMonth} sur ${v.thisMonth}`, hue: 'var(--l-ok)' },
    { label: `Échouées ce mois-ci (${v.failedThisMonth}/${v.thisMonth})`, frac: frac(v.failedThisMonth, v.thisMonth), display: `${v.failedThisMonth} sur ${v.thisMonth}`, hue: 'var(--l-err)' },
    { label: `Ouvertes (${v.open}/${v.total})`, frac: frac(v.open, v.total), display: `${v.open} sur ${v.total}` },
  ];

  return (
    <div data-l="ClientsLegacy" className="l-page">
      <SlabTitle
        eyebrow={view.subtitle}
        title={view.title}
        meta={`${plural(view.roster.length, 'client confirmé', 'clients confirmés')} · ${plural(v.total, 'demande')} au total · les brouillons n’atteignent jamais le client`}
        right={
          <>
            {view.sample && (
              <span title={view.mode === 'filming' ? 'Jeu d’exemple du mode tournage : trois clients fictifs' : 'Aperçu sur une installation vierge : trois clients fictifs'}>
                <LSampleChip />
              </span>
            )}
            {view.roster.length > 0 && <Chip tone="ok">{view.roster.length} {view.roster.length > 1 ? 'confirmés' : 'confirmé'}</Chip>}
            <Chip tone={view.supersetState === 'connected' ? 'ok' : 'warn'}>{view.supersetState === 'connected' ? 'Superset prêt' : 'Superset inactif'}</Chip>
          </>
        }
      />

      <div className="l-stack">
        <div className="l-row l-row-hero">
          <SlabCard title="Activité des demandes" sub="14 derniers jours" i={1}>
            <div className="l-card-body pb-2">
              <BigStat value={view.activity.total14} size={30} chips={[{ tone: 'accent', text: `${plural(view.activity.finished.reduce((a, b) => a + b, 0), 'terminée')}` }]} caption="demandes faites, jour par jour" />
            </div>
            <StepLine
              series={view.activity.labels.map((label, i) => ({ label, count: view.activity.created[i] }))}
              unit=" demande(s)"
              empty={view.work.length === 0 ? 'Les demandes apparaissent ici au fil des brouillons enregistrés.' : 'Aucune demande sur les 14 derniers jours.'}
            />
          </SlabCard>
          <SlabCard title="Volume de demandes" sub="ce mois-ci" i={2} className="flex flex-col">
            <div className="l-card-body flex flex-1 flex-col">
              <BigStat value={v.open} unit={v.open > 1 ? 'ouvertes' : 'ouverte'} chips={v.failedThisMonth ? [{ tone: 'err', text: plural(v.failedThisMonth, 'échouée') }] : []} caption={`${plural(v.thisMonth, 'demande')} ce mois-ci`} />
              <MeterStack meters={meters} foot={`${v.total} au total · brouillon d’abord`} />
            </div>
          </SlabCard>
        </div>

        <div className="l-row l-row-three">
          <SlabCard title="Rythme des demandes" sub="par jour de la semaine, sur toute la période" i={3}>
            <div className="l-card-body l-cl-rhythm">
              {view.work.length === 0 ? (
                <p className="l-body-text">Le rythme hebdomadaire apparaît dès qu’il y a des demandes.</p>
              ) : (
                <>
                  <BigStat display={view.busiestDay ?? '-'} size={30} caption="jour le plus chargé" />
                  <DotMatrix cols={view.rhythm.map((r) => ({ label: r.day, count: r.count }))} />
                </>
              )}
            </div>
          </SlabCard>
          <SlabCard
            title="Portefeuille"
            sub={view.roster.length ? plural(view.roster.length, 'client') : 'clients confirmés uniquement'}
            i={4}
            action={
              <Pressable onClick={() => setModal('confirm')} disabled={Boolean(readOnly)} title={readOnly ?? undefined}>
                <UserPlus size={12} strokeWidth={1.7} aria-hidden /> {view.attioState === 'connected' ? 'Confirmer' : 'Ajouter'}
              </Pressable>
            }
          >
            {view.attioState === 'not_configured' && <LUnconfigured what="Attio" href={setup.attio} hint="définir ATTIO_API_KEY" />}
            {view.attioState === 'error' && <p className="l-err-text l-pad-x pt-3">Attio n’a pas répondu. Les clients confirmés restent affichés.</p>}
            {view.roster.length > 0 ? (
              <ul className="l-rows l-rows-ruled mt-3">
                {view.roster.map((r) => (
                  <li key={r.clientId}>
                    <Pressable tone="row" className="l-cl-roster" onClick={() => setOpenClient(r.clientId)} aria-current={view.selected === r.clientId || undefined}>
                      <span className="min-w-0">
                        <span className="l-sym">{r.name}</span>
                        <span className="l-sub-line">{rosterMeta(r)}</span>
                      </span>
                      <Badge tone={r.retainer ? 'accent' : 'default'}>{r.retainer ? 'Récurrent' : 'Projet'}</Badge>
                    </Pressable>
                  </li>
                ))}
              </ul>
            ) : (
              <LEmpty>{view.attioState === 'connected' ? 'Aucun client confirmé. Confirmez un client à partir de vos opportunités Attio.' : 'Aucun client pour l’instant. Ajoutez-en un à la main pour lancer une demande.'}</LEmpty>
            )}
          </SlabCard>
          <InsightCard
            badge={view.busiestDay ? `Jour le plus chargé · ${view.busiestDay}` : 'Jour le plus chargé'}
            icon={<CalendarDays size={13} strokeWidth={1.7} aria-hidden />}
            value={view.work.length ? busiest : null}
            display={view.work.length ? undefined : '-'}
            headline={view.work.length ? `${busiest === 1 ? 'demande tombe' : 'demandes tombent'} le ${view.busiestDay} plus que n’importe quel autre jour.` : 'Aucune demande pour l’instant.'}
            body={view.work.length ? `${plural(v.open, 'demande ouverte', 'demandes ouvertes')} en ce moment, pour ${plural(view.roster.length, 'client')}.` : 'Enregistrez un brouillon de demande pour un client confirmé et le rythme démarre ici.'}
            frac={frac(busiest, v.total)}
            i={5}
          />
        </div>

        <NewRequest view={view} c={c} setup={setup} blocked={newRequestBlocked} onLaunch={(id) => setLaunchId(id)} />

        <SlabCard
          title="Demandes de travail"
          sub={selectedName ? `${selectedName} uniquement` : plural(view.work.length, 'demande')}
          i={7}
          action={
            selectedName ? (
              <Pressable onClick={() => c.selectClient(null)} title="Afficher les demandes de tous les clients">
                Effacer le filtre
              </Pressable>
            ) : undefined
          }
        >
          {launchError && !work && <p className="l-err-text l-pad-x pt-3">{launchError}</p>}
          {rows.length === 0 ? (
            <LEmpty>{selectedName ? `Aucune demande pour ${selectedName} pour l’instant.` : 'Aucune demande de travail pour l’instant.'} Rédigez un brief pour un client confirmé et enregistrez-le en brouillon.</LEmpty>
          ) : (
            <ul className="l-rows l-rows-ruled mt-3">
              {rows.map((w) => (
                <li key={w.id}>
                  <Pressable tone="row" className="l-cl-work" onClick={() => setOpenWork(w.id)} title={w.brief}>
                    <span className="l-sym l-cl-who">{w.clientName}</span>
                    <span className="l-cl-brief">{w.briefLine}</span>
                    <Badge tone={TONE[w.status]}>{w.statusLabel}</Badge>
                    <span className="l-when">{w.age}</span>
                  </Pressable>
                </li>
              ))}
            </ul>
          )}
        </SlabCard>
      </div>

      {modal === 'confirm' && <ConfirmDialog view={view} c={c} setup={setup} onClose={() => setModal(null)} />}
      {work && (
        <WorkDialog
          view={view}
          w={work}
          c={c}
          setup={setup}
          error={launchError}
          onClose={() => {
            setOpenWork(null);
            setLaunchError(null);
          }}
          onLaunch={() => setLaunchId(work.id)}
        />
      )}
      {client && <ClientDialog view={view} r={client} c={c} onClose={() => setOpenClient(null)} />}
      <LDialog
        open={Boolean(launchRow)}
        onClose={() => setLaunchId(null)}
        title={LAUNCH_DIALOG_TITLE}
        width={440}
        footer={
          <>
            <Pressable onClick={() => setLaunchId(null)}>Annuler</Pressable>
            <Pressable tone="primary" onClick={() => void doLaunch()} disabled={launchRow ? c.busy === `launch:${launchRow.id}` : false}>
              Lancer le brouillon
            </Pressable>
          </>
        }
      >
        <p className="l-prose">{LAUNCH_DIALOG_BODY}</p>
        {launchRow && (
          <p className="l-caption">
            {launchRow.clientName} · {launchRow.briefLine}
          </p>
        )}
      </LDialog>
    </div>
  );
}

function rosterMeta(r: ClientRosterRow): string {
  const parts = [r.company && r.company !== r.name ? r.company : null, r.slackChannel ? `#${r.slackChannel.replace(/^#/, '')}` : null, r.lastRequestAge ? `dernière demande il y a ${r.lastRequestAge}` : 'aucune demande pour l’instant'];
  return parts.filter(Boolean).join(' · ');
}

/** FO's inline request: the mono brief box with Save draft request and Start draft in Superset. */
function NewRequest({ view, c, setup, blocked, onLaunch }: { view: ClientsView; c: Actions; setup: ClientsSetup; blocked: string | null; onLaunch: (id: string) => void }) {
  const [clientId, setClientId] = useState(view.selected ?? view.roster[0]?.clientId ?? '');
  const [brief, setBrief] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const launchBlocked = launchBlockedReason(view);
  const empty = !brief.trim();
  const save = async (thenLaunch: boolean) => {
    setError(null);
    setSaved(false);
    const r = await c.saveDraft(clientId, brief.trim());
    if (!r.ok) return setError(r.error);
    setBrief('');
    setSaved(true);
    if (thenLaunch && r.id) onLaunch(r.id);
  };
  return (
    <SlabCard title="Nouvelle demande" sub="enregistrée en brouillon · rien ne démarre tant que vous ne la lancez pas · rien n’est envoyé au client" i={6}>
      <div className="l-card-body l-cl-new">
        <div className="l-cl-new-side">
          <label className="l-form-label" htmlFor="l-cl-client">
            Client
          </label>
          <select id="l-cl-client" className="l-select" value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={Boolean(blocked)} title={blocked ?? undefined}>
            {view.roster.length === 0 && <option value="">Aucun client confirmé</option>}
            {view.roster.map((r) => (
              <option key={r.clientId} value={r.clientId}>
                {r.name}
              </option>
            ))}
          </select>
          {view.supersetState !== 'connected' && view.mode === 'live' && (
            <div className="mt-3">
              <Chip tone="warn">Superset non configuré</Chip>
              <p className="l-caption">Les brouillons s’enregistrent sans lui.</p>
              <Pressable href={setup.superset} title={view.supersetDetail}>
                Configurer <span aria-hidden>›</span>
              </Pressable>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <label className="l-form-label" htmlFor="l-cl-brief">
            Brief
          </label>
          <textarea id="l-cl-brief" className="l-textarea" value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={BRIEF_PLACEHOLDER} disabled={Boolean(blocked)} title={blocked ?? undefined} />
          <div className="l-cl-new-actions">
            {blocked && <span className="l-caption mt-0">{blocked}</span>}
            {error && <span className="l-err-text">{error}</span>}
            {saved && !error && <span className="l-caption mt-0">Brouillon enregistré.</span>}
            <Pressable onClick={() => void save(false)} disabled={Boolean(blocked) || empty || !clientId || c.busy === 'draft'} title={blocked ?? (empty ? 'Rédigez d’abord un brief' : undefined)}>
              <Plus size={12} strokeWidth={1.7} aria-hidden /> Enregistrer le brouillon
            </Pressable>
            <Pressable tone="primary" onClick={() => void save(true)} disabled={Boolean(blocked) || empty || Boolean(launchBlocked)} title={blocked ?? (empty ? 'Rédigez d’abord un brief' : (launchBlocked ?? undefined))}>
              Lancer le brouillon dans Superset
            </Pressable>
          </div>
        </div>
      </div>
    </SlabCard>
  );
}

function ConfirmDialog({ view, c, setup, onClose }: { view: ClientsView; c: Actions; setup: ClientsSetup; onClose: () => void }) {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    setError(null);
    const r = await c.addManual(name.trim(), company.trim());
    if (r.ok) onClose();
    else setError(r.error);
  };
  return (
    <LDialog title={view.attioState === 'connected' ? 'Confirmer un client' : 'Ajouter un client'} sub="Un payeur n’est pas un client tant que vous ne l’avez pas confirmé ici." onClose={onClose}>
      {view.attioState === 'connected' && (
        <div className="mb-5">
          <div className="l-form-label">Opportunités Attio</div>
          {view.candidates.length === 0 ? (
            <p className="l-body-text">Toutes les opportunités Attio sont déjà confirmées.</p>
          ) : (
            <ul className="l-rows l-rows-ruled">
              {view.candidates.map((d) => (
                <li key={d.clientId} className="l-cl-cand">
                  <span className="min-w-0">
                    <span className="l-sym">{d.name}</span>
                    <span className="l-sub-line">{d.status || 'Sans étape'}</span>
                  </span>
                  <Pressable
                    disabled={c.busy === `confirm:${d.clientId}`}
                    onClick={async () => {
                      const r = await c.confirmAttio(d.clientId, d.name);
                      if (!r.ok) setError(r.error);
                    }}
                  >
                    Confirmer
                  </Pressable>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {view.attioState === 'not_configured' && <LUnconfigured what="Attio" href={setup.attio} hint="définir ATTIO_API_KEY" />}
      <div className="l-form-label">Ajouter à la main</div>
      <input className="l-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du client ou du contact" aria-label="Nom" maxLength={200} />
      <input className="l-input mt-2" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Entreprise (facultatif)" aria-label="Entreprise" maxLength={200} />
      <div className="mt-3 flex justify-end">
        <Pressable tone="primary" onClick={() => void add()} disabled={!name.trim() || c.busy === 'add'}>
          Ajouter le client
        </Pressable>
      </div>
      {error && <p className="l-err-text mt-3">{error}</p>}
    </LDialog>
  );
}

function WorkDialog({ view, w, c, setup, error, onClose, onLaunch }: { view: ClientsView; w: ClientWorkRow; c: Actions; setup: ClientsSetup; error: string | null; onClose: () => void; onLaunch: () => void }) {
  const blocked = launchBlockedReason(view, w);
  const local = writeBlockedReason(view) ?? (w.sample ? 'Données d’exemple : rien n’est enregistré' : null);
  return (
    <LDialog
      title={w.clientName}
      sub={<Badge tone={TONE[w.status]}>{w.statusLabel}</Badge>}
      onClose={onClose}
      footer={
        <>
          <Pressable onClick={() => void c.setStatus(w.id, 'failed')} disabled={Boolean(local) || w.status === 'failed'} title={local ?? undefined}>
            Marquer échouée
          </Pressable>
          <Pressable onClick={() => void c.setStatus(w.id, 'done')} disabled={Boolean(local) || w.status === 'done'} title={local ?? undefined}>
            Marquer terminée
          </Pressable>
          <Pressable tone="primary" onClick={onLaunch} disabled={Boolean(blocked)} title={blocked ?? undefined}>
            {w.status === 'failed' ? 'Relancer dans Superset' : 'Lancer le brouillon dans Superset'}
          </Pressable>
        </>
      }
    >
      <p className="l-quote">{w.brief}</p>
      <dl className="l-kv mt-4">
        <div>
          <dt>Demandée le</dt>
          <dd>{new Date(w.createdAt).toLocaleString('fr-FR')}</dd>
        </div>
        {w.finishedAt && (
          <div>
            <dt>{w.status === 'failed' ? 'Échouée le' : 'Terminée le'}</dt>
            <dd>{new Date(w.finishedAt).toLocaleString('fr-FR')}</dd>
          </div>
        )}
        {w.supersetWorkspace && (
          <div>
            <dt>Espace de travail Superset</dt>
            <dd>{w.supersetWorkspace}</dd>
          </div>
        )}
      </dl>
      {w.detail && <p className={w.status === 'failed' ? 'l-err-text mt-3' : 'l-caption'}>{w.detail}</p>}
      {error && <p className="l-err-text mt-3">{error}</p>}
      {view.supersetState !== 'connected' && view.mode === 'live' && <LUnconfigured what="Superset" href={setup.superset} hint={view.supersetDetail} />}
    </LDialog>
  );
}

function ClientDialog({ view, r, c, onClose }: { view: ClientsView; r: ClientRosterRow; c: Actions; onClose: () => void }) {
  const [retainer, setRetainer] = useState(r.retainer);
  const [slack, setSlack] = useState(r.slackChannel ?? '');
  const [project, setProject] = useState(r.supersetProject ?? '');
  const [arm, setArm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const local = writeBlockedReason(view) ?? (view.sample ? 'Données d’exemple : rien n’est enregistré' : null);
  const dirty = retainer !== r.retainer || slack !== (r.slackChannel ?? '') || project !== (r.supersetProject ?? '');
  return (
    <LDialog
      title={r.name}
      sub={`${r.source === 'attio' ? 'Opportunité Attio' : 'Ajouté à la main'} · confirmé le ${new Date(r.confirmedAt).toLocaleDateString('fr-FR')}`}
      onClose={onClose}
      footer={
        <>
          {arm ? (
            <Pressable
              disabled={c.busy === `unconfirm:${r.clientId}`}
              onClick={async () => {
                const res = await c.unconfirm(r.clientId);
                if (res.ok) onClose();
                else setError(res.error);
              }}
            >
              Retirer {r.name} : le client quitte le portefeuille
            </Pressable>
          ) : (
            <Pressable onClick={() => setArm(true)} disabled={Boolean(local)} title={local ?? undefined}>
              Retirer la confirmation
            </Pressable>
          )}
          <Pressable
            tone="primary"
            disabled={Boolean(local) || !dirty || c.busy === `edit:${r.clientId}`}
            title={local ?? undefined}
            onClick={async () => {
              setError(null);
              const res = await c.editClient({ clientId: r.clientId, name: r.name, retainer, slackChannel: slack.trim(), supersetProject: project.trim() });
              if (!res.ok) setError(res.error);
            }}
          >
            Enregistrer
          </Pressable>
        </>
      }
    >
      <Pressable
        onClick={() => {
          c.selectClient(r.clientId);
          onClose();
        }}
      >
        Afficher les demandes de ce client
      </Pressable>
      <label className="l-cl-check">
        <input type="checkbox" checked={retainer} onChange={(e) => setRetainer(e.target.checked)} disabled={Boolean(local)} /> Client récurrent
      </label>
      <label className="l-form-label" htmlFor="l-cl-slack">
        Canal Slack
      </label>
      <input id="l-cl-slack" className="l-input" value={slack} onChange={(e) => setSlack(e.target.value)} placeholder="nom-du-client ou C0123ABCD" disabled={Boolean(local)} />
      {r.slackHref && (
        <a className="l-link mt-1 inline-block" href={r.slackHref} target="_blank" rel="noreferrer">
          Ouvrir le canal Slack
        </a>
      )}
      <label className="l-form-label" htmlFor="l-cl-project">
        Projet Superset
      </label>
      <input id="l-cl-project" className="l-input" value={project} onChange={(e) => setProject(e.target.value)} placeholder="Identifiant du projet (vide : SUPERSET_PROJECT_ID)" disabled={Boolean(local)} />
      {error && <p className="l-err-text mt-3">{error}</p>}
    </LDialog>
  );
}

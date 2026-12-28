'use client'

import { useEffect, useRef, useState } from 'react'
import { Ticket, Grid2X2, Trophy, Shuffle, RotateCcw, UserRound, Phone, Star, Check, LockKeyhole, Hash, Search, Plus, Trash2 } from 'lucide-react'

type Picks = [number[], number[]]
type DraftGrid = { id: string; picks: Picks }
type SavedTicket = { id: string; round: number; name: string; phone: string; picks: string; created: number }
type SavedDraw = { round: number; picks: string; created: number }
type LotoData = { tickets: SavedTicket[]; draws: SavedDraw[] }

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const empty = (): Picks => [[], []]
const newDraft = (): DraftGrid => ({ id: crypto.randomUUID(), picks: empty() })
const num = (n: number) => '#' + String(n).padStart(3, '0')
const money = (n: number) => n.toLocaleString('fr-FR') + ' $'
const isComplete = (p: Picks) => p[0].length === 5 && p[1].length === 2

function random(): Picks {
  return [50, 12].map((n, i) => {
    const pool = range(n), values: number[] = []
    while (values.length < (i ? 2 : 5)) {
      const x = crypto.getRandomValues(new Uint32Array(1))[0]
      if (x < Math.floor(4294967296 / pool.length) * pool.length) values.push(pool.splice(x % pool.length, 1)[0])
    }
    return values.sort((a, b) => a - b)
  }) as Picks
}

function Balls({ p }: { p: Picks }) {
  return <div className="balls">{p.map((a, i) => range(i ? 2 : 5).map(j =>
    <b className={(i ? 'star ' : '') + (a[j - 1] ? 'on' : '')} key={i + '-' + j}>{a[j - 1] || '·'}</b>,
  ))}</div>
}

export default function Home() {
  const [tab, T] = useState(0)
  const [drafts, setDrafts] = useState<DraftGrid[]>([{ id: '', picks: empty() }])
  const [selectedDraft, selectDraft] = useState(0)
  const [draftRound, setDraftRound] = useState<number | null>(null)
  const [drawPicks, setDrawPicks] = useState<Picks>(empty)
  const [name, N] = useState(''), [phone, F] = useState('')
  const [data, D] = useState<LotoData | null>(null)
  const [busy, B] = useState(false), [msg, M] = useState('')
  const [query, Q] = useState(''), [history, H] = useState(0), [confirm, C] = useState(false)
  const [password, setPassword] = useState('')
  const submitting = useRef(false)

  async function refresh() {
    const response = await fetch('/api/loto', { cache: 'no-store' })
    if (response.status === 401) { D(null); return }
    if (response.status === 503) {
      M('Configure DATABASE_URL et LTD_PASSWORD (16 caractères minimum) dans Vercel, puis redéploie.')
      return
    }
    if (!response.ok) throw Error()
    D(await response.json())
  }

  async function session(action: string) {
    if (submitting.current) return
    submitting.current = true
    B(true); M('')
    try {
      const response = await fetch('/api/loto', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, password }),
      })
      if (response.status === 401) { M('Mot de passe incorrect.'); return }
      if (response.status === 503) {
        M('Configure DATABASE_URL et LTD_PASSWORD (16 caractères minimum) dans Vercel, puis redéploie.')
        return
      }
      if (!response.ok) throw Error()
      setPassword('')
      if (action === 'logout') { location.reload(); return }
      await refresh()
    } catch { M('Connexion impossible. Vérifie la configuration PostgreSQL.') }
    finally { submitting.current = false; B(false) }
  }

  useEffect(() => { refresh().catch(() => M('Connexion impossible. Recharge la page.')) }, [])

  const draws = data?.draws || [], round = (draws[0]?.round || 0) + 1
  const tickets = data?.tickets || [], active = tickets.filter(ticket => ticket.round === round)
  const draw = tab === 2, p = draw ? drawPicks : drafts[selectedDraft].picks
  const complete = isComplete(p), completedCount = drafts.filter(grid => isComplete(grid.picks)).length
  const allComplete = completedCount === drafts.length
  const staleDrafts = draftRound !== null && draftRound !== round

  function updatePicks(update: Picks | ((previous: Picks) => Picks)) {
    if (submitting.current) return
    M('')
    if (draw) setDrawPicks(previous => typeof update === 'function' ? update(previous) : update)
    else {
      setDraftRound(previous => previous ?? round)
      setDrafts(previous => previous.map((grid, index) => index === selectedDraft
        ? { id: grid.id || crypto.randomUUID(), picks: typeof update === 'function' ? update(grid.picks) : update }
        : grid))
    }
  }

  function change(index: number) {
    if (index === tab || submitting.current) return
    T(index); Q(''); M(''); C(false); H(0)
    setDrawPicks(empty())
    refresh().catch(() => M('Actualisation impossible.'))
  }

  function pick(index: number, value: number) {
    updatePicks(previous => previous.map((values, i) => index !== i ? values
      : values.includes(value) ? values.filter(x => x !== value)
      : values.length < (i ? 2 : 5) ? [...values, value].sort((a, b) => a - b) : values) as Picks)
  }

  function addGrid() {
    if (submitting.current || !complete) return
    setDrafts(previous => [...previous, newDraft()])
    selectDraft(drafts.length)
    M('')
  }

  function removeGrid(index: number) {
    if (submitting.current || drafts.length === 1) return
    setDrafts(previous => previous.filter((_, i) => i !== index))
    selectDraft(previous => index < previous ? previous - 1 : Math.min(previous, drafts.length - 2))
    M('')
  }

  function useCurrentRound() {
    if (submitting.current) return
    setDrafts(previous => previous.map(grid => ({ ...grid, id: crypto.randomUUID() })))
    setDraftRound(round)
    M('Tes grilles sont prêtes pour le tirage ' + num(round) + '.')
  }

  async function save() {
    if (submitting.current || !data || (draw ? !complete || !active.length
      : !allComplete || !name.trim() || !/[0-9]/.test(phone) || staleDrafts)) return
    if (draw && !confirm) { C(true); return }
    submitting.current = true
    B(true); M('')
    const submittedRound = draw ? round : draftRound ?? round
    const count = drafts.length
    const customer = name.trim()
    const payload = draw
      ? { action: 'draw', round: submittedRound, picks: p }
      : { action: 'add', round: submittedRound, name, phone, grids: drafts }
    try {
      const response = await fetch('/api/loto', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      })
      C(false)
      if (response.status === 401) { D(null); M('Session expirée. Reconnecte-toi.'); return }
      if (response.ok) {
        if (draw) { setDrawPicks(empty()); H(submittedRound); T(3) }
        else {
          setDrafts([newDraft()]); selectDraft(0); setDraftRound(null); N(''); F('')
          M(count === 1 ? 'Grille enregistrée pour ' + customer + ' !'
            : count + ' grilles enregistrées pour ' + customer + ' — ' + money(count * 2500) + ' au total !')
        }
        try { await refresh() }
        catch { M('Enregistrement confirmé. La liste n’a pas pu être actualisée, recharge-la pour voir les grilles.') }
      } else {
        const details = await response.json().catch(() => ({}))
        M(details.message || 'Enregistrement refusé. Tes grilles restent dans le formulaire.')
        await refresh().catch(() => {})
      }
    } catch {
      M(draw ? 'Connexion interrompue. Vérifie les résultats avant de réessayer.'
        : 'Connexion interrompue. Tes grilles restent prêtes. Réessaie pour confirmer leur enregistrement.')
    } finally { submitting.current = false; B(false) }
  }

  const result = draws.find(item => item.round === history) || draws[0]
  const winning: Picks | undefined = result && JSON.parse(result.picks)
  const rows = tickets.filter(ticket => ticket.round === (tab === 1 ? round : result?.round)).map(ticket => {
    const a: Picks = JSON.parse(ticket.picks)
    const hits = a.map((values, i) => values.filter(x => winning?.[i].includes(x)).length)
    return { ...ticket, a, hits, score: hits[0] * 3 + hits[1] }
  }).sort((a, b) => tab === 1 ? 0 : b.score - a.score)
  const winners = rows.filter(ticket => ticket.score === 17)

  if (!data) return <main style={{ maxWidth: 440, paddingTop: '12vh' }}><article>
    <strong><em>LTD</em> LOTO</strong><h2 style={{ marginTop: 26 }}>Espace employés</h2>
    <form onSubmit={event => { event.preventDefault(); session('login') }}>
      <label>Mot de passe LTD<div className="input"><LockKeyhole /><input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></div></label>
      {msg && <p role="status">{msg}</p>}<button disabled={busy} className="save">Se connecter</button>
    </form>
  </article></main>

  return <>
    <header><nav><strong><em>LTD</em> LOTO</strong>{['Nouvelle grille', 'Grilles', 'Tirage', 'Résultats'].map((label, index) => {
      const Icon = [Grid2X2, Ticket, Shuffle, Trophy][index]
      return <button key={index} className={tab === index ? 'current' : ''} disabled={busy} onClick={() => change(index)}><Icon />{label}</button>
    })}</nav></header>
    <main>
      <section className="banner"><div><small>LTD GASOLINE &nbsp; / &nbsp; LITTLE SEOUL</small><h1>Tirage {num(round)}</h1>
        <div className="meta"><span>● &nbsp;Inscriptions ouvertes</span><Ticket />{active.length} grille{active.length === 1 ? '' : 's'}</div></div>
        <div className="art" aria-hidden>{range(26).map(i => <i key={i} style={{ left: (i * 37 % 100) + '%', top: (i * 29 % 100) + '%', transform: 'rotate(' + i * 43 + 'deg)' }} />)}<b>23</b><b>7</b><b>14</b><u>★</u><u>★</u></div>
      </section>
      {msg && <p role="status">{msg}</p>}
      {tab === 0 || draw ? <div className="layout"><article>
        <div className="line"><h2>{draw ? 'Combinaison gagnante' : 'Compose tes grilles'}</h2><div className="line">
          <button className="flash" disabled={busy} onClick={() => updatePicks(random())}><Shuffle />{draw ? 'Aléatoire' : 'Flash'}</button>
          <button className="reset" disabled={busy} title="Effacer la sélection" onClick={() => updatePicks(empty())}><RotateCcw /></button>
        </div></div>
        {!draw && <div className="draft-tabs" role="tablist" aria-label="Grilles à préparer">{drafts.map((grid, index) =>
          <button key={grid.id || 'first'} role="tab" aria-selected={selectedDraft === index} aria-controls="grid-editor" id={'grid-tab-' + index}
            className={selectedDraft === index ? 'selected' : ''} disabled={busy} onClick={() => selectDraft(index)}>
            {isComplete(grid.picks) ? <Check /> : <Ticket />}Grille {index + 1}
          </button>,
        )}</div>}
        <div id="grid-editor" role={!draw ? 'tabpanel' : undefined} aria-labelledby={!draw ? 'grid-tab-' + selectedDraft : undefined}>
          {[0, 1].map(i => <div key={i} className={'part p' + i}><h3>{i ? <Star /> : <Hash />}Choisis {i ? '2 étoiles' : '5 numéros'}<span>{p[i].length} / {i ? 2 : 5}</span></h3>
            <div className="grid">{range(i ? 12 : 50).map(value => <button key={value} className={i ? 'star' : ''} disabled={busy}
              aria-label={(i ? 'Étoile ' : 'Numéro ') + value} aria-pressed={p[i].includes(value)} onClick={() => pick(i, value)}>{value}</button>)}</div>
          </div>)}
        </div>
        {!draw && <div className="add-grid-area"><button className="add-grid" disabled={busy || !complete} onClick={addGrid}><Plus />Ajouter une grille</button>
          <span className="draft-help">{complete ? 'Prépare une autre grille avant de tout enregistrer.' : 'Complète cette grille pour en ajouter une autre.'}</span>
        </div>}
      </article><aside><h2>{draw ? <Trophy /> : <Ticket />}{draw ? 'Valider le tirage' : 'Ton ticket'}</h2>
        {!draw ? <><label>Nom du joueur RP<div className="input"><UserRound /><input disabled={busy} maxLength={60} value={name} onChange={event => N(event.target.value)} placeholder="Prénom Nom" /></div></label>
          <label>Téléphone RP<div className="input"><Phone /><input disabled={busy} type="tel" autoComplete="off" maxLength={26} placeholder="555-0123" value={phone} onChange={event => F(event.target.value.replace(/[^0-9+(). -]/g, ''))} /></div></label>
          <span className="draft-help">Coordonnées communes à toutes les grilles.</span>
        </> : <p>{active.length ? 'Saisis les boules tirées ou utilise le tirage aléatoire. La validation clôture les inscriptions.' : 'Enregistre au moins une grille pour lancer le tirage.'}</p>}
        <div className="tear" />
        {draw ? <><h4>Numéros gagnants</h4><Balls p={p} /></> : <>
          <div className="line"><h4>{drafts.length} grille{drafts.length === 1 ? '' : 's'} à enregistrer</h4><span className="draft-progress">{completedCount} / {drafts.length} complète{drafts.length === 1 ? '' : 's'}</span></div>
          <div className="draft-list">{drafts.map((grid, index) => <div className={'draft-preview' + (selectedDraft === index ? ' selected' : '')} key={grid.id || 'first'}>
            <div className="line"><button className="edit-draft" disabled={busy} onClick={() => selectDraft(index)} aria-label={'Modifier la grille ' + (index + 1)}>Grille {index + 1}</button>
              <div className="draft-controls"><span className={isComplete(grid.picks) ? 'ready-badge' : 'pending-badge'}>{isComplete(grid.picks) ? 'Complète' : 'À compléter'}</span>
                {drafts.length > 1 && <button className="remove-grid" disabled={busy} onClick={() => removeGrid(index)} aria-label={'Supprimer la grille ' + (index + 1)}><Trash2 /></button>}
              </div></div><Balls p={grid.picks} />
          </div>)}</div>
          <div className="ticket-total"><div><b>Total à régler</b><span>{drafts.length} × {money(2500)}</span></div><b>{money(drafts.length * 2500)}</b></div>
          {staleDrafts && <div className="stale-drafts"><p>Le tirage {num(draftRound)} est terminé. Vérifie les grilles enregistrées avant de préparer une nouvelle participation.</p>
            <button disabled={busy} className="flash" onClick={useCurrentRound}>Utiliser le tirage {num(round)}</button>
          </div>}
        </>}
        <button className="save" disabled={busy || (draw ? !complete || !active.length : !allComplete || !name.trim() || !/[0-9]/.test(phone) || staleDrafts)} onClick={save}><Check />
          {busy ? 'Enregistrement…' : draw ? 'Clôturer le tirage' : drafts.length === 1 ? 'Enregistrer la grille' : 'Enregistrer les ' + drafts.length + ' grilles'}
        </button>
        <div className="barcode" /><small>LTD • LITTLE SEOUL • {num(draw ? round : draftRound ?? round)}</small>
      </aside></div> : <article>
        <div className="line"><h2>{tab === 1 ? 'Grilles enregistrées' : 'Résultats'}</h2>{tab === 3 && result && <select value={result.round} onChange={event => H(+event.target.value)}>
          {draws.map(item => <option key={item.round} value={item.round}>Tirage {num(item.round)} · {new Date(Number(item.created)).toLocaleDateString('fr-FR')}</option>)}
        </select>}</div>
        {tab === 3 && result && <section className="result"><Balls p={winning!} /><h3><Trophy />{winners.length ? 'Jackpot • ' + winners.map(ticket => ticket.name + ' (' + (ticket.phone || 'sans numéro') + ')').join(', ') : 'Aucun gagnant du jackpot'}</h3>5 numéros et 2 étoiles pour remporter le jackpot.</section>}
        {!rows.length ? <p>{tab === 1 ? 'Aucune grille enregistrée pour ce tirage.' : 'Aucun tirage terminé.'}</p> : <>
          <div className="input"><Search /><input placeholder="Nom ou téléphone RP" value={query} onChange={event => Q(event.target.value)} /></div>
          {rows.filter(ticket => ticket.name.toLowerCase().includes(query.toLowerCase()) || (/\d/.test(query) && (ticket.phone || '').replace(/\D/g, '').includes(query.replace(/\D/g, '')))).map(ticket =>
            <div className="row" key={ticket.id}><div><b>{ticket.name}</b><div style={{ marginTop: 5 }}>{ticket.phone}</div><small>Ticket {ticket.id.slice(0, 8).toUpperCase()}</small></div><Balls p={ticket.a} />
              {tab === 3 && <b>{ticket.score === 17 ? '🏆 Jackpot' : ticket.hits[0] + ' / 5 + ' + ticket.hits[1] + ' / 2 ★'}</b>}
            </div>,
          )}
        </>}
      </article>}
      <footer><LockKeyhole />Espace LTD • Little Seoul <button disabled={busy} onClick={() => session('logout')}>Déconnexion</button></footer>
    </main>
    {confirm && <div className="overlay"><article role="dialog" aria-modal="true" aria-label="Confirmer le tirage"><h2>Clôturer le tirage {num(round)} ?</h2><Balls p={p} /><p>Ce résultat sera définitif. Le prochain tirage ouvrira automatiquement.</p>
      <button className="save" disabled={busy} onClick={save}>Confirmer le résultat</button><button className="reset" disabled={busy} onClick={() => C(false)}>Annuler</button>
    </article></div>}
  </>
}

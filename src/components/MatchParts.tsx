import { useEffect, useState } from 'react'
import Logo from './Logo'
import { isViewer } from '../lib/db'
import MatchEntry from './MatchEntry'
import { clearResult, loadDraft, saveDraft, type Draft } from '../lib/results'
import type { Match, Team } from '../lib/types'

export function Resting({ teams, round }: { teams: Team[]; round: Match[] }) {
  const playing = new Set(round.flatMap((m) => [m.homeId, m.awayId]))
  const rest = teams.filter((t) => !playing.has(t.id!))
  if (!rest.length) return null
  return <span className="text-xs text-muted">Rest: {rest.map((t) => t.name).join(', ')}</span>
}

export function MatchRow({ m, home, away, onClick }: { m: Match; home?: Team; away?: Team; onClick: () => void }) {
  const played = m.homeScore !== undefined
  return (
    <button onClick={onClick} className="card grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 p-3">
      <div className="flex items-center justify-end gap-2 text-right">
        <span className="font-medium">{home?.shortName}</span><Logo blob={home?.logo} name={home?.shortName ?? ''} size={32} />
      </div>
      <div className={`min-w-16 rounded-lg px-3 py-1 text-center font-semibold ${played ? 'bg-accent text-accent-ink' : 'bg-card2 text-muted'}`}>
        {played ? `${m.homeScore} - ${m.awayScore}` : 'vs'}
      </div>
      <div className="flex items-center gap-2">
        <Logo blob={away?.logo} name={away?.shortName ?? ''} size={32} /><span className="font-medium">{away?.shortName}</span>
      </div>
    </button>
  )
}

export function ScoreSheet({ m, home, away, onClose }: { m: Match; home: Team; away: Team; onClose: () => void }) {
  const [d, setD] = useState<Draft | null>(null)
  useEffect(() => { loadDraft(m).then(setD) }, [m])
  if (!d) return null
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-10" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-4 text-center text-sm text-muted">Full time</h2>
        <MatchEntry home={home} away={away} draft={d} onChange={setD} />
        <button className="btn mt-6 w-full" onClick={async () => { await saveDraft(m, d); onClose() }}>Save result</button>
        {m.homeScore !== undefined && <button className="mt-3 w-full text-bad" onClick={async () => { await clearResult(m); onClose() }}>Clear result</button>}
      </div>
    </div>
  )
}

/** One matchday at a time (‹ ›), or the full list. Tap a match to enter its score. */
export function RoundList({ matches, teams, byId, onEdit }: {
  matches: Match[]; teams: Team[]; byId: Map<number, Team>; onEdit: (m: Match) => void
}) {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b)
  // start on the first matchday that still has games to play
  const firstOpen = rounds.findIndex((r) => matches.some((m) => m.round === r && m.homeScore === undefined))
  const [idx, setIdx] = useState(firstOpen === -1 ? Math.max(0, rounds.length - 1) : firstOpen)
  const [full, setFull] = useState(false)
  if (!rounds.length) return null
  const at = Math.min(idx, rounds.length - 1)

  const Day = ({ r }: { r: number }) => {
    const inRound = matches.filter((m) => m.round === r)
    return (
      <section className="mb-5">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="title text-sm text-accent">Matchday {r}</h3>
          <Resting teams={teams} round={inRound} />
        </div>
        <ul className="space-y-2">
          {inRound.map((m) => (
            <li key={m.id}><MatchRow m={m} home={byId.get(m.homeId!)} away={byId.get(m.awayId!)} onClick={() => !isViewer && onEdit(m)} /></li>
          ))}
        </ul>
      </section>
    )
  }

  const arrow = 'flex h-9 w-9 items-center justify-center rounded-full border border-line text-lg disabled:opacity-30'
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        {full ? <div className="title text-sm text-muted">All matchdays</div> : (
          <div className="flex items-center gap-3">
            <button className={arrow} disabled={at === 0} onClick={() => setIdx(at - 1)} aria-label="Previous matchday">‹</button>
            <div className="title min-w-28 text-center text-base">Matchday {rounds[at]} <span className="text-muted">/ {rounds.length}</span></div>
            <button className={arrow} disabled={at === rounds.length - 1} onClick={() => setIdx(at + 1)} aria-label="Next matchday">›</button>
          </div>
        )}
        <button className="title rounded-full border border-line px-4 py-1.5 text-xs text-muted" onClick={() => setFull(!full)}>
          {full ? 'By matchday' : 'Full list'}
        </button>
      </div>
      {full ? rounds.map((r) => <Day key={r} r={r} />) : <Day r={rounds[at]} />}
    </div>
  )
}

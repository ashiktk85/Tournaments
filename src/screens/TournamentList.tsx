import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { removeEverywhere } from '../lib/backup'
import type { Mode, Tournament } from '../lib/types'

const MODES: { value: Mode; label: string; desc: string }[] = [
  { value: 'league', label: 'League', desc: 'Everyone plays everyone' },
  { value: 'leagueko', label: 'League + Playoffs', desc: 'League table, then the top teams play a knockout' },
  { value: 'knockout', label: 'Knockout', desc: 'Bracket, lose and you are out' },
  { value: 'groups', label: 'Groups + Knockout', desc: 'Group stage then bracket' },
]

export default function TournamentList({ onOpen }: { onOpen: (id: number) => void }) {
  const list = useLiveQuery(() => db.tournaments.orderBy('createdAt').reverse().toArray(), [])
  const [creating, setCreating] = useState(false)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="title text-lg">Your tournaments</h2>
        <button onClick={() => setCreating(true)} className="btn">+ New</button>
      </div>

      {list?.length === 0 && <p className="mt-16 text-center text-muted">No tournaments yet. Tap “+ New”.</p>}

      <ul className="space-y-3">
        {list?.map((t) => (
          <li key={t.id} className="flex items-center justify-between card p-4">
            <button className="flex-1 text-left" onClick={() => onOpen(t.id!)}>
              <div className="font-medium">{t.name}</div>
              <div className="text-sm text-muted">{MODES.find((m) => m.value === t.mode)?.label}{t.mode === 'leagueko' ? ` · top ${t.playoffTeams} playoffs` : t.legs === 2 ? ' · 2 legs' : ''}</div>
            </button>
            <button
              className="px-2 text-muted"
              aria-label="Delete"
              onClick={() => confirm(`Delete “${t.name}”?`) && removeEverywhere(t)}
            >🗑</button>
          </li>
        ))}
      </ul>

      {creating && <CreateSheet onClose={() => setCreating(false)} onCreated={onOpen} />}
    </div>
  )
}

function CreateSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const [name, setName] = useState('')
  const [mode, setMode] = useState<Mode>('league')
  const [legs, setLegs] = useState<1 | 2>(1)
  const [playoffTeams, setPlayoffTeams] = useState(4)
  const [koLegs, setKoLegs] = useState<1 | 2>(2)
  const [thirdPlace, setThirdPlace] = useState(true)

  async function save() {
    if (!name.trim()) return
    const t: Tournament = {
      name: name.trim(), mode, legs,
      ...(mode === 'leagueko' ? { playoffTeams, koLegs, thirdPlace: thirdPlace && playoffTeams >= 4 } : {}),
      pointsWin: 3, pointsDraw: 1, pointsLoss: 0,
      status: 'setup', createdAt: Date.now(),
    }
    const id = await db.tournaments.add(t)
    onCreated(id)
  }

  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/60" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-3 text-xl">New tournament</h2>
        <input
          autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tournament name"
          className="input mb-4"
        />
        <div className="mb-4 space-y-2">
          {MODES.map((m) => (
            <button key={m.value} onClick={() => setMode(m.value)}
              className={`w-full rounded-xl border p-3 text-left ${mode === m.value ? 'border-accent bg-card2' : 'border-line'}`}>
              <div className="font-medium">{m.label}</div>
              <div className="text-sm text-muted">{m.desc}</div>
            </button>
          ))}
        </div>
        {mode !== 'knockout' && mode !== 'groups' && mode !== 'league' && <div className="title mb-2 text-xs text-muted">League stage</div>}
        {mode === 'groups' && <div className="title mb-2 text-xs text-muted">Group stage</div>}
        <div className="mb-5 flex gap-2">
          {([1, 2] as const).map((n) => (
            <button key={n} onClick={() => setLegs(n)}
              className={`flex-1 rounded-xl border p-3 ${legs === n ? 'border-accent bg-card2' : 'border-line'}`}>
              {n === 1 ? 'Single match' : 'Home & away (2 legs)'}
            </button>
          ))}
        </div>
        {mode === 'leagueko' && (
          <div className="mb-5 space-y-4 rounded-2xl border border-line p-4">
            <div>
              <div className="title mb-2 text-xs text-muted">Teams reaching the playoffs</div>
              <div className="flex gap-2">
                {[2, 4, 8].map((n) => (
                  <button key={n} onClick={() => setPlayoffTeams(n)}
                    className={`flex-1 rounded-full border py-2 ${playoffTeams === n ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'}`}>Top {n}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="title mb-2 text-xs text-muted">Playoff ties</div>
              <div className="flex gap-2">
                {([1, 2] as const).map((n) => (
                  <button key={n} onClick={() => setKoLegs(n)}
                    className={`flex-1 rounded-full border py-2 ${koLegs === n ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'}`}>{n === 1 ? 'Single match' : '2 legs'}</button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">The final is always a single match.</p>
            </div>
            {playoffTeams >= 4 && (
              <label className="flex items-center justify-between">
                <span>Third-place match (semi-final losers)</span>
                <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={thirdPlace} onChange={(e) => setThirdPlace(e.target.checked)} />
              </label>
            )}
          </div>
        )}
        <button onClick={save} disabled={!name.trim()} className="btn w-full">Create</button>
      </div>
    </div>
  )
}

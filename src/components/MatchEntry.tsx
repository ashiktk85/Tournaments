import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import type { Draft } from '../lib/results'
import type { Player, Team } from '../lib/types'
import Logo from './Logo'

type Side = 'home' | 'away'

/** Score entry for one match: tap + and pick who scored. */
export default function MatchEntry({ home, away, draft, onChange }: {
  home: Team; away: Team; draft: Draft; onChange: (d: Draft) => void
}) {
  const [picking, setPicking] = useState<Side | null>(null)
  const players = useLiveQuery(() => db.players.where('teamId').anyOf(home.id!, away.id!).toArray(), [home.id, away.id]) ?? []
  const byId = new Map(players.map((p) => [p.id!, p]))

  const add = (side: Side, pid: number | null) => onChange({ ...draft, [side]: [...draft[side], pid], touched: true })
  const removeAt = (side: Side, i: number) => onChange({ ...draft, [side]: draft[side].filter((_, j) => j !== i), touched: true })

  return (
    <div className="grid grid-cols-2 gap-3">
      {([['home', home], ['away', away]] as [Side, Team][]).map(([side, team]) => (
        <div key={side} className="flex flex-col items-center gap-2">
          <Logo blob={team.logo} name={team.shortName} size={48} />
          <div className="title text-sm">{team.shortName}</div>
          <div className="flex items-center gap-2">
            <button className="h-11 w-11 rounded-full border border-line text-2xl" onClick={() => draft[side].length && removeAt(side, draft[side].length - 1)}>−</button>
            <div className="w-9 text-center text-4xl font-semibold">{draft[side].length}</div>
            <button className="h-11 w-11 rounded-full bg-accent text-2xl text-accent-ink" onClick={() => setPicking(side)}>+</button>
          </div>
          <ul className="w-full space-y-1">
            {draft[side].map((pid, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-card px-2 py-1 text-xs">
                <span>⚽</span>
                <span className="flex-1 truncate">{pid !== null ? byId.get(pid)?.name ?? 'Player' : 'Unnamed'}</span>
                <button className="text-muted" onClick={() => removeAt(side, i)}>✕</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {picking && (
        <PlayerPicker
          team={picking === 'home' ? home : away}
          players={players.filter((p) => p.teamId === (picking === 'home' ? home.id : away.id))}
          onPick={(pid) => { add(picking, pid); setPicking(null) }}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  )
}

function PlayerPicker({ team, players, onPick, onClose }: {
  team: Team; players: Player[]; onPick: (pid: number | null) => void; onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[75%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        <h3 className="title mb-3 text-center">Who scored for {team.name}?</h3>
        <ul className="space-y-2">
          {players.map((p) => (
            <li key={p.id}>
              <button className="card flex w-full items-center gap-3 p-2 text-left" onClick={() => onPick(p.id!)}>
                <Logo blob={p.photo} name={p.name} size={44} cover />
                <span className="flex-1 font-medium">{p.name}</span>
                <span className="font-medium text-accent">{p.number ?? ''}</span>
              </button>
            </li>
          ))}
          {players.length === 0 && <li className="text-center text-sm text-muted">No players added to this team.</li>}
          <li>
            <button className="w-full rounded-xl border border-dashed border-line p-3 text-muted" onClick={() => onPick(null)}>Unnamed scorer</button>
          </li>
        </ul>
      </div>
    </div>
  )
}

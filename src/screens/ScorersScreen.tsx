import type { ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import Logo from '../components/Logo'
import type { Tournament } from '../lib/types'

// Story-style ring colours: gold, silver, bronze
const RING: Record<number, string> = {
  1: 'conic-gradient(from 200deg, #ffb300, #fff1a8, #ffb300, #ffd54a, #ffb300)',
  2: 'conic-gradient(from 200deg, #98a3b0, #f4f7fb, #98a3b0, #dfe5ec, #98a3b0)',
  3: 'conic-gradient(from 200deg, #a0522d, #f0b27a, #a0522d, #d98b4f, #a0522d)',
}

/** Instagram-story style ring around an avatar (ranks 1-3 only). */
function StoryRing({ rank, size, children }: { rank: number; size: number; children: ReactNode }) {
  const ring = RING[rank]
  const pad = Math.max(2, Math.round(size * 0.045))
  return (
    <div className="shrink-0 rounded-full" style={{ padding: pad, background: ring ?? 'transparent' }}>
      <div className="rounded-full bg-bg" style={{ padding: pad }}>{children}</div>
    </div>
  )
}

export default function ScorersScreen({ tournament }: { tournament: Tournament }) {
  const tid = tournament.id!
  const data = useLiveQuery(async () => {
    const teams = await db.teams.where('tournamentId').equals(tid).toArray()
    const matchIds = await db.matches.where('tournamentId').equals(tid).primaryKeys()
    const goals = await db.goals.where('matchId').anyOf(matchIds).toArray()
    const players = await db.players.where('teamId').anyOf(teams.map((t) => t.id!)).toArray()
    return { teams, goals, players }
  }, [tid])
  if (!data) return null

  const teamById = new Map(data.teams.map((t) => [t.id!, t]))
  const counts = new Map<number, number>()
  for (const g of data.goals) if (g.playerId) counts.set(g.playerId, (counts.get(g.playerId) ?? 0) + 1)

  const rows = data.players
    .filter((p) => counts.has(p.id!))
    .map((p) => ({ p, goals: counts.get(p.id!)!, team: teamById.get(p.teamId) }))
    .sort((a, b) => b.goals - a.goals || a.p.name.localeCompare(b.p.name))
    .map((r, _i, arr) => ({ ...r, rank: arr.findIndex((x) => x.goals === r.goals) + 1 }))

  if (!rows.length)
    return <p className="mt-12 text-center text-muted">No goals recorded yet. Pick scorers when you enter results and they show up here.</p>

  const top = rows[0]
  return (
    <div>
      <div className="card mb-5 flex flex-col items-center gap-2 p-5 text-center">
        <div className="title text-[11px] tracking-[0.25em] text-muted">Golden Boot</div>
        <StoryRing rank={1} size={104}><Logo blob={top.p.photo} name={top.p.name} size={104} cover /></StoryRing>
        <div className="title text-lg">{top.p.name}</div>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          {top.team && <Logo blob={top.team.logo} name={top.team.shortName} size={16} />}{top.team?.name}
        </div>
        <div className="mt-1 text-4xl font-semibold leading-none">{top.goals}</div>
        <div className="title text-[10px] text-muted">{top.goals === 1 ? 'goal' : 'goals'}</div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-card/80">
        <table className="w-full text-[13px] tabular-nums">
          <thead>
            <tr className="bg-card2 text-[10px] font-medium uppercase tracking-wider text-muted">
              <th className="w-9 py-2 pl-3 text-left">#</th>
              <th className="py-2 text-left">Player</th>
              <th className="py-2 text-left">Club</th>
              <th className="w-14 py-2 pr-3 text-right">Goals</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id} className="border-t border-line/60">
                <td className="py-1.5 pl-3 text-[11px] text-muted">{r.rank}</td>
                <td className="py-1.5">
                  <div className="flex items-center gap-2.5">
                    <StoryRing rank={r.rank} size={38}><Logo blob={r.p.photo} name={r.p.name} size={38} cover /></StoryRing>
                    <span className="font-medium">{r.p.name}</span>
                  </div>
                </td>
                <td className="py-1.5">
                  <div className="flex items-center gap-1.5">
                    {r.team && <Logo blob={r.team.logo} name={r.team.shortName} size={20} />}
                    <span className="text-muted">{r.team?.shortName}</span>
                  </div>
                </td>
                <td className="py-1.5 pr-3 text-right text-base font-semibold">{r.goals}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

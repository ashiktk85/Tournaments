import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isViewer } from '../lib/db'
import { generateLeague } from '../lib/fixtures'
import { RoundList, ScoreSheet } from '../components/MatchParts'
import type { Match, Tournament } from '../lib/types'

export default function FixturesScreen({ tournament }: { tournament: Tournament }) {
  const tid = tournament.id!
  const teams = useLiveQuery(() => db.teams.where('tournamentId').equals(tid).toArray(), [tid])
  const matches = useLiveQuery(() => db.matches.where('tournamentId').equals(tid).and((m) => m.stage === 'league').toArray(), [tid])
  const [editing, setEditing] = useState<Match | null>(null)
  if (!teams || !matches) return null

  const byId = new Map(teams.map((t) => [t.id!, t]))
  const inFixtures = new Set(matches.flatMap((m) => [m.homeId, m.awayId]))
  const teamsChanged = matches.length > 0 && teams.some((t) => !inFixtures.has(t.id!))

  async function generate() {
    if (matches!.length && !confirm('This replaces all fixtures and results' + (tournament.mode === 'leagueko' ? ' (and the playoff bracket)' : '') + '. Continue?')) return
    const fx = generateLeague(tid, teams!.map((t) => t.id!), tournament.legs)
    await db.transaction('rw', db.matches, db.goals, db.tournaments, async () => {
      const old = await db.matches.where('tournamentId').equals(tid).primaryKeys() // also clears any playoff bracket
      await db.goals.where('matchId').anyOf(old).delete()
      await db.matches.where('tournamentId').equals(tid).delete()
      await db.matches.bulkAdd(fx as Match[])
      await db.tournaments.update(tid, { status: 'active' })
    })
  }

  const done = matches.filter((m) => m.homeScore !== undefined).length
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-muted">{matches.length ? `${done}/${matches.length} played` : 'No fixtures yet'}</div>
        {!isViewer && <button className="btn" disabled={teams.length < 2} onClick={generate}>{matches.length ? 'Regenerate' : 'Generate fixtures'}</button>}
      </div>
      {!isViewer && teams.length < 2 && <p className="text-center text-muted">Add at least 2 teams first.</p>}
      {!isViewer && teamsChanged && <p className="mb-3 rounded-xl border border-bad p-3 text-sm text-bad">A team was added since the fixtures were made. Tap Regenerate to include it.</p>}

      <RoundList matches={matches} teams={teams} byId={byId} onEdit={setEditing} />
      {editing && <ScoreSheet m={editing} home={byId.get(editing.homeId!)!} away={byId.get(editing.awayId!)!} onClose={() => setEditing(null)} />}
    </div>
  )
}

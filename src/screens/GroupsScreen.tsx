import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isViewer } from '../lib/db'
import { shuffled } from '../lib/bracket'
import { generateLeague } from '../lib/fixtures'
import { computeTable } from '../lib/standings'
import StandingsTable from '../components/StandingsTable'
import { RoundList, ScoreSheet } from '../components/MatchParts'
import type { Match, Tournament } from '../lib/types'

const LETTERS = 'ABCDEFGH'

function Chips<T extends string | number>({ options, value, onChange, label }: {
  options: T[]; value: T; onChange: (v: T) => void; label?: (v: T) => string
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} onClick={() => onChange(o)}
          className={`min-w-11 rounded-full border px-4 py-2 text-sm font-medium ${value === o ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'}`}>
          {label ? label(o) : o}
        </button>
      ))}
    </div>
  )
}

export default function GroupsScreen({ tournament }: { tournament: Tournament }) {
  const tid = tournament.id!
  const teams = useLiveQuery(() => db.teams.where('tournamentId').equals(tid).toArray(), [tid])
  const matches = useLiveQuery(() => db.matches.where('tournamentId').equals(tid).and((m) => m.stage === 'group').toArray(), [tid])
  const [sel, setSel] = useState('A')
  const [gPick, setGPick] = useState<number>()
  const [qPick, setQPick] = useState<number>()
  const [editing, setEditing] = useState<Match | null>(null)
  if (!teams || !matches) return null

  const n = teams.length
  const maxGroups = Math.min(8, Math.floor(n / 2))
  const groupOptions = Array.from({ length: Math.max(0, maxGroups - 1) }, (_, i) => i + 2)
  const gCount = gPick && groupOptions.includes(gPick) ? gPick : groupOptions.includes(tournament.groupCount ?? 0) ? tournament.groupCount! : groupOptions.includes(4) ? 4 : groupOptions[0]
  const minSize = gCount ? Math.floor(n / gCount) : 0
  const qOptions = Array.from({ length: Math.min(4, Math.max(0, minSize - 1)) }, (_, i) => i + 1).filter((q) => gCount * q >= 2)
  const qual = qPick && qOptions.includes(qPick) ? qPick : qOptions.includes(tournament.qualifiers ?? 0) ? tournament.qualifiers! : qOptions.includes(2) ? 2 : qOptions[0]

  async function draw() {
    if (matches!.length && !confirm('Redraw the groups? All group and knockout results will be erased.')) return
    const ids = shuffled(teams!.map((t) => t.id!))
    const groups: number[][] = Array.from({ length: gCount }, () => [])
    ids.forEach((id, i) => groups[i % gCount].push(id))
    await db.transaction('rw', db.teams, db.matches, db.goals, db.tournaments, async () => {
      const old = await db.matches.where('tournamentId').equals(tid).primaryKeys()
      await db.goals.where('matchId').anyOf(old).delete()
      await db.matches.where('tournamentId').equals(tid).delete()
      for (const [gi, g] of groups.entries()) {
        for (const id of g) await db.teams.update(id, { group: LETTERS[gi] })
        const fx = generateLeague(tid, g, tournament.legs).map((m) => ({ ...m, stage: 'group', group: LETTERS[gi] }))
        await db.matches.bulkAdd(fx as Match[])
      }
      await db.tournaments.update(tid, { groupCount: gCount, qualifiers: qual, status: 'active' })
    })
    setSel('A')
  }

  const byId = new Map(teams.map((t) => [t.id!, t]))
  const drawn = matches.length > 0
  const letters = [...new Set(teams.map((t) => t.group).filter(Boolean) as string[])].sort()
  const current = letters.includes(sel) ? sel : letters[0]
  const gTeams = teams.filter((t) => t.group === current)
  const gMatches = matches.filter((m) => m.group === current)
  const done = matches.filter((m) => m.homeScore !== undefined).length
  const ungrouped = drawn && teams.some((t) => !t.group)

  if (isViewer && !drawn) return <p className="mt-12 text-center text-muted">The groups haven't been drawn yet.</p>
  if (!drawn || n < 4) {
    return (
      <div>
        {n < 4 ? <p className="mt-12 text-center text-muted">Add at least 4 teams to make groups.</p> : (
          <div className="card space-y-5 p-4">
            <div>
              <div className="title mb-2 text-xs text-muted">Number of groups</div>
              <Chips options={groupOptions} value={gCount} onChange={setGPick} />
              <p className="mt-2 text-xs text-muted">{n} teams → about {Math.ceil(n / gCount)} per group</p>
            </div>
            <div>
              <div className="title mb-2 text-xs text-muted">Teams qualifying per group</div>
              <Chips options={qOptions} value={qual} onChange={setQPick} />
              <p className="mt-2 text-xs text-muted">{gCount * qual} teams reach the knockout stage</p>
            </div>
            <button className="btn w-full" onClick={draw}>Draw groups</button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-muted">{done}/{matches.length} played</div>
        {!isViewer && <button className="rounded-full border border-line px-4 py-2 text-xs font-medium uppercase text-muted" onClick={() => { if (confirm('Go back to group setup and redraw?')) db.transaction('rw', db.matches, db.goals, db.teams, async () => {
          const old = await db.matches.where('tournamentId').equals(tid).primaryKeys()
          await db.goals.where('matchId').anyOf(old).delete()
          await db.matches.where('tournamentId').equals(tid).delete()
          await db.teams.where('tournamentId').equals(tid).modify({ group: undefined })
        }) }}>Redraw</button>}
      </div>
      {!isViewer && ungrouped && <p className="mb-3 rounded-xl border border-bad p-3 text-sm text-bad">A team was added after the draw. Tap Redraw to include it.</p>}

      <div className="mb-4 flex gap-2 overflow-x-auto">
        {letters.map((L) => (
          <button key={L} onClick={() => setSel(L)}
            className={`title shrink-0 rounded-full px-5 py-2 text-sm ${current === L ? 'bg-accent text-accent-ink' : 'border border-line text-muted'}`}>Group {L}</button>
        ))}
      </div>

      <div className="mb-6">
        <StandingsTable rows={computeTable(gTeams, gMatches, tournament)} qualify={tournament.qualifiers ?? 2} />
      </div>
      <RoundList key={current} matches={gMatches} teams={gTeams} byId={byId} onEdit={setEditing} />
      {editing && <ScoreSheet m={editing} home={byId.get(editing.homeId!)!} away={byId.get(editing.awayId!)!} onClose={() => setEditing(null)} />}
    </div>
  )
}

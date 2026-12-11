import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { computeTable } from '../lib/standings'
import StandingsTable from '../components/StandingsTable'
import type { Tournament } from '../lib/types'

export default function TableScreen({ tournament }: { tournament: Tournament }) {
  const tid = tournament.id!
  const teams = useLiveQuery(() => db.teams.where('tournamentId').equals(tid).toArray(), [tid])
  const matches = useLiveQuery(() => db.matches.where('tournamentId').equals(tid).toArray(), [tid])
  if (!teams || !matches) return null
  if (teams.length === 0) return <p className="mt-12 text-center text-muted">Add teams to see the table.</p>
  return <StandingsTable rows={computeTable(teams, matches.filter((m) => m.stage === 'league'), tournament)} />
}

import Dexie, { type Table } from 'dexie'
import type { Tournament, Team, Player, Match, Goal } from './types'

class AppDB extends Dexie {
  tournaments!: Table<Tournament, number>
  teams!: Table<Team, number>
  players!: Table<Player, number>
  matches!: Table<Match, number>
  goals!: Table<Goal, number>

  constructor() {
    super('tournament-manager')
    this.version(1).stores({
      tournaments: '++id, status, createdAt',
      teams: '++id, tournamentId',
      players: '++id, teamId',
      matches: '++id, tournamentId, [tournamentId+stage], round',
      goals: '++id, matchId, playerId, teamId',
    })
  }
}

export const db = new AppDB()

// remember that something changed since the last cloud backup
for (const t of [db.tournaments, db.teams, db.players, db.matches, db.goals]) {
  t.hook('creating', () => { localStorage.setItem('dirty', '1') })
  t.hook('updating', () => { localStorage.setItem('dirty', '1') })
  t.hook('deleting', () => { localStorage.setItem('dirty', '1') })
}

// Ask iOS not to evict our data
export async function requestPersistence() {
  try { await navigator.storage?.persist?.() } catch { /* ignore */ }
}

export async function deleteTournament(id: number) {
  await db.transaction('rw', [db.tournaments, db.teams, db.players, db.matches, db.goals], async () => {
    const teamIds = (await db.teams.where('tournamentId').equals(id).primaryKeys())
    const matchIds = (await db.matches.where('tournamentId').equals(id).primaryKeys())
    await db.players.where('teamId').anyOf(teamIds).delete()
    await db.goals.where('matchId').anyOf(matchIds).delete()
    await db.matches.where('tournamentId').equals(id).delete()
    await db.teams.where('tournamentId').equals(id).delete()
    await db.tournaments.delete(id)
  })
}

import Dexie, { type Table } from 'dexie'
import type { Tournament, Team, Player, Match, Goal } from './types'

class AppDB extends Dexie {
  tournaments!: Table<Tournament, number>
  teams!: Table<Team, number>
  players!: Table<Player, number>
  matches!: Table<Match, number>
  goals!: Table<Goal, number>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      tournaments: '++id, status, createdAt',
      teams: '++id, tournamentId',
      players: '++id, teamId',
      matches: '++id, tournamentId, [tournamentId+stage], round',
      goals: '++id, matchId, playerId, teamId',
    })
  }
}

// Opened via a share link (#/s/<id>)? Use a throwaway database so the owner's data is never touched.
export const isViewer = location.hash.startsWith('#/s/')
export const db = new AppDB(isViewer ? 'tournament-viewer' : 'tournament-manager')

// remember that something changed since the last cloud backup
for (const t of [db.tournaments, db.teams, db.players, db.matches, db.goals]) {
  if (isViewer) continue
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

const blobToData = (b: Blob) =>
  new Promise<string | undefined>((res) => {
    if (!b.size) return res(undefined)           // already-lost blob
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => res(undefined)
    r.readAsDataURL(b)
  })

/** Older versions saved images as Blobs. Convert them to strings (once, on startup). */
export async function migrateImages() {
  try {
    for (const t of await db.teams.toArray()) {
      if (t.logo && typeof t.logo !== 'string') await db.teams.update(t.id!, { logo: await blobToData(t.logo as unknown as Blob) })
    }
    for (const p of await db.players.toArray()) {
      if (p.photo && typeof p.photo !== 'string') await db.players.update(p.id!, { photo: await blobToData(p.photo as unknown as Blob) })
    }
  } catch { /* never block startup */ }
}

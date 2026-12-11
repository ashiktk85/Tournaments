import { db, deleteTournament } from './db'
import { supabase } from './supabase'
import type { Goal, Match, Player, Team, Tournament } from './types'

type WithImg<T, K extends string> = Omit<T, K> & { [P in K]?: string }

export interface Snapshot {
  v: 1
  tournament: Tournament
  teams: WithImg<Team, 'logo'>[]
  players: WithImg<Player, 'photo'>[]
  matches: Match[]
  goals: Goal[]
}

const blobToData = (b?: Blob) =>
  new Promise<string | undefined>((res) => {
    if (!b) return res(undefined)
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.readAsDataURL(b)
  })
const dataToBlob = async (u?: string) => (u ? await (await fetch(u)).blob() : undefined)

/** Everything about one tournament as plain JSON (images embedded). */
export async function snapshot(tid: number): Promise<Snapshot> {
  let t = (await db.tournaments.get(tid))!
  if (!t.cloudId) { t = { ...t, cloudId: crypto.randomUUID() }; await db.tournaments.update(tid, { cloudId: t.cloudId }) }
  const teams = await db.teams.where('tournamentId').equals(tid).toArray()
  const players = await db.players.where('teamId').anyOf(teams.map((x) => x.id!)).toArray()
  const matches = await db.matches.where('tournamentId').equals(tid).toArray()
  const goals = await db.goals.where('matchId').anyOf(matches.map((m) => m.id!)).toArray()
  return {
    v: 1, tournament: t,
    teams: await Promise.all(teams.map(async (x) => ({ ...x, logo: await blobToData(x.logo) }))),
    players: await Promise.all(players.map(async (x) => ({ ...x, photo: await blobToData(x.photo) }))),
    matches, goals,
  }
}

/** Recreate a snapshot locally. A tournament with the same cloudId is replaced; ids are remapped. */
export async function restore(s: Snapshot): Promise<number> {
  const teams = await Promise.all(s.teams.map(async (x) => ({ ...x, logo: await dataToBlob(x.logo) })))
  const players = await Promise.all(s.players.map(async (x) => ({ ...x, photo: await dataToBlob(x.photo) })))

  const existing = await db.tournaments.filter((t) => !!s.tournament.cloudId && t.cloudId === s.tournament.cloudId).first()
  if (existing) await deleteTournament(existing.id!)

  return db.transaction('rw', [db.tournaments, db.teams, db.players, db.matches, db.goals], async () => {
    const { id: _t, ...tRec } = s.tournament
    const tid = await db.tournaments.add(tRec as Tournament)

    const teamMap = new Map<number, number>()
    for (const x of teams) {
      const { id, ...rec } = x
      teamMap.set(id!, await db.teams.add({ ...rec, tournamentId: tid } as Team))
    }
    const playerMap = new Map<number, number>()
    for (const x of players) {
      const { id, ...rec } = x
      playerMap.set(id!, await db.players.add({ ...rec, teamId: teamMap.get(x.teamId)! } as Player))
    }
    const matchMap = new Map<number, number>()
    for (const m of s.matches) {
      const { id, ...rec } = m
      matchMap.set(id!, await db.matches.add({
        ...rec, tournamentId: tid,
        homeId: m.homeId ? teamMap.get(m.homeId) ?? null : null,
        awayId: m.awayId ? teamMap.get(m.awayId) ?? null : null,
      } as Match))
    }
    for (const g of s.goals) {
      const { id: _g, ...rec } = g
      if (!matchMap.has(g.matchId)) continue
      await db.goals.add({ ...rec, matchId: matchMap.get(g.matchId)!, teamId: teamMap.get(g.teamId)!, playerId: playerMap.get(g.playerId)! } as Goal)
    }
    return tid
  })
}

export async function snapshotAll(): Promise<Snapshot[]> {
  const ids = await db.tournaments.toCollection().primaryKeys()
  return Promise.all(ids.map(snapshot))
}

// ---------- local file ----------

export async function exportFile() {
  const all = await snapshotAll()
  const file = new File([JSON.stringify({ app: 'tournaments', v: 1, tournaments: all })], `tournaments-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file); a.download = file.name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export async function importFile(file: File): Promise<number> {
  const j = JSON.parse(await file.text())
  if (j.app !== 'tournaments' || !Array.isArray(j.tournaments)) throw new Error('Not a tournaments backup file')
  for (const s of j.tournaments as Snapshot[]) await restore(s)
  return j.tournaments.length
}

// ---------- cloud (Supabase) ----------

const DIRTY = 'dirty', LAST = 'lastBackup'
export const markDirty = () => localStorage.setItem(DIRTY, '1')
export const isDirty = () => localStorage.getItem(DIRTY) === '1'
export const lastBackup = () => localStorage.getItem(LAST)

export async function cloudBackupAll(): Promise<number> {
  if (!supabase) throw new Error('Cloud is not configured')
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Sign in first')
  const all = await snapshotAll()
  for (const s of all) {
    const { error } = await supabase.from('backups').upsert(
      { user_id: session.user.id, key: s.tournament.cloudId, name: s.tournament.name, data: s, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,key' },
    )
    if (error) throw error
  }
  localStorage.removeItem(DIRTY)
  localStorage.setItem(LAST, new Date().toISOString())
  return all.length
}

export async function cloudRestoreAll(): Promise<number> {
  if (!supabase) throw new Error('Cloud is not configured')
  const { data, error } = await supabase.from('backups').select('data')
  if (error) throw error
  for (const row of data ?? []) await restore(row.data as Snapshot)
  return data?.length ?? 0
}

/** Delete a tournament here and its cloud copy (best effort). */
export async function removeEverywhere(t: Tournament) {
  await deleteTournament(t.id!)
  if (supabase && t.cloudId) {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) await supabase.from('backups').delete().eq('key', t.cloudId)
  }
}

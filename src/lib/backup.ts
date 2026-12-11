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

// ---------- cloud (Supabase, no login: owner key + public share links) ----------

const DIRTY = 'dirty', LAST = 'lastBackup', KEY = 'ownerKey'
export const markDirty = () => localStorage.setItem(DIRTY, '1')
export const isDirty = () => localStorage.getItem(DIRTY) === '1'
export const lastBackup = () => localStorage.getItem(LAST)
export const getOwnerKey = () => localStorage.getItem(KEY)
export const setOwnerKey = (k: string) => localStorage.setItem(KEY, k)
export const clearOwnerKey = () => localStorage.removeItem(KEY)

export const shareLink = (cloudId: string) => `${location.origin}${location.pathname}#/s/${cloudId}`

function need() {
  if (!supabase) throw new Error('Cloud is not configured')
  const key = getOwnerKey()
  if (!key) throw new Error('Set your private key first')
  return { sb: supabase, key }
}

async function publish(s: Snapshot) {
  const { sb, key } = need()
  const { error } = await sb.rpc('publish_share', { p_share: s.tournament.cloudId, p_token: key, p_name: s.tournament.name, p_data: s })
  if (error) throw new Error(error.message)
}

/** Publish one tournament; returns its public read-only link. */
export async function publishTournament(tid: number): Promise<string> {
  const s = await snapshot(tid)
  await publish(s)
  return shareLink(s.tournament.cloudId!)
}

export async function cloudBackupAll(): Promise<number> {
  const all = await snapshotAll()
  for (const s of all) await publish(s)
  localStorage.removeItem(DIRTY)
  localStorage.setItem(LAST, new Date().toISOString())
  return all.length
}

export async function cloudRestoreAll(): Promise<number> {
  const { sb, key } = need()
  const { data, error } = await sb.rpc('list_shares', { p_token: key })
  if (error) throw new Error(error.message)
  for (const row of (data ?? []) as { data: Snapshot }[]) await restore(row.data)
  return data?.length ?? 0
}

/** Delete a tournament here and its cloud copy (best effort). */
export async function removeEverywhere(t: Tournament) {
  await deleteTournament(t.id!)
  const key = getOwnerKey()
  if (supabase && key && t.cloudId) await supabase.rpc('delete_share', { p_share: t.cloudId, p_token: key })
}

/** Viewer: load a shared tournament into the throwaway database. Returns its local id and version stamp. */
export async function loadShared(shareId: string, prevStamp?: string): Promise<{ id: number; stamp: string } | null> {
  if (!supabase) throw new Error('Cloud is not configured')
  const { data, error } = await supabase.rpc('get_share', { p_share: shareId })
  if (error) throw new Error(error.message)
  const row = (data as { data: Snapshot; updated_at: string }[] | null)?.[0]
  if (!row) throw new Error('This link does not exist (or was deleted).')
  if (prevStamp && prevStamp === row.updated_at) return null
  await Promise.all(db.tables.map((t) => t.clear()))
  return { id: await restore(row.data), stamp: row.updated_at }
}

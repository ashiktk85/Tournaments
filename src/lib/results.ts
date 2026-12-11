import { db } from './db'
import type { Match } from './types'

/** Editable result: one entry per goal; a number = scorer's player id, null = unnamed scorer. */
export interface Draft { home: (number | null)[]; away: (number | null)[]; touched: boolean }

export async function loadDraft(m: Match): Promise<Draft> {
  const goals = await db.goals.where('matchId').equals(m.id!).toArray()
  const home: (number | null)[] = goals.filter((g) => g.teamId === m.homeId).map((g) => g.playerId)
  const away: (number | null)[] = goals.filter((g) => g.teamId === m.awayId).map((g) => g.playerId)
  while (home.length < (m.homeScore ?? 0)) home.push(null)
  while (away.length < (m.awayScore ?? 0)) away.push(null)
  return { home, away, touched: false }
}

export async function saveDraft(m: Match, d: Draft) {
  await db.transaction('rw', db.matches, db.goals, async () => {
    await db.matches.update(m.id!, { homeScore: d.home.length, awayScore: d.away.length })
    await db.goals.where('matchId').equals(m.id!).delete()
    const goals = [
      ...d.home.filter((p): p is number => p !== null).map((playerId) => ({ matchId: m.id!, teamId: m.homeId!, playerId })),
      ...d.away.filter((p): p is number => p !== null).map((playerId) => ({ matchId: m.id!, teamId: m.awayId!, playerId })),
    ]
    if (goals.length) await db.goals.bulkAdd(goals)
  })
}

export async function clearResult(m: Match) {
  await db.transaction('rw', db.matches, db.goals, async () => {
    await db.matches.update(m.id!, { homeScore: undefined, awayScore: undefined, homePens: undefined, awayPens: undefined })
    await db.goals.where('matchId').equals(m.id!).delete()
  })
}

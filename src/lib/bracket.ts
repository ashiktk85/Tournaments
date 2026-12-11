import { db } from './db'
import type { Match } from './types'
import type { Row } from './standings'

export const bracketSize = (n: number) => { let s = 2; while (s < n) s *= 2; return s }
export const roundCount = (size: number) => Math.log2(size)

export function roundName(round: number, rounds: number) {
  const left = rounds - round
  return left === 0 ? 'Final' : left === 1 ? 'Semi-finals' : left === 2 ? 'Quarter-finals' : `Round of ${2 ** (left + 1)}`
}

// Standard seeding: 1 meets the lowest seed, so byes go to the top seeds
function seedOrder(size: number) {
  let o = [1, 2]
  while (o.length < size) { const n = o.length * 2; o = o.flatMap((s) => [s, n + 1 - s]) }
  return o
}

export function shuffled<T>(a: T[]) {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] }
  return r
}

/** Core builder. `slots` are first-round positions in bracket order (pairs 2t, 2t+1 meet); null = bye. */
function buildFromSlots(tournamentId: number, slots: (number | null)[], legs: 1 | 2, third = false): Omit<Match, 'id'>[] {
  const size = slots.length
  const rounds = roundCount(size)
  const out: Omit<Match, 'id'>[] = []
  const base = { tournamentId, stage: 'knockout' }

  for (let r = 1; r <= rounds; r++) {
    const ties = size / 2 ** r
    const nLegs = r === rounds ? 1 : legs
    for (let t = 0; t < ties; t++) {
      let a = r === 1 ? slots[2 * t] : null
      let b = r === 1 ? slots[2 * t + 1] : null
      if (a === null && b !== null) [a, b] = [b, a]
      if (r === 1 && b === null) { out.push({ ...base, round: r, tie: t, leg: 1, homeId: a, awayId: null, bye: true }); continue }
      for (let leg = 1; leg <= nLegs; leg++)
        out.push({ ...base, round: r, tie: t, leg, homeId: leg === 1 ? a : b, awayId: leg === 1 ? b : a })
    }
  }
  if (third && rounds >= 2) out.push({ ...base, round: rounds, tie: 1, leg: 1, homeId: null, awayId: null, third: true })
  return out
}

/** Teams in seed order (best first); top seeds get byes. The final is always a single match. */
export function generateSeeded(tournamentId: number, ordered: number[], legs: 1 | 2, third = false, hostSecond = false) {
  const size = bracketSize(ordered.length)
  const slots = seedOrder(size).map((seed) => ordered[seed - 1] ?? null)
  // better seed hosts the second leg: put the lower seed first in each pair
  if (hostSecond) for (let i = 0; i < size; i += 2) if (slots[i + 1] !== null) [slots[i], slots[i + 1]] = [slots[i + 1], slots[i]]
  return buildFromSlots(tournamentId, slots, legs, third && size >= 4 && ordered.length === size)
}

/** Random draw. */
export function generateKnockout(tournamentId: number, teamIds: number[], legs: 1 | 2) {
  return generateSeeded(tournamentId, shuffled(teamIds), legs)
}

/** Bracket from group results. `groups[g]` = that group's qualifiers, best first. */
export function generateFromGroups(tournamentId: number, groups: Row[][], legs: 1 | 2) {
  const pow2 = groups.length >= 2 && (groups.length & (groups.length - 1)) === 0
  if (pow2 && groups.every((g) => g.length === 2)) {
    // A1 v B2 and B1 v A2 (winners and runners-up of paired groups, on opposite halves)
    const first: number[] = [], second: number[] = []
    for (let i = 0; i < groups.length; i += 2) {
      const A = groups[i], B = groups[i + 1]
      first.push(A[0].team.id!, B[1].team.id!)
      second.push(B[0].team.id!, A[1].team.id!)
    }
    return buildFromSlots(tournamentId, [...first, ...second], legs)
  }
  // otherwise: all group winners seeded first, then runners-up, ...
  const ordered: number[] = []
  const tiers = Math.max(...groups.map((g) => g.length))
  for (let k = 0; k < tiers; k++) {
    groups.map((g) => g[k]).filter(Boolean)
      .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf)
      .forEach((r) => ordered.push(r.team.id!))
  }

  // seed normally, then swap opponents so nobody meets their own group in round 1 where possible
  const grp = new Map<number, number>()
  groups.forEach((g, gi) => g.forEach((r) => grp.set(r.team.id!, gi)))
  const size = bracketSize(ordered.length)
  const slots = seedOrder(size).map((seed) => ordered[seed - 1] ?? null)
  const clash = (a: number | null, b: number | null) => a !== null && b !== null && grp.get(a) === grp.get(b)
  for (let t = 0; t < size / 2; t++) {
    if (!clash(slots[2 * t], slots[2 * t + 1])) continue
    for (let u = 0; u < size / 2; u++) {
      if (u === t || slots[2 * u + 1] === null) continue
      if (!clash(slots[2 * t], slots[2 * u + 1]) && !clash(slots[2 * u], slots[2 * t + 1])) {
        [slots[2 * t + 1], slots[2 * u + 1]] = [slots[2 * u + 1], slots[2 * t + 1]]
        break
      }
    }
  }
  return buildFromSlots(tournamentId, slots, legs)
}

export interface TieResult {
  teamA: number | null; teamB: number | null
  goalsA: number; goalsB: number
  winner: number | null
  loser: number | null
  needsPens: boolean
  penA?: number; penB?: number
}

/** Outcome of one tie (all its legs). Team A/B = home/away of leg 1. */
export function tieResult(ms: Match[]): TieResult {
  const r = tieResultCore(ms)
  if (r.winner !== null && r.teamA && r.teamB && !ms[0].bye) r.loser = r.winner === r.teamA ? r.teamB : r.teamA
  return r
}

function tieResultCore(ms: Match[]): TieResult {
  const legs = [...ms].sort((a, b) => a.leg - b.leg)
  const first = legs[0]
  const res: TieResult = { teamA: first.homeId, teamB: first.awayId, goalsA: 0, goalsB: 0, winner: null, loser: null, needsPens: false }
  if (first.bye) { res.winner = first.homeId; return res }
  if (!first.homeId || !first.awayId) return res
  if (legs.some((m) => m.homeScore === undefined || m.awayScore === undefined)) {
    for (const m of legs) {
      if (m.homeScore === undefined) continue
      if (m.homeId === first.homeId) { res.goalsA += m.homeScore; res.goalsB += m.awayScore! } else { res.goalsB += m.homeScore; res.goalsA += m.awayScore! }
    }
    return res
  }
  for (const m of legs) {
    if (m.homeId === first.homeId) { res.goalsA += m.homeScore!; res.goalsB += m.awayScore! } else { res.goalsB += m.homeScore!; res.goalsA += m.awayScore! }
  }
  if (res.goalsA !== res.goalsB) { res.winner = res.goalsA > res.goalsB ? first.homeId : first.awayId; return res }
  const last = legs[legs.length - 1]
  if (last.homePens !== undefined && last.awayPens !== undefined && last.homePens !== last.awayPens) {
    res.winner = last.homePens > last.awayPens ? last.homeId : last.awayId
    const aIsHome = last.homeId === first.homeId
    res.penA = aIsHome ? last.homePens : last.awayPens
    res.penB = aIsHome ? last.awayPens : last.homePens
    return res
  }
  res.needsPens = true
  return res
}

/** Push each tie's winner into the next round; wipe later results if a slot's team changed. */
export async function syncBracket(tournamentId: number) {
  await db.transaction('rw', db.matches, db.goals, async () => {
    const all = await db.matches.where('tournamentId').equals(tournamentId).and((m) => m.stage === 'knockout').toArray()
    if (!all.length) return
    const rounds = Math.max(...all.map((m) => m.round))
    const tie = (r: number, t: number) => all.filter((m) => m.round === r && m.tie === t).sort((a, b) => a.leg - b.leg)
    const tieCount = (r: number) => new Set(all.filter((m) => m.round === r).map((m) => m.tie)).size

    for (let r = 1; r < rounds; r++) {
      for (let nt = 0; nt < tieCount(r + 1); nt++) {
        const next = tie(r + 1, nt)
        if (!next.length) continue
        // third-place match takes the two semi-final losers; every other tie takes winners
        const wa = next[0].third ? tieResult(tie(r, 0)).loser : tieResult(tie(r, 2 * nt)).winner
        const wb = next[0].third ? tieResult(tie(r, 1)).loser : tieResult(tie(r, 2 * nt + 1)).winner
        for (const m of next) {
          const home = m.leg === 1 ? wa : wb
          const away = m.leg === 1 ? wb : wa
          if (m.homeId === home && m.awayId === away) continue
          m.homeId = home; m.awayId = away
          m.homeScore = m.awayScore = m.homePens = m.awayPens = undefined
          await db.matches.update(m.id!, { homeId: home, awayId: away, homeScore: undefined, awayScore: undefined, homePens: undefined, awayPens: undefined })
          await db.goals.where('matchId').equals(m.id!).delete()
        }
      }
    }
  })
}

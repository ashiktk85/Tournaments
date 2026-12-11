import type { Match } from './types'

/** Round-robin (circle method). Handles odd team counts with byes. legs=2 adds the reverse fixtures. */
export function generateLeague(tournamentId: number, teamIds: number[], legs: 1 | 2): Omit<Match, 'id'>[] {
  const ids: (number | null)[] = [...teamIds]
  if (ids.length % 2) ids.push(null)
  const n = ids.length
  const rounds = n - 1
  const out: Omit<Match, 'id'>[] = []
  let arr = ids
  const homeCount = new Map<number, number>()
  const awayCount = new Map<number, number>()

  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      let home = arr[i], away = arr[n - 1 - i]
      if (home === null || away === null) continue
      // balance venues: team with fewer home games so far hosts
      const hd = (homeCount.get(home) ?? 0) - (awayCount.get(home) ?? 0)
      const ad = (homeCount.get(away) ?? 0) - (awayCount.get(away) ?? 0)
      if (hd > ad) [home, away] = [away, home]
      homeCount.set(home, (homeCount.get(home) ?? 0) + 1)
      awayCount.set(away, (awayCount.get(away) ?? 0) + 1)
      out.push({ tournamentId, stage: 'league', round: r + 1, leg: 1, homeId: home, awayId: away })
    }
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)]
  }

  if (legs === 2) {
    const first = [...out]
    for (const m of first) {
      out.push({ ...m, round: m.round + rounds, leg: 2, homeId: m.awayId, awayId: m.homeId })
    }
  }
  return out
}

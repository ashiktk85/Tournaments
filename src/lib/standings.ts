import type { Match, Team, Tournament } from './types'

export interface Row {
  team: Team
  p: number; w: number; d: number; l: number
  gf: number; ga: number; gd: number; pts: number
  form: ('W' | 'D' | 'L')[]
}

export function computeTable(
  teams: Team[], matches: Match[], t: Pick<Tournament, 'pointsWin' | 'pointsDraw' | 'pointsLoss'>,
): Row[] {
  const rows = new Map<number, Row>()
  for (const team of teams) rows.set(team.id!, { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] })

  const played = matches
    .filter((m) => m.homeScore !== undefined && m.awayScore !== undefined && m.homeId && m.awayId)
    .sort((a, b) => a.round - b.round)

  for (const m of played) {
    const h = rows.get(m.homeId!), a = rows.get(m.awayId!)
    if (!h || !a) continue
    const hs = m.homeScore!, as = m.awayScore!
    h.p++; a.p++
    h.gf += hs; h.ga += as; a.gf += as; a.ga += hs
    if (hs > as) { h.w++; a.l++; h.pts += t.pointsWin; a.pts += t.pointsLoss; h.form.push('W'); a.form.push('L') }
    else if (hs < as) { a.w++; h.l++; a.pts += t.pointsWin; h.pts += t.pointsLoss; a.form.push('W'); h.form.push('L') }
    else { h.d++; a.d++; h.pts += t.pointsDraw; a.pts += t.pointsDraw; h.form.push('D'); a.form.push('D') }
  }

  const list = [...rows.values()]
  list.forEach((r) => (r.gd = r.gf - r.ga))
  // points, goal difference, goals scored, name
  list.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.team.name.localeCompare(y.team.name))
  return list
}

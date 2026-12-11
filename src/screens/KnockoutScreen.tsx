import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isViewer } from '../lib/db'
import { generateKnockout, generateFromGroups, generateSeeded, roundCount, bracketSize, roundName, syncBracket, tieResult } from '../lib/bracket'
import { computeTable } from '../lib/standings'
import { loadDraft, saveDraft, clearResult, type Draft } from '../lib/results'
import Logo from '../components/Logo'
import MatchEntry from '../components/MatchEntry'
import type { Match, Team, Tournament } from '../lib/types'

export default function KnockoutScreen({ tournament }: { tournament: Tournament }) {
  const tid = tournament.id!
  const isGroups = tournament.mode === 'groups'
  const isLeagueKo = tournament.mode === 'leagueko'
  const teams = useLiveQuery(() => db.teams.where('tournamentId').equals(tid).toArray(), [tid])
  const allMatches = useLiveQuery(() => db.matches.where('tournamentId').equals(tid).toArray(), [tid])
  const [openTie, setOpenTie] = useState<{ round: number; tie: number } | null>(null)
  if (!teams || !allMatches) return null

  const matches = allMatches.filter((m) => m.stage === 'knockout')
  const groupMatches = allMatches.filter((m) => m.stage === 'group')
  const groupsLeft = groupMatches.filter((m) => m.homeScore === undefined).length
  const groupsReady = groupMatches.length > 0 && groupsLeft === 0
  const leagueMatches = allMatches.filter((m) => m.stage === 'league')
  const leagueLeft = leagueMatches.filter((m) => m.homeScore === undefined).length
  const leagueReady = leagueMatches.length > 0 && leagueLeft === 0
  const koLegs = tournament.koLegs ?? tournament.legs

  const byId = new Map(teams.map((t) => [t.id!, t]))
  const rounds = matches.length ? Math.max(...matches.map((m) => m.round)) : 0
  const tieMatches = (r: number, t: number) => matches.filter((m) => m.round === r && m.tie === t).sort((a, b) => a.leg - b.leg)
  const tiesIn = (r: number) => [...new Set(matches.filter((m) => m.round === r).map((m) => m.tie!))].sort((a, b) => a - b)

  const inBracket = new Set(matches.flatMap((m) => [m.homeId, m.awayId]).filter(Boolean))
  const teamsChanged = !isGroups && !isLeagueKo && matches.length > 0 && (teams.length !== inBracket.size || teams.some((t) => !inBracket.has(t.id!)))

  async function generate() {
    if (matches.length && !confirm('This rebuilds the bracket and erases all knockout results. Continue?')) return
    let fx
    if (isGroups) {
      const letters = [...new Set(teams!.map((t) => t.group).filter(Boolean) as string[])].sort()
      const groups = letters.map((L) =>
        computeTable(teams!.filter((t) => t.group === L), groupMatches.filter((m) => m.group === L), tournament).slice(0, tournament.qualifiers ?? 2))
      fx = generateFromGroups(tid, groups, koLegs)
    } else if (isLeagueKo) {
      const n = Math.min(tournament.playoffTeams ?? 4, teams!.length)
      const top = computeTable(teams!, leagueMatches, tournament).slice(0, n).map((r) => r.team.id!)
      fx = generateSeeded(tid, top, koLegs, tournament.thirdPlace ?? false, true)
    } else {
      fx = generateKnockout(tid, teams!.map((t) => t.id!), tournament.legs)
    }
    await db.transaction('rw', db.matches, db.goals, db.tournaments, async () => {
      const old = matches.map((m) => m.id!)
      await db.goals.where('matchId').anyOf(old).delete()
      await db.matches.bulkDelete(old)
      await db.matches.bulkAdd(fx as Match[])
      await db.tournaments.update(tid, { status: 'active' })
    })
    await syncBracket(tid)
  }

  const champion = rounds ? tieResult(tieMatches(rounds, 0)).winner : null
  const canBuild = isGroups ? groupsReady : isLeagueKo ? leagueReady && teams.length >= 2 : teams.length >= 2

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-muted">{matches.length ? `Starts at ${roundName(1, roundCount(bracketSize(inBracket.size || teams.length)))}` : ''}</div>
        {!isViewer && <button className="btn" disabled={!canBuild} onClick={generate}>
          {matches.length ? 'Rebuild' : isGroups || isLeagueKo ? 'Create playoffs' : 'Draw bracket'}
        </button>}
      </div>
      {!isViewer && isGroups && !groupsReady && !matches.length && (
        <p className="mb-4 text-center text-muted">
          {groupMatches.length ? `Finish the group stage first — ${groupsLeft} match${groupsLeft === 1 ? '' : 'es'} left.` : 'Draw the groups first (Groups tab).'}
        </p>
      )}
      {!isViewer && isLeagueKo && !leagueReady && !matches.length && (
        <p className="mb-4 text-center text-muted">
          {leagueMatches.length ? `Finish the league first — ${leagueLeft} match${leagueLeft === 1 ? '' : 'es'} left.` : 'Generate the league fixtures first (Fixtures tab).'}
        </p>
      )}
      {!isViewer && !isGroups && !isLeagueKo && teams.length < 2 && <p className="text-center text-muted">Add at least 2 teams first.</p>}
      {teamsChanged && <p className="mb-3 rounded-xl border border-bad p-3 text-sm text-bad">Teams changed since the draw. Tap Redraw to rebuild the bracket.</p>}

      {champion && byId.get(champion) && (
        <div className="card mb-5 flex flex-col items-center gap-2 p-5 text-center">
          <div className="title text-sm text-muted">🏆 Champions</div>
          <Logo blob={byId.get(champion)!.logo} name={byId.get(champion)!.shortName} size={72} />
          <div className="title text-xl">{byId.get(champion)!.name}</div>
        </div>
      )}

      {rounds > 0 && (
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4">
          {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
            <div key={r} className="flex min-w-[11.5rem] flex-1 flex-col">
              <div className="title mb-2 text-center text-xs text-accent">{roundName(r, rounds)}</div>
              <div className="flex flex-1 flex-col justify-around gap-3">
                {tiesIn(r).map((t) => (
                  <TieCard key={t} ms={tieMatches(r, t)} byId={byId} onOpen={() => setOpenTie({ round: r, tie: t })} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {openTie && (
        <TieSheet
          tid={tid}
          ms={tieMatches(openTie.round, openTie.tie)}
          byId={byId}
          title={tieMatches(openTie.round, openTie.tie)[0]?.third ? 'Third place' : roundName(openTie.round, rounds)}
          onClose={() => setOpenTie(null)}
        />
      )}
    </div>
  )
}

function TieCard({ ms, byId, onOpen }: { ms: Match[]; byId: Map<number, Team>; onOpen: () => void }) {
  const res = tieResult(ms)
  const bye = ms[0].bye
  const ready = !bye && res.teamA && res.teamB
  const rows = [
    { id: res.teamA, goals: res.goalsA, pen: res.penA },
    { id: res.teamB, goals: res.goalsB, pen: res.penB },
  ]
  const anyScore = ms.some((m) => m.homeScore !== undefined)
  return (
    <button disabled={!ready || isViewer} onClick={onOpen} className="card w-full overflow-hidden text-left disabled:opacity-70">
      {ms[0].third && <div className="title border-b border-line bg-card2 px-2 py-1 text-center text-[10px] text-muted">Third place</div>}
      {rows.map((row, i) => {
        const team = row.id ? byId.get(row.id) : undefined
        const won = res.winner !== null && res.winner === row.id
        const lost = res.winner !== null && res.winner !== row.id
        return (
          <div key={i} className={`flex items-center gap-2 px-2 py-2 ${i === 0 ? 'border-b border-line' : ''} ${lost ? 'opacity-45' : ''} ${won ? 'bg-accent/15' : ''}`}>
            {team ? <Logo blob={team.logo} name={team.shortName} size={26} /> : <div className="h-[26px] w-[26px] rounded-full border border-dashed border-line" />}
            <span className={`flex-1 truncate text-sm ${won ? 'font-semibold' : 'font-medium'}`}>
              {team ? team.shortName : bye && i === 1 ? 'BYE' : 'TBD'}
            </span>
            {anyScore && !bye && (
              <span className="font-semibold">{row.goals}{row.pen !== undefined && <span className="ml-1 text-xs text-muted">({row.pen})</span>}</span>
            )}
          </div>
        )
      })}
      {ms.length > 1 && ready && <div className="px-2 py-1 text-center text-[10px] uppercase tracking-wider text-muted">2 legs · aggregate</div>}
    </button>
  )
}

function TieSheet({ tid, ms, byId, title, onClose }: {
  tid: number; ms: Match[]; byId: Map<number, Team>; title: string; onClose: () => void
}) {
  const [drafts, setDrafts] = useState<Record<number, Draft> | null>(null)
  const last = ms[ms.length - 1]
  const [pens, setPens] = useState({ h: last.homePens ?? 0, a: last.awayPens ?? 0 })

  useEffect(() => {
    Promise.all(ms.map(loadDraft)).then((ds) => setDrafts(Object.fromEntries(ms.map((m, i) => [m.id!, ds[i]]))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!drafts) return null

  // What the tie would look like with the current entries (penalties ignored)
  const hypo = ms.map((m) => {
    const d = drafts[m.id!]
    const has = d.touched || m.homeScore !== undefined
    return { ...m, homeScore: has ? d.home.length : undefined, awayScore: has ? d.away.length : undefined, homePens: undefined, awayPens: undefined }
  })
  const res = tieResult(hypo)
  const needsPens = res.needsPens
  const lastHome = byId.get(last.homeId!)!, lastAway = byId.get(last.awayId!)!

  async function save() {
    for (const m of ms) {
      const d = drafts![m.id!]
      if (d.touched) await saveDraft(m, d)
    }
    await db.matches.update(last.id!, needsPens ? { homePens: pens.h, awayPens: pens.a } : { homePens: undefined, awayPens: undefined })
    await syncBracket(tid)
    onClose()
  }

  async function clearAll() {
    if (!confirm('Clear all results for this tie? Later rounds that depend on it are cleared too.')) return
    for (const m of ms) await clearResult(m)
    await syncBracket(tid)
    onClose()
  }

  const anyResult = ms.some((m) => m.homeScore !== undefined)
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-10" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-4 text-center text-sm text-muted">{title}</h2>

        {ms.map((m) => (
          <div key={m.id} className="mb-6">
            {ms.length > 1 && <div className="title mb-2 text-center text-xs text-accent">Leg {m.leg}</div>}
            <MatchEntry
              home={byId.get(m.homeId!)!} away={byId.get(m.awayId!)!}
              draft={drafts[m.id!]} onChange={(d) => setDrafts({ ...drafts, [m.id!]: d })}
            />
          </div>
        ))}

        {ms.length > 1 && res.teamA && (
          <div className="mb-4 text-center text-sm text-muted">
            Aggregate: {byId.get(res.teamA)?.shortName} {res.goalsA} – {res.goalsB} {byId.get(res.teamB!)?.shortName}
          </div>
        )}

        {needsPens && (
          <div className="card mb-5 p-4">
            <div className="title mb-3 text-center text-sm text-accent">Penalty shoot-out</div>
            <div className="grid grid-cols-2 gap-3 text-center">
              {([[lastHome, pens.h, 'h'], [lastAway, pens.a, 'a']] as const).map(([team, val, key]) => (
                <div key={key} className="flex flex-col items-center gap-2">
                  <div className="title text-sm">{team.shortName}</div>
                  <div className="flex items-center gap-2">
                    <button className="h-10 w-10 rounded-full border border-line text-xl" onClick={() => setPens({ ...pens, [key]: Math.max(0, val - 1) })}>−</button>
                    <div className="w-8 text-3xl font-semibold">{val}</div>
                    <button className="h-10 w-10 rounded-full bg-accent text-xl text-accent-ink" onClick={() => setPens({ ...pens, [key]: val + 1 })}>+</button>
                  </div>
                </div>
              ))}
            </div>
            {pens.h === pens.a && <p className="mt-3 text-center text-xs text-bad">Shoot-out can't end level.</p>}
          </div>
        )}

        <button className="btn w-full" disabled={needsPens && pens.h === pens.a} onClick={save}>Save</button>
        {anyResult && <button className="mt-3 w-full text-bad" onClick={clearAll}>Clear tie</button>}
      </div>
    </div>
  )
}

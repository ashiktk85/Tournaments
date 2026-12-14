import { useEffect, useState } from "react"
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isViewer } from '../lib/db'
import { shrinkImage } from '../lib/image'
import Logo from '../components/Logo'
import type { Team } from '../lib/types'

export default function TeamsScreen({ tournamentId }: { tournamentId: number }) {
  const teams = useLiveQuery(() => db.teams.where('tournamentId').equals(tournamentId).toArray(), [tournamentId])
  const [editing, setEditing] = useState<Team | 'new' | null>(null)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="title text-lg">Teams <span className="text-muted">({teams?.length ?? 0})</span></h2>
        {!isViewer && <button className="btn" onClick={() => setEditing('new')}>+ Team</button>}
      </div>

      {teams?.length === 0 && <p className="mt-12 text-center text-muted">Add at least 2 teams to get started.</p>}

      <ul className="space-y-2">
        {teams?.map((t) => (
          <li key={t.id}>
            <button disabled={isViewer} onClick={() => setEditing(t)} className="card flex w-full items-center gap-3 p-3 text-left">
              <Logo src={t.logo} name={t.shortName || t.name} />
              <div className="flex-1">
                <div className="font-medium">{t.name}</div>
                <PlayerCount teamId={t.id!} />
              </div>
              <span className="flex flex-col items-end gap-0.5"><span className="title text-sm text-accent">{t.shortName}</span>{t.group && <span className="text-[10px] uppercase text-muted">Group {t.group}</span>}</span>
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <TeamSheet
          tournamentId={tournamentId}
          team={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function PlayerCount({ teamId }: { teamId: number }) {
  const n = useLiveQuery(() => db.players.where('teamId').equals(teamId).count(), [teamId])
  return <div className="text-sm text-muted">{n ?? 0} players</div>
}

interface DraftPlayer { id?: number; name: string; number?: number; photo?: string }

function PhotoButton({ blob, name, size, onPick }: { blob?: string; name: string; size: number; onPick: (b: string) => void }) {
  return (
    <label className="relative shrink-0 cursor-pointer">
      <Logo src={blob} name={name || '📷'} size={size} cover />
      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[10px] text-accent-ink">📷</span>
      <input type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        if (f) onPick(await shrinkImage(f, 320, 'image/jpeg'))
        e.target.value = ''
      }} />
    </label>
  )
}

function TeamSheet({ tournamentId, team, onClose }: { tournamentId: number; team?: Team; onClose: () => void }) {
  const [name, setName] = useState(team?.name ?? '')
  const [shortName, setShortName] = useState(team?.shortName ?? '')
  const [logo, setLogo] = useState<string | undefined>(team?.logo)
  const [players, setPlayers] = useState<DraftPlayer[]>([])
  const [pName, setPName] = useState('')
  const [pNum, setPNum] = useState('')
  const [pPhoto, setPPhoto] = useState<string | undefined>()

  useEffect(() => {
    if (!team) return
    db.players.where('teamId').equals(team.id!).toArray().then((ps) => {
      setPlayers(ps.map((p) => ({ id: p.id, name: p.name, number: p.number, photo: p.photo })))
    })
  }, [team])

  function addPlayer() {
    if (!pName.trim()) return
    setPlayers([...players, { name: pName.trim(), number: pNum ? Number(pNum) : undefined, photo: pPhoto }])
    setPName(''); setPNum(''); setPPhoto(undefined)
  }

  async function save() {
    if (!name.trim()) return
    const short = (shortName.trim() || name.trim().slice(0, 3)).toUpperCase().slice(0, 4)
    await db.transaction('rw', db.teams, db.players, db.goals, async () => {
      let teamId = team?.id
      if (teamId) await db.teams.update(teamId, { name: name.trim(), shortName: short, logo })
      else teamId = await db.teams.add({ tournamentId, name: name.trim(), shortName: short, logo })

      // keep player ids stable so recorded goals stay linked
      const keep = new Set(players.filter((p) => p.id).map((p) => p.id!))
      const removed = (await db.players.where('teamId').equals(teamId).primaryKeys()).filter((id) => !keep.has(id))
      if (removed.length) { await db.goals.where('playerId').anyOf(removed).delete(); await db.players.bulkDelete(removed) }
      for (const p of players) {
        const rec = { teamId: teamId!, name: p.name, number: p.number, photo: p.photo }
        if (p.id) await db.players.put({ ...rec, id: p.id }); else await db.players.add(rec)
      }
    })
    onClose()
  }

  async function remove() {
    if (!team?.id) return
    const hasMatches = (await db.matches.where('tournamentId').equals(tournamentId).count()) > 0
    const msg = hasMatches ? `Delete ${team.name}? All fixtures and results of this tournament will be cleared.` : `Delete ${team.name}?`
    if (!confirm(msg)) return
    await db.transaction('rw', [db.teams, db.players, db.matches, db.goals], async () => {
      if (hasMatches) {
        const mids = await db.matches.where('tournamentId').equals(tournamentId).primaryKeys()
        await db.goals.where('matchId').anyOf(mids).delete()
        await db.matches.where('tournamentId').equals(tournamentId).delete()
      }
      await db.players.where('teamId').equals(team.id!).delete()
      await db.teams.delete(team.id!)
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-10" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-4 text-xl">{team ? 'Edit team' : 'New team'}</h2>

        <div className="mb-4 flex items-center gap-4">
          <Logo src={logo} name={shortName || name || '?'} size={72} />
          <label className="btn cursor-pointer text-sm">
            {logo ? 'Change logo' : 'Upload logo'}
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) setLogo(await shrinkImage(f))
            }} />
          </label>
          {logo && <button className="text-sm text-muted" onClick={() => setLogo(undefined)}>Remove</button>}
        </div>

        <div className="mb-4 flex gap-2">
          <input className="input flex-[3]" placeholder="Club name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input flex-1 uppercase" placeholder="ABC" maxLength={4} value={shortName} onChange={(e) => setShortName(e.target.value)} />
        </div>

        <h3 className="title mb-2 text-sm text-muted">Players <span className="normal-case">(tap a photo to change it)</span></h3>
        <ul className="mb-3 space-y-2">
          {players.map((p, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2">
              <PhotoButton blob={p.photo} name={p.name} size={44} onPick={(b) => setPlayers(players.map((x, j) => (j === i ? { ...x, photo: b } : x)))} />
              <span className="w-6 text-center font-medium text-accent">{p.number ?? '–'}</span>
              <span className="flex-1">{p.name}</span>
              <button className="px-2 text-muted" onClick={() => setPlayers(players.filter((_, j) => j !== i))}>✕</button>
            </li>
          ))}
        </ul>

        <div className="mb-6 flex items-start gap-3">
          <PhotoButton blob={pPhoto} name="" size={56} onPick={setPPhoto} />
          <div className="flex-1 space-y-2">
            <input className="input" placeholder="Player name" value={pName} onChange={(e) => setPName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPlayer()} />
            <div className="flex gap-2">
              <input className="input flex-1" inputMode="numeric" placeholder="Shirt number (optional)" value={pNum} onChange={(e) => setPNum(e.target.value.replace(/\D/g, ''))} />
              <button className="btn px-8" disabled={!pName.trim()} onClick={addPlayer}>Add</button>
            </div>
          </div>
        </div>

        <button className="btn w-full" disabled={!name.trim()} onClick={save}>Save team</button>
        {team && <button className="mt-3 w-full text-bad" onClick={remove}>Delete team</button>}
      </div>
    </div>
  )
}

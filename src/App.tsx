import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isViewer, requestPersistence } from './lib/db'
import { applyTheme, getTheme, type Theme } from './lib/theme'
import TournamentList from './screens/TournamentList'
import TeamsScreen from './screens/TeamsScreen'
import FixturesScreen from './screens/FixturesScreen'
import TableScreen from './screens/TableScreen'
import KnockoutScreen from './screens/KnockoutScreen'
import ScorersScreen from './screens/ScorersScreen'
import GroupsScreen from './screens/GroupsScreen'
import BackupScreen from './screens/BackupScreen'
import { cloudBackupAll, getOwnerKey, isDirty } from './lib/backup'
import ShareSheet from './components/ShareSheet'
import ViewerScreen from './screens/ViewerScreen'
import { supabase } from './lib/supabase'

export default function App() {
  return isViewer ? <ViewerShell /> : <Manager />
}

function ViewerShell() {
  const [theme, setTheme] = useState<Theme>(getTheme())
  useEffect(() => { applyTheme(theme) }, [theme])
  return (
    <div className="mx-auto max-w-xl p-4">
      <header className="mb-5 flex items-center justify-between">
        <div className="title text-2xl">⚽ Live</div>
        <button onClick={() => setTheme(theme === 'ucl' ? 'pl' : 'ucl')} className="rounded-full border border-line px-3 py-1 text-xs uppercase text-muted">
          {theme === 'ucl' ? 'Champions' : 'Premier'}
        </button>
      </header>
      <ViewerScreen />
    </div>
  )
}

function Manager() {
  const [openId, setOpenId] = useState<number | null>(null)
  const [theme, setTheme] = useState<Theme>(getTheme())
  const [showBackup, setShowBackup] = useState(false)
  useEffect(() => { requestPersistence() }, [])
  // back up changes when the app goes to the background
  useEffect(() => {
    const onHide = async () => {
      if (document.visibilityState !== 'hidden' || !supabase || !isDirty() || !getOwnerKey()) return
      cloudBackupAll().catch(() => {})
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  useEffect(() => { applyTheme(theme) }, [theme])

  const toggle = () => setTheme(theme === 'ucl' ? 'pl' : 'ucl')

  return (
    <div className="mx-auto max-w-xl p-4">
      <header className="mb-5 flex items-center justify-between">
        {openId === null ? <div className="title text-2xl">⚽ Tournaments</div>
          : <button onClick={() => setOpenId(null)} className="title text-accent">‹ All</button>}
        <div className="flex items-center gap-2">
        <button onClick={() => setShowBackup(true)} aria-label="Backup" className="rounded-full border border-line px-3 py-1 text-xs uppercase text-muted">Backup</button>
        <button onClick={toggle} className="rounded-full border border-line px-3 py-1 text-xs font-medium uppercase text-muted">
          {theme === 'ucl' ? 'Champions' : 'Premier'}
        </button>
        </div>
      </header>
      {showBackup && <BackupScreen onClose={() => setShowBackup(false)} />}
      {openId === null ? <TournamentList onOpen={setOpenId} /> : <TournamentHome id={openId} />}
    </div>
  )
}

type Tab = 'Teams' | 'Groups' | 'Fixtures' | 'Bracket' | 'Table' | 'Scorers'

export function TournamentHome({ id }: { id: number }) {
  const t = useLiveQuery(() => db.tournaments.get(id), [id])
  const [tabSel, setTab] = useState<Tab | null>(null)
  const [sharing, setSharing] = useState(false)
  const all: Tab[] = t?.mode === 'knockout' ? ['Teams', 'Bracket', 'Scorers']
    : t?.mode === 'leagueko' ? ['Teams', 'Fixtures', 'Table', 'Bracket', 'Scorers']
    : t?.mode === 'groups' ? ['Teams', 'Groups', 'Bracket', 'Scorers']
    : ['Teams', 'Fixtures', 'Table', 'Scorers']
  // viewers get the results first and no team editor
  const viewer: Tab[] = t?.mode === 'knockout' ? ['Bracket', 'Scorers']
    : t?.mode === 'leagueko' ? ['Table', 'Fixtures', 'Bracket', 'Scorers']
    : t?.mode === 'groups' ? ['Groups', 'Bracket', 'Scorers']
    : ['Table', 'Fixtures', 'Scorers']
  const tabs = isViewer ? viewer : all
  const tab: Tab = tabSel && tabs.includes(tabSel) ? tabSel : tabs[0]
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="title text-2xl">{t?.name}</h1>
        {!isViewer && <button className="btn shrink-0 text-sm" onClick={() => setSharing(true)}>Share</button>}
      </div>
      {sharing && <ShareSheet tid={id} onClose={() => setSharing(false)} />}
      <nav className="mb-5 flex rounded-full border border-line bg-card p-1">
        {tabs.map((x) => (
          <button key={x} onClick={() => setTab(x)}
            className={`title flex-1 rounded-full py-2 text-sm ${tab === x ? 'bg-accent text-accent-ink' : 'text-muted'}`}>{x}</button>
        ))}
      </nav>
      {!t ? null
        : tab === 'Teams' ? <TeamsScreen tournamentId={id} />
        : tab === 'Groups' ? <GroupsScreen tournament={t} />
        : tab === 'Fixtures' ? <FixturesScreen tournament={t} />
        : tab === 'Bracket' ? <KnockoutScreen tournament={t} />
        : tab === 'Table' ? <TableScreen tournament={t} />
        : <ScorersScreen tournament={t} />}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { cloudBackupAll, cloudRestoreAll, exportFile, importFile, lastBackup } from '../lib/backup'

export default function BackupScreen({ onClose }: { onClose: () => void }) {
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [last, setLast] = useState(lastBackup())
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(true); setMsg(null)
    try { setMsg({ ok: true, text: await fn() }) }
    catch (e) { setMsg({ ok: false, text: `${label} failed: ${(e as Error).message}` }) }
    setBusy(false); setLast(lastBackup())
  }

  const section = 'card mb-4 space-y-3 p-4'
  const ghost = 'w-full rounded-full border border-line py-2.5 text-sm disabled:opacity-40'

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-10" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-4 text-xl">Backup</h2>

        <div className={section}>
          <div className="title text-sm">Backup file</div>
          <p className="text-xs text-muted">Saves everything (logos and photos too) to a file you can keep in iCloud Drive or Files.</p>
          <button className="btn w-full" disabled={busy} onClick={() => run('Export', async () => { await exportFile(); return 'Backup file ready.' })}>Export file</button>
          <button className={ghost} disabled={busy} onClick={() => fileRef.current?.click()}>Import file</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (f) run('Import', async () => `Imported ${await importFile(f)} tournament(s).`)
          }} />
        </div>

        <div className={section}>
          <div className="title text-sm">Cloud backup</div>
          {!supabase ? <p className="text-xs text-muted">Cloud isn't configured in this build.</p> : !session ? (
            <>
              <input className="input" type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn w-full" disabled={busy || !email || !password}
                onClick={() => run('Sign in', async () => {
                  const { error } = await supabase!.auth.signInWithPassword({ email, password })
                  if (error) throw error
                  return 'Signed in.'
                })}>Sign in</button>
            </>
          ) : (
            <>
              <p className="text-xs text-muted">Signed in as {session.user.email}{last ? ` · last backup ${new Date(last).toLocaleString()}` : ''}</p>
              <p className="text-xs text-muted">Changes are also backed up automatically when you leave the app.</p>
              <button className="btn w-full" disabled={busy} onClick={() => run('Backup', async () => `Backed up ${await cloudBackupAll()} tournament(s).`)}>Back up now</button>
              <button className={ghost} disabled={busy} onClick={() => {
                if (confirm('Restore from the cloud? Tournaments with the same backup are replaced by the cloud version.'))
                  run('Restore', async () => `Restored ${await cloudRestoreAll()} tournament(s).`)
              }}>Restore from cloud</button>
              <button className="w-full text-sm text-muted" onClick={() => supabase!.auth.signOut()}>Sign out</button>
            </>
          )}
        </div>

        {msg && <p className={`text-center text-sm ${msg.ok ? 'text-good' : 'text-bad'}`}>{msg.text}</p>}
        <button className="mt-4 w-full text-muted" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  clearOwnerKey, cloudBackupAll, cloudRestoreAll, exportFile, getOwnerKey, importFile, lastBackup, setOwnerKey,
} from '../lib/backup'

export function KeyForm({ onSaved }: { onSaved: () => void }) {
  const [k, setK] = useState('')
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">
        Choose a private key (6+ characters). It protects your cloud copy and share links from edits by anyone else.
        You need the same key to restore on a new phone, so write it down.
      </p>
      <input className="input" type="password" autoComplete="off" placeholder="Your private key" value={k} onChange={(e) => setK(e.target.value)} />
      <button className="btn w-full" disabled={k.length < 6} onClick={() => { setOwnerKey(k); onSaved() }}>Save key</button>
    </div>
  )
}

export default function BackupScreen({ onClose }: { onClose: () => void }) {
  const [hasKey, setHasKey] = useState(!!getOwnerKey())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [last, setLast] = useState(lastBackup())
  const fileRef = useRef<HTMLInputElement>(null)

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
          <div className="title text-sm">Cloud copy</div>
          {!supabase ? <p className="text-xs text-muted">Cloud isn't configured in this build.</p> : !hasKey ? (
            <KeyForm onSaved={() => setHasKey(true)} />
          ) : (
            <>
              <p className="text-xs text-muted">
                {last ? `Last backup ${new Date(last).toLocaleString()}. ` : ''}Changes are also saved automatically when you leave the app.
              </p>
              <button className="btn w-full" disabled={busy} onClick={() => run('Backup', async () => `Backed up ${await cloudBackupAll()} tournament(s).`)}>Back up now</button>
              <button className={ghost} disabled={busy} onClick={() => {
                if (confirm('Restore from the cloud? Tournaments already here with the same backup are replaced by the cloud version.'))
                  run('Restore', async () => `Restored ${await cloudRestoreAll()} tournament(s).`)
              }}>Restore from cloud</button>
              <button className="w-full text-sm text-muted" onClick={() => { if (confirm('Forget the key on this phone? You will need to type it again.')) { clearOwnerKey(); setHasKey(false) } }}>Forget key on this phone</button>
            </>
          )}
        </div>

        {msg && <p className={`text-center text-sm ${msg.ok ? 'text-good' : 'text-bad'}`}>{msg.text}</p>}
        <button className="mt-4 w-full text-muted" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { getOwnerKey, publishTournament } from '../lib/backup'
import { KeyForm } from '../screens/BackupScreen'

/** Publishes a tournament and shows its public read-only link. */
export default function ShareSheet({ tid, onClose }: { tid: number; onClose: () => void }) {
  const [hasKey, setHasKey] = useState(!!getOwnerKey())
  const [link, setLink] = useState<string>()
  const [err, setErr] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function publish() {
    setBusy(true); setErr(undefined)
    try { setLink(await publishTournament(tid)) } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  useEffect(() => { if (hasKey) publish() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [hasKey])

  async function copy() {
    if (!link) return
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70" onClick={onClose}>
      <div className="max-h-[92%] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-5 pb-10" onClick={(e) => e.stopPropagation()}>
        <h2 className="title mb-1 text-xl">Share</h2>
        <p className="mb-4 text-sm text-muted">Anyone with the link can view the table, fixtures, bracket and top scorers. They can't change anything.</p>

        {!hasKey ? <KeyForm onSaved={() => setHasKey(true)} /> : (
          <div className="space-y-3">
            {busy && <p className="text-center text-sm text-muted">Publishing…</p>}
            {err && <p className="text-sm text-bad">{err}</p>}
            {link && (
              <>
                <input className="input text-xs" readOnly value={link} onFocus={(e) => e.target.select()} />
                <button className="btn w-full" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
                {typeof navigator.share === 'function' && (
                  <button className="w-full rounded-full border border-line py-2.5 text-sm" onClick={() => navigator.share({ title: 'Tournament', url: link }).catch(() => {})}>Send via…</button>
                )}
                <p className="text-xs text-muted">The link updates automatically when you leave the app. Tap Update now to refresh it straight away.</p>
                <button className="w-full text-sm text-muted" disabled={busy} onClick={publish}>Update now</button>
              </>
            )}
            {!link && !busy && err && <button className="btn w-full" onClick={publish}>Try again</button>}
          </div>
        )}
        <button className="mt-4 w-full text-muted" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

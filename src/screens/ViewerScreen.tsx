import { useCallback, useEffect, useRef, useState } from 'react'
import { loadShared } from '../lib/backup'
import { TournamentHome } from '../App'

const shareId = () => location.hash.replace('#/s/', '').split(/[?&/]/)[0]

/** Read-only page opened from a share link. Loads into a throwaway database. */
export default function ViewerScreen() {
  const [id, setId] = useState<number>()
  const [err, setErr] = useState<string>()
  const stamp = useRef<string | undefined>(undefined)

  const load = useCallback(async () => {
    try {
      const r = await loadShared(shareId(), stamp.current)
      if (r) { stamp.current = r.stamp; setId(r.id) }
      setErr(undefined)
    } catch (e) { setErr((e as Error).message) }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 60_000)          // pick up new results while the page is open
    const vis = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [load])

  if (err && id === undefined) return <p className="mt-20 text-center text-bad">{err}</p>
  if (id === undefined) return <p className="mt-20 text-center text-muted">Loading…</p>
  return <TournamentHome id={id} />
}

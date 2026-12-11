import { useEffect, useState } from 'react'

/** Round image from a blob. `cover` = fill the circle (player photos); default = contain (club logos). */
export default function Logo({ blob, name, size = 44, cover = false }: { blob?: Blob; name: string; size?: number; cover?: boolean }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) { setUrl(undefined); return }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  const style = { width: size, height: size }
  return url ? (
    <img src={url} alt={name} style={style}
      className={`shrink-0 rounded-full bg-white/10 ${cover ? 'object-cover' : 'object-contain p-0.5'}`} />
  ) : (
    <div style={{ ...style, fontSize: Math.max(10, size / 3.2) }}
      className="flex shrink-0 items-center justify-center rounded-full border border-line bg-card2 font-semibold text-accent">
      {name.slice(0, 2).toUpperCase()}
    </div>
  )
}

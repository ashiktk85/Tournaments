/** Round image from a data-URL string. `cover` = fill the circle (player photos); default = contain (club logos). */
export default function Logo({ src, name, size = 44, cover = false }: { src?: string; name: string; size?: number; cover?: boolean }) {
  const style = { width: size, height: size }
  return src ? (
    <img src={src} alt={name} style={style}
      className={`shrink-0 rounded-full bg-white/10 ${cover ? 'object-cover' : 'object-contain p-0.5'}`} />
  ) : (
    <div style={{ ...style, fontSize: Math.max(10, size / 3.2) }}
      className="flex shrink-0 items-center justify-center rounded-full border border-line bg-card2 font-semibold text-accent">
      {name.slice(0, 2).toUpperCase()}
    </div>
  )
}

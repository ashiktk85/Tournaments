import Logo from './Logo'
import type { Row } from '../lib/standings'

const FORM = { W: 'bg-good text-black', D: 'bg-muted/70 text-black', L: 'bg-bad text-white' } as const

/** Broadcast-style league table. `qualify` marks the first N rows with an accent bar. */
export default function StandingsTable({ rows, qualify = 0 }: { rows: Row[]; qualify?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card/80">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[21rem] text-[13px] tabular-nums">
          <thead>
            <tr className="bg-card2 text-[10px] font-medium uppercase tracking-wider text-muted">
              <th className="w-8 py-2 pl-3 text-left">#</th>
              <th className="py-2 text-left">Club</th>
              <th className="w-7 py-2">P</th><th className="w-7 py-2">W</th><th className="w-7 py-2">D</th><th className="w-7 py-2">L</th>
              <th className="w-9 py-2">GD</th><th className="w-9 py-2 text-ink">Pts</th>
              <th className="w-24 py-2 pr-3">Form</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.team.id} className="border-t border-line/60 text-center"
                style={i < qualify ? { boxShadow: 'inset 3px 0 0 var(--accent)' } : undefined}>
                <td className="py-2 pl-3 text-left text-[11px] text-muted">{i + 1}</td>
                <td className="py-2">
                  <div className="flex items-center gap-2 text-left">
                    <Logo blob={r.team.logo} name={r.team.shortName} size={22} />
                    <span className="max-w-[7.5rem] truncate font-medium">{r.team.name}</span>
                  </div>
                </td>
                <td className="py-2 text-muted">{r.p}</td><td className="py-2 text-muted">{r.w}</td>
                <td className="py-2 text-muted">{r.d}</td><td className="py-2 text-muted">{r.l}</td>
                <td className="py-2 text-muted">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className="py-2 font-semibold">{r.pts}</td>
                <td className="py-2 pr-3">
                  <div className="flex justify-center gap-[3px]">
                    {r.form.slice(-5).map((f, j) => (
                      <span key={j} className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-medium ${FORM[f]}`}>{f}</span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {qualify > 0 && (
        <div className="flex items-center gap-2 border-t border-line/60 px-3 py-2 text-[11px] text-muted">
          <span className="h-3 w-[3px] rounded bg-accent" /> Qualify for the knockout stage
        </div>
      )}
    </div>
  )
}

import type { ReactNode } from 'react'
import type { Build, SourceState } from '../../../shared/types'
import { buildFields } from '../../../shared/builds'
import { SourceBadge } from './SourceBadge'
import { Switch } from './Switch'
import { MISSING, useBuildVariant } from './themeHooks'

export interface BuildClasses {
  section: string
  switch: string
  /** `dl` with one `div` per field */
  rows: string
  missing: string
  summary: string
  button: string
}

/** Recommended build as a list of fields, with the variant switch. Remount (key) per character. */
export function RecommendedBuild({
  build,
  buildState,
  classes
}: {
  build: Build
  buildState: SourceState | null
  classes: BuildClasses
}): React.JSX.Element {
  const { variants, variant: v, selected, select } = useBuildVariant(build)
  const fields = buildFields(build, v)
  const [cone, ...altCones] = v.weapons
  const mains = Object.entries(v.mainStats)
  const missing = <span className={classes.missing}>{MISSING}</span>
  const values = (items: string[]): ReactNode =>
    items.length === 0 ? (
      missing
    ) : (
      <ul>
        {items.map((s, i) => (
          <li key={`${s}-${i}`}>{s}</li>
        ))}
      </ul>
    )
  const row = (label: string, value: ReactNode): React.JSX.Element => (
    <div key={label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
  return (
    <section className={classes.section} aria-label="Recommended build">
      <h3>Recommended build</h3>
      {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      <Switch
        className={classes.switch}
        label="Build variants"
        items={variants.map((x) => x.name)}
        selected={selected}
        onSelect={select}
      />
      <dl className={classes.rows}>
        {fields ? (
          fields.map((f) => row(f.label, values(f.values)))
        ) : (
          <>
            {row('Light cone', cone ? <b>{cone}</b> : missing)}
            {altCones.length > 0 && row('Alternatives', values(altCones))}
            {row('Relic sets', values(v.sets))}
            {row('Ornament sets', values(v.planars))}
            {mains.length === 0
              ? row('Main stats', missing)
              : mains.map(([slot, stat]) => row(slot, <b>{stat}</b>))}
            {row('Substats', v.subStats.length > 0 ? v.subStats.join(' › ') : missing)}
            {row('Trace priority', build.skillPriority ?? missing)}
          </>
        )}
      </dl>
      {build.summary && <p className={classes.summary}>{build.summary}</p>}
      <button
        type="button"
        className={classes.button}
        onClick={() => void window.hub.openExternal(build.sourceUrl)}
      >
        Open on {build.source}
      </button>
    </section>
  )
}

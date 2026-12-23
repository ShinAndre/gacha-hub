import type { ReactNode } from 'react'
import type { Build, Character, SourceState } from '../../../shared/types'
import { isAddedId } from '../../../shared/added-id'
import { buildErrorMessage } from '../../../shared/sourceErrors'
import { BUILD_SOURCES } from '../../../shared/sources'

/** Build of the open character: loading text, "Build unavailable" with a link to the source, or `children`. */
export function BuildGate({
  character,
  build,
  buildState,
  titleTag: Title = 'b',
  classes,
  children
}: {
  character: Character
  build: Build | null
  buildState: SourceState | null
  /** element around "Build unavailable" */
  titleTag?: 'b' | 'p'
  classes: { loading: string; missing: string; reason?: string; button: string }
  children: (build: Build) => ReactNode
}): React.JSX.Element {
  if (build) return <>{children(build)}</>
  if (!buildState) return <p className={classes.loading}>Loading build…</p>
  const { url: list } = BUILD_SOURCES[character.game]
  const url = isAddedId(character.game) ? `${list}/${encodeURIComponent(character.id)}` : list
  return (
    <div className={classes.missing}>
      <Title>Build unavailable</Title>
      <p className={classes.reason} title={buildState.error}>
        {buildErrorMessage(buildState.errorCode)}
      </p>
      <button
        type="button"
        className={classes.button}
        onClick={() => void window.hub.openExternal(url)}
      >
        Open the source ({buildState.label})
      </button>
    </div>
  )
}

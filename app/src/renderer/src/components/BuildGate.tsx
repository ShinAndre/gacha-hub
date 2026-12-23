import type { ReactNode } from 'react'
import type { Build, Character, SourceState } from '../../../shared/types'
import { GAME_DATA } from '../../../shared/game-data'
import { buildErrorMessage } from '../../../shared/sourceErrors'
import { BUILD_INDEX_URL } from '../../../shared/sources'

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
  if (!GAME_DATA[character.game].features.builds)
    return <p className={classes.loading}>Builds are not available for this game yet.</p>
  if (build) return <>{children(build)}</>
  if (!buildState) return <p className={classes.loading}>Loading build…</p>
  const url = BUILD_INDEX_URL[character.game]
  return (
    <div className={classes.missing}>
      <Title>Build unavailable</Title>
      <p className={classes.reason} title={buildState.error}>
        {buildErrorMessage(buildState.errorCode)}
      </p>
      {url && (
        <button
          type="button"
          className={classes.button}
          onClick={() => void window.hub.openExternal(url)}
        >
          Open the source ({buildState.label})
        </button>
      )}
    </div>
  )
}

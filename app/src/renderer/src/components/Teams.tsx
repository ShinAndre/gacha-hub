import type { ReactNode } from 'react'
import type { Build, Character } from '../../../shared/types'
import { missingMembers, teamMembers, type TeamMember } from '../../../shared/builds'
import { toImgUrl } from '../../../shared/imgUrl'
import { elementStyle, MISSING } from './themeHooks'

/** Team member as its icon, or the source name when the app does not know the character. */
export function MemberIcon({ name, character: c }: TeamMember): React.JSX.Element {
  if (!c) return <span>{name}</span>
  return <img src={toImgUrl(c.icon)} alt={c.name} title={c.name} style={elementStyle(c.element)} />
}

/** Recommended teams with what is missing to build them. The theme draws each member. */
export function Teams({
  build,
  characters,
  ownedSet,
  classes,
  renderMember
}: {
  build: Build
  characters: Character[]
  ownedSet: Set<string>
  classes: { section?: string; missing: string; list?: string; team?: string; roster: string; ok: string; warn: string }
  /** content of a member's list item, which gets the class `not-owned` */
  renderMember: (m: TeamMember) => ReactNode
}): React.JSX.Element {
  return (
    <section className={classes.section} aria-label="Recommended teams">
      <h3>Recommended teams</h3>
      {build.teams.length === 0 ? (
        <p className={classes.missing}>{MISSING}</p>
      ) : (
        <ul className={classes.list}>
          {build.teams.map((t, ti) => {
            const members = teamMembers(t.members, characters, ownedSet)
            const missing = missingMembers(members)
            return (
              <li key={`${t.name}-${ti}`} className={classes.team}>
                <b>{t.name}</b>
                <ul className={classes.roster}>
                  {members.map((m, i) => (
                    <li key={`${m.name}-${i}`} className={m.owned ? undefined : 'not-owned'}>
                      {renderMember(m)}
                    </li>
                  ))}
                </ul>
                {missing.length === 0 ? (
                  <p className={classes.ok}>You can build it</p>
                ) : (
                  <p className={classes.warn}>{`Missing: ${missing.join(', ')}`}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

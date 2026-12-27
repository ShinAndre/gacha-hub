import {
  dayOf,
  daysBetween,
  planBanners,
  type BannerReport,
  type Coming,
  type ShownBanner,
  type ShownPerson
} from '../../../shared/banners'
import { GAME_DATA } from '../../../shared/game-data'
import { toImgUrl } from '../../../shared/imgUrl'
import { characterFinder } from '../../../shared/names'
import type { Character, GameId, SourceState } from '../../../shared/types'
import { Picture } from './Picture'
import { SourceBadge } from './SourceBadge'
import './banners.css'

const longDay = (day: string): string =>
  new Date(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })

const inDays = (n: number): string => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`)

function when(b: ShownBanner, today: string): string {
  if (!b.start) return 'Date to be announced'
  const last = b.end ? longDay(b.end) : null
  if (b.start > today)
    return `${longDay(b.start)}${last ? ` to ${last}` : ''} · starts ${inDays(daysBetween(today, b.start))}`
  return last
    ? `Until ${last} · ends ${inDays(daysBetween(today, b.end!))}`
    : `Since ${longDay(b.start)}, end not announced`
}

type Find = (name: string) => Character | undefined

function Person({
  person,
  find,
  onOpen
}: {
  person: ShownPerson
  find: Find
  onOpen: (id: string) => void
}): React.JSX.Element {
  const known = find(person.name)
  const picture = person.announced?.picture && !known ? undefined : (known?.art ?? person.picture)
  const face = (
    <>
      {picture ? (
        <Picture url={picture} shape="card" loading="lazy" />
      ) : person.announced?.picture ? (
        <img alt="" loading="lazy" src={toImgUrl(person.announced.picture)} />
      ) : (
        <span className="banner-no-picture" aria-hidden="true">
          ?
        </span>
      )}
      <span>{person.name}</span>
    </>
  )
  return known ? (
    <button
      type="button"
      className="banner-face"
      data-character={known.id}
      onClick={() => onOpen(known.id)}
    >
      {face}
    </button>
  ) : (
    <div className="banner-face">{face}</div>
  )
}

function Abilities({ person }: { person: ShownPerson }): React.JSX.Element | null {
  if (!person.skills) return null
  return (
    <details className="banner-skills">
      <summary>Abilities of {person.name}</summary>
      <dl>
        {person.skills.map((s, i) => (
          <div key={i}>
            <dt>
              {s.name} {s.kind && <small>{s.kind}</small>}
            </dt>
            <dd>{s.text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

const OpenPost = ({
  link,
  official = true
}: {
  link: string
  official?: boolean
}): React.JSX.Element => (
  <button type="button" className="shell-button" onClick={() => void window.hub.openExternal(link)}>
    {official ? 'Open the announcement' : 'Open the page'}
  </button>
)

function BannerCard({
  banner,
  today,
  find,
  onOpen
}: {
  banner: ShownBanner
  today: string
  find: Find
  onOpen: (id: string) => void
}): React.JSX.Element {
  const names = banner.people.map((p) => p.name)
  // the announcement of a new character is worth a look, that of one who comes back is about something else
  const shown = banner.rerun ? undefined : banner.people.find((p) => p.announced)?.announced
  const link = banner.link ?? (shown?.official ? shown.link : undefined)
  return (
    <li className="banner-card">
      {banner.people.length > 0 && (
        <div className="banner-faces">
          {banner.people.map((p) => (
            <Person key={p.name} person={p} find={find} onOpen={onOpen} />
          ))}
        </div>
      )}
      <div className="banner-text">
        <h4>
          {names.length > 0 ? names.join(', ') : banner.title}{' '}
          <span className="banner-mark">{banner.rerun ? 'Rerun' : 'New'}</span>{' '}
          {(banner.official || shown?.official) && (
            <span className="banner-mark banner-official">Announced by the game</span>
          )}
        </h4>
        <p className="banner-when">{when(banner, today)}</p>
        {names.length > 0 && banner.title && <p>{banner.title}</p>}
        {shown?.facts && <p>{shown.facts}</p>}
        {banner.also && <p>Better chance also for {banner.also.join(', ')}.</p>}
        {banner.people.map((p) => (
          <Abilities key={p.name} person={p} />
        ))}
        {link && <OpenPost link={link} />}
      </div>
      {banner.pictures && (
        <div className="banner-pictures">
          {banner.pictures.map((url, i) => (
            <img
              key={url}
              alt={`Announcement, picture ${i + 1}: names and skills are written in it`}
              loading="lazy"
              src={toImgUrl(url)}
            />
          ))}
        </div>
      )}
    </li>
  )
}

/** When it may come, and who says so. */
function expectedWhen({ expected, version }: Coming): string {
  if (expected) return `Expected ${longDay(expected)}${version ? ` (version ${version})` : ''}`
  return version ? `Expected in version ${version}, date to be announced` : 'Date to be announced'
}

function AnnouncedCard({ one }: { one: Coming }): React.JSX.Element {
  return (
    <li className="banner-card banner-announced">
      {one.picture && <img alt="" loading="lazy" src={toImgUrl(one.picture)} />}
      <div className="banner-text">
        <h4>
          {one.name}{' '}
          {one.official ? (
            <span className="banner-mark banner-official">Announced by the game</span>
          ) : (
            <span className="banner-mark">Reported by {one.by}</span>
          )}
        </h4>
        <p className="banner-when">{expectedWhen(one)}</p>
        {(one.expected || one.version) && <p>When is what {one.by} expects, not confirmed.</p>}
        {one.facts && <p>{one.facts}</p>}
        {one.words && <blockquote>{one.words}</blockquote>}
        <p>{one.on && `Shown on ${longDay(one.on)}. `}Abilities not published yet.</p>
        <OpenPost link={one.link} official={one.official} />
      </div>
    </li>
  )
}

/** The banners that run and those to come, with who the makers of the game have already shown. */
export function BannersView({
  game,
  sources,
  characters,
  now = new Date().toISOString(),
  onOpen
}: {
  game: GameId
  /** without a report: a source that has not answered yet */
  sources: { state: SourceState; report: BannerReport | null }[]
  characters: Character[]
  now?: string
  onOpen: (id: string) => void
}): React.JSX.Element {
  const today = dayOf(now)
  const reports = sources.flatMap((s) => s.report ?? [])
  const finder = characterFinder(characters, GAME_DATA[game].aliases)
  const find: Find = (name) => finder(name)?.character
  const plan = planBanners(reports, today, (name) => find(name) !== undefined)
  const list = (banners: ShownBanner[]): React.JSX.Element => (
    <ul className="banner-list">
      {banners.map((b, i) => (
        <BannerCard
          key={`${b.start}-${b.title}-${i}`}
          banner={b}
          today={today}
          find={find}
          onOpen={onOpen}
        />
      ))}
    </ul>
  )
  return (
    <section className="banners-view">
      {sources.map(({ state, report }) => (
        <span key={state.providerId}>
          <SourceBadge source={state} sourceUpdated={report?.sourceUpdated} />
        </span>
      ))}
      {reports.length > 0 && (
        <>
          <h3>Coming next</h3>
          {plan.next.length > 0 ? (
            list(plan.next)
          ) : (
            <p>No dated banner to come has been announced.</p>
          )}
          {plan.announced.length > 0 && (
            <>
              <h3>Announced, date not confirmed</h3>
              <ul className="banner-list">
                {plan.announced.map((a) => (
                  <AnnouncedCard key={a.name} one={a} />
                ))}
              </ul>
            </>
          )}
          <h3>Running now</h3>
          {plan.now.length > 0 ? list(plan.now) : <p>No banner is listed as running.</p>}
          <p className="banner-note">
            Days are those of the global servers; the hour depends on your server. Stolen material
            is not shown: only what the games have announced, and what other sites expect from it,
            marked as such.
          </p>
        </>
      )}
    </section>
  )
}

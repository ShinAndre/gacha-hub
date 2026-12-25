import { normalizeName } from '../../../shared/names'
import { SkillBookSchema } from '../../../shared/schemas'
import type { Skill, SkillBook, SkillEntry } from '../../../shared/skills'
import { fetchText } from '../../http'
import { youtubeSkills } from '../skills-youtube'
import type { Provider } from '../types'
import { NEWS_LIST, newsPage, parseReveals, readArticle, type Reveal } from './official'

// Every "Profile Reveal" of the official site has an animation of each skill, with its title drawn inside: nothing in the
// article says which is which. The titles below were read one by one in December 2026. The videos of the official
// channel, and a few others, are next to them.

const KINDS = {
  N: 'Normal Attack',
  R: 'Resonance Skill',
  L: 'Resonance Liberation',
  F: 'Forte Circuit',
  I: 'Intro Skill',
  O: 'Outro Skill',
  T: 'Tune Break',
  G: 'Combat Guide'
} as const
type Kind = keyof typeof KINDS

/** Since the first updates of the game all have these, in this order. */
const USUAL = 'NRLFIO'
/** The titles of the others, one letter to an animation. A dash: a pose or a menu, and not a skill. */
const TITLES: Partial<Record<string, string>> = Object.fromEntries(
  (
    [
      ['-NRL', 'Aalto Baizhi Chixia Danjin Mortefi Sanhua Taoqi Yangyang Yuanwu'],
      ['---L', 'Calcharo Changli Encore Jianxin Jiyan Lingyang Verina Yinlin Zhezhi'],
      ['----L', 'Jinhsi'],
      ['--L', 'XiangliYao'],
      ['NRLFIOG', 'Camellya Lumi Shorekeeper Youhu'],
      ['NNRLFIO', 'Jingran Suoming'],
      ['NRLFFIO', 'Suisui'],
      ['NNRLFFIO', 'RoverElectro'],
      ['NRLFFFIO', 'YangyangXuanling'],
      ['NNNRLFIO', 'Rebecca'],
      ['NNNRRLFIO', 'Lucy'],
      ['NNNRLFIOT', 'Anna'],
      ['NNRLFFIOT', 'Qingxiao'],
      ['NNNRRLLFIO', 'Denia'],
      ['NNNRRLLFFIO', 'Hiyuki'],
      ['NNNRLLLFFIO', 'Hsin']
    ] as const
  ).flatMap(([titles, names]) => names.split(' ').map((n) => [normalizeName(n), titles]))
)
const keyOf = (name: string): string => normalizeName(name.replace(/^The /i, ''))

/** The skills of a profile, from its animations. */
export function skillsFrom(name: string, pictures: string[]): Skill[] {
  const animations = pictures.filter((u) => /\.gif$/i.test(u))
  if (animations.length === 0) return []
  const own = TITLES[keyOf(name)]
  const titles = [own, USUAL].find((t) => t?.length === animations.length)
  // one to come, with other animations: they say by themselves what they are
  if (!titles)
    return [{ name: 'Skills', type: '', text: '', clips: animations.map((url) => ({ url })) }]
  return (Object.keys(KINDS) as Kind[]).flatMap((kind) => {
    const clips = animations.filter((_, i) => titles[i] === kind).map((url) => ({ url }))
    return clips.length > 0 ? [{ name: KINDS[kind], type: '', text: '', clips }] : []
  })
}

/** Articles read at the same time. */
const AT_ONCE = 6
/** The animations of an article stay the same: it is read again only after this. */
const GOOD_FOR = 30 * 24 * 60 * 60 * 1000

/** The entries of the profiles. An article that cannot be read keeps what was saved. */
export async function readReveals(
  reveals: Reveal[],
  saved: SkillEntry[],
  read: (id: number) => Promise<string[]> = readArticle,
  now = Date.now()
): Promise<SkillEntry[]> {
  const before = new Map(saved.filter((e) => e.readAt).map((e) => [e.url, e]))
  const entries: (SkillEntry | undefined)[] = []
  let failure: unknown
  for (let i = 0; i < reveals.length; i += AT_ONCE)
    entries.push(
      ...(await Promise.all(
        reveals.slice(i, i + AT_ONCE).map(async ({ id, name }) => {
          const url = newsPage(id)
          const old = before.get(url)
          if (old && now - Date.parse(old.readAt!) < GOOD_FOR) return old
          try {
            const skills = skillsFrom(name, await read(id))
            return { name, url, skills, readAt: new Date(now).toISOString() }
          } catch (e) {
            failure = e
            return old
          }
        })
      ))
    )
  const found = entries.filter((e) => e !== undefined)
  if (failure) {
    if (found.length === 0) throw failure
    console.error('ww.skills: some profiles not read', failure)
  }
  return found.filter((e) => e.skills.length > 0)
}

const videos = youtubeSkills('ww')

export const wwSkills: Provider<SkillBook> = {
  id: 'ww.skills.official',
  game: 'ww',
  kind: 'skills',
  label: 'Kuro Games and YouTube',
  sourceUrl: 'https://wutheringwaves.kurogames.com/en/main/news',
  schema: SkillBookSchema,
  fetch: async (known, note, saved) => {
    const [reveals, shown] = await Promise.all([
      fetchText(NEWS_LIST).then(parseReveals),
      videos.fetch(known, note, saved)
    ])
    const profiles = await readReveals(reveals, (await saved?.())?.entries ?? [])
    return { source: 'Kuro Games', entries: [...profiles, ...shown.entries] }
  }
}

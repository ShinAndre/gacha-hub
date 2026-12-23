import type { AnyNode, Element } from 'domhandler'
import { characterFinder } from '../../../shared/names'
import type { Build, BuildField, BuildVariant, Character } from '../../../shared/types'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { clean, fieldBuild, fieldVariant, lines, NoBuildError } from '../builds/shared'

/** Options after these are for who has none of the others. */
const OPTIONS = 5
const TEAMS = 6
const VARIANTS = 5
/** A line of a build names things; what is longer explains. */
const LONGEST = 160

/**
 * Page of a character on gacha.gg: "Best build for …" is what several guides recommend, "Recommended by the game" what
 * the game itself does. NoBuildError when the page has neither.
 */
export function parseGachaggBuild(html: string, character: Character, url: string): Build {
  requireWholePage('gacha.gg', html)
  const $ = loadPage(html)
  /** the box that follows the one of a heading */
  const under = (title: RegExp): AnyNode[] => {
    const h = $('main h2')
      .filter((_, e) => title.test(clean($(e).text())))
      .first()
    const box = h.parent().is('article, main') ? h : h.parent()
    return box.nextUntil(':is(h2), :has(> h2)').toArray()
  }
  const text = (e: AnyNode): string => clean($(e).text())
  /** "Speed(4)Health(2)" -> "Speed (4) + Health (2)" */
  const pieces = (sets: string): string =>
    clean(sets.replace(/\s*\((\d)\)\s*/g, ' ($1) + ')).replace(/ \+$/, '')
  /** The parts of an option, without what the pop-up says. */
  const option = (li: AnyNode): string => {
    const box = $(li).children('div').first()
    const sets = box.find('[title]').toArray()
    if (sets.length > 0) return sets.map((s) => pieces(text(s))).join(' + ')
    const link = box.find('a').first()
    if (link.length) return clean(link.text())
    return pieces(clean(box.find('span span').first().text() || box.text()))
  }
  const fields: BuildField[] = []
  for (const section of $(under(/^Best build for/i))
    .find('section')
    .toArray()) {
    const label = clean($(section).find('h3').first().text())
    if (!label) continue
    const pairs = $(section).find('dl > div').toArray()
    for (const p of pairs) {
      const slot = clean($(p).find('dt').text())
      fields.push({
        label: fields.some((f) => f.label === slot) ? `${slot} main stat` : slot,
        values: [
          clean($(p).find('dd').text())
            .replace(/\s*(>|=)\s*/g, ' $1 ')
            .replace(/\s*\/\s*/g, ' / ')
        ]
      })
    }
    if (pairs.length > 0) continue
    const values = $(section).find('ol > li').toArray().map(option).filter(Boolean)
    fields.push({ label, values: [...new Set(values)].slice(0, OPTIONS) })
  }
  const byGame = $(under(/^Recommended by the game/i))
    .find('section')
    .addBack('section')
  const teams: Build['teams'] = []
  for (const section of byGame.toArray()) {
    const label = clean($(section).find('h3').first().text())
    const items = $(section).find('li').toArray()
    if (/^Teams?$/i.test(label))
      items.slice(0, TEAMS).forEach((li, i) =>
        teams.push({
          name: items.length > 1 ? `Team ${i + 1}` : 'Team',
          members: $(li)
            .find('a[href*="/characters/"]')
            .toArray()
            .map((a) => text(a))
            .filter(Boolean)
        })
      )
    else if (label && !fields.some((f) => f.label === label))
      fields.push({
        label,
        values: items
          .map((li) => clean($(li).find('span span').first().text()) || text(li))
          .filter(Boolean)
          .slice(0, OPTIONS)
      })
  }
  if (fields.length === 0 && teams.length === 0) throw new NoBuildError('gacha.gg')
  const summary = $(under(/^What .+ does$/i))
    .find('p')
    .addBack('p')
    .toArray()
    .map(text)
    .join(' ')
  return fieldBuild({
    source: 'gacha.gg',
    characterId: character.id,
    url,
    html,
    // a game that only says the teams still has something to show
    variants: [
      fieldVariant(
        'Build',
        fields.length ? fields : [{ label: 'Teams', values: ['Recommended by the game'] }]
      )
    ],
    teams,
    summary
  })
}

const BUILD = /\bbuilds?\b/i
const NOT_ONE =
  /\bteams?\b|\bcomps?\b|\bcharacter overview\b|\brating\b|other builds|related|how to build|\btracks?\b/i
const NO_FIELD = /\btier\b|\brating\b|voice|jump to|search|\brarity\b|how to get|team/i

/**
 * Build page of Game8, whose tables are different in each game: those under a heading about builds, read as "label |
 * value" rows or as rows of labels above rows of values. Teams are the tables with a known character in most cells.
 */
export function parseGame8AnyBuild(
  html: string,
  character: Character,
  url: string,
  chars: Character[]
): Build {
  requireWholePage('Game8', html)
  const $ = loadPage(html)
  const root = $('.archive-style-wrapper').first()
  // the text of a picture ends at the first apostrophe, "Haru Urara (Urara": its pop-up begins with the whole name
  root.find('img[alt*="("]').each((_, img) => {
    const said = $(img).attr('alt') ?? ''
    if (said.includes(')')) return
    const whole = /^[^()]+\([^()]*\)/.exec(
      clean($(img).parent().find('template').first().text())
    )?.[0]
    $(img).attr('alt', whole ?? clean(said.replace(/\(.*$/, '')))
  })
  root.find('template, script, style').remove()
  const find = characterFinder(chars, {})
  const alt = (e: AnyNode): string =>
    clean($(e).attr('alt') ?? '')
      .replace(/^.{2,40}? - /, '')
      .replace(/\s*(?:Icon|Image)$/i, '')

  /** Names of the things in a cell: its links, or else its lines. */
  const valuesOf = (cell: AnyNode): string[] => {
    const links = [
      ...new Set(
        $(cell)
          .find('a')
          .toArray()
          .map((a) => clean($(a).text()) || alt($(a).find('img')[0]))
          .filter(Boolean)
      )
    ]
    const said = lines($, $([cell] as AnyNode[])).map((l) => l.replace(/^[・•]\s*/, ''))
    const linked = links.join('').length
    const all = said.join('').length
    const values = links.length > 0 && linked >= all * 0.4 ? links : said
    if (values.length > 0) return [...new Set(values)].slice(0, 2 * OPTIONS)
    return $(cell).find('img').toArray().map(alt).filter(Boolean).slice(0, OPTIONS)
  }
  const ownName = new RegExp(
    `${character.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s)?(?: \\([^)]*\\))?`,
    'i'
  )
  const tidy = (title: string): string => clean(title.replace(ownName, ''))
  const fieldsOf = (table: AnyNode): BuildField[] => {
    const rows = $(table)
      .find('tr')
      .toArray()
      .map((r) => $(r).children('th, td').toArray())
    const out: BuildField[] = []
    const put = (label: string, cell: AnyNode | undefined): void => {
      const values = cell ? valuesOf(cell) : []
      // 【Boosted】 is a note about a skill
      if (!label || NO_FIELD.test(label) || label.includes('【') || values.length === 0) return
      if (values.some((v) => v.length > LONGEST)) return
      out.push({ label: tidy(label) || label, values })
    }
    // "[Weapon Skill Icon]： Blue Yule Axe": a line for each piece, named by its picture
    $(table)
      .find('td img')
      .each((_, img) => {
        const line = $(img).parent()
        if (!/^\s*[：:]/.test(line.text()) || line.find('img').length !== 1) return
        const value = clean(line.text().replace(/^\s*[：:]/, ''))
        if (/[\p{L}\p{N}]/u.test(value) && value.length <= LONGEST && alt(img))
          out.push({ label: alt(img), values: [value] })
      })
    if (out.length > 1) return out
    out.length = 0
    rows.forEach((row, i) => {
      const heads = row.filter((c) => c.tagName === 'th')
      const next = rows[i + 1]
      if (row.length === 2 && heads.length === 1 && row[0].tagName === 'th')
        put(clean($(row[0]).text()), row[1])
      else if (row.length === 1 && heads.length === 1 && (next?.length ?? 0) > 1) {
        // "Recommended Cards" over the cards side by side
        const label = clean($(row[0]).text())
        const values = next.map((c) => valuesOf(c)[0]).filter((v) => v && v.length <= 60)
        if (
          /\b(?:best|recommended)\b/i.test(label) &&
          !NO_FIELD.test(label) &&
          next.every((c) => c.tagName === 'td') &&
          values.length > 0
        )
          out.push({ label: tidy(label) || label, values })
      } else if (heads.length === row.length && next?.length === row.length && row.length > 1) {
        // rows of the same kind under one head are a list to compare, not a build
        const after = rows[i + 2]
        if (next.every((c) => c.tagName === 'td') && !after?.every((c) => c.tagName === 'td'))
          row.forEach((c, k) => put(clean($(c).text()), next[k]))
      }
    })
    return out
  }

  /** "Set | Set Bonus" with a set in each row, under "Best Artifacts": the names, best first. */
  const listOf = (table: AnyNode): string[] => {
    const all = $(table)
      .find('tr')
      .toArray()
      .map((r) => $(r).children('th, td').toArray())
    const [head, ...items] = all
    const firstOf = (cells: Element[]): string[] =>
      cells.map((c) => valuesOf(c)[0]).filter((v) => v && v.length <= 60)
    // three skills side by side; or one item, with what it gives beside and below
    if (all.length === 1 && head.length > 1 && head.every((c) => c.tagName === 'td'))
      return firstOf(head)
    if (head?.length === 3 && head.map((c) => c.tagName).join() === 'td,th,td')
      return firstOf([head[0]])
    if (!head || head.length !== 2 || items.length === 0) return []
    if (head.some((c) => c.tagName !== 'th')) return []
    if (items.some((r) => r.length !== 2 || r[0].tagName !== 'td')) return []
    const names = items.map((r) => valuesOf(r[0])[0]).filter(Boolean)
    return names.some((n) => n.length > 60) ? [] : [...new Set(names)].slice(0, OPTIONS)
  }
  /** what pages without a table of the build recommend piece by piece */
  const lists: BuildField[] = []

  const variants: BuildVariant[] = []
  const teams: Build['teams'] = []
  let [h2, h3, h4] = ['', '', '']
  root.find('h2, h3, h4, table').each((_, e) => {
    const title = clean($(e).text())
    if (e.tagName === 'h2') return void ([h2, h3, h4] = [title, '', ''])
    if (e.tagName === 'h3') return void ([h3, h4] = [title, ''])
    if (e.tagName === 'h4') return void (h4 = title)
    if (/team|comp/i.test(`${h2} ${h3}`)) {
      for (const row of $(e).find('tr').toArray()) {
        const members = $(row)
          .children('td')
          .toArray()
          .map((c) =>
            [
              ...$(c)
                .find('a')
                .toArray()
                .map((a) => clean($(a).text())),
              ...$(c).find('img').toArray().map(alt),
              clean($(c).text())
            ].find((n) => n && find(n))
          )
          .filter((n) => n !== undefined)
        if (members.length < 2 || new Set(members).size !== members.length) continue
        if (teams.length < TEAMS) teams.push({ name: tidy(h4 || h3 || h2) || 'Team', members })
      }
      return
    }
    if (
      variants.length >= VARIANTS ||
      !BUILD.test(`${h2} ${h3}`) ||
      NOT_ONE.test(`${h2} ${h3} ${h4}`)
    )
      return
    const fields = fieldsOf(e)
    // "1 | Lightning Legs, 2 | Thief Tactics": one order, named by its heading
    if (fields.length > 1 && fields.every((f, i) => f.label === String(i + 1))) {
      const label = tidy(h4 || h3 || h2) || 'Priority'
      fields.splice(0, Infinity, { label, values: [fields.map((f) => f.values[0]).join(' > ')] })
    }
    // "Attack ★★★★★, Regen ★★★★": how much each statistic counts
    const stars = fields.filter((f) => f.values.length === 1 && /^★+☆*$/.test(f.values[0]))
    if (stars.length > 2) {
      const weight = (f: BuildField): number => f.values[0].replace(/☆/g, '').length
      const order = [...new Set(stars.map(weight))].sort((a, b) => b - a)
      const by = (w: number): string =>
        stars
          .filter((f) => weight(f) === w)
          .map((f) => f.label)
          .join(' = ')
      lists.push({ label: 'Stat priority', values: [order.map(by).join(' > ')] })
      return
    }
    if (fields.length === 0) {
      const values = listOf(e)
      const label = clean(tidy(h3).replace(/^(?:Best|Recommended)\s+/i, ''))
      if (
        values.length > 0 &&
        /\b(?:best|recommended)\b/i.test(h3) &&
        label &&
        !NO_FIELD.test(label)
      )
        lists.push({ label, values })
      return
    }
    // "Crown", "✖" for every slot: how to level a build, not what is in it
    const said = new Set(fields.flatMap((f) => f.values).filter((v) => /[\p{L}\p{N}]/u.test(v)))
    if (said.size === 0 || (fields.length > 2 && said.size === 1)) return
    const name = tidy(h3 || h2) || 'Build'
    const same = variants.find((v) => v.name === name)
    // the statistics of a build stand in a table of their own under the same heading
    if (same && !fields.some((f) => same.fields!.some((o) => o.label === f.label)))
      same.fields!.push(...fields)
    else {
      const twins = variants.filter((v) => v.name === name || v.name.startsWith(`${name} `)).length
      variants.push(fieldVariant(twins ? `${name} ${twins + 1}` : name, fields))
    }
  })
  if (variants.length === 0 && lists.length > 0) variants.push(fieldVariant('Build', lists))
  if (variants.length === 0) {
    if (teams.length === 0) throw new NoBuildError('Game8')
    variants.push(fieldVariant('Build', [{ label: 'Teams', values: ['See the teams below'] }]))
  }
  return fieldBuild({
    source: 'Game8',
    characterId: character.id,
    url,
    html,
    variants,
    teams,
    summary: ''
  })
}

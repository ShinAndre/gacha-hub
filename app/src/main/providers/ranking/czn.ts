import type { Scored } from './calculated'

// Chaos Zero Nightmare: what the own cards of a combatant are worth in a turn, read from the texts of the cards.
// Everything is told in "% of the Attack of the combatant", the way the cards tell their damage.

interface Variant {
  cost: number
  tags: string[]
  lines: string[]
}
interface Card {
  name: string
  type: string
  section: string
  variants: Variant[]
}
interface Person {
  slug: string
  name: string
  class: string
  attack: number
  defense: number
  crit: number
  cards: Card[]
}

const field = (text: string, name: string): string =>
  new RegExp(`\\| ${name} \\| ([^|]+?) \\|`).exec(text)?.[1] ?? ''

/** A page of the wiki as a person with cards; the first variant of a card is the one without Epiphany. */
export function readPerson(slug: string, text: string): Person {
  const cards: Card[] = []
  let section = ''
  let card: Card | undefined
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\\/g, '').trim()
    if (line.startsWith('## ')) [section, card] = [line.slice(3), undefined]
    else if (line.startsWith('### ') && /Card|Ego Skill|creates/.test(section)) {
      card = { name: line.slice(4), type: '', section, variants: [] }
      cards.push(card)
    } else if (card) {
      const cost = /· Cost (-?\d+)/.exec(line)?.[1]
      if (cost) {
        if (!line.startsWith('**')) card.type = line.split(' · ')[0]
        card.variants.push({ cost: +cost, tags: [], lines: [] })
      } else if (line.startsWith('>') && line.length > 1) {
        const said = line.slice(1).trim()
        const last = card.variants.at(-1)
        if (/^(\[[^\]]+\]\s*)+$/.test(said))
          last?.tags.push(
            ...said
              .slice(1, -1)
              .split(/\]\s*\[/)
              .map((t) => t.trim())
          )
        else last?.lines.push(said)
      }
    }
  }
  return {
    slug,
    name: /^title: "(.+)"/m.exec(text)?.[1] ?? '',
    class: field(text, 'Class'),
    attack: +field(text, 'Attack'),
    defense: +field(text, 'Defense'),
    crit: parseFloat(field(text, 'Critical Chance')),
    cards
  }
}

/** What a card does: for the whole team where it is not damage of the own cards. */
interface Worth {
  /** % of Attack */
  damage: number
  /** % more damage of the own cards in the turn */
  own: number
  /** % more damage of the whole team in the turn */
  team: number
  shield: number
  heal: number
  draw: number
  ap: number
}
const nothing = (): Worth => ({ damage: 0, own: 0, team: 0, shield: 0, heal: 0, draw: 0, ap: 0 })
function add(to: Worth, from: Partial<Worth>, times = 1): void {
  for (const k of Object.keys(from) as (keyof Worth)[]) to[k] += from[k]! * times
}

/**
 * The effects the cards only name, one stack each, as the game explains them: Mark is an Extra Attack of 100%,
 * Commence the Hunt one of 50% (+30% for each stack), Metallization 80% Defense-Based Damage when Shield is gained,
 * three Silver Veil 400% Defense-Based Damage, three Wave an Action Point, eight Descent a Heavensfall...
 */
const EFFECTS: Record<string, Partial<Worth>> = {
  Mark: { damage: 100 },
  'Commence the Hunt': { damage: 85 },
  Metallization: { damage: 80 },
  'Silver Veil': { damage: 130 },
  Counterattack: { damage: 100 },
  Reload: { damage: 75 },
  Decibel: { damage: 75 },
  Wave: { ap: 1 / 3 },
  Agony: { damage: 50 },
  Fracture: { damage: 50 },
  Scorched: { damage: 40 },
  'Brand of Agony': { damage: 60 },
  'Brand of Fracture': { damage: 60 },
  'Fracture Amplification': { damage: 100 },
  Shattering: { damage: 60 },
  Ionization: { damage: 30 },
  'Zero In': { damage: 15 },
  Resonance: { damage: 40 },
  'Flame Arts': { damage: 35, draw: 1 / 4 },
  Descent: { damage: 38 },
  'Will-O’-Wisp': { damage: 45 },
  'Effulgent Light': { damage: 270 },
  Afterglow: { damage: 30 },
  Voracity: { damage: 30, heal: 40 },
  Predation: { damage: 70 },
  Ember: { damage: 25 },
  'Tenacity Damage': { damage: 25 },
  'Passion Weakness': { damage: 15 },
  Shockwave: { damage: 40 },
  Melting: { team: 6 },
  'Brand of the Cycle': { damage: 30 },
  'Honed Edge': { damage: 60 },
  'Chronal Ascension': { ap: 1 },
  'Kyrken’s Aegis': { shield: 100, own: 20 },
  Elasticity: { heal: 30 },
  Crystallization: { shield: 40 },
  'Damage Reduction': { shield: 50 },
  Vulnerable: { team: 8 },
  Weaken: { shield: 40 },
  Morale: { team: 20 },
  Resolve: { shield: 25 },
  Fortitude: { shield: 40 }
}
const EFFECT = new RegExp(
  `(\\d+(?:\\.\\d+)?) (${Object.keys(EFFECTS)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace('’', "['’]"))
    .join('|')})(?! Cards?\\b)`,
  'g'
)

/** Cards the pages have no text for. */
const UNTOLD: Record<string, string[]> = {
  'Blue Flame': ['Heal 60%', 'Fluttering Embers'],
  'Vestige of Flames': ['For 1 turn, +20% Damage Amount to allies'],
  'Event Horizon': ['Gain 1 AP', 'Draw 1', '+40% Damage Amount to the next Attack Card activated'],
  'End of the Line': ['2 Shattering', '200% Damage', '2 Fracture', '4 Agony'],
  Reckoning: ['200% Damage', '2 Fracture', '4 Agony'],
  'Shadow of the Moon': ['50% Damage'],
  'Shadow of the Moon+': ['95% Damage × 2'],
  'Sword Tassel': ['80% Damage'],
  Rhythm: ['200% Damage'],
  'Rhythm: Crescendo': ['240% Damage'],
  'Rhythm: Staccato': ['140% Damage'],
  'Rhythm: Fortissimo': ['240% Damage']
}

/** What a card tells in a way of its own, in the words of the others. */
const REWORDED: [RegExp, string][] = [
  [
    /^Create and give each ally 2 of their own Rhythm: (Crescendo|Fortissimo) .*/,
    'At the start of the turn, 120% Damage × 2'
  ],
  [
    /^Create and give each ally 2 of their own Rhythm.*/,
    'At the start of the turn, 100% Damage × 2'
  ],
  [/^If in Draw Pile or in hand, proc this card when .*/, 'Activate effect 2 more times'],
  [
    /^When an? (.+?) is activated, add 1 Hit to this card.*/,
    'Add 1 Hit for each $1 activated this turn'
  ],
  [
    /^(.*)[Aa]ctivate Resonance inflicted on (?:the target|all enemies)(?: by this unit)? (\d+) (?:more )?times?(?:\(s\))?/,
    '$1$2 Resonance'
  ],
  [/^(?:Draw|Move) 2 Basic Card\(s\) of this unit.* by 50%/, '150% Damage × 2'],
  [/^(?:Draw|Move) 2 Basic Card\(s\) of this unit.*by 1 .*/, '100% Damage × 2'],
  [/^Create 2 Strike card\(s\)/, '100% Damage × 2'],
  [/Change this card to ((?:Softie|Swiftie|Sturdie|Creation) ?★+)/, 'Create 1 $1'],
  [/^Create 1 (?:Softie|Swiftie|Sturdie)★ and Creation★ each/, 'Create 2 Creation★'],
  [/Create 1 of each Creation(★+)/i, 'Create 3 Creation$1'],
  [/^If the last card activated was a Rhythm card, proc that card 2 times/, '200% Damage × 2'],
  [/^If the last card activated was a Rhythm card, proc that card/, '200% Damage'],
  [/^Select and move up to 2 Rhythm cards to hand, then proc those cards/, '200% Damage × 2'],
  [/^Proc all Rhythm cards in Graveyard/, '200% Damage × 3'],
  [/^120% Damage for each Cost of this card/, '300% Damage'],
  [/^Chronal Ascension for each decreased.*/, 'Gain 3 AP'],
  [/^Gain Chronal Ascension for each .*/, 'Gain 2 AP'],
  [
    /^(Start a random|Choose) 1 out of 4 Quests.*/,
    'At the start of the turn, 50% chance to create 1 Quest card'
  ],
  [/^Draw (\d) Archetype card\(s\)/, 'Create $1 Archetype card'],
  [/^Create Dirge Bullet for each$/, 'Create 2 Dirge Bullet'],
  [/^For each (?!Cost)([^,]+), (.+)$/, '$2 for each $1']
]

/** Cards that nobody plays: they come together by themselves in the hand. */
const JOINING = /^(Blue Flame|Shadow of the Moon)$/

/** Cards that are named as a kind, with the ones that can come of it. */
const KINDS: Record<string, RegExp> = {
  'Handgun Bullet': /^(Magnum|Silver|Uranium|Tracer) Shot$/,
  'Launcher Bullet':
    /^(Armor-Piercing Rounds|Explosive Shot|Dispersing Shot|Cold Shot|Flame Shot)$/,
  'Heart Bullet': /^Heart (Breaker|Shaker)$/,
  Creation: /^(Softie|Swiftie|Sturdie) ★$/,
  'Creation★': /^(Softie|Swiftie|Sturdie) ★$/,
  'Creation★★★': /^(Softie|Swiftie|Sturdie) ★★★$/,
  'Creation★★': /^(Softie|Swiftie|Sturdie) ★★$/,
  Archetype: /^Archetype: /,
  Quest: /^(Triple 0|Triple 1|Straight|Full House)$/,
  Ballista: /^Ballista$/
}

/** How often what stands behind one of these words comes true in a team made for it. */
const OFTEN: [RegExp, number][] = [
  [/^(Inspiration|Dark Mist Stance|Cursed Shackles|Fracture Amplification)\s/, 0.8],
  [/^(Streak|Attunement|Purity|Retain|Efficiency|Incinerate)\s/, 0.7],
  [/^(Harmonization|Weakness Attack)\s/, 0.5],
  [/^(On )?(Ravage|Destroy|Defeat|Recover|Shield Break)[,:]?\s/, 0.25],
  [/^If [^,]*(Shield|Ravage|single target|only one target)[^,]*,\s*/, 0.4],
  [/^If [^,]*,\s*/, 0.7]
]
/** How much there is of what a card counts, when it does not tell a smaller limit. */
function countOf(what: string): number {
  const max = +(/max \+?(\d+)(?!\d*%)/.exec(what)?.[1] ?? Infinity)
  const n = /of this unit Drawn/.test(what)
    ? 2
    : /in All Piles|this battle|activation of this card|created/.test(what)
      ? 3.5
      : /in hand|Exhausted|Discarded|activated this turn|Cost/.test(what)
        ? 3
        : /enem|target/.test(what)
          ? 1.5
          : 2.5
  return Math.min(n, max)
}

const AP = 3
/** a fight, in turns: what stays is paid once in it */
const TURNS = 4
/** what a hit on all enemies is worth beside one on a single enemy */
const ALL = 1.4

/** What the variant of a card does when it is played, or in every turn if it stays. */
export function worthOf(p: Person, card: Card, v: Variant, depth = 0): Worth & { cost: number } {
  const w = nothing()
  const stays =
    card.type === 'Upgrade' ||
    (v.tags.includes('Unique') &&
      !v.tags.includes('Unactivatable') &&
      v.lines.some((l) =>
        /^(At the (start|end) of the turn|When (?!activated|used|this card|moved))/.test(l)
      ))
  const onDefense = (p.attack * 0.3 + p.defense * 2.1) / p.attack
  const cost = v.cost < 0 ? 2 : v.cost
  let hits = 0
  let extraHits = 0
  let extraCost = 0
  let saved = 0
  let base = 0
  let more = 0
  let moreBase = 0
  let times = 1
  const made = (name: string): { worth: Worth; cost: number } | undefined => {
    if (depth > 1) return
    const kind = KINDS[name]
    const found = p.cards.filter((c) =>
      kind ? kind.test(c.name) : c.name.replace(' ★', '★') === name.replace(' ★', '★')
    )
    if (found.length === 0) return
    const sum = nothing()
    let paid = 0
    for (const c of found) {
      const x = worthOf(p, c, c.variants[0], depth + 1)
      add(sum, x, 1 / found.length)
      paid += JOINING.test(c.name) ? 0 : x.cost / found.length
    }
    return { worth: sum, cost: paid }
  }
  // a made card that hits when it is discarded is better thrown away than paid for
  const thrown =
    depth > 0 &&
    v.cost > 0 &&
    v.lines.find((l) => /^When (this card is Discarded|moved to Discard)/.test(l))
  const lines = thrown
    ? [thrown.replace(/^When [^,]*, /, '')]
    : v.lines.length
      ? v.lines
      : (UNTOLD[card.name] ?? [])
  for (const told of lines) {
    let line = told.trim()
    for (const [from, to] of REWORDED) line = line.replace(from, to)
    let often = 1
    for (let again = true; again;) {
      again = false
      for (const [word, part] of OFTEN)
        if (word.test(line) && !/^Retain (Dark|Counter|all)/.test(line)) {
          line = line.replace(word, '')
          often *= part
          again = true
          break
        }
    }
    const every = /^At the (start|end) of the (next )?turn,?/.exec(line)
    const when = /^(When|On|Each time|For every|For 1 turn, when) [^,]*,\s*/.exec(line)
    if (every) line = line.slice(every[0].length).trim()
    if (when) {
      const often2 = /this card|moved/.test(when[0])
        ? 1
        : /^On Hit/.test(when[0])
          ? 5
          : /Exhaust|Discard|Draw|Skill|Attack Card|a card/.test(when[0])
            ? 1.8
            : 1
      const limit = +(/(\d+) time/.exec(line)?.[1] ?? Infinity)
      line = line.slice(when[0].length)
      often *= Math.min(often2, limit)
    }
    // what a card that stays does only once is spread over the fight
    if (stays && !every && !when && !/Damage Amount|decrease Cost/i.test(line)) often /= TURNS
    if (/(\d+)% chance/i.test(line)) often *= +/(\d+)% chance/i.exec(line)![1] / 100
    const for2 = /for (?:each|every) (.+)$/i.exec(line)
    const count = for2 ? countOf(line.slice(for2.index)) : 1

    const own = /^(?:Increase )?(?:base )?Damage Amount by (\d+)%/.exec(line)
    const plus = /(?:^|then |and )\+(\d+)% (base )?Damage Amount(?! (?:to|taken|of))/.exec(line)
    const up =
      /(?:Increases? |increase )(?:Damage(?:, Shield Gain,?)?(?: and (?:Shield Gain|Heal))? Amounts? of|Damage Amount of|Damage of) (.+?) by \+?(\d+)%/.exec(
        line
      ) ??
      /\+(\d+)% (?:Damage(?:, Shield Gain, and Heal)? Amounts?|Damage|Defense-Based Damage|Mark Damage)(?: Amount)? ?(?:to|of|taken by|taken)? ?(.*)/.exec(
        line
      )
    if (own) more += +own[1] * count * often
    else if (plus?.[2]) moreBase += +plus[1] * count * often
    else if (plus) more += +plus[1] * count * often
    else if (up && /^this card/.test(up[2])) more += +up[1] * count * often
    else if (up) {
      const [pct, whom] = /^\d/.test(up[1]) ? [+up[1], up[2]] : [+up[2], up[1]]
      const once = /next|those|that card|1 (random )?card|until activated/.test(line) ? 0.4 : 1
      const mine =
        /this unit|Rhythm|Homing|Ballista|Handgun|Doggie|Anchor|Vulture|Effulgent|Heavensfall|Dirge|Metallization|Counterattack|Shadow of|Rapsody|Commence|Exhaust cards/.test(
          whom
        )
      const part = /Basic|All-Target/.test(whom)
        ? 0.35
        : /Void|Justice|Passion|Order|Instinct/.test(whom)
          ? 0.7
          : 1
      const limit = Math.min(pct * count, +(/max (\d+)%/.exec(line)?.[1] ?? Infinity))
      if (mine || (card.type === 'Attack' && !whom)) w.own += limit * once * part * often
      else w.team += (/Defense-Based Damage/.test(line) ? 40 : limit) * once * part * often
      continue
    }
    if (/^Add (\d+) Hit/i.test(line) && !/to the next|next/.test(line))
      extraHits += +/Add (\d+)/i.exec(line)![1] * count * often
    else if (/add (\d+) Hit/i.test(line)) w.own += 40 * +/add (\d+)/i.exec(line)![1] * often
    if (/(?:proc|activate effect|repeat) .*?(\d+) more time/i.test(line)) times += often * 0.8

    for (const m of line.matchAll(
      /(\d+)%(?: × (\d+))?( Defense-[Bb]ased)?(?: Piercing| Fixed)? (?:Damage|Extra Attack|Coordinated Attack)(?! Amount|-Based)(?: × (\d+|X\+1|X))?/g
    )) {
      const h = m[4]?.startsWith('X') ? 3 : +(m[2] ?? m[4] ?? 1)
      const each = /for each|×that/.test(line) ? count : 1
      const pct =
        +m[1] * (m[3] ? onDefense : 1) * (/all enemies/.test(line) ? ALL : 1) * each * often
      if (base === 0 && !when && !every && /Damage/.test(m[0]) && card.type === 'Attack') {
        base = pct
        hits = h
      } else w.damage += pct * h
    }
    for (const m of line.matchAll(EFFECT)) {
      const e = EFFECTS[m[2].replace("'", '’')]
      add(w, e, +m[1] * (/all enemies/.test(line) ? ALL : 1) * count * often)
    }
    const shield = /(\d+)% (?:Fixed )?Shield(?! Retention)/.exec(line)
    if (shield) w.shield += +shield[1] * count * often
    const byDamage = /(\d+)% DMG-Based (Shield|Recovery)/.exec(line)
    if (byDamage) w.shield += +byDamage[1] * 0.8 * often
    const heal = /Heal (\d+)%/i.exec(line) ?? /(\d+)% Heal/.exec(line)
    if (heal) w.heal += +heal[1] * count * often
    const ap = /Gain (\d+) AP/i.exec(line) ?? /^(\d+) AP$/.exec(line)
    if (ap) w.ap += +ap[1] * often
    // a card that becomes cheaper by itself
    const cheaper = /decrease Cost(?: of this card)? by (\d)/i.exec(line)
    if (cheaper)
      saved += +cheaper[1] * Math.min(1, often) * (when && !/^When activated/.test(when[0]) ? 2 : 1)
    const less = /decrease Cost of (.*?)by (\d+)/i.exec(line)
    if (less && !/this card/.test(less[1]))
      w.ap += Math.min(2, +less[2] * +(/(\d+) (?!-)/.exec(less[1])?.[1] ?? 1)) * 0.7 * often
    const draw = /Draws? (\d+|X)/i.exec(line)
    if (draw) w.draw += (draw[1] === 'X' ? 2 : +draw[1]) * count * often
    else if (/Draw (?:an? |for each|equal)/.test(line)) w.draw += 2 * often
    const create =
      /(?:create|proc|Move(?: up to)?) (\d+|X)?\s*(?:of each |random |empowered )?(.+?)(?:\(s\)|s)?(?: [Cc]ards?(?:\(s\))?)?(?:,| in | from | on | to |$)/i.exec(
        line
      ) ?? /^(Fluttering Embers)$/.exec(line)
    if (create) {
      const name = (create[2] ?? create[1]).trim()
      const thing = made(name)
      if (thing) {
        const n = create[2] ? (create[1] === 'X' ? 2 : +(create[1] ?? 1)) : 0.25
        const late = /in (Draw|Discard) Pile/.test(line) ? 0.5 : 1
        add(w, thing.worth, n * late * count * often)
        extraCost += thing.cost * n * late * count * often
      }
    }
    if (/^Proc .*(Hew|Attack Card|3-Cost|2-Cost)/i.test(line)) w.damage += 350 * often
    if (/Proc (the top|1 of the|2 random)/i.test(line)) w.ap += 1 * often
  }
  const tagged = v.tags.includes('Weakness Attack') ? 1.1 : 1
  w.damage +=
    base * (hits + extraHits) * (1 + more / 100) * (1 + moreBase / (base || 100)) * times * tagged
  if (v.tags.includes('Celestial')) w.damage *= 1.5
  const gone = v.tags.find((t) => t.startsWith('Exhaust'))
  let paid = (thrown ? 0 : Math.max(0, cost - saved)) + extraCost
  if (gone && depth === 0)
    for (const k of Object.keys(w) as (keyof Worth)[]) w[k] *= gone.includes(' ') ? 0.75 : 0.5
  if (gone && depth === 0) paid *= gone.includes(' ') ? 0.75 : 0.5
  if (v.tags.includes('Lead')) paid -= 0.5
  if (stays) paid /= TURNS
  return { ...w, cost: Math.max(0, paid) }
}

const DAMAGE = new Set(['Striker', 'Ranger', 'Hunter', 'Psionic'])
/** What a role is for: how much each thing counts beside damage. */
const PRICES: Record<string, Worth> = {
  Damage: { damage: 1, own: 0, team: 3, shield: 0.1, heal: 0.1, draw: 45, ap: 110 },
  Vanguard: { damage: 0.6, own: 0, team: 6, shield: 0.7, heal: 0.5, draw: 60, ap: 130 },
  Controller: { damage: 0.4, own: 0, team: 6, shield: 0.4, heal: 0.4, draw: 90, ap: 170 }
}

/** The best turn there is: each card once, with the best of its Epiphanies, for the Action Points of a turn. */
export function turnOf(p: Person, role: string): { score: number; played: string[] } {
  const price = PRICES[role]
  const budget = role === 'Damage' ? AP : 2
  const own = p.cards.filter((c) => !/Ego Skill|creates/.test(c.section))
  const names = own.map((c) => c.name)
  const deck = own.map((c) => c.variants.map((v) => worthOf(p, c, v)))
  const chosen = deck.map(() => 0)
  let lastSet = 0
  const value = (): number => {
    let best = 0
    for (let set = 1; set < 1 << deck.length; set++) {
      const w = nothing()
      let cost = 0
      let cards = 0
      for (let i = 0; i < deck.length; i++)
        if (set & (1 << i)) {
          add(w, deck[i][chosen[i]], 1)
          cost += deck[i][chosen[i]].cost
          cards++
        }
      // Action Points the cards give pay for the others; what is left over goes to the team
      const left = budget + Math.min(w.ap, 4) - cost
      if (left < -0.01 || cards > 6) continue
      const total =
        w.damage * (1 + w.own / 100) * price.damage +
        w.team * price.team +
        w.shield * price.shield +
        w.heal * price.heal +
        w.draw * price.draw +
        left * price.ap * (role === 'Damage' ? 0.5 : 1)
      if (total > best) [best, lastSet] = [total, set]
    }
    return best
  }
  let best = value()
  for (let round = 0; round < 2; round++)
    for (let i = 0; i < deck.length; i++) {
      const was = chosen[i]
      let top = was
      for (let k = 0; k < deck[i].length; k++) {
        chosen[i] = k
        const now = value()
        if (now > best + 1e-9) [best, top] = [now, k]
      }
      chosen[i] = top
    }
  value()
  const played = names.flatMap((n, i) => (lastSet & (1 << i) ? [`${n} ${chosen[i]}`] : []))
  const ego = p.cards.find((c) => c.section === 'Ego Skill')
  if (ego) {
    const x = worthOf(p, ego, ego.variants[0])
    const w = (x.damage * price.damage + x.team * price.team + x.shield * price.shield) / TURNS
    best += w + ((x.heal * price.heal + x.draw * price.draw + x.ap * price.ap) / TURNS || 0)
  }
  return { score: best * (DAMAGE.has(p.class) ? p.attack / 160 : 1), played }
}

const DOUBTS: Record<string, string> = {
  tenebria: 'The source has no texts for the Rhythm cards: their damage is an estimate.',
  chizuru: 'The source has no text for Shadow of the Moon: its damage is an estimate.'
}

export function rankCzn(texts: string[]): Scored[] {
  return texts.slice(1).flatMap((text): Scored[] => {
    const slug = /combatants\/([\w-]+)|^title: "(.+)"/m.exec(text)
    const p = readPerson(slug?.[1] ?? '', text)
    if (!p.name || p.cards.length < 6) return []
    const role = DAMAGE.has(p.class) ? 'Damage' : p.class
    const id = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    return [
      {
        id,
        name: p.name,
        mode: role,
        score: Math.log(turnOf(p, role).score),
        ...(DOUBTS[id] && { doubt: DOUBTS[id] })
      }
    ]
  })
}

import { nameKey } from './names'
import type { Character, GameId, TierList } from './types'

/** What a character does in a team, the same words for every game. The order is that of the lists. */
export const CATEGORIES = ['DPS', 'Tank', 'Support', 'Healer', 'Control'] as const
export type Category = (typeof CATEGORIES)[number]

/** Classes of the games that say what a character does. Star Rail: the internal names of its paths. */
const CLASSES: Partial<Record<GameId, Record<string, Category>>> = {
  hsr: {
    Warrior: 'DPS',
    Rogue: 'DPS',
    Mage: 'DPS',
    Shaman: 'Support',
    Priest: 'Healer',
    Knight: 'Tank',
    Warlock: 'Control',
    Memory: 'DPS',
    Elation: 'DPS'
  },
  zzz: {
    Attack: 'DPS',
    Anomaly: 'DPS',
    Rupture: 'DPS',
    Armorer: 'DPS',
    Stun: 'Control',
    Defense: 'Tank',
    Support: 'Support'
  },
  ak: {
    Guard: 'DPS',
    Caster: 'DPS',
    Sniper: 'DPS',
    Specialist: 'Control',
    Supporter: 'Support',
    Vanguard: 'Support',
    Defender: 'Tank',
    Medic: 'Healer'
  },
  ef: {
    Guard: 'DPS',
    Caster: 'DPS',
    Striker: 'DPS',
    Vanguard: 'Support',
    Supporter: 'Support',
    Defender: 'Tank'
  },
  czn: {
    Striker: 'DPS',
    Ranger: 'DPS',
    Hunter: 'DPS',
    Vanguard: 'Tank',
    Controller: 'Support',
    Psionic: 'Control'
  }
}

type Named = Partial<Record<Category, string[]>>
/**
 * Characters whose class does not tell, read one by one in December 2026: Star Rail and Silver Palace from their pages
 * at gacha.gg, Browndust 2 (where the class is only the kind of damage) from the tier list of dotGG and, for who is not
 * there, from the skills at gacha.gg. Another Eden: those without a role at gacha.gg, from the lists of the Japanese wiki
 * anothereden.game-info.wiki, matched by name, element and weapon; the 29 it does not have (3 stars, Spirika, Strawboy)
 * from their skills. By name: one in more lists does more things.
 */
const BY_NAME: Partial<Record<GameId, Named>> = {
  hsr: {
    DPS: [
      ...['Acheron', 'Black Swan', 'Kafka', 'Mortenax Blade', 'Luka', 'Guinaifen', 'Sampo'],
      'Hysilens'
    ],
    Tank: ['Pearl'],
    Support: [
      ...['Fugue', 'The Dahlia', 'Cyrene', 'Robin • Summeretto', 'Trailblazer (Remembrance)'],
      ...['Aeon ★ Aha', 'Yao Guang', 'Trailblazer (Elation)']
    ],
    Healer: ['Hyacine']
  },
  sp: {
    DPS: ['Cinderella', 'Detective', 'Rex', 'Alf', 'Bentham'],
    Support: [
      ...['Cynthia II', 'Morgane', 'Red Rose', 'Argos', 'Grimm', 'Gucia', 'Skink', 'Susan']
    ],
    Healer: ['Gratia', 'Feys', 'Firtho'],
    Control: ['Tinsley', 'Captain Kaboom', 'Cordelia', 'Lorin']
  },
  bd2: {
    DPS: [
      ...['Darian', 'Morpeah', 'Sylvia', 'Wilhelmina', 'Levia', 'Liatris', 'Loen', 'Rubia'],
      ...['Hikage', 'Nebris', 'Tyr', 'Venaka', 'Michaela', 'Sacred Justia', 'Olivier', 'Ventana'],
      ...['Yuri', 'Blade', 'Eleaneer', 'Sonya', 'Rafina', 'Scheherazade', 'Anastasia', 'Eris'],
      ...['Elise', 'Dalvi', 'Yozakura', 'Angelica', 'Eclipse', 'Luvencia', 'Nartas', 'Roxy'],
      ...['Yumi', 'Alec', 'Lathel', 'Gray', 'High Elf Archer', 'Yomi', 'Sword Maiden', 'Justia'],
      ...['Glacia', 'Goblin Slayer', 'Aquila', 'Ikaruga', 'Kyouka Uzen', 'Nekyndalia', 'Palette'],
      ...['Ren Yamashiro', 'Tenka Izumo', 'Valze', 'Beatrice', 'Cynthia', 'Ingrid', 'Lydia'],
      ...['Maria', 'Wiggle', 'Mamonir']
    ],
    Tank: [...['Granhildr', 'Lecliss', 'Andrew', 'Jayden', 'Carlson', 'Glacia', 'Mamonir']],
    Support: [
      ...['Teresse', 'Liberta', 'Diana', 'Helena', 'Refithea', 'Seir', 'Zenith', 'Rou', 'Celia'],
      ...['Priestess', 'Eleaneer', 'Arines', 'Elpis', 'Samay', 'Granadair', 'Bernie', 'Layla'],
      ...['Emma', 'Fred']
    ],
    Healer: ['Helena', 'Lisianne', 'Julie'],
    Control: ['Olstein', 'Kry', 'Lucrezia', 'Gynt', 'Remnunt', 'Rigenette']
  },
  'x-another-eden': {
    DPS: [
      ...['Aldo', 'Aldo AS', 'Alphen', 'Amy', 'Ashtear'],
      ...['Asia', 'Azami', 'Azami AS', 'Breeno', 'Cerrine'],
      ...['Cerrine AS', 'Chiyo', 'Clarte AS', 'Colette', 'Cress'],
      ...['Ctos', 'Curio', 'Cyrus', 'Cyrus Albright', 'Cyuca'],
      ...['Darunis', 'Darunis AS', 'Deirdre', 'Denny', 'Een'],
      ...['Emms', 'Esta', 'Foran', 'Galliard', 'Gariyu'],
      ...['Gariyu AS', 'Glenn', 'Good Macky', 'Guildna', 'Harle'],
      ...['Helena', 'Hozuki AC AS', 'Jade', 'Jillfunny AS', 'Joker'],
      ...['Kamlanage', 'Kid', 'Komachi', 'Koot', 'Kula'],
      ...['Kyo', 'Lele', 'Levia', 'Levia AS', 'Lingli'],
      ...['Lloyd', 'Lovinia', 'Mai', 'Menesia', 'Miranda'],
      ...['Morgana', 'Myron', 'Natore', 'Naylia', 'Nero'],
      ...['Nikeh', 'Nixa', 'Noahxis', 'Noahxis AS', 'Nomar'],
      ...['Nona', 'Oor', 'Otoha', 'Parisa', 'Pasia'],
      ...['Raven', 'Rodeia', 'Rufus', 'Ruina', 'Ruvi'],
      ...['Ryza', 'Saithe', 'Saki', 'Saki AS', 'Samora'],
      ...['Sauria', 'Senya', 'Senya AS', 'Serge', 'Sheila'],
      ...['Sheila AS', 'Skull', 'Spirika', 'Steiner', 'Strawboy (Blunt)'],
      ...['Strawboy (Magic)', 'Strawboy (Pierce)', 'Strawboy (Slash)', 'Tayme', 'Terry'],
      ...['Tithi', 'Tohme', 'Toole', 'Uquaji', 'Urania'],
      ...['Uuo', 'Velvet', 'Violet', 'Vivi', 'Wryz'],
      ...['Yazuki', 'Yio', 'Yuri', 'Zidane', 'Zilva']
    ],
    Tank: [
      ...['Altena', 'Galliard', 'Jillfunny AS', 'Nomar', 'Partitio'],
      ...['Soira', 'Starky', 'Steiner']
    ],
    Support: [
      ...['Aisha', 'Altena', 'Ashtear', 'Cerrine AS', 'Chiyo'],
      ...['Clarte', 'Colette', 'Cress', 'Dagger', 'Darunis AS'],
      ...['Empel', 'Erina', 'Feinne AS', 'Harle', 'Helena'],
      ...['Hozuki AC AS', 'Jade', 'Kilqia', 'Klaudia', 'Krervo'],
      ...['Kula', 'Lloyd', 'Lovinia', 'Mana', 'Mayu'],
      ...['Milla', 'Nona', 'Nona AS', 'Noome', 'Pom'],
      ...['Riica', 'Ruvi', 'Saki', 'Saki AS', 'Sheila'],
      ...['Sheila AS', 'Shionne', 'Soira', 'Sophia', 'Starky'],
      ...['Strawboy (Heal)', 'Suzuné', 'Tithi', 'Uquaji', 'Yssis'],
      ...['Zidane']
    ],
    Healer: [
      ...['Clarte', 'Erina', 'Feinne', 'Kilqia', 'Krervo'],
      ...['Levia AS', 'Mayu', 'Milla', 'Morgana', 'Nero'],
      ...['Nona AS', 'Noome', 'Nopaew', 'Pom', 'Riica'],
      ...['Sophia', 'Strawboy (Heal)', 'Yssis', 'Yuri']
    ]
  }
}

/** Words for what a character does, as the sources of any game write them. The first that fits counts. */
const WORDS: [RegExp, Category][] = [
  [/\bsupport(?:er)?s?\b|\bbuff(?:er)?s?\b|\bamplifiers?\b/i, 'Support'],
  [/\bheal(?:er|ers|ing)?\b|\bmedics?\b|\bsustain\b/i, 'Healer'],
  [/\btank(?:er)?s?\b|\bdefen(?:der|ders|se|ce)\b|\bprotectors?\b/i, 'Tank'],
  [/\bcontrol(?:ler|lers)?\b|\bdebuff(?:er)?s?\b|\bstun(?:ner)?s?\b|\bsuppressors?\b/i, 'Control'],
  [/\b(?:sub-?|main )?dps\b|\battack(?:er)?s?\b|\bdamage\b|\bdealers?\b|\bassassins?\b/i, 'DPS']
]
export const categoryOf = (words: string | undefined): Category | undefined =>
  words ? WORDS.find(([word]) => word.test(words))?.[1] : undefined

const inOrder = (found: Iterable<Category>): Category[] => {
  const all = new Set(found)
  return CATEGORIES.filter((c) => all.has(c))
}

const named = new Map(
  Object.entries(BY_NAME).map(([game, lists]) => {
    const byName = new Map<string, Category[]>()
    for (const category of CATEGORIES)
      for (const name of lists?.[category] ?? [])
        byName.set(nameKey(name), [...(byName.get(nameKey(name)) ?? []), category])
    return [game as GameId, byName]
  })
)
/** For the tests: the names must be those of the characters. */
export const namesWithCategory = (game: GameId): string[] =>
  Object.values(BY_NAME[game] ?? {}).flat()

/** Categories a tier list gives by having a part for each: "DPS", "Sub-DPS", "Support", "Tank". */
function fromTiers(tiers: TierList[]): Map<string, Category[]> {
  const found = new Map<string, Category[]>()
  for (const { mode, entries } of tiers.flatMap((t) => t.modes)) {
    const ofMode = categoryOf(mode)
    for (const { characterId, role } of entries) {
      const category = categoryOf(role) ?? ofMode
      if (category && characterId)
        found.set(characterId, [...(found.get(characterId) ?? []), category])
    }
  }
  return found
}

/** Games whose class says less than the parts of their tier lists. */
const TIERS_FIRST: ReadonlySet<GameId> = new Set(['ef'])

/** What each character does, by id. Empty: the sources do not say it. */
export function categoriesOf(
  characters: Character[],
  tiers: TierList[]
): ReadonlyMap<string, Category[]> {
  const ranked = fromTiers(tiers)
  return new Map(
    characters.map((c) => {
      const byClass = c.path ? CLASSES[c.game]?.[c.path] : undefined
      const known = CLASSES[c.game] !== undefined
      const tried = [
        named.get(c.game)?.get(nameKey(c.name)),
        TIERS_FIRST.has(c.game) ? ranked.get(c.id) : undefined,
        byClass && [byClass],
        [categoryOf(c.role) ?? []].flat(),
        // the class of an added game may already be its role
        known ? undefined : [categoryOf(c.path) ?? []].flat(),
        ranked.get(c.id)
      ]
      return [c.id, inOrder(tried.find((t) => t && t.length > 0) ?? [])]
    })
  )
}

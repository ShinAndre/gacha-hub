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
 * at gacha.gg, Limbus Company (where the class is only the Sinner) from what gacha.gg says each identity does and, for
 * who has no such words, from the tips of Limbus Company Tools and the skills. Another Eden: those without a role at gacha.gg, from the lists of the Japanese wiki
 * anothereden.game-info.wiki, matched by name, element and weapon; the 29 it does not have (3 stars, Spirika, Strawboy)
 * from their skills. Wuthering Waves: who heals, defends or groups the enemies, from the guides of Game8; the others from
 * its tier lists. By name: one in more lists does more things.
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
  ww: {
    DPS: ['Rover (Aero)', 'Brant', 'Cantarella', 'Jianxin'],
    Tank: ['Taoqi'],
    Support: [
      ...['Verina', 'Shorekeeper', 'Baizhi', 'Buling', 'Youhu', 'Mornye', 'Suisui', 'Lily'],
      ...['Chisa', 'Rover (Aero)']
    ],
    Healer: [
      ...['Verina', 'Shorekeeper', 'Baizhi', 'Buling', 'Youhu', 'Mornye', 'Suisui', 'Lily'],
      ...['Chisa', 'Rover (Aero)', 'Brant', 'Cantarella']
    ],
    Control: ['Jianxin']
  },
  sp: {
    DPS: ['Cinderella', 'Detective', 'Rex', 'Alf', 'Bentham'],
    Support: [
      ...['Cynthia II', 'Morgane', 'Red Rose', 'Argos', 'Grimm', 'Gucia', 'Skink', 'Susan']
    ],
    Healer: ['Gratia', 'Feys', 'Firtho'],
    Control: ['Tinsley', 'Captain Kaboom', 'Cordelia', 'Lorin']
  },
  lc: {
    DPS: [
      'Blade Lineage Mentor Meursault',
      'Blade Lineage Salsu Don Quixote',
      'Blade Lineage Salsu Faust',
      'Blade Lineage Salsu Outis',
      'Blade Lineage Salsu Sinclair',
      'Blade Lineage Salsu Yi Sang',
      'Blade of the House of Spiders Ryōshū',
      'Cinq Assoc. East Section 3 Don Quixote',
      'Cinq Assoc. East Section 3 Hong Lu',
      'Cinq Assoc. South Section 4 Director Sinclair',
      'Cinq Assoc. South Section 4 Outis',
      'Cinq Assoc. South Section 5 Director Don Quixote',
      'Cinq Assoc. West Section 3 Meursault',
      'Dawn Office Fixer Faust',
      'Dawn Office Fixer Sinclair',
      'Dawn Office Rep Gregor',
      'Dead Rabbits Boss Meursault',
      "Devyat' Assoc. North Section 3 Rodion",
      "Devyat' Assoc. North Section 3 Sinclair",
      'Dieci Assoc. South Section 4 Director Meursault',
      'Dieci Assoc. South Section 4 Hong Lu',
      'District 20 Yurodivy Hong Lu',
      'District 20 Yurodivy Ryōshū',
      'Drifting Blade of Hongyuan Ryōshū',
      'Edgar Family Chief Butler Ryōshū',
      'Edgar Family Heir Gregor',
      'Effloresced E.G.O::Spicebush Yi Sang',
      'Family Hierarch Candidate Ishmael',
      'Fanghunt Office Fixer Hong Lu',
      'Firefist Office Survivor Gregor',
      'Full-Stop Office Fixer Heathcliff',
      'Full-Stop Office Rep Hong Lu',
      'G Corp. Manager Corporal Gregor',
      'Haute Couture::Alteration Shop Rodion',
      'Haute Couture::Boutique du Rouge Ishmael',
      'Haute Couture::Le Noir 3F Public Address Room Hong Lu',
      'Haute Couture::Le Noir B3F Drying Room Yi Sang',
      'Haute Couture::Le Noir Brand Manager Don Quixote',
      'Haute Couture::Le Noir Footwear Hall Ryōshū',
      'Haute Couture::Le Rouge B2F Skein Nest Gregor',
      'Haute Couture::Le Rouge King of Needleworks Heathcliff',
      'Haute Couture::The Crimson God of Le Rouge Sinclair',
      'Heishou Pack - Mao Branch Adept Faust',
      'Heishou Pack - Mao Branch Outis',
      'Heishou Pack - Mao Branch Ryōshū',
      'Heishou Pack - Si Branch Adept Meursault',
      'Heishou Pack - Si Branch Gregor',
      'Heishou Pack - Si Branch Rodion',
      'Heishou Pack - Wei Branch Don Quixote',
      'Heishou Pack - Wu Branch Adept Yi Sang',
      'Heishou Pack - You Branch Adept Heathcliff',
      'Heishou Pack - You Branch Sinclair',
      'Hook Office Fixer Hong Lu',
      "Jeong's Office Rep Ishmael",
      'Kurokumo Clan Captain Ishmael',
      'Kurokumo Clan Wakashu Heathcliff',
      'Kurokumo Clan Wakashu Hong Lu',
      'Kurokumo Clan Wakashu Rodion',
      'Kurokumo Clan Wakashu Ryōshū',
      'LCB Sinner Don Quixote',
      'LCB Sinner Gregor',
      'LCB Sinner Heathcliff',
      'LCB Sinner Hong Lu',
      'LCB Sinner Ishmael',
      'LCB Sinner Outis',
      'LCB Sinner Rodion',
      'LCB Sinner Ryōshū',
      'LCB Sinner Sinclair',
      'LCCB Assistant Manager Ishmael',
      'LCCB Assistant Manager Ryōshū',
      'LCD OSIR Team Ishmael',
      'LCE E.G.O::AEDD Gregor',
      'LCE E.G.O::Ardor Blossom Star Faust',
      'LCE E.G.O::Dimension Shredder Yi Sang',
      'Liu Assoc. South Section 3 Yi Sang',
      'Liu Assoc. South Section 4 Director Rodion',
      'Liu Assoc. South Section 4 Ishmael',
      'Liu Assoc. South Section 4 Ryōshū',
      'Liu Assoc. South Section 5 Hong Lu',
      'Liu Assoc. South Section 6 Gregor',
      'Liu Assoc. South Section 6 Meursault',
      'Lobotomy Corp. Remnant Faust',
      'Lobotomy E.G.O::Faint Aroma & Solitude Ryōshū',
      'Lobotomy E.G.O::Hornet【Alteration】Meursault',
      'Lobotomy E.G.O::In the Name of Love and Hate Don Quixote',
      'Lobotomy E.G.O::Lamp Gregor',
      'Lobotomy E.G.O::Magic Bullet Outis',
      'Lobotomy E.G.O::Red Eyes & Penitence Ryōshū',
      'Lobotomy E.G.O::Red Sheet Sinclair',
      'Lobotomy E.G.O::Regret Faust',
      'Lobotomy E.G.O::Solemn Lament Yi Sang',
      'Lobotomy E.G.O::Sunshower Heathcliff',
      'Lobotomy E.G.O::The Sword Sharpened with Tears Rodion',
      'Los Mariachis Jefe Sinclair',
      'Molar Boatworks Fixer Ishmael',
      'Molar Boatworks Fixer Sinclair',
      'Molar Office Fixer Outis',
      'Molar Office Fixer Yi Sang',
      'MultiCrack Office Fixer Heathcliff',
      'MultiCrack Office Rep Faust',
      'N Corp. E.G.O::Contempt, Awe Ryōshū',
      'N Corp. E.G.O::Fell Bullet Yi Sang',
      'N Corp. Kleinhammer Heathcliff',
      'N Corp. Mittelhammer Don Quixote',
      'N Corp. Mittelhammer Rodion',
      'Night Awls Capitano Gregor',
      'Night Drifter of the Drunken Palm Sinclair',
      'R Corp. 4th Pack Rabbit Heathcliff',
      'R Corp. 4th Pack Reindeer Hong Lu',
      'R Corp. 4th Pack Reindeer Ishmael',
      'R Corp. 4th Pack Reindeer Rodion',
      'R Corp. 4th Pack Rhino Meursault',
      'R.B. Chef de Cuisine Ryōshū',
      'R.B. Sous-chef Gregor',
      'Rosespanner Workshop Fixer Gregor',
      'Rosespanner Workshop Fixer Meursault',
      'Rosespanner Workshop Rep Rodion',
      "S Corp. Ch'unokkun Hong Lu",
      'Seven Assoc. South Section 4 Faust',
      'Seven Assoc. South Section 4 Heathcliff',
      'Seven Assoc. South Section 6 Ryōshū',
      'Shi Assoc. East Section 3 Faust',
      'Shi Assoc. South Section 5 Director Don Quixote',
      'Shi Assoc. South Section 5 Heathcliff',
      'Shi Assoc. South Section 5 Ishmael',
      'T Corp. Class 2 Collection Staff Rodion',
      'T Corp. Class 3 VDCU Staff Outis',
      'The Barber of La Manchaland Outis',
      'The House of Spiders: The Index Nursefather Yi Sang',
      'The House of Spiders: The Middle Apprentice Ishmael',
      'The House of Spiders: The Middle Nursefather Outis',
      'The House of Spiders: The Pinky Apprentice Sinclair',
      'The House of Spiders: The Ring Apprentice Faust',
      'The House of Spiders: The Ring Nursefather Hong Lu',
      'The House of Spiders: The Thumb Apprentice Heathcliff',
      'The House of Spiders: The Thumb Nursefather Rodion',
      'The Index Proselyte:【Paper Slip】Faust',
      'The Index Proxy - Effloresced E.G.O::Procuration Don Quixote',
      'The Lord of Hongyuan Hong Lu',
      'The Manager of La Manchaland Don Quixote',
      'The Middle Big Brother Heathcliff',
      'The Middle Little Brother Sinclair',
      'The Middle Little Sister Don Quixote',
      'The One Who Shall Grip Sinclair',
      'The Pequod First Mate Yi Sang',
      'The Pequod Harpooneer Heathcliff',
      'The Priest of La Manchaland Gregor',
      'The Prince of La Manchaland Meursault',
      'The Princess of La Manchaland Rodion',
      'The Ring Fauvist Docent Rodion',
      'The Ring Fauvist Student Meursault',
      'The Ring Pointillist Student Outis',
      'The Ring Pointillist Student Yi Sang',
      'The Thumb East Capo IIII Meursault',
      'The Thumb East Soldato II Sinclair',
      'Tingtang Gang Gangleader Hong Lu',
      'Twinhook Pirates First Mate Gregor',
      'W Corp. L2 Cleanup Agent Meursault',
      'W Corp. L3 Cleanup Agent Don Quixote',
      'W Corp. L3 Cleanup Agent Ryōshū',
      'W Corp. L3 Cleanup Agent Yi Sang',
      'W Corp. L3 Cleanup Captain Outis',
      'W Corp. L4 Cleanup Agent - CCA Heathcliff',
      'Wedge Office Fixer Don Quixote',
      'Wedge Office Fixer Sinclair',
      'Wedge Office Rep Outis',
      'Wild Hunt Heathcliff',
      'Wuthering Heights Butler Faust',
      'Wuthering Heights Chief Butler Outis',
      'Öufi Assoc. South Section 3 Heathcliff'
    ],
    Tank: [
      'Cinq Assoc. South Section 4 Outis',
      'Dieci Assoc. South Section 4 Rodion',
      'Dieci Assoc. South Section 4 Yi Sang',
      'Drifting Blade of Hongyuan Ryōshū',
      'Haute Couture::Le Noir 3F Public Address Room Hong Lu',
      'K Corp. Class 3 Excision Staff Hong Lu',
      'Kurokumo Clan Wakashu Heathcliff',
      'LCA Udjat Vanguard Team 3 Leader Outis',
      'LCB Sinner Meursault',
      'LCE E.G.O::AEDD Gregor',
      'LCE E.G.O::Lantern Yi Sang',
      'Lobotomy E.G.O::Lantern Don Quixote',
      'Lobotomy E.G.O::Sloshing Ishmael',
      'N Corp. Großhammer Meursault',
      'T Corp. Class 3 Collection Staff Don Quixote',
      'The Middle Big Brother Heathcliff',
      'The Pequod Harpooneer Heathcliff',
      'The Priest of La Manchaland Gregor',
      'W Corp. L2 Cleanup Agent Meursault',
      'W Corp. L4 Cleanup Agent - CCA Heathcliff',
      'Zwei Assoc. South Section 4 Faust',
      'Zwei Assoc. South Section 4 Gregor',
      'Zwei Assoc. South Section 5 Rodion',
      'Zwei Assoc. South Section 6 Sinclair',
      'Zwei Assoc. West Section 3 Ishmael',
      'Zwei Assoc. West Section 3 Sinclair'
    ],
    Support: [
      'Blade Lineage Mentor Meursault',
      'Blade Lineage Salsu Don Quixote',
      'Dawn Office Rep Gregor',
      'Dieci Assoc. South Section 4 Director Meursault',
      'G Corp. Head Manager Outis',
      'Haute Couture::Alteration Shop Rodion',
      'Haute Couture::Le Noir Brand Manager Don Quixote',
      'Haute Couture::Le Rouge B2F Skein Nest Gregor',
      'Haute Couture::The Crimson God of Le Rouge Sinclair',
      'Kurokumo Clan Captain Ishmael',
      'LCB Sinner Yi Sang',
      'Liu Assoc. South Section 3 Yi Sang',
      'Liu Assoc. South Section 4 Director Rodion',
      'The Lord of Hongyuan Hong Lu',
      'The Middle Little Brother Meursault',
      'The One Who Grips Faust',
      'The Pequod Captain Ishmael',
      'The Prince of La Manchaland Meursault',
      'The Princess of La Manchaland Rodion',
      'The Thumb East Soldato II Sinclair',
      'W Corp. L2 Cleanup Agent Hong Lu',
      'W Corp. L3 Cleanup Captain Outis',
      'Zwei Assoc. South Section 4 Faust',
      'Zwei Assoc. South Section 4 Gregor',
      'Zwei Assoc. West Section 3 Sinclair'
    ],
    Healer: ['Haute Couture::The Crimson God of Le Rouge Sinclair', 'R.B. Chef de Cuisine Ryōshū'],
    Control: [
      'Dead Rabbits Boss Meursault',
      'Edgar Family Butler Ishmael',
      'Kurokumo Clan Captain Gregor',
      'LCB Sinner Faust',
      'LCCB Assistant Manager Rodion',
      'Lobotomy E.G.O::Regret Faust',
      'Molar Office Fixer Yi Sang',
      'N Corp. Mittelhammer Don Quixote',
      'R.B. Sous-chef Gregor',
      'Rosespanner Workshop Fixer Meursault',
      'Seven Assoc. South Section 6 Director Outis',
      'Seven Assoc. South Section 6 Ryōshū',
      'Seven Assoc. South Section 6 Yi Sang',
      'T Corp. Class 2 Collection Staff Rodion',
      'T Corp. Class 3 Collection Staff Don Quixote',
      'The Ring Fauvist Docent Rodion',
      'The Ring Pointillist Student Outis',
      'W Corp. L2 Cleanup Agent Faust'
    ]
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
const TIERS_FIRST: ReadonlySet<GameId> = new Set(['ef', 'ww'])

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

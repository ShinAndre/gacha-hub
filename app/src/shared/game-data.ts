import type { GameId } from './types'
import { HSR_ALIASES, normalizeName } from './names'

export interface GameInfo {
  /** normalised name as a source writes it -> normalised name of the character */
  aliases: Record<string, string>
  /** source -> tier -> level on the scale shared by the sources of the game; higher = better */
  scales: Record<string, Record<string, number>>
  /** a list of this game writes names one after the other without a separator ("Chongyue Utage") */
  joinedNames?: true
  /** an account can be linked */
  account: boolean
  /**
   * where a code is redeemed: the official page, the way to it for a game that only does it inside, or a page that
   * explains it
   */
  redeem: { url: (code: string) => string } | { inGame: string } | { howTo: string }
}

// Game8 and Pocket Tactics shorten some names or write them in full.
const ZZZ_ALIASES: Record<string, string> = {
  astra: 'astrayao',
  orphieandmagus: 'orphiemagus',
  soldier0: 'soldier0anby',
  janedoe: 'jane',
  komanomanato: 'manato',
  // full names on HoYoWiki that do not contain the short one
  nekomiyamana: 'nekomata',
  lucianademontefio: 'lucy',
  alexandrinasebastiane: 'rina',
  orphiemagnussonmagus: 'orphiemagus'
}

// Names typed by hand: alternate operators named in several ways, class forms of Amiya, misspellings.
const AK_ALIASES: Record<string, string> = {
  lapplandalt: 'lapplandthedecadenza',
  hoshigumaalt: 'hoshigumathebreacher',
  silverashalter: 'silverashthereignfrost',
  amiyacaster: 'amiya',
  amiyaguard: 'amiya',
  amiyamedic: 'amiya',
  togawasakiko: 'sakikotogawa',
  rathalossnoir: 'rathalossnoircorne',
  yulimited: 'yu',
  pocarosa: 'rosa',
  rosapoca: 'rosa',
  mattherhorn: 'matterhorn',
  thornsthelodesta: 'thornsthelodestar',
  greyythelightningbear: 'greyythelightningbearer',
  skadithecorruptingheeart: 'skadithecorruptingheart',
  sandreckone: 'sandreckoner',
  // PocketGamer has it among the Vanguards, like other operators of other classes. One letter off, while the next
  // closest name is five off; Lutonada is missing among its Defenders.
  lutomada: 'lutonada',
  fiametta: 'fiammetta',
  // GALLUS², in the address of its page
  gallus2: 'gallus'
}

// PocketGamer names the operators only in the file names of its pictures, some of them misspelled.
const EF_ALIASES: Record<string, string> = {
  flow: 'argentflow',
  zhuang: 'zhuangfangyi',
  pogra: 'pogranichnik',
  liinho: 'liino',
  camile: 'camille',
  etella: 'estella',
  purrche: 'purrchena',
  endmin: 'endministrator'
}

// PocketGamer shortens some names, misspells others, or gives them to another Sinner.
const LC_ALIASES = Object.fromEntries(
  Object.entries({
    'The Pinky Apprentice Sinclair': 'The House of Spiders: The Pinky Apprentice Sinclair',
    'The Middle Apprentice Ishmael': 'The House of Spiders: The Middle Apprentice Ishmael',
    'Drifting Blade Ryōshū': 'Drifting Blade of Hongyuan Ryōshū',
    'Haute Couture:: Le Noir 3F Public Adress Room Hong Lu':
      'Haute Couture::Le Noir 3F Public Address Room Hong Lu',
    'The Sword Sharpened with Tears Hong Lu':
      'Lobotomy E.G.O::The Sword Sharpened with Tears Rodion',
    'Blade Lineage Cutthroat Outis': 'Blade Lineage Salsu Outis'
  }).map((names) => names.map(normalizeName))
)

// Names typed by hand at PocketGamer, and that of the official site.
const WW_ALIASES: Record<string, string> = {
  susui: 'suisui',
  chise: 'chisa',
  theshorekeeper: 'shorekeeper'
}

// gacha.gg writes some names as the story does, or tells apart two Servants its own way.
const FGO_ALIASES = Object.fromEntries(
  Object.entries({
    'Demon King Nobunaga': 'Oda Nobunaga (Avenger)',
    'Kishinami Hakuno': 'Kishinami Hakuno (Female)',
    'Kotomine Kirei': 'Grigori Rasputin',
    'Baobhan Sith': 'Tam Lin Tristan',
    Barghest: 'Tam Lin Gawain',
    'Okita Souji (Assassin)': 'Okita J. Souji'
  }).map((names) => names.map(normalizeName))
)

/** What differs from game to game, apart from its sources (providers/registry.ts). */
export const GAME_DATA: Record<GameId, GameInfo> = {
  hsr: {
    aliases: HSR_ALIASES,
    // Game8 and Beebom share SS/S/A/B/C; Game8 adds S+, Beebom adds D.
    scales: {
      Game8: { SS: 6, 'S+': 5, S: 4, A: 3, B: 2, C: 1 },
      Beebom: { SS: 6, S: 4, A: 3, B: 2, C: 1, D: 0 }
    },
    account: true,
    redeem: { url: (code) => `https://hsr.hoyoverse.com/gift?code=${encodeURIComponent(code)}` }
  },
  zzz: {
    aliases: ZZZ_ALIASES,
    scales: {
      Game8: { T0: 5, 'T1+': 4, T1: 3, T2: 2, T3: 1, T4: 0 },
      'Pocket Tactics': { SS: 5, S: 4, A: 3, B: 2, C: 1 }
    },
    account: false,
    redeem: {
      url: (code) => `https://zenless.hoyoverse.com/redemption?code=${encodeURIComponent(code)}`
    }
  },
  ak: {
    aliases: AK_ALIASES,
    joinedNames: true,
    // Pocket Tactics grades more strictly: the same letter is worth one level more there.
    scales: {
      PocketGamer: { SS: 5, S: 4, A: 3, B: 2, C: 1 },
      'Pocket Tactics': { SS: 6, S: 5, A: 4, B: 3, C: 2, D: 1, F: 0 }
    },
    account: false,
    redeem: { url: () => 'https://arknights.global/gift' }
  },
  ef: {
    aliases: EF_ALIASES,
    // PocketGamer has no SS: its S stands for both S+ and S of Game8.
    scales: {
      Game8: { SS: 5, 'S+': 4, S: 3, A: 2, B: 1, C: 0 },
      PocketGamer: { 'S+': 5, S: 3.5, A: 2, B: 1, C: 0 }
    },
    account: false,
    redeem: { inGame: 'Settings, then Platform & Account, then Exchange Code' }
  },
  lc: {
    aliases: LC_ALIASES,
    // The D of gacha.gg is a tier more than PocketGamer has, whose S+ takes a fifth of the identities.
    scales: {
      'gacha.gg': { S: 5, A: 4, B: 3, C: 2, D: 1 },
      PocketGamer: { 'S+': 5, S: 4, A: 3, B: 2, C: 1 }
    },
    account: false,
    redeem: { inGame: 'Settings, then Input Coupon Code' }
  },
  sp: {
    aliases: {},
    scales: {
      Game8: { SS: 5, S: 4, A: 3, B: 2, C: 1 },
      PocketGamer: { 'S+': 5, S: 4, A: 3, B: 2, C: 1 }
    },
    account: false,
    redeem: { url: () => 'https://silverpalace.elementagames.com/special/gift/' }
  },
  czn: {
    aliases: { maribel: 'maribell' },
    // PocketGamer has four tiers for the six of Game8: its S stands for S+ and its A for S and A.
    scales: {
      Game8: { SS: 5, 'S+': 4, S: 3, A: 2, B: 1, C: 0 },
      PocketGamer: { S: 4, A: 2.5, B: 1, C: 0 }
    },
    account: false,
    redeem: { inGame: 'Settings, then Account Settings, then Register Coupon' }
  },
  ww: {
    aliases: WW_ALIASES,
    joinedNames: true,
    // PocketGamer has nothing above S: its S stands for the first two tiers of Game8.
    scales: {
      Game8: { SS: 5, 'S+': 4, S: 3, A: 2, B: 1, C: 0 },
      'gacha.gg': { S: 5, A: 4, B: 3, C: 2, D: 1 },
      PocketGamer: { S: 4.5, A: 3, B: 2, C: 1, D: 0 }
    },
    account: false,
    redeem: { inGame: 'Settings, then Other Settings, then Redemption Code' }
  },
  op: {
    aliases: {},
    // The E of Outerpedia is a tier more than gacha.gg has.
    scales: {
      Outerpedia: { S: 5, A: 4, B: 3, C: 2, D: 1, E: 0 },
      'gacha.gg': { S: 5, A: 4, B: 3, C: 2, D: 1 }
    },
    account: false,
    // on iOS the game has no such button
    redeem: { inGame: 'Menu, then Settings, then Coupon (on iOS, on the official website)' }
  },
  fgo: {
    aliases: FGO_ALIASES,
    // Each tier of gacha.gg stands for two or three of GamePress.
    scales: {
      GamePress: {
        ...{ EX: 10, 'EX-': 9, 'A+': 8, A: 7, 'B+': 6, B: 5 },
        ...{ 'C+': 4, C: 3, 'D+': 2, D: 1, E: 0 }
      },
      'gacha.gg': { S: 9.5, A: 7.5, B: 5.5, C: 3, D: 1 }
    },
    account: false,
    // the English version has no codes to type
    redeem: { howTo: 'https://www.gacha.gg/fate-grand-order/codes' }
  }
}

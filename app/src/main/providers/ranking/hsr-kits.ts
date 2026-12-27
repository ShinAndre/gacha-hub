import type { BenchKind, BenchStat } from '../../../shared/bench'

/**
 * Month of the game version that brought each character, from the day its picture was added to StarRailRes; those of
 * before the project began from the game's announcements. Who is not here is newer than the table.
 */
export const RELEASED: Record<string, string> = {
  '2023-04':
    '1001 1002 1003 1004 1008 1009 1013 1101 1102 1103 1104 1105 1106 1107 1108 1109 1201 1202 1204 1206 1209 1211 8001',
  '2023-05': '8003',
  '2023-06': '1006 1203 1207',
  '2023-07': '1111 1205',
  '2023-08': '1005 1110 1208 1213',
  '2023-10': '1112 1210 1212',
  '2023-11': '1215 1217 1302',
  '2023-12': '1214 1303 1305',
  '2024-02': '1306 1307 1312',
  '2024-03': '1301 1304 1308',
  '2024-05': '1309 1315 8005',
  '2024-06': '1310 1314',
  '2024-07': '1218 1221 1224',
  '2024-09': '1220 1222 1223',
  '2024-10': '1317',
  '2024-12': '1225 1313',
  '2025-01': '1401 1402 8007',
  '2025-02': '1403 1404',
  '2025-04': '1405 1407',
  '2025-05': '1406 1409',
  '2025-07': '1014 1015 1408',
  '2025-08': '1410 1412',
  '2025-09': '1413 1414',
  '2025-11': '1415',
  '2025-12': '1321',
  '2026-02': '1501 1502',
  '2026-03': '1504',
  '2026-04': '1505 1506 8009',
  '2026-06': '1507',
  '2026-07': '1508 1509 1510',
  '2026-08': '1512 1513',
  '2026-09': '1503',
  '2026-11': '1511'
}

/**
 * How a character is played over three turns, read from its kit in December 2026 with a team that suits it. Who is not
 * here uses its strongest move every turn and the Ultimate when the Energy is there.
 */
export interface Plan {
  /** uses of the moves; `<id>.dot` counts how many times the damage over time of a move is dealt */
  uses?: Record<string, number>
  /** bonuses that are there only for a part of the time: words of the sentence and that part */
  part?: [RegExp, number][]
  /** Super Break: Toughness reduced by each use of a move to the main enemy and to the others, and its multiplier */
  superBreak?: { move: string; main: number; others: number; by: number }
}

export const PLANS: Record<string, Plan> = {
  '1003': { uses: { '100302': 3, '100303': 0.83, '100304': 1.5 } },
  '1005': { uses: { '1100502': 3, '1100503': 0.85, '1100504': 4, '1100503.dot': 7 } },
  '1013': { uses: { '101302': 3, '101303': 0.9, '101304': 3 } },
  '1014': { uses: { '101402': 2.2, '101403': 1.4, '101408': 1.4 } },
  // two turns of three with five Skills, each stronger than the one before
  '1015': { uses: { '101502': 12, '101503': 0.5, '101504': 2 } },
  // half of the turns the enemy is low enough for one more Skill
  '1102': { uses: { '1110202': 4.5, '1110203': 0.83 } },
  '1103': { uses: { '110302': 3, '110303': 0.95, '110304': 3, '110302.dot': 2.6 } },
  '1107': {
    uses: { '110702': 3, '110704': 4 },
    part: [[/^When an ally is attacked, Svarog/, 0.43]]
  },
  // five stacks
  '1108': { uses: { '110802': 3, '110803': 0.95, '110804.dot': 13 } },
  '1109': {
    uses: { '110902': 1.5, '110909': 1.5, '110903': 0.83, '110904': 3, '110902.dot': 2.6 }
  },
  '1111': { uses: { '111102': 1.5, '111108': 1.5, '111103': 0.8 } },
  '1112': {
    uses: { '111202': 1.5, '111201': 1.5, '111204': 7 },
    part: [[/Windfall Bonanza/, 0.22]]
  },
  // Lightning-Lord deals about eight hits each time, and acts a little less often than he does
  '1204': { uses: { '120402': 3, '120403': 0.77, '120404': 6.7 } },
  // the Ultimate with the HP lost until then
  '1205': { uses: { '1120508': 3, '1120503': 1.7, '1120504': 1.6 } },
  '1206': { part: [[/from the extra chances/, 0.3]] },
  '1209': {
    uses: { '120902': 3, '120903': 0.71, '120904': 2.2 },
    part: [
      [/CRIT Rate by 60%|by an extra/, 0.4],
      [/CRIT Rate increases by .* and his CRIT DMG/, 0.7]
    ]
  },
  '1210': { uses: { '121002': 3, '121003': 0.9, '121002.dot': 3.4 } },
  '1212': { uses: { '1121202': 1, '1121209': 3, '1121203': 0.9 } },
  '1213': {
    uses: { '121312': 3, '121303': 0.8 },
    part: [
      [/Outroar/, 0.5],
      [/Righteous Heart/, 0.65]
    ]
  },
  '1214': { uses: { '121402': 3, '121403': 0.9, '121404': 2 } },
  '1218': { uses: { '121802': 3, '121803': 1, '121804.dot': 2.6 } },
  '1220': {
    uses: { '122002': 3, '122004': 6, '122003': 1.9, '122008': 11.4 }
  },
  '1221': { uses: { '122102': 3, '122103': 1.8, '122104': 3 } },
  '1223': { uses: { '122302': 1.5, '122303': 0.9, '122304': 3.5 } },
  // seven attacks of hers and of her Master for each Enhanced Basic ATK
  '1224': {
    uses: { '122401': 3, '122408': 1.2, '122403': 0.85 },
    part: [[/Hits Per Action/, 0.6]]
  },
  '1302': { uses: { '130202': 3, '130214': 0.9 } },
  '1305': { uses: { '130502': 3, '130503': 0.8, '130504': 4.4 } },
  // with about eight stacks of Arcana
  '1307': { uses: { '1130702': 3, '1130703': 0.9, '1130704.dot': 3 } },
  '1308': { uses: { '130802': 3, '130803': 2 } },
  '1309': { uses: { '130903': 10 } },
  '1310': {
    uses: { '1131009': 3.6 },
    superBreak: { move: '1131009', main: 45, others: 22.5, by: 1.5 }
  },
  '1314': {
    uses: { '131401': 3, '131402': 6, '131403': 0.8, '131404': 2.5 },
    part: [[/enhances her Talent's Follow-Up ATK/, 0.64]]
  },
  '1317': {
    uses: { '131718': 2.4, '131702': 0.6, '131704': 0.8 },
    superBreak: { move: '131718', main: 37.5, others: 22.5, by: 0.6 }
  },
  // with 42 stacks of Interpretation, that count twice in most of her teams
  '1401': {
    uses: { '140102': 2.5, '140109': 1.25, '140103': 1.8 },
    part: [
      [/primary target has "Interpretation/, 1.6],
      [/each "Answer" stack/, 0.7]
    ]
  },
  '1403': { uses: { '140301': 1, '140303': 0.9, '140304': 2.5 } },
  '1404': { uses: { '140409': 4.5, '140411': 1, '140403': 0.8 } },
  '1405': { uses: { '140502': 6, '140503': 0.8 } },
  '1406': { uses: { '140602': 3, '140603': 0.8, '140604': 3 } },
  '1407': { uses: { '140702': 2, '140709': 1, '1140702': 6.5, '1140706': 1 } },
  '1410': {
    uses: { '141002': 3, '141003': 0.9, '141003.dot': 16, '141004.dot': 10 }
  },
  // Aha moves about as often as who has 130 SPD: each Elation Skill comes a little less than once a turn
  '1501': { uses: { '150108': 3, '150103': 0.65, '150120': 2.7 } },
  '1502': { uses: { '150201': 3, '150204': 14, '150220': 3.3 } },
  '1503': { uses: { '150308': 2, '150303': 1, '150320': 2.7 } },
  // Energy and Certified Banger give each other: about 100 a turn
  '1505': { uses: { '150502': 3, '150503': 0.65, '150504': 1.3, '150520': 2.7 } },
  // three turns of four in "Godmode Player", which gives one more
  '1506': { uses: { '150608': 2.7, '150602': 0.7, '150603': 3, '150621': 2.2 } },
  '1511': { uses: { '151102': 3, '151103': 1.2, '151120': 2.7 } },
  '1513': { uses: { '151302': 3, '151303': 0.75, '151320': 2.4, '151321': 2.7 } },
  '8009': { uses: { '800902': 3, '800903': 0.65, '800920': 2.7 } },
  '1504': { uses: { '150402': 3, '150403': 0.7, '150404': 4.5 } },
  '1507': { uses: { '150702': 4.5, '150714': 1.2 } },
  '1508': { uses: { '150809': 3, '150803': 0.9, '150805': 1 } },
  '1509': { uses: { '150902': 3, '150903': 1, '150905': 0.6 } },
  '1510': { uses: { '151022': 5, '151003': 0.9, '151008': 5.4, '151009': 3.6 } }
}

/** What a character adds to the team, with the part of the time it is there already counted. */
export interface Help {
  /** what every hit of the team gains */
  team?: Partial<Record<BenchStat, number>>
  /** for some kinds of damage only */
  only?: { stat: BenchStat; value: number; kinds: BenchKind[] }[]
  /** turns given to the damage dealer, for each of its own */
  turns?: number
  /** Super Break the attacks of the team deal */
  superBreak?: number
  /** it is meant for the Path of Elation: measured on its damage dealers */
  elation?: true
  /** the Path of Elation ascends: each has what its own "Faces of Elation" gives */
  ascends?: true
}

export const HELPS: Record<string, Help> = {
  '1101': { team: { dmg: 0.76, atkP: 0.44, cd: 0.42 }, turns: 0.4 },
  '1306': { team: { atkP: 0.45, cd: 0.95, vuln: 0.3, pen: 0.1 }, turns: 0.25 },
  '1313': { team: { dmg: 0.3, cr: 0.2, cd: 0.75 }, turns: 0.5 },
  '1412': {
    team: { atk: 900, pen: 0.05, spd: 20 },
    only: [{ stat: 'cd', value: 0.72, kinds: ['skill'] }],
    turns: 0.3
  },
  '1403': { team: { pen: 0.24, vuln: 0.24 } },
  '1303': { team: { dmg: 0.68, pen: 0.2, spdP: 0.1, be: 0.2 } },
  '1309': { team: { dmg: 0.5, atk: 840, cd: 0.2 }, turns: 0.17 },
  '1207': { team: { atkP: 0.4, cr: 0.17, cd: 0.4 } },
  '1009': { team: { atkP: 0.6, spd: 30 } },
  // the Energy is worth a little more than one Ultimate of ten turns
  '1202': { team: { atkP: 0.5, dmg: 0.5 }, turns: 0.1 },
  '1215': { team: { atkP: 0.6, dmg: 0.3, spd: 30 } },
  '1512': { team: { shred: 0.2, vuln: 0.2, cd: 0.5 }, turns: 0.25 },
  '1415': { team: { dmg: 0.6, final: 0.24 } },
  '8005': { team: { be: 0.3 }, superBreak: 1.4 },
  '8007': { team: { cd: 0.5, final: 0.3 }, turns: 0.2 },
  '1004': { team: { shred: 0.4, dmg: 0.3 } },
  '1006': { team: { shred: 0.45, pen: 0.33 } },
  '1106': { team: { shred: 0.35 } },
  '1111': { team: { vuln: 0.16 } },
  '1210': { team: { vuln: 0.2 } },
  '1218': { team: { vuln: 0.35 }, only: [{ stat: 'vuln', value: 0.15, kinds: ['ult'] }] },
  '1225': { team: { be: 0.3, shred: 0.18 }, superBreak: 1 },
  '1307': { team: { shred: 0.2, vuln: 0.2, dmg: 0.72 } },
  '1321': { team: { be: 0.6, shred: 0.18 }, superBreak: 1.2 },
  '1406': { team: { vuln: 0.4, final: 0.18 } },
  '1410': { team: { vuln: 0.2, shred: 0.25 } },
  '1413': { team: { vuln: 0.24 } },
  '1501': { team: { cd: 0.7 }, elation: true },
  // her Ultimate gives Aha one more turn
  '1502': { team: { elation: 0.35, pen: 0.15, vuln: 0.15 }, turns: 0.1, elation: true },
  '1503': { team: { final: 0.12 }, turns: 0.1, elation: true },
  '1505': { team: { vuln: 0.1 }, elation: true },
  // and True DMG for a part of what the team deals in the Aha Instant
  '1511': {
    team: { elation: 0.2, cd: 0.4 },
    only: [{ stat: 'final', value: 0.2, kinds: ['elation'] }],
    elation: true,
    ascends: true
  },
  '1513': { team: { elation: 0.2, cd: 0.48 }, elation: true },
  '8009': { team: { cd: 0.5 }, turns: 0.15, elation: true },
  '1504': {
    team: { shred: 0.4, cd: 0.4 },
    only: [{ stat: 'cd', value: 0.8, kinds: ['follow'] }]
  },
  '1507': { team: { shred: 0.3, vuln: 0.5, dmg: 0.5 } },
  '1508': { team: { cd: 0.7, vuln: 0.2 } },
  '1509': { team: { atkP: 0.4, cd: 0.4 } },
  '1510': { team: { dmg: 0.2 } },
  '1401': { team: { cd: 0.4 } },
  '1405': { team: { dmg: 0.25 } },
  '1407': { team: { pen: 0.1 } },
  '1112': { only: [{ stat: 'vuln', value: 0.5, kinds: ['follow'] }] },
  '1208': { team: { cr: 0.12 } },
  '1217': { team: { atkP: 0.3 }, turns: 0.07 },
  '1222': { only: [{ stat: 'vuln', value: 0.2, kinds: ['break'] }] },
  '1304': { team: { cd: 0.15 } },
  '1301': { only: [{ stat: 'vuln', value: 0.12, kinds: ['break'] }] },
  '1409': { team: { hpP: 0.3 } },
  '1414': { team: { atkP: 0.15 }, turns: 0.05 }
}

/** Healing and shields over three turns: shares of a stat, what is added, and how many times somebody gets it. */
export const CARES: Record<
  string,
  { of: 'hp' | 'atk' | 'def'; gives: [share: number, plus: number, times: number][] }
> = {
  '1001': { of: 'def', gives: [[0.57, 760, 2.5]] },
  '1104': { of: 'def', gives: [[0.45, 600, 3.6]] },
  '1105': {
    of: 'hp',
    gives: [
      [0.105, 280, 2],
      [0.072, 192, 5],
      [0.138, 368, 4]
    ]
  },
  '1110': {
    of: 'hp',
    gives: [
      [0.12, 320, 2],
      [0.135, 360, 3.6],
      [0.036, 96, 10],
      [0.045, 120, 5]
    ]
  },
  '1203': {
    of: 'atk',
    gives: [
      [0.6, 800, 2],
      [0.18, 240, 9],
      [0.07, 93, 27]
    ]
  },
  '1211': {
    of: 'hp',
    gives: [
      [0.117, 312, 5],
      [0.135, 360, 3.6],
      [0.054, 144, 5]
    ]
  },
  '1217': {
    of: 'hp',
    gives: [
      [0.24, 640, 1.5],
      [0.192, 512, 3],
      [0.045, 120, 14]
    ]
  },
  '1222': {
    of: 'atk',
    gives: [
      [0.14, 420, 6],
      [0.12, 360, 18]
    ]
  },
  '1301': {
    of: 'atk',
    gives: [
      [0, 1600, 1.5],
      [0, 640, 12]
    ]
  },
  '1304': {
    of: 'def',
    gives: [
      [0.24, 320, 6],
      [0.072, 96, 12]
    ]
  },
  // Certified Banger takes 60% of the damage in place of the team, up to 200 for each point
  '1503': {
    of: 'def',
    gives: [
      [0.12, 240, 5],
      [0.08, 160, 10],
      [0, 19000, 1]
    ]
  },
  '1409': {
    of: 'hp',
    gives: [
      [0.08, 160, 8],
      [0.1, 200, 4],
      [0.028, 28, 30]
    ]
  },
  '1414': {
    of: 'atk',
    gives: [
      [0.2, 400, 11],
      [0.1, 200, 20],
      [0.05, 100, 5]
    ]
  },
  '8003': { of: 'def', gives: [[0.06, 80, 14]] }
}

/** Why the place of a character is less certain than that of the others. */
export const DOUBTS: Record<string, string> = {
  ...Object.fromEntries(
    ['1005', '1108', '1210', '1218', '1307', '1410'].map((id) => [
      id,
      'Damage over time: how often it is dealt depends on the team.'
    ])
  ),
  ...Object.fromEntries(
    ['1310', '1317', '1225', '1321', '8005'].map((id) => [
      id,
      'Super Break: the game files do not say how much Toughness each attack reduces.'
    ])
  ),
  ...Object.fromEntries(
    ['1501', '1502', '1503', '1505', '1506', '1511', '1513', '8009'].map((id) => [
      id,
      'Elation: the formula is known, but Punchline, Certified Banger and the turns of Aha depend on the team.'
    ])
  ),
  '1401': 'Its enhanced Skill is counted with a full stack of Interpretation.',
  '1015': 'It needs a team that gives many Skill Points.',
  '1406': 'The damage it stores comes from the rest of the team.',
  '1407': 'How often the dragon comes depends on the HP the team loses.',
  '1408': 'His teammates do not act while he is transformed, and that is not counted.',
  '1415': 'What she gives changes with each teammate.',
  '1512': 'What she gives grows during the fight.'
}

import type { BenchBonus, BenchStat } from '../../../shared/bench'

/** A bonus read by hand: like those of the reader, with one value for each level still to be put together. */
export interface Gift extends Pick<
  BenchBonus,
  'only' | 'moves' | 'hits' | 'crowd' | 'need' | 'per' | 'of' | 'max' | 'over'
> {
  stat: BenchStat
  value: number
  /** how many times it adds up, and how many it counts until told otherwise: all of them when missing */
  most?: number
  start?: number
}
export interface Said {
  /** the sentence it is for, as the game writes it with `«2»` for its second number: nothing is given if it changes */
  says: RegExp
  /** from the numbers of a level */
  gives: (p: number[]) => Gift[]
}

/** More to the multiplier of a move, all its hits together. */
const more = (value: number, moves: string[], rest: Partial<Gift> = {}): Gift => ({
  stat: 'multi',
  value,
  moves,
  ...rest
})
const ratio = (whole: number, part: number): number => Math.round(whole / part)

/**
 * Sentences the reader cannot put into numbers by itself, by the id of their skill or trace, or of their Eidolon after an `e`. What it would
 * read in them is not used.
 */
export const SAID: Record<string, Said[]> = {
  '100203': [{ says: /^If the attacked enemy is Slowed/, gives: (p) => [more(p[1], ['100203'])] }],
  '11006103': [
    {
      says: /^For every .* Effect Hit Rate/,
      gives: (p) => [
        {
          stat: 'atkP',
          value: p[1],
          most: ratio(p[2], p[1]),
          per: { stat: 'ehr', each: p[0], from: 0 }
        }
      ]
    }
  ],
  // eight points on every other Skill
  '101402': [
    {
      says: /^For every 1 point of "Core Resonance," increases the DMG multiplier/,
      gives: (p) => [more(p[3], ['101402'], { most: 45, start: 4 })]
    }
  ],
  e101402: [
    {
      says: /additionally increases the DMG multiplier for the current instance of Skill by 7%/,
      gives: () => [more(0.07, ['101402'], { most: 45, start: 4 })]
    }
  ],
  e100506: [
    {
      says: /DMG multiplier increase of 156%/,
      gives: () => [more(1.56, ['1100503'], { only: ['dot'] })]
    }
  ],
  '1101101': [
    {
      says: /CRIT Rate for Basic ATK increases to 100%/,
      gives: () => [{ stat: 'cr', value: 1, only: ['basic'] }]
    }
  ],
  '1104103': [
    {
      says: /ATK increases by .* of his current DEF/,
      gives: (p) => [{ stat: 'atk', value: p[0], of: 'def' }]
    }
  ],
  '110703': [
    {
      says: /^When an ally is attacked, Svarog immediately/,
      gives: (p) => [
        more(p[1], ['110704'], { hits: [0] }),
        // half of the whole Counter to those beside
        more(p[1], ['110704'], { hits: [1] })
      ]
    }
  ],
  e110806: [{ says: /multiplier increases by 15%/, gives: () => [more(0.15, ['110804'])] }],
  '1111103': [
    {
      says: /every hit of "Direct Punch" has a/,
      gives: (p) => [more(p[0] * 0.2 * 3, ['111108'], { hits: [0] })]
    }
  ],
  '111203': [
    {
      says: /Windfall Bonanza! state and its DMG multiplier/,
      gives: (p) => [
        more(p[0], ['111204']),
        { stat: 'cd', value: p[1], moves: ['111204'], only: ['follow'] }
      ]
    }
  ],
  '120603': [
    {
      says: /^"Sword Stance" triggered from the extra chances/,
      gives: (p) => [more(p[2] * 2, ['120602'], { hits: [1] })]
    }
  ],
  '1206102': [
    {
      says: /^For every Sword Stance triggered/,
      gives: (p) => [
        { stat: 'dmg', value: p[0], most: p[1], moves: ['120602'], hits: [1], only: ['extra'] }
      ]
    }
  ],
  e121002: [
    {
      says: /multiplier of the Burn status .* increases by 40%/,
      gives: () => [more(0.4, ['121002'], { only: ['dot'] })]
    }
  ],
  '121403': [
    {
      says: /the more Toughness is reduced, the higher the DMG/,
      gives: (p) => [{ stat: 'dmg', value: p[2], only: ['ult'] }]
    }
  ],
  '1218102': [
    {
      says: /^For every .* Effect Hit Rate that exceeds/,
      gives: (p) => [
        {
          stat: 'atkP',
          value: p[2],
          most: ratio(p[3], p[2]),
          per: { stat: 'ehr', each: p[1], from: p[0] }
        }
      ]
    }
  ],
  e121806: [
    {
      says: /^The maximum stack limit of Ashen Roast increases to 9/,
      gives: () => [
        { stat: 'pen', value: 0.03, most: 9 },
        { stat: 'vuln', value: 0.05, most: 4 }
      ]
    }
  ],
  // the one of the two that is stronger against the enemy in front
  '122008': [{ says: /^If the target is Weakness Broken/, gives: (p) => [more(p[1], ['122008'])] }],
  '122009': [
    { says: /^If the target is not Weakness Broken/, gives: (p) => [more(p[1], ['122009'])] }
  ],
  e122006: [{ says: /its DMG multiplier increases by 140%/, gives: () => [more(1.4, ['122004'])] }],
  '1222101': [
    {
      says: /^Increases this unit's ATK or Outgoing Healing by an amount equal/,
      gives: (p) => [
        { stat: 'atkP', value: p[0], of: 'be', max: p[2] },
        { stat: 'heal', value: p[1], of: 'be', max: p[3] }
      ]
    }
  ],
  e122306: [{ says: /Follow-Up ATK by 25%/, gives: () => [more(0.25, ['122304'])] }],
  // two hits more, and more often one after the last
  '122403': [
    {
      says: /^Increases the initial Hits Per Action/,
      gives: (p) => [{ stat: 'final', value: (p[1] + 0.776) / 4.176, moves: ['122408'] }]
    }
  ],
  '1303103': [
    {
      says: /Break Effect that exceeds/,
      gives: (p) => [
        {
          stat: 'dmg',
          value: p[2],
          most: ratio(p[3], p[2]),
          per: { stat: 'be', each: p[1], from: p[0] }
        }
      ]
    }
  ],
  e130306: [
    { says: /multiplier additionally increases by 200%/, gives: () => [more(2, ['130304'])] }
  ],
  e130406: [
    {
      says: /^For every teammate that holds a Shield/,
      gives: () => [{ stat: 'dmg', value: 0.5, most: 3 }]
    }
  ],
  '1130704': [
    {
      says: /^Each stack of "Arcana" increases this DMG multiplier/,
      gives: (p) => [more(p[2], ['1130704'], { hits: [0], most: 50, start: 8 })]
    }
  ],
  '11310103': [
    {
      says: /ATK that exceeds/,
      gives: (p) => [
        { stat: 'be', value: p[2], most: 1000, per: { stat: 'atk', each: p[1], from: p[0] } }
      ]
    }
  ],
  e131204: [
    {
      says: /each hit of the Ultimate by 6%/,
      gives: () => [more(0.06, ['131203'], { hits: [0] }), more(0.12, ['131203'], { hits: [1] })]
    }
  ],
  '131403': [
    {
      says: /enhances her Talent's Follow-Up ATK, increasing its DMG multiplier/,
      gives: (p) => [more(p[0], ['131404'])]
    }
  ],
  '131704': [
    {
      says: /^Each point of Charge increases the Break DMG multiplier/,
      gives: (p) => [more(p[4], ['131704'], { most: 10, start: 2 })]
    }
  ],
  '1317103': [
    {
      says: /^If Rappa's current ATK is higher than/,
      gives: (p) => [
        {
          stat: 'vuln',
          value: p[2],
          most: ratio(p[3], p[2]),
          only: ['break'],
          per: { stat: 'atk', each: 100, from: p[1] }
        }
      ]
    }
  ],
  // twice as much with another character of the Path of Erudition: 84 instead of 42
  '140104': [
    {
      says: /^When the Enhanced Skill's primary target has "Interpretation,"/,
      gives: (p) => [
        more(p[0], ['140109'], { hits: [0], most: 84, start: 42 }),
        more(p[1], ['140109'], { hits: [1], most: 84, start: 42 })
      ]
    }
  ],
  '1401103': [
    {
      says: /each "Answer" stack increases this instance/,
      gives: (p) => [more(p[0], ['140103'], { most: p[1] })]
    }
  ],
  e140106: [
    {
      says: /multiplier increases by 140%\/250%\/400%/,
      gives: () => [more(1, ['140103'], { crowd: [4, 2.5, 1.4] })]
    }
  ],
  e140401: [
    {
      says: /"Godslayer Be God" to the primary target by 30%/,
      gives: () => [more(0.3, ['140411'], { hits: [0] })]
    }
  ],
  '140502': [
    {
      says: /^When used, for each attackable enemy/,
      gives: (p) => [{ stat: 'dmg', value: p[2], only: ['skill'], crowd: [1, 2, 3, 4, 5] }]
    }
  ],
  '1405103': [
    {
      says: /^For every 1 different Weakness Type/,
      gives: (p) => [{ stat: 'shred', value: p[0], most: 7 }]
    }
  ],
  e140701: [
    {
      says: /is 120%\/140% of the original DMG/,
      gives: () => [
        {
          stat: 'final',
          value: 0.2,
          most: 2,
          start: 1,
          moves: ['140709', '1140701', '1140702', '1140706']
        }
      ]
    }
  ],
  // one from the start, and one more after each enemy acts
  '140809': [
    {
      says: /^Each "Soulscorch" stack increases the DMG multiplier/,
      gives: (p) => [{ stat: 'final', value: p[4], moves: ['140809'], crowd: [2, 3, 4, 5, 6] }]
    }
  ],
  '1409103': [
    {
      says: /^Then, for every .* excess SPD/,
      gives: (p) => [
        { stat: 'heal', value: p[3], most: p[4], per: { stat: 'spd', each: p[2], from: p[0] } }
      ]
    }
  ],
  e140904: [
    {
      says: /For every 1 excess SPD/,
      gives: () => [
        { stat: 'cd', value: 0.02, most: 200, per: { stat: 'spd', each: 1, from: 200 } }
      ]
    }
  ],
  e141006: [
    {
      says: /increases the multiplier of the DMG dealt by 20%/,
      gives: () => [more(0.2, ['141003'], { only: ['dot'] })]
    }
  ],
  e141204: [{ says: /Ultimate's DMG multiplier by 240%/, gives: () => [more(2.4, ['141203'])] }],
  '1415103': [
    {
      says: /^Then, for every 1 SPD that exceeds/,
      gives: (p) => [
        { stat: 'pen', value: p[1], most: p[2], per: { stat: 'spd', each: 1, from: p[0] } }
      ]
    }
  ],
  // two for each Follow-Up ATK, spent with the Ultimate
  '1504102': [
    {
      says: /^And for every .* stack\(s\) of "Gluttony"/,
      gives: (p) => [{ stat: 'dmg', value: p[2], most: 12, start: 6, only: ['follow'] }]
    }
  ],
  e150401: [
    {
      says: /^When an enemy target's current HP percentage is 50% or lower/,
      gives: () => [{ stat: 'vuln', value: 0.12, start: 0 }]
    }
  ],
  e150706: [
    {
      says: /"Tenax Per Ignem" increases to 150%/,
      gives: () => [{ stat: 'final', value: 0.5, moves: ['150714'] }]
    }
  ],
  '1509103': [
    {
      says: /^If the target's Max Energy exceeds/,
      gives: (p) =>
        (['atkP', 'cd'] as const).map((stat) => ({
          stat,
          value: p[3],
          most: ratio(p[4], p[3]),
          per: { stat: 'energy', each: 1, from: p[2] }
        }))
    }
  ],
  e150902: [
    {
      says: /"Gate of Babylon" against the primary target increases by 100%/,
      gives: () => [more(1, ['150902'], { hits: [0] }), more(0.5, ['150902'], { hits: [1] })]
    }
  ],
  e150906: [
    {
      says: /bounce DMG multiplier of the Ultimate/,
      gives: () => [more(0.8 * 10, ['150903'], { hits: [1] })]
    }
  ],
  '1510103': [
    {
      says: /against random single enemies increases by/,
      gives: (p) => [more(p[2], ['151009'], { hits: [1] })]
    }
  ],
  e151206: [
    {
      says: /Memosprite Skill's DMG multiplier by 100%/,
      gives: () => [{ stat: 'final', value: 1, only: ['memo'] }]
    }
  ],
  e800706: [
    {
      says: /^Ultimate's CRIT Rate is set at 100%/,
      gives: () => [{ stat: 'cr', value: 1, only: ['ult'] }]
    }
  ],

  // the Path of Elation
  e150106: [
    {
      says: /^For every 1 Punchline taken into account, the number of additional DMG instances/,
      gives: () => [
        { stat: 'final', value: 1 / 20, most: 40, start: 30, moves: ['150120'], hits: [1] }
      ]
    }
  ],
  e150201: [
    {
      says: /^When dealing Elation DMG, all ally targets ignore 20%/,
      gives: () => [{ stat: 'shred', value: 0.2, only: ['elation'] }]
    }
  ],
  e150204: [
    {
      says: /Elation Skill becomes 150% of the original DMG/,
      gives: () => [{ stat: 'final', value: 0.5, moves: ['150220'] }]
    }
  ],
  e150206: [
    {
      says: /^Increases the DMG multiplier of Yao Guang's Elation Skill by 100%/,
      gives: () => [{ stat: 'final', value: 1, moves: ['150220'] }]
    }
  ],
  e150304: [
    {
      says: /multiplier increased by 100% of its original multiplier/,
      gives: () => [{ stat: 'final', value: 1, moves: ['150320'] }]
    }
  ],
  e150501: [
    {
      says: /^After "Master Fox" uses an attack, additionally triggers 1 instance of Elation Skill/,
      gives: () => [{ stat: 'final', value: 1, moves: ['150520'] }]
    }
  ],
  e150506: [
    {
      says: /^For every 100 points of "Certified Banger" held/,
      gives: () => [{ stat: 'merry', value: 0.02, most: 10, start: 6 }]
    }
  ],
  e150604: [
    {
      says: /equal to the original amount multiplied by 5/,
      gives: () => [{ stat: 'points', value: 5, moves: ['150621'] }]
    }
  ],
  e150606: [
    {
      says: /^Elation DMG dealt during Enhanced Basic ATK merrymakes/,
      gives: () => [{ stat: 'merry', value: 0.5, moves: ['150608'] }]
    }
  ],
  '150608': [
    {
      says: /^For every .* points of "Hidden MMR" held/,
      gives: (p) => [{ stat: 'final', value: p[7], most: p[6], moves: ['150608'] }]
    }
  ],
  // what this Eidolon adds to "Faces of Elation"
  e151102: [
    {
      says: /^Enhances the "Elation" Path Ascension effects/,
      gives: () => [
        { stat: 'shred', value: 0.3 },
        { stat: 'cr', value: 0.08 }
      ]
    }
  ],
  e151104: [
    {
      says: /^The multiplier of the True DMG dealt by Elation Skill/,
      gives: () => [{ stat: 'final', value: 0.05, moves: ['151120'] }]
    },
    {
      says: /an additional 100% of the total "Certified Banger" held by teammates/,
      gives: () => [{ stat: 'points', value: 1, most: 3 }]
    }
  ],
  // with what it deals by itself in that Aha Instant
  '151120': [
    {
      says: /deals True DMG based on/,
      gives: (p) => [{ stat: 'final', value: p[1], moves: ['151120'] }]
    }
  ],
  '1511101': [
    {
      says: /^Skill's Follow-Up ATK additionally deals/,
      gives: (p) => [more(p[0], ['151102'])]
    }
  ]
}

import { describe, expect, it } from 'vitest'
import { rankCzn, readPerson, turnOf, worthOf } from '../../../src/main/providers/ranking/czn'
import { cznCalculation } from '../../../src/main/providers/ranking/calculations'

const page = (cards: string, name = 'Test', role = 'Striker'): string => `---
title: "${name}"
---
| Class | ${role} |
| Attack | 160 |
| Defense | 40 |
| Critical Chance | 3% |

${cards}
`
const card = (name: string, type: string, cost: number, ...lines: string[]): string =>
  `### ${name}\n\n${type} · Rare · Cost ${cost}\n\n${lines.map((l) => `> ${l}`).join('\n')}\n`
const person = (cards: string): ReturnType<typeof readPerson> => readPerson('test', page(cards))
const first = (cards: string): ReturnType<typeof worthOf> => {
  const p = person(cards)
  return worthOf(p, p.cards[0], p.cards[0].variants[0])
}

describe('the calculated tier list of Chaos Zero Nightmare', () => {
  it('reads cards with their tags, costs and Epiphanies', () => {
    const p = person(
      `## Signature Card\n\n${card('Slash', 'Attack', 1, '\\[Retain\\] \\[Haste\\]', '100% Damage')}\n**Epiphany 1** · Cost 2\n\n> 250% Damage\n`
    )
    expect(p).toMatchObject({ name: 'Test', class: 'Striker', attack: 160, defense: 40, crit: 3 })
    expect(p.cards[0].variants).toEqual([
      { cost: 1, tags: ['Retain', 'Haste'], lines: ['100% Damage'] },
      { cost: 2, tags: [], lines: ['250% Damage'] }
    ])
  })
  it('multiplies hits, and Damage Amount after them', () => {
    const w = first(
      `## Signature Card\n${card('A', 'Attack', 1, '60% Damage × 3', '+100% Damage Amount for each card in hand')}`
    )
    expect(w.damage).toBeCloseTo(180 * 4)
  })
  it('reads Defense-Based Damage from Defense', () => {
    const w = first(`## Signature Card\n${card('A', 'Attack', 1, '100% Defense-Based Damage')}`)
    expect(w.damage).toBeCloseTo((100 * (160 * 0.3 + 40 * 2.1)) / 160)
  })
  it('has a buff of the team apart from one of the own cards', () => {
    const team = first(
      `## Signature Card\n${card('A', 'Skill', 1, 'Increase Damage Amount of allies by 30%')}`
    )
    const own = first(
      `## Signature Card\n${card('A', 'Skill', 1, 'Increase Damage Amount of Attack Cards of this unit by 30%')}`
    )
    expect([team.team, team.own, own.team, own.own]).toEqual([30, 0, 0, 30])
  })
  it('asks the Action Points of a card that is made, and none when it hits on being discarded', () => {
    const made = (line: string): string =>
      `## Signature Card\n${card('A', 'Attack', 1, '100% Damage', 'Create 1 Blade')}\n## Cards it creates\n${card('Blade', 'Attack', 1, '80% Damage', line)}`
    expect(first(made('1 Mark'))).toMatchObject({ cost: 2, damage: 280 })
    expect(
      first(made('When this card is Discarded, 120% Extra Attack to a random enemy'))
    ).toMatchObject({
      cost: 1,
      damage: 220
    })
  })
  it('plays only what the Action Points pay for', () => {
    const p = person(
      `## Signature Card\n${card('A', 'Attack', 2, '300% Damage')}${card('B', 'Attack', 2, '250% Damage')}${card('C', 'Attack', 1, '100% Damage')}`
    )
    expect(turnOf(p, 'Damage').played).toEqual(['A 0', 'C 0'])
  })
  it('ranks a stronger combatant higher, and leaves out a page without cards', () => {
    const cards = (n: number): string =>
      '## Signature Card\n' +
      [1, 2, 3, 4, 5, 6].map((i) => card(`C${i}`, 'Attack', 1, `${n}% Damage`)).join('')
    const ranked = rankCzn([
      '',
      page(cards(100), 'Weak'),
      page(cards(200), 'Mei Lin'),
      page('', 'New')
    ])
    expect(ranked.map((x) => [x.id, x.mode])).toEqual([
      ['weak', 'Damage'],
      ['mei-lin', 'Damage']
    ])
    expect(ranked[1].score).toBeGreaterThan(ranked[0].score)
  })
  it('finds the pages in the index', () => {
    const urls = cznCalculation.more!(
      '| [Haru](/combatants/haru/) | [Nia](/combatants/nia/) | [Nia](/combatants/nia/)'
    )
    expect(urls.map((u) => u.split('/').pop())).toEqual(['haru.md', 'nia.md'])
  })
})

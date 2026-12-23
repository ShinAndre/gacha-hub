import { describe, expect, it } from 'vitest'
import { missingMembers, teamMembers } from '../../src/shared/builds'
import type { Character } from '../../src/shared/types'

const ch = (id: string, name: string): Character => ({
  id,
  game: 'hsr',
  name,
  rarity: 5,
  icon: '',
  art: ''
})
const chars = [ch('1005', 'Kafka'), ch('1307', 'Black Swan')]

describe('missingMembers', () => {
  it('lists unowned and unmatched names', () => {
    const members = teamMembers(['Kafka', 'black swan', 'Nobody Real'], chars, new Set(['1005']))
    expect(missingMembers(members)).toEqual(['Black Swan', 'Nobody Real'])
  })
  it('is empty when every member is owned', () => {
    expect(missingMembers(teamMembers(['Kafka'], chars, new Set(['1005'])))).toEqual([])
  })
})

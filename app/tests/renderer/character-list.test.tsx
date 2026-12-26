// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { CharacterList, type ListChoice } from '../../src/renderer/src/components/CharacterList'
import { CharacterGrid } from '../../src/renderer/src/themes/collezione/CharacterGrid'
import type { Category } from '../../src/shared/roles'
import type { Character } from '../../src/shared/types'

afterEach(cleanup)
const who = (name: string, rarity: number): Character => ({
  id: name,
  game: 'hsr',
  name,
  rarity,
  icon: '',
  art: ''
})
const all = [who('Zed', 4), who('Ann', 5), who('Mia', 5), who('Bob', 4)]
const roles = new Map<string, Category[]>([
  ['Zed', ['DPS']],
  ['Ann', ['Support', 'Healer']],
  ['Mia', ['DPS', 'Support']],
  ['Bob', []]
])
function List({
  categories = roles,
  found = all
}: {
  categories?: ReadonlyMap<string, Category[]>
  found?: Character[]
}): React.JSX.Element {
  const [choice, setChoice] = useState<ListChoice>({ categories: [], sort: 'source' })
  return (
    <main>
      <CharacterList
        characters={all}
        found={found}
        categories={categories}
        search=""
        onSearch={() => {}}
        choice={choice}
        onChoice={setChoice}
        onKeep={() => {}}
        Grid={CharacterGrid}
        owned={new Set()}
        onOpen={() => {}}
      />
    </main>
  )
}
const shown = (root: ParentNode = document): (string | undefined)[] =>
  [...root.querySelectorAll<HTMLElement>('[data-character]')].map((b) => b.dataset.character)
const filter = (name: RegExp): HTMLElement => screen.getByRole('button', { name })
const sortBy = (value: string): boolean =>
  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value } })

describe('the list of the characters', () => {
  it('has a button for each category there is, with how many they are', () => {
    render(<List />)
    const group = screen.getByRole('group', { name: 'Categories' })
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['DPS 2', 'Support 2', 'Healer 1', 'Not listed 1'])
    expect(shown()).toEqual(['Zed', 'Ann', 'Mia', 'Bob'])
  })
  it('shows who has any of the categories picked, and all of them again', () => {
    render(<List />)
    fireEvent.click(filter(/^DPS/))
    expect(shown()).toEqual(['Zed', 'Mia'])
    expect(filter(/^DPS/).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(filter(/^Healer/))
    expect(shown()).toEqual(['Zed', 'Ann', 'Mia'])
    fireEvent.click(filter(/^DPS/))
    expect(shown()).toEqual(['Ann'])
    fireEvent.click(filter(/^Show all/))
    expect(shown()).toHaveLength(4)
  })
  it('sorts by name both ways, and by rarity', () => {
    render(<List />)
    sortBy('name')
    expect(shown()).toEqual(['Ann', 'Bob', 'Mia', 'Zed'])
    sortBy('reverse')
    expect(shown()).toEqual(['Zed', 'Mia', 'Bob', 'Ann'])
    sortBy('rarity')
    expect(shown()).toEqual(['Ann', 'Mia', 'Bob', 'Zed'])
  })
  it('by category makes a part for each, everybody once', () => {
    render(<List />)
    sortBy('category')
    expect(shown(screen.getByRole('region', { name: 'DPS' }))).toEqual(['Zed', 'Mia'])
    expect(shown(screen.getByRole('region', { name: 'Support' }))).toEqual(['Ann'])
    expect(shown(screen.getByRole('region', { name: 'Not listed' }))).toEqual(['Bob'])
    // with a category picked they are under that one
    fireEvent.click(filter(/^Support/))
    expect(shown(screen.getByRole('region', { name: 'Support' }))).toEqual(['Ann', 'Mia'])
    expect(screen.queryByRole('region', { name: 'DPS' })).toBeNull()
  })
  it('says when the search and the categories leave nobody', () => {
    render(<List found={[all[0]]} />)
    fireEvent.click(filter(/^Healer/))
    expect(screen.getByText('No character of these categories matches.')).toBeTruthy()
  })
  it('without any category there is neither the filter nor that order', () => {
    render(<List categories={new Map()} />)
    expect(screen.queryByRole('group', { name: 'Categories' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'Category' })).toBeNull()
  })
})

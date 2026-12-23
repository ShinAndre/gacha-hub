import type { Build, BuildField } from '../../../shared/types'
import { loadPage } from '../load-page'
import { clean, fieldBuild, fieldVariant, NoBuildError } from './shared'

export const RHODES = 'Rhodes Field Guide'

/** Operator page of arknightsguide.com: which skill to train, how far, and what each module is for. */
export function parseRhodesBuild(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const text = (selector: string): string => clean($(selector).first().text())
  // operators without skills to train have no such section
  const training = $('[aria-labelledby="training-title"]')
  if (training.length === 0) {
    if ($('#modules-title').length === 0) throw new Error(`${RHODES}: unknown page layout`)
    throw new NoBuildError(RHODES)
  }
  const next = $('[aria-labelledby="training-path-title"]').find('summary > span').first()
  const skill = (s: string): string => clean(s).replace(' · ', ': ')
  const modules = $('[aria-labelledby="modules-title"] article')
    .toArray()
    .map((m) => {
      const name = clean($(m).find('header > span').first().text())
      const use = clean($(m).children('p').first().text())
      return use ? `${name}: ${use}` : name
    })
  const pairings = $('#pairings article strong')
    .toArray()
    .map((s) => clean($(s).text()).replace(/\s*↗$/, ''))
  const fields: BuildField[] = [
    { label: 'Train first', values: [skill(text('#training-title'))] },
    { label: 'How far', values: [clean(training.find('strong').first().text())] },
    { label: 'Train next', values: [skill(next.text())] },
    { label: 'Modules', values: modules },
    // single operators, not a team
    { label: 'Works well with', values: pairings }
  ]
  return fieldBuild({
    source: RHODES,
    characterId,
    url,
    html,
    variants: [
      fieldVariant(
        'Build',
        fields.map((f) => ({ ...f, values: f.values.filter(Boolean) }))
      )
    ],
    required: ['Train first', 'How far'],
    summary: clean($('#training-title').nextAll('p').first().text())
  })
}

/** Sitemap of the guide -> { slug: page }. The slug is the name of the operator: "jessica-the-liberated". */
export function parseRhodesIndex(xml: string): Record<string, string> {
  const pages = xml.matchAll(
    /<loc>\s*(https:\/\/arknightsguide\.com\/operators\/([^/<\s]+))\/?\s*</g
  )
  return Object.fromEntries([...pages].map(([, url, slug]) => [slug, url]))
}

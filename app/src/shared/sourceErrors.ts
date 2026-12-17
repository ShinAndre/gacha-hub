/** Short Italian message for a build source error; the raw text stays available as a tooltip. */
export function buildErrorMessage(error: string | undefined): string {
  const e = error ?? ''
  if (/HTTP 404|HTTP 410|non disponibile su Game8/i.test(e)) return 'Pagina non trovata su Game8'
  if (/layout|formato|schema|sezione build/i.test(e)) return 'Formato della pagina cambiato'
  if (/disattivata/i.test(e)) return 'Fonte disattivata nelle Impostazioni'
  return 'Fonte non raggiungibile'
}

// Plain text only. Return an editable draft, never fetch a pasted link.
const heading = /^(ingredients?(?:\s*\(\d+\))?|directions?|instructions?|method|steps?|preparation|how to make it)(?:\s*[:：]\s*(.*))?$/i
const bullet = /^(?:[-*+•‣◦▪●–—]\s*|[☐☑✓✔]\s*|\[[ x]\]\s*)/iu
const numbered = /^(?:step\s*\d+(?:\s*[:.)–-])?|\d+[.):])(?:\s+|$)/i
const quantity = /^(?:\d|\.\d|[¼½¾⅐-⅞])/
const duration = /^(?:(\d+)\s*(?:hours?|hrs?|h)\.?\s*)?(?:and\s+)?(?:(\d+)\s*(?:minutes?|mins?|m)\.?)?$/i

export function parseRecipe(text) {
  const draft = {title: '', ingredients: [], steps: [], minutes: null, servings: null, source: ''}
  const times = {}
  const lines = []
  let body = false
  for (let line of String(text ?? '').split(/\r\n?|\n|\u2028|\u2029/)) {
    line = line.replace(/\u00a0/g, ' ').trim().replace(/^#+\s*/, '').replace(/\*\*/g, '')
    const url = line.match(/^(?:(?:source|url|link|from)\s*:?\s*)?(https?:\/\/\S+)$/i)
    if (url && !draft.source) {
      try { new URL(url[1]); draft.source = url[1]; continue } catch { /* keep as text */ }
    }
    if (heading.test(line)) body = true
    if (body) {lines.push(line); continue}
    const serves = line.match(/^(?:serves|servings?|makes|yield)\s*:?\s*(\d+)\s*(?:people|servings?|portions?)?$/i)
    if (serves) { draft.servings = Number(serves[1]) || null; continue }
    const time = line.match(/^(total|prep(?:aration)?|cook(?:ing)?|ready in|time)(?:\s+time)?\s*:?\s*(.+)$/i)
    const parts = time?.[2].match(duration)
    if (parts && (parts[1] || parts[2])) {
      const key = /prep/i.test(time[1]) ? 'prep' : /cook/i.test(time[1]) ? 'cook' : 'total'
      times[key] = Number(parts[1] || 0) * 60 + Number(parts[2] || 0)
      continue
    }
    lines.push(line)
  }
  draft.minutes = times.total || ((times.prep || 0) + (times.cook || 0)) || null

  const headings = lines.map(line => line.match(heading))
  const hasIngredients = headings.some(h => h && /^ing/i.test(h[1]))
  const hasSteps = headings.some(h => h && !/^ing/i.test(h[1]))
  let section = '', gap = false
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (!line) { gap = true; continue }
    const h = headings[i]
    if (h) {
      section = /^ing/i.test(h[1]) ? 'ingredients' : 'steps'
      line = h[2] || ''
      gap = false
      if (!line) continue
    }
    const ordered = numbered.test(line)
    const item = bullet.test(line) || quantity.test(line)
    if (!section && !draft.title && !ordered && (!item || /^\d+[- ](?:minute|ingredient|pan|pot)\b/i.test(line))) {
      draft.title = line.replace(/^(?:recipe|title)\s*:\s*/i, '')
      continue
    }
    // Skip introductory copy before a named ingredient section.
    if (!section && hasIngredients && !h) continue
    if (!hasSteps && ((ordered && !hasIngredients) || (gap && !item && draft.ingredients.length))) section = 'steps'
    section ||= 'ingredients'
    line = line.replace(bullet, '').replace(numbered, '').trim()
    if (line) draft[section].push(line)
    gap = false
  }
  return draft
}

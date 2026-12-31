// Only the quantity at the start of a line changes. Descriptions, pack sizes
// following a count, and quantities embedded in prep notes stay intact.
const symbols = {
  "¼": 1 / 4, "½": 1 / 2, "¾": 3 / 4, "⅐": 1 / 7, "⅑": 1 / 9, "⅒": 1 / 10,
  "⅓": 1 / 3, "⅔": 2 / 3, "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5,
  "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
}
const glyph = `[${Object.keys(symbols).join("")}]`
const part = String.raw`\d+\s*[/⁄]\s*\d+`
const amount = String.raw`(?:\d+[ \t-]+${part}|\d*\s*${glyph}|${part}|\d*\.\d+|\d+)`
const leading = new RegExp(String.raw`^(\s*(?:[-*•]\s+)?)(${amount})(?:(\s*[–—-]\s*|\s+to\s+)(${amount}))?(.*)$`, "iu")
const packageSize = /^\s*[-‑]?\s*(?:fl\.?\s*)?(?:oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|lit(?:er|re)s?)\.?\s+(?:cans?|tins?|bags?|pack(?:et|age)?s?|boxes|box|jars?|bottles?|containers?|tubs?|cartons?)\b/i

function valueOf(raw) {
  const s = raw.trim()
  const fraction = symbols[s.slice(-1)]
  if (fraction) return Number(s.slice(0, -1)) + fraction
  const m = s.match(/^(?:(\d+)[ \t-]+)?(\d+)\s*[/⁄]\s*(\d+)$/)
  return m ? Number(m[1] || 0) + Number(m[2]) / Number(m[3]) : Number(s)
}

function formatAmount(n) {
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n))
  const whole = Math.floor(n)
  const rest = n - whole
  for (const [symbol, v] of Object.entries(symbols)) {
    if (Math.abs(rest - v) < 1e-9) return (whole || "") + symbol
  }
  for (let d = 2; d <= 32; d++) {
    const num = Math.round(rest * d)
    if (Math.abs(rest - num / d) < 1e-9) return `${whole ? whole + " " : ""}${num}/${d}`
  }
  return String(Number(n.toPrecision(5)))
}

export function scaleLine(text, factor) {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return text
  const match = leading.exec(text)
  if (!match) return text
  const [, prefix, first, separator, last, suffix] = match
  if (/^\s*(?:[%/⁄]|°|\.\d)/.test(suffix) || packageSize.test(suffix)) return text
  const low = valueOf(first) * factor
  const high = last ? valueOf(last) * factor : low
  if (!Number.isFinite(low) || !Number.isFinite(high)) return text
  const range = last ? (/to/i.test(separator) ? separator : "–") + formatAmount(high) : ""
  return prefix + formatAmount(low) + range + suffix
}

export function scaledIngredient(line, batch, id){
  if(id==="chicken-curry" && line==="5 cups water" && batch===0.5)return "2¾ cups water (half-box directions)"
  const text=scaleLine(line,batch)
  return text.replace(/^([0-9¼-¾⅐-⅞. /–-]+) ((?:(?:swai|garlic|medium|small|large|pasteurized|shiitake|white|chicken|boneless, skinless chicken|bone-in chicken|rolled ribeye cap|small red bell|medium white) )?)(cups?|heads?|breasts?|thighs?|steaks?|peppers?|mushrooms?|servings?|blocks?|packages?|packs?|boxes|box|fillets?|cloves?|cans?|eggs?|potatoes|potato|onions?|carrots?|racks?|stalks?)\b/i, (s,n,descriptor,unit)=>{
    if(batch===1)return s
    const singular=unit.replace(/s$/,'').replace('potatoe','potato').replace('boxe','box')
    const plural=singular==='box'?'boxes':singular==='potato'?'potatoes':singular+'s'
    const upper = n.split(/[–-]/).at(-1).trim()
    const amount = valueOf(upper)
    return n+' '+descriptor+(amount>0 && amount<=1 ? singular : plural)
  })
}

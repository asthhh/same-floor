/** Splits pasted text into cells: tabs from a spreadsheet, or a CSV file with commas or semicolons and quotes. */
export function toCells(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const head = src.slice(0, 4000)
  const count = (c: string) => head.split(c).length - 1
  const sep = count('\t') > 0 ? '\t' : count(';') > count(',') ? ';' : ','
  const rows: string[][] = [['']]
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    const row = rows[rows.length - 1]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') row[row.length - 1] += src[++i]
      else if (c === '"') quoted = false
      else row[row.length - 1] += c
    } else if (c === '"' && row[row.length - 1] === '') quoted = true
    else if (c === sep) row.push('')
    else if (c === '\n') rows.push([''])
    else row[row.length - 1] += c
  }
  const clean = rows.map(r => r.map(c => c.replace(/\u00a0/g, ' ').trim()))
  while (clean.length && clean[clean.length - 1].every(c => c === '')) clean.pop()
  return clean
}

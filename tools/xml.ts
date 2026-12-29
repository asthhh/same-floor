/** Just enough XML for timetable files: elements, attributes and text, no namespaces. */
export interface Node {
  tag: string
  at: Record<string, string>
  kids: Node[]
  text: string
}

const plain = (s: string) =>
  s.replace(/&(lt|gt|quot|apos|amp|#\d+);/g, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(+e.slice(1)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e]!,
  )

export function parseXml(src: string): Node {
  const top: Node = { tag: '', at: {}, kids: [], text: '' }
  const open = [top]
  const bit = /<!--[\s\S]*?-->|<[?!][^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g
  for (let m; (m = bit.exec(src)); ) {
    if (m[5] !== undefined) {
      const t = m[5].trim()
      if (t) open[open.length - 1].text += plain(t)
    } else if (m[2]) {
      if (m[1]) open.pop()
      else {
        const at: Record<string, string> = {}
        for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) at[a[1]] = plain(a[2] ?? a[3])
        const n: Node = { tag: m[2], at, kids: [], text: '' }
        open[open.length - 1].kids.push(n)
        if (!m[4]) open.push(n)
      }
    }
  }
  return top
}

export const all = (n: Node | undefined, path: string): Node[] =>
  path.split('/').reduce<Node[]>((ns, tag) => ns.flatMap(x => x.kids.filter(k => k.tag === tag)), n ? [n] : [])
export const one = (n: Node | undefined, path: string): Node | undefined => all(n, path)[0]
export const text = (n: Node | undefined, path: string): string => one(n, path)?.text ?? ''

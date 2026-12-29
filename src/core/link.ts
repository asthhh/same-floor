/**
 * A class gets its own changes as a link. Everything is inside the link itself, so nothing is stored anywhere,
 * and it never says for whom the rooms were changed.
 */
export interface Note {
  school: string
  /** The class or teacher the note is for. */
  who: string
  days: string[]
  rows: NoteRow[]
  /** The last day, as 2027-02-12. '' when it is for good. */
  until: string
}
export type NoteRow = [day: number, period: number, span: number, subject: string, part: string, from: string, to: string]

const squeeze = async (bytes: Uint8Array<ArrayBuffer>, how: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer())

export async function toLink(note: Note): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify([note.school, note.who, note.days, note.rows, note.until]))
  const small = await squeeze(raw, new CompressionStream('deflate-raw'))
  return btoa(String.fromCharCode(...small)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** null when the link is cut or was typed by hand. */
export async function fromLink(code: string): Promise<Note | null> {
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
    const [school, who, days, rows, until = ''] = JSON.parse(new TextDecoder().decode(await squeeze(bytes, new DecompressionStream('deflate-raw'))))
    const text = (x: unknown): x is string => typeof x === 'string'
    if (!text(school) || !text(who) || !Array.isArray(days) || !days.every(text) || !Array.isArray(rows)) return null
    const ok = rows.every(r => Array.isArray(r) && r.length === 7 && r.slice(0, 3).every(Number.isInteger) && r.slice(3).every(text))
    return ok && text(until) && /^(\d{4}-(0[1-9]|1[0-2])-\d\d)?$/.test(until) ? { school, who, days, rows: rows as NoteRow[], until } : null
  } catch {
    return null
  }
}

import type { Ask, Plan, School } from './types.ts'

/**
 * Goes through a finished plan without trusting the program that made it.
 * Returns what is wrong, in words; an empty list means the plan can be followed.
 */
export function check(school: School, ask: Ask, plan: Plan): string[] {
  const wrong: string[] = []
  const rooms = new Map(school.rooms.map(r => [r.id, r]))
  const lessons = new Map(school.lessons.map(l => [l.id, l]))
  const now = new Map(school.lessons.map(l => [l.id, l.room]))

  for (const m of plan.moves) {
    const l = lessons.get(m.lesson)
    if (!l) wrong.push(`unknown lesson ${m.lesson}`)
    else if (l.room !== m.from) wrong.push(`${m.lesson} was never in ${m.from}`)
    else if (now.get(m.lesson) !== m.from) wrong.push(`${m.lesson} moves twice`)
    else if (m.from === m.to) wrong.push(`${m.lesson} moves to where it is`)
    now.set(m.lesson, m.to)
  }

  const inRoom = new Map<string, string[]>()
  for (const l of school.lessons) {
    const id = now.get(l.id)
    if (id == null) continue
    const r = rooms.get(id)
    if (!r) {
      wrong.push(`${l.id} is in ${id}, which does not exist`)
      continue
    }
    for (let i = 0; i < l.span; i++) {
      const key = `${l.day} ${l.period + i} ${id}`
      for (const o of inRoom.get(key) ?? []) {
        if (now.get(l.id) !== l.room || now.get(o) !== lessons.get(o)!.room) wrong.push(`${o} and ${l.id} meet in ${id}`)
      }
      inRoom.set(key, [...(inRoom.get(key) ?? []), l.id])
    }
    if (id === l.room) continue
    if (l.onlyIn ? !l.onlyIn.includes(id) : l.needs ? r.kind !== l.needs : r.kind !== '' && !r.lend) wrong.push(`${l.id} can't be held in ${id}`)
    if (!l.onlyIn && l.size !== undefined && r.seats !== undefined && r.seats < l.size) wrong.push(`${l.id} does not fit into ${id}`)
    if (ask.pinned?.includes(l.id)) wrong.push(`${l.id} was pinned`)
    if (ask.closed?.includes(id)) wrong.push(`${id} is out of use`)
    const theirs = ask.people.some(p => p.lessons.includes(l.id))
    if (!theirs && l.classes.some(c => ask.spared?.includes(c))) wrong.push(`${l.id} should have been left alone`)
  }

  const stuck = new Set(plan.stuck.map(s => s.lesson))
  for (const p of ask.people) {
    for (const id of p.lessons) {
      const l = lessons.get(id)
      const r = l && now.get(id) != null ? rooms.get(now.get(id)!) : undefined
      if (!l || !r || stuck.has(id)) continue
      if (p.stairs === 'never' ? !r.stepFree : r.floor !== plan.floors[p.id][l.day]) wrong.push(`${id} is still up the stairs`)
    }
  }
  return wrong
}

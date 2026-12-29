// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { read } from '../src/read/index.ts'
import { toCsv } from '../src/read/write.ts'
import { floorByNumber, roomIn, weekday } from '../src/read/words.ts'
import type { School } from '../src/core/types.ts'
import sample from '../src/data/sample.json'

const lesson = (s: School, cls: string, day: number, period: number) => s.lessons.filter(l => l.classes.includes(cls) && l.day === day && l.period === period)

describe('a list with one lesson per line', () => {
  it('comes back as it was written', () => {
    const school = sample as School
    const got = read(toCsv(school))!
    expect(got.how).toBe('list')
    expect(got.school.lessons.length).toBe(school.lessons.length)
    for (const l of school.lessons) {
      const same = lesson(got.school, l.classes[0], l.day, l.period).find(x => x.part === l.part)!
      expect([same.room, same.subject, same.span, same.size, same.teachers]).toEqual([l.room, l.subject, l.span, l.size, l.teachers])
    }
    const floor = new Map(got.school.rooms.map(r => [r.id, r.floor]))
    for (const r of school.rooms) if (floor.has(r.id)) expect([r.id, floor.get(r.id)]).toEqual([r.id, r.floor])
  })

  it('understands Russian headings, semicolons and merged days', () => {
    const got = read('День;Урок;Класс;Предмет;Учитель;Кабинет\nПонедельник;1;9 «Б»;Алгебра;Ли О. В.;302\n;2;9 «Б»;Химия;Беков;106\nСреда;1;9 «Б»;Физкультура;;спортзал\n')!
    expect(got.school.days).toEqual(['Понедельник', 'Среда'])
    expect(got.school.lessons.map(l => [l.day, l.period, l.room])).toEqual([[0, 0, '302'], [0, 1, '106'], [1, 0, 'спортзал']])
    expect(got.school.rooms.find(r => r.id === 'спортзал')).toMatchObject({ kind: 'gym', floor: 0, lend: false })
    expect(got.school.rooms.find(r => r.id === '106')).toMatchObject({ kind: 'chemistry lab', floor: 0 })
  })

  it('reads the export of FET and joins the hours of one activity', () => {
    const got = read('"Activity Id","Day","Hour","Students Sets","Subject","Teachers","Activity Tags","Room","Comments"\n"1","Tuesday","3","9A+9B","PE","Smith","","Gym",""\n"2","Monday","1","9A","Art","Jones","","B12",""\n"2","Monday","2","9A","Art","Jones","","B12",""\n')!
    expect(got.school.days).toEqual(['Monday', 'Tuesday'])
    expect(got.school.lessons).toHaveLength(2)
    expect(got.school.lessons[0]).toMatchObject({ span: 2, room: 'B12', classes: ['9A'] })
    expect(got.school.lessons[1]).toMatchObject({ classes: ['9A', '9B'], room: 'Gym', needs: 'gym' })
  })
})

describe('the timetable from the wall', () => {
  it('reads classes across the top with the room in the cell', () => {
    const got = read('\t\t5А\t9Б\nПонедельник\t1\tМатематика 101\tАлгебра 302\n\t2\tАнгл. яз 201/207\tФизика каб. 301\nВторник\t1\t-\tИстория (304)\n')!
    expect(got.how).toBe('wall')
    expect(lesson(got.school, '5А', 0, 1).map(l => [l.subject, l.part, l.room])).toEqual([['Англ. яз', '1', '201'], ['Англ. яз', '2', '207']])
    expect(lesson(got.school, '9Б', 0, 1)[0]).toMatchObject({ subject: 'Физика', room: '301', needs: 'physics lab' })
    expect(lesson(got.school, '9Б', 1, 0)[0]).toMatchObject({ subject: 'История', room: '304' })
    expect(lesson(got.school, '5А', 1, 0)).toEqual([])
  })

  it('reads rooms from a narrow column of their own and days on lines of their own', () => {
    const got = read('№,7A,room,7B,room\nMonday,,,,\n1,Algebra,204,History,12\n2,Algebra,204,Chemistry,106\nTuesday,,,,\n1,PE,Gym,PE,Gym\n')!
    expect(got.school.days).toEqual(['Monday', 'Tuesday'])
    expect(lesson(got.school, '7A', 0, 0)[0]).toMatchObject({ span: 2, room: '204' })
    expect(lesson(got.school, '7B', 0, 0)[0]).toMatchObject({ room: '12' })
    expect(got.remarks.find(r => r.kind === 'unknown floors')).toMatchObject({ count: 1, example: '12' })
    expect(got.remarks.find(r => r.kind === 'together')).toBeUndefined()
  })
})

describe('aSc TimeTables', () => {
  it('puts lessons and cards together', () => {
    const got = read(`<?xml version="1.0"?><timetable ascttversion="2012.3.1">
      <daysdefs><daysdef id="a" name="Monday" days="10000"/><daysdef id="b" name="Tuesday" days="01000"/><daysdef id="z" name="Any" days="10000,01000"/></daysdefs>
      <classrooms><classroom id="R1" name="Room 204" short="204"/><classroom id="R2" name="Chemistry" short="106"/></classrooms>
      <classes><class id="C1" name="9B"/></classes><subjects><subject id="S1" name="Chemistry"/><subject id="S2" name="English"/></subjects>
      <teachers><teacher id="T1" name="Mr Bekov"/></teachers>
      <groups><group id="G0" name="Entire class" classid="C1" entireclass="1"/><group id="G1" name="Group 1" classid="C1" entireclass="0"/></groups>
      <lessons><lesson id="L1" classids="C1" subjectid="S1" teacherids="T1" groupids="G0" periodspercard="2"/><lesson id="L2" classids="C1" subjectid="S2" teacherids="T1" groupids="G1" periodspercard="1"/></lessons>
      <cards><card lessonid="L1" classroomids="R2" period="3" days="01000"/><card lessonid="L2" classroomids="R1" period="1" days="10000"/></cards></timetable>`)!
    expect(got.how).toBe('asc')
    expect(got.school.lessons).toEqual([
      expect.objectContaining({ day: 0, period: 0, subject: 'English', part: 'Group 1', room: '204' }),
      expect.objectContaining({ day: 1, period: 2, span: 2, subject: 'Chemistry', room: '106', needs: 'chemistry lab', teachers: ['Mr Bekov'] }),
    ])
  })
})

describe('small things', () => {
  it('knows a day, a floor and a room when it sees them', () => {
    expect(['Mon', 'вт.', 'СӘРСЕНБІ', 'Friday ', 'lunch'].map(weekday)).toEqual([0, 1, 2, 4, -1])
    expect(['101', '204A', 'B305', '12', '024'].map(floorByNumber)).toEqual([0, 1, 2, null, null])
    expect(roomIn('Русский язык каб. 12а')).toEqual({ room: '12а', rest: 'Русский язык' })
    expect(roomIn('Assembly')).toBeNull()
  })
  it('says no to something that is not a timetable', () => {
    expect(read('')).toBeNull()
    expect(read('Dear parents, tomorrow is a holiday.')).toBeNull()
    expect(read('<html><body>hi</body></html>')).toBeNull()
  })
})

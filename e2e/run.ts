/**
 * Goes through the built page the way a person would. Start `npm run preview` first, then `npm run e2e`.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, type Page } from 'playwright-core'

const URL = process.env.URL ?? 'http://localhost:4173/'
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
let failed = 0

async function test(name: string, run: (page: Page) => Promise<void>, { noisy = false, ...options }: Parameters<typeof browser.newContext>[0] & { noisy?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en', reducedMotion: 'reduce', bypassCSP: false, ...options })
  const page = await context.newPage()
  const trouble: string[] = []
  page.on('pageerror', e => trouble.push(e.message))
  page.on('console', m => m.type() === 'error' && trouble.push(m.text()))
  try {
    await run(page)
    if (!noisy) assert.deepEqual(trouble, [])
    console.log(`  ok    ${name}`)
  } catch (e) {
    failed++
    console.log(`  FAIL  ${name}\n${e instanceof Error ? e.stack : e}`)
  }
  await context.close()
}
const open = async (page: Page, at = '') => {
  await page.goto(URL + at)
  await page.waitForSelector('main h1')
}
/** Everything axe can find on its own, at the level most laws ask for. */
const access = async (page: Page, where: string) => {
  const found = await page.evaluate(async code => {
    // The policy of the page forbids foreign scripts, so the checker is run as a function of the test.
    new Function(code)()
    const r = await (window as unknown as { axe: { run: (o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
    return r.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
  }, axe)
  assert.deepEqual(found, [], where)
}

await test('brings 9B down and says why it can’t be fewer', async page => {
  await open(page)
  await page.getByText('One student stays at the stairs.').waitFor()
  const before = Number(await page.locator('.band-sum strong').textContent())
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('heading', { name: /9B comes down, all but 1 lesson/ }).waitFor()
  const after = Number(await page.locator('.band-sum strong').textContent())
  assert.ok(before >= 15 && after === 2, `${before} to ${after}`)
  await page.getByRole('button', { name: 'Hold it without the physics lab' }).click()
  await page.getByRole('heading', { name: '9B stays downstairs.' }).waitFor()
  assert.equal(await page.locator('.band-sum strong').textContent(), '0')
  await page.getByRole('link', { name: 'See the changes' }).click()
  await page.getByText('Why not fewer?').nth(3).click()
  await page.locator('.taken').first().waitFor()
})

await test('leaves a class alone when asked, and remembers it after a reload', async page => {
  await open(page)
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('link', { name: 'See the changes' }).click()
  await page.getByRole('button', { name: /^Don’t move/ }).first().click()
  const rule = page.locator('.rules li span').first()
  const who = (await rule.textContent())!.split(' ')[0]
  await page.waitForFunction(w => ![...document.querySelectorAll('.hour [data-tone=gave] b')].some(b => b.textContent === w), who)
  await page.reload()
  await page.locator('.hour').first().waitFor()
  assert.match((await rule.textContent())!, new RegExp(`^${who} `))
  await page.getByRole('button', { name: /^Undo/ }).click()
  await page.waitForFunction(() => document.querySelectorAll('.rules li').length === 0)
})

await test('reads a timetable from the wall and works with it', async page => {
  await open(page, '#/school')
  await page.getByRole('button', { name: 'the one on the wall' }).click()
  await page.getByRole('button', { name: 'Read it' }).click()
  await page.getByText(/lessons, 28 rooms, 19 classes/).waitFor()
  await page.getByLabel('Name of the school').fill('Mine')
  await page.getByRole('button', { name: 'Use this school' }).click()
  await page.getByText(/^Mine has 3 floors and no elevator/).waitFor()
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('link', { name: 'See the changes' }).waitFor()
})

await test('explains itself when the text is not a timetable', async page => {
  await open(page, '#/school')
  await page.getByLabel('Timetable').fill('Dear parents, tomorrow is a holiday.')
  await page.getByRole('button', { name: 'Read it' }).click()
  await page.getByRole('alert').getByText('There is no timetable in this text.').waitFor()
})

await test('asks for the floors when the room names don’t show them', async page => {
  await open(page, '#/school')
  await page.getByLabel('Timetable').fill('day,lesson,class,subject,room\nMon,1,5A,Maths,Red\nMon,1,5B,Maths,Blue\nMon,2,5A,Music,Blue\nMon,2,5B,Music,Red\nTue,1,5A,Maths,Bluebell')
  await page.getByRole('button', { name: 'Read it' }).click()
  await page.getByRole('button', { name: 'Use this school' }).click()
  await page.getByText(/is on floor 1 so far/).waitFor()
  await page.getByRole('link', { name: 'Set the floors' }).click()
  await page.getByLabel('Rooms that start with').fill('blue')
  await page.getByLabel('are on floor').selectOption({ label: '2' })
  await page.getByRole('button', { name: 'Set', exact: true }).click()
  await page.getByText('2 rooms set.').waitFor()
  await page.getByRole('button', { name: 'Use this school' }).click()
  await page.getByText(/has 2 floors and no elevator. 5A has 2 lessons a week upstairs/).waitFor()
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('heading', { name: '5A stays downstairs.' }).waitFor()
})

await test('works for a teacher too', async page => {
  await open(page)
  await page.getByLabel('Who can’t take the stairs?').selectOption({ label: 'Mr Abdrakhmanov' })
  await page.getByText(/Mr Abdrakhmanov teaches 12 lessons a week upstairs/).waitFor()
  await page.getByRole('button', { name: 'Bring the lessons down' }).click()
  await page.getByRole('heading', { name: 'Mr Abdrakhmanov stays downstairs.' }).waitFor()
})

await test('prints a sheet for every door behind which something is different', async page => {
  await page.addInitScript(() => (window.print = () => {}))
  await open(page)
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('link', { name: 'See the changes' }).click()
  await page.locator('.hour').first().waitFor()
  const doors = new Set(await page.locator('.hour .swap .plate > span[aria-hidden]').allTextContents())
  await page.getByRole('link', { name: 'Tell the classes' }).click()
  await page.getByLabel(/^Until/).fill('2099-02-12')
  await page.getByRole('button', { name: 'Print door signs' }).click()
  await page.locator('.sign').first().waitFor({ state: 'attached' })
  assert.equal(await page.locator('.sign').count(), doors.size)
  assert.match((await page.locator('.sign').first().textContent())!, /Until February 12, 2099/)
})

await test('gives a class its own link that works by itself', async page => {
  await open(page)
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('link', { name: 'See the changes' }).click()
  await page.getByRole('link', { name: 'Tell the classes' }).click()
  await page.getByRole('button', { name: 'Show code' }).first().click()
  const link = (await page.locator('a.qr').getAttribute('href'))!
  assert.ok(link.length < 1200, `${link.length} characters`)
  const other = await page.context().newPage()
  await other.goto(link)
  await other.getByRole('heading', { name: /^Room changes for 5A/ }).waitFor()
  assert.equal(await other.getByText('9B').count(), 0, 'the note must not say for whom')
  await other.goto(link.slice(0, -9))
  await other.reload()
  await other.getByText('This link is damaged').waitFor()
})

await test('asks the question for every class and finds what to fix first', async page => {
  await open(page, '#/any')
  await page.getByText('6 of 19 classes could have a week without stairs.').waitFor()
  await page.getByText('every class gets a week without stairs').first().waitFor({ timeout: 20_000 })
  assert.match((await page.locator('.fixes li').first().textContent())!, /physics lab \(301\) and room \d+ trade places/)
  await page.getByRole('button', { name: '10A' }).click()
  await page.getByRole('heading', { name: /^10A/ }).waitFor()
})

await test('can be used with the keyboard and without the picture', async page => {
  await open(page)
  await page.locator('.steps button[data-on]').focus()
  await page.keyboard.press('ArrowRight')
  await page.getByText('Monday, lesson 3', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Show as a table' }).click()
  assert.equal(await page.locator('.floors tbody tr').count(), 28)
})

await test('works without a network once it has been opened', async page => {
  await open(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(async () => (await caches.keys()).length > 0)
  await page.context().setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('heading', { name: /9B comes down/ }).waitFor()
}, { serviceWorkers: 'allow' })

await test('plans even where workers are switched off', async page => {
  await page.addInitScript(() => (window.Worker = class { constructor() { throw new Error('no workers here') } } as never))
  await open(page)
  await page.getByRole('button', { name: 'Bring the class down' }).click()
  await page.getByRole('heading', { name: /9B comes down/ }).waitFor()
})

await test('is not allowed to send anything anywhere', async page => {
  await open(page)
  const sent = await page.evaluate(() => fetch('https://example.com/').then(() => 'sent', () => 'refused'))
  assert.equal(sent, 'refused')
}, { noisy: true })

for (const [where, name] of [['', 'the building'], ['#/changes', 'the changes'], ['#/tell', 'telling'], ['#/any', 'any class'], ['#/school', 'your school'], ['#/how', 'how it works']]) {
  await test(`has no access problems axe can find: ${name}`, async page => {
    await open(page)
    await page.getByRole('button', { name: 'Bring the class down' }).click()
    await page.getByRole('link', { name: 'See the changes' }).waitFor()
    await page.goto(URL + where)
    await page.waitForTimeout(where === '#/any' ? 4000 : 700)
    await access(page, name)
  }, { bypassCSP: true })
}
await test('fits a phone', async page => {
  for (const at of ['', '#/any', '#/school', '#/how']) {
    await open(page, at)
    await page.waitForTimeout(600)
    const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    assert.ok(wide <= screen, `${at}: ${wide} on ${screen}`)
  }
}, { viewport: { width: 360, height: 740 } })

await browser.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)

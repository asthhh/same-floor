/** Draws the pictures for links from the page itself: npx tsx tools/cover.ts <folder>. Start `npm run preview` first. */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const out = process.argv[2] ?? 'public'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] })

/** Only what can be read at the size of a stamp: the name, the line, the building and the week. */
const poster = (h1: number, side: number) => `
  nav, .language, .start form, .start .small, .play, .band-sum .quiet, .band-now span, .spot[data-is='empty'] { display: none !important }
  .app[data-page='split'] { grid-template-columns: ${side}px minmax(0, 1fr) !important; min-height: 0 !important }
  header { padding: 26px 44px 0 !important }
  .brand { font-size: ${h1 * 0.44}px !important }
  .brand svg { width: ${h1 * 0.56}px; height: ${h1 * 0.56}px }
  [data-page='split'] main { padding: 18px 0 0 44px !important; overflow: visible !important }
  .start { max-width: none !important; gap: ${h1 * 0.3}px !important }
  .start h1 { font-size: ${h1}px !important; line-height: 1.04 !important; max-width: 7.4em }
  .start .lead { font-size: ${h1 * 0.29}px !important; line-height: 1.4 !important; max-width: 19em }
  .band { padding: 22px 44px 24px !important; grid-template-columns: ${side - 88}px minmax(0, 1fr) 150px !important }
  .band p b { font-size: 26px !important }
  .band em { font-size: 19px !important }
  .stage { margin: -46px 14px -10px -110px !important }
  .stage canvas, .spots { left: 60px !important; width: calc(100% - 60px) !important }
`
for (const [name, width, height, h1, side] of [['cover', 1200, 630, 66, 560], ['thumbnail', 1500, 1000, 100, 700]] as const) {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'en', reducedMotion: 'reduce' })
  await page.goto(process.env.URL ?? 'http://localhost:4173/')
  await page.waitForSelector('.stage[data-state=on]')
  await page.evaluate(css => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    document.adoptedStyleSheets.push(sheet)
  }, poster(h1, side))
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${out}/${name}.png` })
  await page.close()
}
await browser.close()

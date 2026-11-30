// Retakes the website's board pictures (site/img/*.webp) from `braid board --demo`, never a real board:
// the board at 390 px wide and 2x, one project, cropped to one card or view.
// Usage, from a built checkout (npm run build): node design/source/build/site-crops.mjs [out-dir]
// Default out-dir: site/img. Needs Chrome or Edge (see browser.mjs).
// The sample text is edited in the rendered page in three places, listed in design/site-mockups/README.md.
// If the page changes, check each picture and the width and height the page gives it (the script prints them).
import {mkdirSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {root, wait, withDemoBoard} from './demo-board.mjs'

const out = path.resolve(process.argv[2] ?? path.join(root, 'site', 'img'))
mkdirSync(out, {recursive: true})

await withDemoBoard(async ({base, openBoard, send, size, go, run, tap, rect, reword}) => {
  const shot = async (name, clip) => {
    const {data} = await send('Page.captureScreenshot', {format: 'webp', quality: 82, captureBeyondViewport: true, clip: {scale: 1, ...clip}})
    const file = Buffer.from(data, 'base64')
    writeFileSync(path.join(out, `${name}.webp`), file)
    console.log(`${name}.webp width="${Math.round(clip.width)}" height="${Math.round(clip.height)}" ${file.length} bytes`)
  }
  // The full width of the phone screen, from the top of `a` to the bottom of `b`.
  const band = (name, a, b, pad) => shot(name, {x: 0, y: Math.max(0, a.y - pad), width: 390, height: b.y + b.height - a.y + 2 * pad})

  const fresh = () => go(base)
  await size(390, 1400)
  await openBoard()

  // A programme: the goal and the plan.
  await go(`${base}#/programme/demo/working-product`)
  await run(`need(leaf(/^goal, in your words$/i), 'the goal').scrollIntoView({block: 'start'});`)
  await wait(500)
  await band('plan', await rect(`leaf(/^goal, in your words$/i)`), await rect(`leaf(/^P4 Packaging, after 0003 merges$/)`), 14)

  // The phone's lanes: Needs You open, the others as counts.
  await fresh()
  await tap('/^Board$/', 500)
  await tap('/Needs you$/i')
  await band('lanes', await rect(`button(/^\\d+Needs you$/i)?.parentElement`), await rect(`card('Sample search', 'Checks failed')`), 6)

  // A question: asked, opened, sent.
  await fresh()
  await tap('/^Requests/', 700)
  const closed = await rect(`card('q-d004', 'Answer')`)
  await band('question-1', closed, closed, 2)
  await run(`[...need(card('q-d004', 'Answer'), 'q-d004').querySelectorAll('button')].find((b) => b.textContent.includes('Answer')).click();`)
  await wait(900)
  // Edit 1: agents write "(recommended)" into an option; the demo's sample has none.
  await run(`need(leaf(/^Half-up, as the invoices do$/), 'option A').append(' (recommended)');`)
  const open = await rect(`card('q-d004', 'CONTEXT', 'Banker')`)
  await band('question-2', open, open, 3)
  await tap('/Half-up/', 1200)
  const sent = await rect(`card('q-d004', 'sent')`)
  await band('question-3', sent, sent, 3)

  // The phone's Requests view.
  await fresh()
  await tap('/^Requests/')
  await band('requests', await rect(`button(/^Board$/)?.parentElement`), await rect(`card('q-d006', 'Answer')`), 8)

  // A pull request waiting for you, with its Merge button.
  await fresh()
  await tap('/^Requests/')
  const merge = await rect(`card('Merge PR #12: Session storage', 'Dismiss')`)
  await band('review', merge, merge, 3)

  // A card paused for a usage limit.
  await fresh()
  await tap('/^Board$/', 500)
  await tap('/Working$/')
  // Edit 2: the demo's provider instance name is shortened.
  await reword('/Claude_Everix/g', 'Claude')
  const paused = await rect(`card('Sample uploads')`)
  await band('limit-card', paused, paused, 6)

  // What was decided, by whom and why.
  await fresh()
  await tap('/^Requests/')
  await tap('/Decided/i')
  const decided = [await rect(`card('Should totals include refunds?')`), await rect(`card('Which tax table should it load?')`)].sort((a, b) => a.y - b.y)
  await band('decided', decided[0], decided[1], 6)

  // A programme stalled after a nudge, cut above the unrelated question.
  await size(1600, 1300)
  await go(base, 2500)
  // Edit 3: the demo has no card after a nudge. The board's wording for it, and an age a real board can show:
  // it nudges after ten minutes and shows the stall ten minutes after that, so never under 20.
  await reword('/Stalled:/g', 'Stalled after a nudge:')
  await reword('/\\b14m\\b/', '24m')
  const programme = `[...document.querySelectorAll('div,li,article,section')].filter((e) => e.offsetParent && /rounded/.test(e.className) && e.innerText.includes('the PM stopped') && e.innerText.includes('inbox-sweep') && e.getBoundingClientRect().width < 360).sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0]`
  await run(`need(${programme}, 'the stalled programme').scrollIntoView({block: 'center'});`)
  await wait(600)
  const text = await run(`return need(${programme}, 'the stalled programme').innerText;`)
  if (!/Stalled after a nudge:/.test(text) || !/for 24m/.test(text)) throw new Error(`the stalled card reads otherwise:
${text}`)
  const box = await rect(programme)
  const stall = await rect(`[...(${programme}).querySelectorAll('div')].filter((e) => e.innerText.includes('the PM stopped') && e.innerText.includes('wake it')).sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0]`)
  await shot('stalled', {x: box.x - 3, y: box.y - 3, width: box.width + 6, height: stall.y + stall.height - box.y + 7})
})

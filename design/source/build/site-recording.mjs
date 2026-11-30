// Records the website's short loop (site/img/demo.mp4) and its still poster (site/img/demo-poster.webp) from
// `braid board --demo`, never a real board: a phone-sized screen going from what needs you, to a question
// answered with one tap, to a programme's plan.
// Usage, from a built checkout (npm run build): node design/source/build/site-recording.mjs [out-dir]
// Default out-dir: site/img. Needs Chrome or Edge (see browser.mjs) and ffmpeg with libx264 and libwebp on PATH.
// It is a recording of the running board: frames are taken while the script taps and scrolls. Three things are
// added in the rendered page, listed in design/site-mockups/README.md: a dot where each tap lands, the
// "(recommended)" an agent writes into an option, and a shorter provider name.
// If the board changes, watch the new file; if its size changes, change it in site/index.html too.
import {spawnSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {root, wait, withDemoBoard} from './demo-board.mjs'

const WIDTH = 390
const HEIGHT = 640
// The video's and the poster's width in pixels: 1.3 times the widest the page shows them (360 px), for the page's budget.
const PIXELS = 468

const out = path.resolve(process.argv[2] ?? path.join(root, 'site', 'img'))
mkdirSync(out, {recursive: true})
if (spawnSync('ffmpeg', ['-version']).status !== 0) throw new Error('ffmpeg is not on PATH')

// Runs in the board's page from the start, and again after each change the board makes to itself.
const edits = `
  const edit = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      if (/Claude_Everix/.test(node.nodeValue)) node.nodeValue = node.nodeValue.replace(/Claude_Everix/g, 'Claude')
    }
    for (const e of document.querySelectorAll('*')) {
      if (e.children.length === 0 && e.textContent === 'Half-up, as the invoices do') e.append(' (recommended)')
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    edit()
    new MutationObserver(edit).observe(document.body, {subtree: true, childList: true, characterData: true})
  })`

const frames = mkdtempSync(path.join(os.tmpdir(), 'braid-recording-'))
try {
  await withDemoBoard(async ({base, openBoard, send, size, go, run}) => {
    await send('Page.addScriptToEvaluateOnNewDocument', {source: edits})
    await size(WIDTH, HEIGHT)
    await openBoard()
    await go(base)

    // Brings an element to the top of the screen, smoothly or at once.
    const show = (expression, behavior = 'smooth') =>
      run(`need(${expression}, ${JSON.stringify(expression)}).scrollIntoView({block: 'start', behavior: '${behavior}'});`)
    // A dot where the tap lands, then the click.
    const touch = async (expression) => {
      await run(`const e = need(${expression}, ${JSON.stringify(expression)}); const r = e.getBoundingClientRect();
        const dot = document.createElement('div');
        dot.style.cssText = 'position:fixed;z-index:9999;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;pointer-events:none;background:rgba(120,53,239,.35);border:2px solid #7835ef';
        dot.style.left = (r.x + r.width / 2) + 'px'; dot.style.top = (r.y + r.height / 2) + 'px';
        document.body.append(dot); setTimeout(() => { dot.remove(); e.click() }, 450);`)
      await wait(650)
    }
    const tabs = `button(/^Board$/)?.parentElement`
    const lanes = async (behavior) => {
      await touch(`button(/^Board$/)`)
      await touch(`button(/Needs you$/i)`)
      await show(tabs, behavior)
    }

    // The first frame, which is also where the loop starts again: Needs You, from the Board | Requests switch.
    await lanes('instant')
    await wait(800)

    const taken = []
    let recording = true
    const capture = (async () => {
      while (recording) {
        const at = performance.now()
        const {data} = await send('Page.captureScreenshot', {format: 'png'})
        const file = path.join(frames, `${String(taken.length).padStart(5, '0')}.png`)
        writeFileSync(file, Buffer.from(data, 'base64'))
        taken.push({file, at})
        await wait(Math.max(0, 80 - (performance.now() - at)))
      }
    })()

    await wait(2200)
    await touch(`button(/^Requests/)`)
    await wait(1200)
    await show(`card('q-d004', 'Answer')`)
    await wait(900)
    await touch(`[...need(card('q-d004', 'Answer'), 'q-d004').querySelectorAll('button')].find((b) => b.textContent.includes('Answer'))`)
    await wait(400)
    await show(`card('q-d004', 'CONTEXT', 'Banker')`)
    await wait(800)
    // The poster is the frame with the question open.
    copyFileSync(taken.at(-1).file, path.join(frames, 'poster.png'))
    await wait(2200)
    await touch(`button(/Half-up/)`)
    await wait(2000)
    await go(`${base}#/programme/demo/working-product`, 250)
    await show(`leaf(/^goal, in your words$/i)`, 'instant')
    await wait(3200)
    recording = false
    await capture

    // Each frame lasts until the next one was taken. ffmpeg reads the names relative to the list.
    const list = taken.map((frame, i) => `file ${path.basename(frame.file)}\nduration ${(((taken[i + 1]?.at ?? frame.at + 100) - frame.at) / 1000).toFixed(3)}`)
    list.push(`file ${path.basename(taken.at(-1).file)}`)
    writeFileSync(path.join(frames, 'list.txt'), list.join('\n'))
    console.log(`${taken.length} frames, ${((taken.at(-1).at - taken[0].at) / 1000).toFixed(1)} s`)
  })

  const video = path.join(out, 'demo.mp4')
  const poster = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(frames, 'poster.png'),
    '-vf', `scale=${PIXELS}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '70', path.join(out, 'demo-poster.webp')], {stdio: 'inherit'})
  if (poster.status !== 0) throw new Error('ffmpeg failed on the poster')
  const encoded = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(frames, 'list.txt'),
    '-vf', `fps=10,scale=${PIXELS}:-2:flags=lanczos`, '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '32',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', video], {stdio: 'inherit'})
  if (encoded.status !== 0) throw new Error('ffmpeg failed')
  for (const name of ['demo.mp4', 'demo-poster.webp']) console.log(`${name} ${statSync(path.join(out, name)).size} bytes`)
} finally {
  rmSync(frames, {recursive: true, force: true, maxRetries: 10, retryDelay: 300})
}

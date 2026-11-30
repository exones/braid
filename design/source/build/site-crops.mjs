// Retakes the website's board pictures (site/img/*.webp) from `braid board --demo`, never a real board:
// the board at 390 px wide and 2x, one project, cropped to one card or view.
// Usage, from a built checkout (npm run build): node design/source/build/site-crops.mjs [out-dir]
// Default out-dir: site/img. Needs Chrome or Edge (see browser.mjs).
// The sample text is edited in the rendered page in three places, listed in design/site-mockups/README.md.
// If the page changes, check each picture and the width and height the page gives it (the script prints them).
import {spawn} from 'node:child_process'
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {findBrowser} from './browser.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const out = path.resolve(process.argv[2] ?? path.join(root, 'site', 'img'))
mkdirSync(out, {recursive: true})

// The demo board gets a temporary home and the browser a temporary profile, so neither touches the user's.
const home = mkdtempSync(path.join(os.tmpdir(), 'braid-crops-'))
const env = {...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
  XDG_CONFIG_HOME: home, XDG_STATE_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home}
const profile = mkdtempSync(path.join(os.tmpdir(), 'braid-crops-browser-'))
const executable = findBrowser()

const waitFor = (child, stream, pattern, what) => new Promise((resolve, reject) => {
  let seen = ''
  const timer = setTimeout(() => reject(new Error(`${what} did not start:\n${seen}`)), 30000)
  child[stream].on('data', (data) => {
    seen += data
    const found = pattern.exec(seen)
    if (found) {
      clearTimeout(timer)
      resolve(found)
    }
  })
  child.on('exit', (code) => reject(new Error(`${what} exited with ${code}:\n${seen}`)))
})

const children = []
try {
  const board = spawn(process.execPath, [path.join(root, 'dist', 'cli.js'), 'board', '--demo', '--no-open'], {env, cwd: home})
  children.push(board)
  const [url] = await waitFor(board, 'stdout', /http:\/\/127\.0\.0\.1:\d+\/\S*/, 'the demo board')

  const chrome = spawn(executable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--hide-scrollbars', '--no-first-run', '--lang=en-US', 'about:blank'])
  children.push(chrome)
  const [, port] = await waitFor(chrome, 'stderr', /ws:\/\/127\.0\.0\.1:(\d+)/, 'the browser')
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve) => socket.addEventListener('open', resolve, {once: true}))
  let id = 0
  const waiting = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })
  const send = async (method, params = {}) => {
    const reply = await new Promise((resolve) => {
      waiting.set(++id, resolve)
      socket.send(JSON.stringify({id, method, params}))
    })
    if (reply.error) throw new Error(`${method}: ${reply.error.message}`)
    return reply.result
  }
  await send('Page.enable')

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description)
    return reply.result.value
  }
  const size = async (width, height) => {
    await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'light'}]})
    await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 2, mobile: false})
  }
  const go = async (address, ms = 2200) => {
    await send('Page.navigate', {url: address})
    await wait(ms)
  }

  // Helpers in the board's page: the smallest card holding all the texts, a leaf element, a button.
  const helpers = `
    const card = (...texts) => [...document.querySelectorAll('div,li,article,section,button')]
      .filter((e) => e.offsetParent && /rounded/.test(e.className) && e.getBoundingClientRect().height > 50 && texts.every((t) => e.innerText.includes(t)))
      .sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width)[0];
    const leaf = (re) => [...document.querySelectorAll('*')].find((e) => e.offsetParent && e.children.length === 0 && re.test(e.textContent.trim()));
    const button = (re) => [...document.querySelectorAll('button,[role=tab],summary')].find((e) => e.offsetParent && re.test(e.textContent.trim()));
    const need = (e, what) => { if (!e) throw new Error('not on the demo board: ' + what); return e; };`
  const run = (body) => evaluate(`(() => {${helpers} ${body} })()`)
  const tap = async (re, ms = 900) => {
    await run(`need(button(${re}), ${JSON.stringify(String(re))}).click();`)
    await wait(ms)
  }
  const rect = (expression) => run(`const r = need(${expression}, ${JSON.stringify(expression)}).getBoundingClientRect(); return {x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height};`)
  // Replaces sample text in the rendered page, and fails when the board no longer says it.
  const reword = async (from, to) => {
    const count = await run(`const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let node, count = 0;
      while ((node = walker.nextNode())) if (${from}.test(node.nodeValue)) { node.nodeValue = node.nodeValue.replace(${from}, ${JSON.stringify(to)}); count++; }
      return count;`)
    if (count === 0) throw new Error(`the demo board no longer says ${from}`)
  }
  const shot = async (name, clip) => {
    const {data} = await send('Page.captureScreenshot', {format: 'webp', quality: 82, captureBeyondViewport: true, clip: {scale: 1, ...clip}})
    const file = Buffer.from(data, 'base64')
    writeFileSync(path.join(out, `${name}.webp`), file)
    console.log(`${name}.webp width="${Math.round(clip.width)}" height="${Math.round(clip.height)}" ${file.length} bytes`)
  }
  // The full width of the phone screen, from the top of `a` to the bottom of `b`.
  const band = (name, a, b, pad) => shot(name, {x: 0, y: Math.max(0, a.y - pad), width: 390, height: b.y + b.height - a.y + 2 * pad})

  const [address, token] = url.split('#')
  const base = `${address}?projects=demo`
  const fresh = () => go(base)
  await size(390, 1400)
  await go(token === undefined ? address : `${address}#${token}`)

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

  socket.close()
} finally {
  await Promise.all(children.map((child) => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve()
    child.once('exit', resolve)
    child.kill()
  })))
  for (const folder of [home, profile]) rmSync(folder, {recursive: true, force: true, maxRetries: 10, retryDelay: 300})
}

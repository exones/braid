// `braid board --demo` in a headless Chrome or Edge, for the scripts that take the website's pictures
// (site-crops.mjs) and its recording (site-recording.mjs). Never a real board: the demo gets a temporary
// home and the browser a temporary profile, so neither touches the user's.
import {spawn} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {findBrowser} from './browser.mjs'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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

// Helpers in the board's page: the smallest card holding all the texts, a leaf element, a button.
const helpers = `
  const card = (...texts) => [...document.querySelectorAll('div,li,article,section,button')]
    .filter((e) => e.offsetParent && /rounded/.test(e.className) && e.getBoundingClientRect().height > 50 && texts.every((t) => e.innerText.includes(t)))
    .sort((a, b) => a.getBoundingClientRect().height * a.getBoundingClientRect().width - b.getBoundingClientRect().height * b.getBoundingClientRect().width)[0];
  const leaf = (re) => [...document.querySelectorAll('*')].find((e) => e.offsetParent && e.children.length === 0 && re.test(e.textContent.trim()));
  const button = (re) => [...document.querySelectorAll('button,[role=tab],summary')].find((e) => e.offsetParent && re.test(e.textContent.trim()));
  const need = (e, what) => { if (!e) throw new Error('not on the demo board: ' + what); return e; };`

// Starts the demo board and the browser, runs `use` on the board's page, and always stops both and
// removes the temporary folders.
export const withDemoBoard = async (use) => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'braid-demo-'))
  const env = {...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home,
    XDG_CONFIG_HOME: home, XDG_STATE_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home}
  const profile = mkdtempSync(path.join(os.tmpdir(), 'braid-demo-browser-'))
  const executable = findBrowser()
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

    const evaluate = async (expression) => {
      const reply = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true})
      if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description)
      return reply.result.value
    }
    const size = async (width, height, scale = 2) => {
      await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'light'}]})
      await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: scale, mobile: false})
    }
    const go = async (address, ms = 2200) => {
      await send('Page.navigate', {url: address})
      await wait(ms)
    }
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

    // The first visit takes the token; later ones only need the address.
    const [address, token] = url.split('#')
    const base = `${address}?projects=demo`
    const openBoard = () => go(token === undefined ? address : `${address}#${token}`)

    await use({base, openBoard, send, evaluate, size, go, run, tap, rect, reword})
    socket.close()
  } finally {
    await Promise.all(children.map((child) => new Promise((resolve) => {
      if (child.exitCode !== null) return resolve()
      child.once('exit', resolve)
      child.kill()
    })))
    for (const folder of [home, profile]) rmSync(folder, {recursive: true, force: true, maxRetries: 10, retryDelay: 300})
  }
}

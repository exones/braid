// The installed Chrome or Edge, for the scripts here that render pages.
// Set BRAID_BROWSER to the browser executable to override the search.
import {existsSync} from 'node:fs'
import path from 'node:path'

const candidates = () => {
  const list = []
  if (process.platform === 'win32') {
    for (const base of [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
      if (!base) continue
      list.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      list.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    }
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium')
  } else {
    for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
      for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable']) {
        if (dir) list.push(path.join(dir, name))
      }
    }
  }
  return list
}

export const findBrowser = () => {
  const override = process.env.BRAID_BROWSER
  if (override) {
    if (!existsSync(override)) throw new Error(`BRAID_BROWSER is set to "${override}", which does not exist.`)
    return override
  }
  const list = candidates()
  const found = list.find((c) => existsSync(c))
  if (!found) {
    throw new Error(`No Chrome or Edge found. Install one, or set BRAID_BROWSER to its executable. Searched:\n  ${list.join('\n  ')}`)
  }
  return found
}

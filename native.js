const koffi = require('koffi')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const mac = process.platform === 'darwin'
const codes = {}
// KeyboardEvent.code describes physical positions. Use macOS key codes and Windows set 1 scan codes.
function keys(names, apple, windows) {
  names.split(' ').forEach((name, i) => (codes[name] = mac ? apple[i] : windows[i]))
}
const range = (n, start) => Array.from({ length: n }, (_, i) => start + i)
keys(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => 'Key' + l).join(' '),
  [0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13, 7, 16, 6],
  [30, 48, 46, 32, 18, 33, 34, 35, 23, 36, 37, 38, 50, 49, 24, 25, 16, 19, 31, 20, 22, 47, 17, 45, 21, 44],
)
keys(
  range(10, 0)
    .map((n) => 'Digit' + n)
    .join(' '),
  [29, 18, 19, 20, 21, 23, 22, 26, 28, 25],
  [11, ...range(9, 2)],
)
keys(
  range(12, 1)
    .map((n) => 'F' + n)
    .join(' '),
  [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111],
  [...range(10, 59), 87, 88],
)
keys(
  'Control Shift Alt Meta Space Enter Tab Backspace Escape ArrowLeft ArrowRight ArrowUp ArrowDown Home End PageUp PageDown Delete Minus Equal BracketLeft BracketRight Backslash Semicolon Quote Comma Period Slash Backquote',
  [
    59, 56, 58, 55, 49, 36, 48, 51, 53, 123, 124, 126, 125, 115, 119, 116, 121, 117, 27, 24, 33, 30, 42, 41,
    39, 43, 47, 44, 50,
  ],
  [
    29, 42, 56, 91, 57, 28, 15, 14, 1, 75, 77, 72, 80, 71, 79, 73, 81, 83, 12, 13, 26, 27, 43, 39, 40, 51, 52,
    53, 41,
  ],
)

keys(
  range(10, 0)
    .map((n) => 'Numpad' + n)
    .join(' '),
  [82, 83, 84, 85, 86, 87, 88, 89, 91, 92],
  [82, 79, 80, 81, 75, 76, 77, 71, 72, 73],
)
keys(
  'Insert NumpadAdd NumpadSubtract NumpadDecimal NumpadMultiply NumpadDivide NumpadEnter',
  [114, 69, 78, 65, 67, 75, 76],
  [82, 78, 74, 83, 55, 53, 28],
)
function apple() {
  const objc = koffi.load('/usr/lib/libobjc.A.dylib')
  koffi.load('/System/Library/Frameworks/AppKit.framework/AppKit')
  const cg = koffi.load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices')
  const cls = objc.func('void *objc_getClass(const char *)')
  const sel = objc.func('void *sel_registerName(const char *)')
  const msg = (type, ...args) => objc.func('objc_msgSend', type, ['void *', 'void *', ...args])
  const get = msg('void *'),
    number = msg('int'),
    at = msg('void *', 'unsigned long'),
    string = msg('str')
  const workspace = get(cls('NSWorkspace'), sel('sharedWorkspace'))
  const pid = (app) => number(app, sel('processIdentifier'))
  const create = cg.func('void *CGEventCreateKeyboardEvent(void *, uint16_t, bool)')
  const getFlags = cg.func('uint64_t CGEventGetFlags(void *)')
  const flags = cg.func('void CGEventSetFlags(void *, uint64_t)')
  const post = cg.func('void CGEventPostToPid(int, void *)')
  const release = cg.func('void CFRelease(void *)')
  const mods = { Shift: 2, Control: 4, Alt: 8, Meta: 16 }
  let mask = 0
  return {
    apps() {
      const list = get(workspace, sel('runningApplications')),
        apps = []
      for (let i = 0; i < number(list, sel('count')); i++) {
        const item = at(list, sel('objectAtIndex:'), i)
        if (number(item, sel('activationPolicy')) === 0)
          apps.push({ pid: pid(item), name: string(get(item, sel('localizedName')), sel('UTF8String')) })
      }
      return apps
    },
    foreground: () => pid(get(workspace, sel('frontmostApplication'))),
    send(target, key, down) {
      const event = create(null, codes[key], down)
      if (!event) throw Error('Cannot create keyboard event')
      const bit = mods[key] << 16
      mask = down ? mask | bit : mask & ~bit
      flags(event, (Number(getFlags(event)) & 0xa00000) | mask)
      post(target, event)
      release(event)
    },
  }
}
function windows() {
  const user = koffi.load('user32.dll')
  const active = user.func('void *GetForegroundWindow()')
  const processId = user.func('uint32_t GetWindowThreadProcessId(void *, uint32_t *)')
  const input = user.func('uint32_t SendInput(uint32_t, void *, int)')

  return {
    async apps() {
      const { stdout } = await promisify(execFile)(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Get-Process | Where-Object {$_.MainWindowHandle -ne 0} | Select-Object @{n="pid";e={$_.Id}},@{n="name";e={$_.ProcessName}} | ConvertTo-Json -Compress',
        ],
        { windowsHide: true },
      )
      return [JSON.parse(stdout || '[]')].flat()
    },
    foreground() {
      const id = new Uint32Array(1)
      processId(active(), id)
      return id[0]
    },
    send(target, key, down) {
      // 64-bit INPUT union starts at byte 8. Use hardware scan codes for games.
      const data = Buffer.alloc(40)
      data.writeUInt32LE(1)
      data.writeUInt16LE(codes[key], 10)
      const extended = /^(Arrow|Page|Home|End|Delete|Meta|Insert|NumpadDivide|NumpadEnter)/.test(key)
      data.writeUInt32LE(8 | (extended ? 1 : 0) | (down ? 0 : 2), 12)
      if (!input(1, data, 40)) throw Error('Windows blocked keyboard input')
    },
  }
}
module.exports = { codes, open: () => (mac ? apple() : windows()) }

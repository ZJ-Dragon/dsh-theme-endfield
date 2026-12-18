/**
 * preset-refresh-dialog.test.js — 「刷新预设」必须让用户显式选择要覆盖的预设，
 * 以及微调区按钮跟随圆角/直角切换。
 *
 * WHY. The old refresh action guessed its target from `presetPicked` (React state,
 * lost on reload) or `tuneActivePreset()` (empty after any manual tweak). When the
 * guess missed, the button was disabled or the write returned missing — the
 * "偶发刷新失效" report. The new action opens a dialog that asks
 * 「想要用当前方案覆盖哪个预设？」, lists the saved presets, and overwrites the one
 * the user picks (keeping its name). The picker reads the preset list fresh on
 * open and after a failed write.
 *
 * This test drives the real settings panel through a stateful React stub (the same
 * approach as settings-config-forms.test.js): it clicks 刷新预设, asserts the dialog
 * prompt and listed presets, selects one, confirms, and checks the stored preset
 * got the current archive while the other preset is untouched. It also checks the
 * tune buttons' inline borderRadius under both radius modes and that toggling the
 * radius switch flips them.
 *
 * Usage: node test/preset-refresh-dialog.test.js
 */
'use strict'
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { settingsScopeStub } = require(path.join(__dirname, 'fixtures', 'settings-scope.js'))

const ROOT = path.resolve(__dirname, '..')
const src = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')

let failures = 0
const fail = (m) => { console.error('FAIL  ' + m); failures++ }
const pass = (m) => console.log('ok    ' + m)

const textOf = (el) => {
  if (el === null || el === undefined || typeof el === 'boolean') return ''
  if (typeof el === 'string' || typeof el === 'number') return String(el)
  return (el.children || []).map(textOf).join('')
}
const walk = (el, out = []) => {
  if (el && typeof el === 'object' && el.type) {
    out.push(el)
    for (const c of el.children || []) walk(c, out)
  }
  return out
}
const findButton = (tree, re) => walk(tree).filter((n) => n.type === 'button' && re.test(textOf(n)))[0]
const findDialog = (tree) => walk(tree).find((n) => n.props && n.props.role === 'dialog' && /覆盖哪个预设|Which preset/.test(String(n.props['aria-label'] || '')))

/** Stateful React stand-in: setters update slots and re-render the panel. */
const makeReact = (rerender) => {
  const state = []
  let slot = 0
  let effects = []
  return {
    __reset() { slot = 0; effects = [] },
    useState(init) {
      const i = slot++
      if (state.length <= i) state[i] = typeof init === 'function' ? init() : init
      return [state[i], (next) => {
        const value = typeof next === 'function' ? next(state[i]) : next
        if (value === state[i]) return
        state[i] = value
        rerender()
      }]
    },
    useEffect(fn) { effects.push(fn) },
    __runEffects() {
      const pending = effects
      effects = []
      for (const fn of pending) fn()
    },
    createElement(type, props, ...children) {
      const kids = []
      for (const c of children) {
        if (Array.isArray(c)) kids.push(...c)
        else if (c !== null && c !== undefined && c !== false) kids.push(c)
      }
      return { type, props: props || {}, children: kids }
    },
  }
}

function bootPanel(initial) {
  const prefStore = settingsScopeStub(initial)
  const timers = []
  const setTimer = (fn) => { timers.push(fn); return timers.length }
  const clearTimer = () => {}
  const classList = { add() {}, remove() {}, contains: () => false }
  const noopEl = () => ({
    style: {}, setAttribute() {}, removeAttribute() {}, appendChild() {}, removeChild() {},
    querySelector: () => null, querySelectorAll: () => [], insertBefore() {},
    getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0 }),
    classList, className: '', parentNode: null, firstChild: null,
    hasAttribute: () => false, getAttribute: () => null, isConnected: true,
    getContext: () => null, appendData() {},
  })
  const document = {
    body: Object.assign(noopEl(), { classList }),
    head: noopEl(),
    createElement: () => noopEl(),
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
    addEventListener() {}, removeEventListener() {},
  }
  let rendered = null
  let lastTree = null
  const slots = { inject(_n, fn) { fn() }, register(_o, render) { rendered = render; return () => {} } }
  let ReactFake = null
  const rerender = () => {
    if (typeof rendered !== 'function') return
    ReactFake.__reset()
    lastTree = rendered()
  }
  ReactFake = makeReact(rerender)
  const sandbox = {
    window: {
      __ModuleLoader__: null, addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false }), innerWidth: 1440,
      setTimeout: setTimer, clearTimeout: clearTimer,
    },
    document,
    React: ReactFake,
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {} },
    ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {} },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    performance: { now: () => 0 },
    setInterval: () => 0, clearInterval() {}, setTimeout: setTimer, clearTimeout: clearTimer,
    console,
  }
  sandbox.globalThis = sandbox
  sandbox.window.document = document
  let loaded = null
  sandbox.window.__ModuleLoader__ = { load: (m) => { loaded = m } }
  vm.createContext(sandbox)
  new vm.Script(src, { filename: 'client.js' }).runInContext(sandbox)
  const mod = loaded.factory(() => null)
  const ctx = {
    get(n) {
      if (n === 'theme') return { overrideTokens: () => () => {} }
      if (n === 'slots') return slots
      if (n === 'settingsScope') return prefStore.binder
      return undefined
    },
    effect(fn) { fn(); return () => {} },
  }
  mod.apply(ctx)
  return {
    prefStore,
    tune: mod.__tune,
    render() {
      ReactFake.__reset()
      lastTree = rendered()
      ReactFake.__runEffects()
      return lastTree
    },
    current: () => lastTree,
    click(node) { node.props.onClick() },
  }
}

const presetRowOf = (tree) => walk(tree).find((n) => n.props && n.props.key === 'tune-preset')
const ghostRadius = (tree) => {
  const b = findButton(tree, /保存微调|Save tuning/)
  return b ? b.props.style.borderRadius : null
}
const presetCount = (p) => p.prefStore.get('tintPresets')

;(async () => {
  /* ============ 1. refresh dialog: pick & overwrite ============ */
  const c = bootPanel({ enabled: '1', loader: '0', radius: 'square', watermark: '0' })
  const tune = c.tune
  /* Seed two presets, then make the current archive custom (no active preset, no
     picked preset) — exactly the state where the old refresh used to fail. */
  tune.tuneWrite('accent', 'hex', '#c05a2b')
  tune.tuneSavePreset('暖夜')
  tune.tuneWrite('accent', 'hex', '#00ff00')
  tune.tuneSavePreset('Warm')
  tune.tuneWrite('accent', 'hex', '#00ff00') // current == '暖夜'? reset below to custom
  tune.tuneWrite('accent', 'bright', 111)
  const beforeWarm = JSON.stringify(JSON.parse(presetCount(c)).find((p) => p.name === 'Warm'))

  let tree = c.render()
  if (tune.tuneActivePreset() === '') pass('fixture setup: current archive is custom (no active preset)')
  else fail('fixture setup failed: archive still equals a preset')

  const refresh = findButton(presetRowOf(tree), /刷新预设|Refresh preset/)
  if (refresh && refresh.props.disabled !== true) pass('刷新预设 is clickable even with no picked/active preset (old failure mode gone)')
  else fail('刷新预设 is missing or still disabled: ' + JSON.stringify(refresh && refresh.props.disabled))

  c.click(refresh)
  tree = c.current()
  let dialog = findDialog(tree)
  if (dialog) pass('clicking 刷新预设 opens the target-picker dialog')
  else { fail('no refresh dialog after click'); process.exit(1) }
  const prompt = textOf(dialog)
  if (prompt.includes('想要用当前方案覆盖哪个预设？')) pass('dialog asks 「想要用当前方案覆盖哪个预设？」')
  else fail('dialog prompt missing: ' + prompt.slice(0, 120))
  const listed = ['暖夜', 'Warm'].every((name) => prompt.includes(name))
  if (listed) pass('dialog lists the existing presets (暖夜 / Warm)')
  else fail('dialog preset list incomplete: ' + prompt.slice(0, 200))
  const emptyConfirm = findButton(dialog, /覆盖预设|Overwrite preset/)
  if (emptyConfirm && emptyConfirm.props.disabled === true) pass('覆盖预设 is disabled until a preset is chosen')
  else fail('confirm should be disabled before selection')

  const pickWarmNight = walk(dialog).find((n) => n.type === 'button' && n.props.role === 'radio' && n.props['aria-label'] === '暖夜')
  if (pickWarmNight) pass('each listed preset is a selectable radio button')
  else { fail('no selectable radio button for 暖夜'); process.exit(1) }
  c.click(pickWarmNight)
  tree = c.current()
  dialog = findDialog(tree)
  const confirm = findButton(dialog, /覆盖预设|Overwrite preset/)
  if (confirm && confirm.props.disabled !== true) pass('choosing a preset enables 覆盖预设')
  else fail('confirm still disabled after choosing a preset')
  c.click(confirm)
  tree = c.current()
  const stored = JSON.parse(presetCount(c))
  const refreshed = stored.find((p) => p.name === '暖夜')
  const warmNow = JSON.stringify(stored.find((p) => p.name === 'Warm'))
  if (!findDialog(tree)) pass('confirm closes the dialog')
  else fail('dialog still open after confirm')
  if (refreshed && refreshed.profiles.light.accent.hex === '#00ff00' && refreshed.profiles.light.accent.bright === 111) {
    pass('selected preset 暖夜 was overwritten with the current archive (accent #00ff00, bright 111)')
  } else fail('preset overwrite wrong: ' + JSON.stringify(refreshed && refreshed.profiles.light.accent))
  if (warmNow === beforeWarm) pass('other preset (Warm) untouched')
  else fail('refresh touched Warm')
  if (textOf(tree).includes('已刷新预设') && textOf(tree).includes('暖夜')) pass('panel reports 「已刷新预设 · 暖夜」')
  else fail('missing refreshed note')

  /* Cancel must not write anything. */
  const countBefore = presetCount(c)
  const refresh2 = findButton(presetRowOf(tree), /刷新预设|Refresh preset/)
  c.click(refresh2)
  dialog = findDialog(c.current())
  const cancel = findButton(dialog, /取消|Cancel/)
  c.click(cancel)
  if (!findDialog(c.current()) && presetCount(c) === countBefore) pass('cancel closes the dialog without touching presets')
  else fail('cancel leaked a write or kept the dialog open')

  /* ============ 2. radius adaptation on tune buttons ============ */
  tree = c.current()
  if (ghostRadius(tree) === '0') pass('square mode: tune ghost buttons (保存微调 etc.) have borderRadius 0')
  else fail('square mode tune button radius should be 0, got ' + ghostRadius(tree))
  const squareDialogRefresh = findButton(presetRowOf(tree), /刷新预设|Refresh preset/)
  c.click(squareDialogRefresh)
  dialog = findDialog(c.current())
  const optSquare = walk(dialog).find((n) => n.type === 'button' && n.props.role === 'radio')
  const squareConfirm = findButton(dialog, /覆盖预设|Overwrite preset/)
  if (optSquare && optSquare.props.style.borderRadius === '0' && squareConfirm && squareConfirm.props.style.borderRadius === '0') {
    pass('square mode: preset-pick rows + confirm button are square too')
  } else fail('square dialog button radius wrong: ' + JSON.stringify({ pick: optSquare && optSquare.props.style.borderRadius, confirm: squareConfirm && squareConfirm.props.style.borderRadius }))
  c.click(findButton(dialog, /取消|Cancel/))

  /* Toggle the radius switch: ghost + dialog buttons must become pills. */
  tree = c.current()
  const radiusToggle = findButton(tree, /切换圆角|Use rounded/)
  if (!radiusToggle) { fail('radius toggle button not found'); process.exit(1) }
  c.click(radiusToggle)
  tree = c.current()
  if (ghostRadius(tree) === '999px') pass('圆角模式: tune ghost buttons switch to pill (999px)')
  else fail('round mode tune button radius should be 999px, got ' + ghostRadius(tree))
  c.click(findButton(presetRowOf(tree), /刷新预设|Refresh preset/))
  dialog = findDialog(c.current())
  const optRound = walk(dialog).find((n) => n.type === 'button' && n.props.role === 'radio')
  const roundConfirm = findButton(dialog, /覆盖预设|Overwrite preset/)
  const roundCancel = findButton(dialog, /取消|Cancel/)
  if (optRound && optRound.props.style.borderRadius === '999px'
      && roundConfirm && roundConfirm.props.style.borderRadius === '999px'
      && roundCancel && roundCancel.props.style.borderRadius === '999px') {
    pass('圆角模式: preset-pick rows, confirm and cancel all become pills')
  } else fail('round dialog button radius wrong: ' + JSON.stringify({
    pick: optRound && optRound.props.style.borderRadius,
    confirm: roundConfirm && roundConfirm.props.style.borderRadius,
    cancel: roundCancel && roundCancel.props.style.borderRadius,
  }))

  /* ============ 3. empty preset list: dialog explains, confirm stays disabled ============ */
  c.click(findButton(dialog, /取消|Cancel/))
  tune.tuneDeletePreset('暖夜')
  tune.tuneDeletePreset('Warm')
  tree = c.current()
  c.click(findButton(presetRowOf(tree), /刷新预设|Refresh preset/))
  dialog = findDialog(c.current())
  const emptyText = dialog ? textOf(dialog) : ''
  const emptyBtn = dialog ? findButton(dialog, /覆盖预设|Overwrite preset/) : null
  if (dialog && emptyText.includes('还没有保存的预设') && emptyBtn && emptyBtn.props.disabled === true) {
    pass('no presets: dialog explains there are none and keeps 覆盖预设 disabled')
  } else fail('empty-preset dialog wrong: ' + JSON.stringify({ dialog: !!dialog, text: emptyText.slice(0, 120), disabled: emptyBtn && emptyBtn.props.disabled }))

  /* ============ 4. missing target on confirm: dialog stays open, shows error, refreshes list ============ */
  c.click(findButton(dialog, /取消|Cancel/))
  tune.tuneSavePreset('临时')
  tree = c.current()
  c.click(findButton(presetRowOf(tree), /刷新预设|Refresh preset/))
  dialog = findDialog(c.current())
  const tempPick = walk(dialog).find((n) => n.type === 'button' && n.props.role === 'radio' && n.props['aria-label'] === '临时')
  c.click(tempPick)
  /* Delete the chosen preset behind the dialog's back (another tab / store echo). */
  tune.tuneDeletePreset('临时')
  c.click(findButton(findDialog(c.current()), /覆盖预设|Overwrite preset/))
  const afterMissing = c.current()
  const stillDialog = findDialog(afterMissing)
  if (stillDialog && textOf(stillDialog).includes('预设不存在')) pass('target deleted mid-dialog: dialog stays open and reports 预设不存在')
  else fail('missing-target handling wrong: ' + (stillDialog ? textOf(stillDialog).slice(0, 200) : 'dialog closed'))

  console.log('')
  if (failures) { console.error(failures + ' preset-refresh / radius check(s) failed'); process.exit(1) }
  console.log('all preset-refresh and tune-button radius checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

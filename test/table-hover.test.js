/**
 * table-hover.test.js — 会话表格行悬浮高亮现在由独立的微调角色「表格悬浮」控制。
 *
 * 背景：主题原来在 theme.css 用一条固定规则
 *   tbody tr:hover { background: color-mix(in srgb, var(--edge-accent) 15%, var(--dsw-alias-bg-base)) }
 * 即表格 hover 直接绑定现有「强调色 accent」微调参数。用户选择为它新建独立微调参数：
 *
 *   角色 tableHover（微调行「表格悬浮」），维度 hex + alpha，默认 hex='' / alpha=15。
 *   - 默认（hex 空、alpha=15）：不写内联变量，CSS 兜底 = 原来的强调色 15% 淡染，外观不变；
 *   - 只调不透明度（hex 仍空）：强调色占比随之变化（0 = 无高亮，100 = 满强调色）；
 *   - 选自定义颜色：rgba(hex, alpha)，完全脱离强调色，仍只作用于表格类 hover；
 *   - 重置恢复跟随主题；修改会写入 tintProfiles 档案并预测另一模式（浅/深各一套）。
 *
 * 断言走真实主题（client.js 注入的 theme.css + overrideTokens），真实 hover 计算样式：
 *   默认 = 15% accent 混合 → alpha 0 → alpha 40 → 自定义色 #3366ff/40% → 改 accent 不影响它
 *   → 重置回到跟随 accent → 深色自定义预测浅色并随模式翻转生效。
 *
 * v1.2.42 起，鼠标选中文本的 ::selection 背景也绑定表格悬浮；v1.2.43 起带固定 2× 不透明度
 * 权重（同色；不透明度 = min(100, tableHover.alpha × 2)，无独立设置，超过 100% 收敛到 100%），
 * 因为表格 hover 把半透明 wash 叠在 tr + 所有后代上（alpha 叠加），选区只画一层。
 * 所以每一步都额外校验未 hover 的段落 #para 的 ::selection：
 *   默认 15 → 30%（auto 30% mix）；alpha 0 → 0；alpha 40 → 80%；自定义 #3366ff/40% →
 *   rgba(51,102,255,0.8)；alpha 60 → 100% 封顶；重置 → auto 15×2；浅色预测 40% → 0.8；
 *   文字为 label-primary（不是固定黑字）。
 *
 * Usage: node test/table-hover.test.js
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { launch } = require(path.join(__dirname, 'fixtures', 'chrome-cdp.js'))
const { BROWSER_SETTINGS_SCOPE_SNIPPET } = require(path.join(__dirname, 'fixtures', 'settings-scope.browser.js'))

const ROOT = path.resolve(__dirname, '..')
const CLIENT = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')

let failures = 0
const pass = (m) => console.log('ok    ' + m)
const fail = (m) => { console.error('FAIL  ' + m); failures++ }

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  body{background:var(--dsw-alias-bg-base,#101110)}
  .Zz_frame{position:relative;display:grid;grid-template-columns:180px 1fr;height:100vh;overflow:hidden}
  .Zz_centerCol{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden}
  .Zz_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
  .Zz_convScroll{flex:1;min-height:0;overflow-y:auto;padding:20px}
  .Zz_tableScroll{max-width:100%;overflow-x:auto}
  .Zz_tableScroll table{border-collapse:collapse;width:100%;color:var(--dsw-alias-label-primary)}
  .Zz_tableScroll th,.Zz_tableScroll td{padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l1);text-align:left;font-size:13px}
</style></head><body data-ds-dark-theme>
<div class="Zz_frame" id="frame">
  <div class="Zz_sidebarCol"><div style="padding:12px">sidebar</div></div>
  <div class="Zz_centerCol" id="centerCol">
    <div class="Zz_root" data-phase="active">
      <div class="Zz_convScroll" data-conversation-scroll>
        <div class="Zz_markdown">
          <div class="Zz_tableScroll">
            <table id="tbl">
              <thead><tr><th>模型</th><th>价格</th><th>延迟</th></tr></thead>
              <tbody>
                <tr id="row"><td id="cell1">DeepSeek-V4.1-Flash</td><td id="cell2">¥0.5</td><td id="cell3">320ms</td></tr>
                <tr id="row2"><td>DeepSeek-V4-Pro</td><td>¥2.0</td><td>410ms</td></tr>
              </tbody>
            </table>
          </div>
          <p id="para">普通段落（不应被表格悬浮规则命中）</p>
        </div>
      </div>
    </div>
  </div>
</div>
</body></html>`

async function boot(browser) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('#row') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__prefs = __endfieldSettingsScope({ enabled: '1', loader: '0', video: '0', contour: '0', watermark: '0', palette: 'valley' })
    window.__exports = window.__MOD__.factory(() => null)
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder
        if (n === 'theme') return { overrideTokens: function (source, tokens) {
          var scheme = document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
          for (var name in tokens) { try { document.body.style.setProperty(name, tokens[name][scheme]) } catch (e) {} }
          return function () {}
        } }
        return undefined
      },
      effect: function (f) { return f() },
    })
  `)
  await browser.sleep(350)
}

const READ = `(() => {
  const cs = (el) => getComputedStyle(el)
  const body = cs(document.body)
  const probe = (expr) => {
    const d = document.createElement('div')
    d.style.background = expr
    d.style.position = 'absolute'
    d.style.visibility = 'hidden'
    document.body.appendChild(d)
    const v = getComputedStyle(d).backgroundColor
    d.remove()
    return v
  }
  const accent = body.getPropertyValue('--edge-accent').trim()
  const bg = body.getPropertyValue('--dsw-alias-bg-base').trim()
  const row = document.getElementById('row'), cell = document.getElementById('cell1')
  const para = document.getElementById('para')
  /* The paragraph is NOT hovered and outside any table: its ::selection background
     can only come from the shared --edge-table-hover wash. Chrome only resolves the
     ::selection pseudo style while text is actually selected, so select #para. */
  const range = document.createRange(); range.selectNodeContents(para)
  getSelection().removeAllRanges(); getSelection().addRange(range)
  const sel = getComputedStyle(para, '::selection')
  return {
    hover: row.matches(':hover'), hoverCell: cell.matches(':hover'),
    rowBg: cs(row).backgroundColor, cellBg: cs(cell).backgroundColor,
    accent, bg, tableVar: body.getPropertyValue('--edge-table-hover').trim(),
    auto15: probe('color-mix(in srgb, ' + accent + ' 15%, ' + bg + ')'),
    auto30: probe('color-mix(in srgb, ' + accent + ' 30%, ' + bg + ')'),
    auto0: probe('color-mix(in srgb, ' + accent + ' 0%, ' + bg + ')'),
    auto40: probe('color-mix(in srgb, ' + accent + ' 40%, ' + bg + ')'),
    auto80: probe('color-mix(in srgb, ' + accent + ' 80%, ' + bg + ')'),
    label: cs(row).color,
    selectionBg: sel.backgroundColor, selectionInk: sel.color, paraColor: cs(para).color,
  }
})()`

const tune = (code) => `(() => { const T = window.__exports.__tune; ${code}; T.syncTune(); return true })()`
const sleep = (browser, ms) => browser.sleep(ms)

;(async () => {
  const browser = await launch()
  try {
    await boot(browser)
    const r = await browser.evaluate("(() => { const b = document.getElementById('row').getBoundingClientRect(); return { x: Math.round(b.x + 20), y: Math.round(b.y + b.height / 2) } })()")
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y })
    await sleep(browser, 160)

    /* ---- 1. default: identical to the old fixed 15%-accent wash ---- */
    const d = await browser.evaluate(READ)
    const def = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.readTune())"))
    if (def.roles.tableHover.hex === '' && def.roles.tableHover.alpha === 15 && def.roles.tableHover.bright === 100 && def.roles.tableHover.src === 'auto' && def.customised === false) {
      pass('default 表格悬浮 slot: hex="" / alpha=15 / bright=100 / src=auto; customised=false')
    } else fail('default tableHover slot wrong: ' + JSON.stringify(def.roles.tableHover))
    if (d.tableVar === '') pass('default: --edge-table-hover is unset (CSS fallback is the old 15% accent mix)')
    else fail('default table hover should fall back to CSS, got inline ' + JSON.stringify(d.tableVar))
    if (d.hover && d.rowBg === d.auto15 && d.cellBg === d.auto15) {
      pass('default table row hover = old color-mix(accent 15%, bg-base): ' + d.rowBg)
    } else fail('default hover wash mismatch: ' + JSON.stringify({ hover: d.hover, rowBg: d.rowBg, cellBg: d.cellBg, expected: d.auto15 }))
    if (d.label === 'rgb(245, 245, 240)') pass('default hover keeps the label-primary text colour')
    else fail('hover text colour changed: ' + d.label)
    if (d.selectionBg === d.auto30) pass('default ::selection background = tableHover 15% × 2 = accent 30% over bg-base: ' + d.selectionBg)
    else fail('default selection background is not the 2× tableHover wash: ' + JSON.stringify({ selection: d.selectionBg, auto30: d.auto30 }))
    if (d.selectionInk === d.label && d.selectionInk !== 'rgb(0, 0, 0)') pass('default ::selection text = label-primary (not the old forced black): ' + d.selectionInk)
    else fail('selection text colour wrong: ' + JSON.stringify({ selectionInk: d.selectionInk, label: d.label }))

    /* ---- 2. alpha alone (hex still auto) controls the accent share ---- */
    await browser.evaluate(tune("T.tuneWrite('tableHover', 'alpha', 0)"))
    await sleep(browser, 170)
    const z = await browser.evaluate(READ)
    if (z.tableVar.startsWith('color-mix(in srgb,') && z.tableVar.includes('0%') && z.rowBg === z.auto0 && z.rowBg !== z.auto15) {
      pass('auto + alpha 0: inline color-mix(accent 0%, bg-base) → hover equals bg-base (no wash)')
    } else fail('alpha 0 auto hover wrong: ' + JSON.stringify({ var: z.tableVar, rowBg: z.rowBg, auto0: z.auto0, auto15: z.auto15 }))
    if (z.selectionBg === z.auto0) pass('selection follows tableHover alpha 0 → no wash (bg-base): ' + z.selectionBg)
    else fail('selection did not follow tableHover alpha 0: ' + JSON.stringify({ selection: z.selectionBg, auto0: z.auto0 }))
    const zTune = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.readTune())"))
    if (zTune.roles.tableHover.alpha === 0 && zTune.roles.tableHover.src === 'user' && zTune.customised === true) {
      pass('alpha-only edit: slot src=user and 已微调 flag becomes true')
    } else fail('alpha-only edit not recorded as a customisation: ' + JSON.stringify({ slot: zTune.roles.tableHover, customised: zTune.customised }))

    await browser.evaluate(tune("T.tuneWrite('tableHover', 'alpha', 40)"))
    await sleep(browser, 170)
    const a40 = await browser.evaluate(READ)
    if (a40.tableVar.startsWith('color-mix(in srgb,') && a40.tableVar.includes('40%') && a40.rowBg === a40.auto40) {
      pass('auto + alpha 40: hover follows the accent at a 40% share: ' + a40.rowBg)
    } else fail('alpha 40 auto hover wrong: ' + JSON.stringify({ var: a40.tableVar, rowBg: a40.rowBg, expected: a40.auto40 }))
    if (a40.selectionBg === a40.auto80) pass('selection follows tableHover alpha 40 × 2 → 80% accent wash: ' + a40.selectionBg)
    else fail('selection did not get tableHover alpha 40 × 2: ' + JSON.stringify({ selection: a40.selectionBg, auto80: a40.auto80 }))
    const model40 = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneReadModel())"))
    if (model40.dark.tableHover.alpha === 40 && model40.light.tableHover.alpha === 40 && model40.light.tableHover.src === 'auto' && model40.light.tableHover.hex === '') {
      pass('alpha-only edit predicts the same alpha to the other scheme (auto, still follows accent)')
    } else fail('other scheme tableHover prediction wrong: ' + JSON.stringify(model40.light.tableHover))

    /* ---- 3. a custom colour detaches the wash from the accent ---- */
    await browser.evaluate(tune("T.tuneWrite('tableHover', 'hex', '#3366ff')"))
    await sleep(browser, 170)
    const custom = await browser.evaluate(READ)
    if (custom.rowBg === 'rgba(51, 102, 255, 0.4)' && custom.cellBg === 'rgba(51, 102, 255, 0.4)') {
      pass('custom colour + alpha 40: hover = rgba(51,102,255,0.4) regardless of the accent')
    } else fail('custom colour hover wrong: ' + JSON.stringify({ var: custom.tableVar, rowBg: custom.rowBg, cellBg: custom.cellBg }))
    if (custom.selectionBg === 'rgba(51, 102, 255, 0.8)') pass('selection uses the custom tableHover colour at 2× alpha 40 → rgba(51,102,255,0.8) (row stays 0.4): ' + custom.selectionBg)
    else fail('custom selection colour/weight wrong: ' + JSON.stringify({ selection: custom.selectionBg, row: custom.rowBg }))
    if (custom.accent === '#fff500') pass('accent itself stayed #fff500 while the hover colour was overridden')
    else fail('custom table hover changed the accent: ' + custom.accent)

    /* change the accent: the custom table hover must NOT move */
    await browser.evaluate(tune("T.tuneWrite('accent', 'hex', '#ff0000')"))
    await sleep(browser, 170)
    const accentChg = await browser.evaluate(READ)
    if (accentChg.accent === '#ff0000' && accentChg.rowBg === 'rgba(51, 102, 255, 0.4)') {
      pass('after accent → #ff0000, custom table hover stays rgba(51,102,255,0.4) (independent)')
    } else fail('custom table hover followed the accent change: ' + JSON.stringify({ accent: accentChg.accent, rowBg: accentChg.rowBg }))
    if (accentChg.selectionBg === 'rgba(51, 102, 255, 0.8)') pass('after accent → #ff0000, selection stays with the custom tableHover colour + 2× weight (detached from accent)')
    else fail('selection moved with accent despite custom tableHover: ' + JSON.stringify({ selection: accentChg.selectionBg, row: accentChg.rowBg }))

    /* ---- 3b. the 2× weight is capped at 100% opacity: alpha 60 → 120 → 100 ---- */
    await browser.evaluate(tune("T.tuneWrite('tableHover', 'alpha', 60)"))
    await sleep(browser, 170)
    const cap = await browser.evaluate(READ)
    if (cap.rowBg === 'rgba(51, 102, 255, 0.6)' && cap.selectionBg === 'rgb(51, 102, 255)') {
      pass('weight cap: tableHover alpha 60 × 2 = 120 → selection clamps to 100% (opaque rgb(51,102,255)); table row stays at 0.6')
    } else fail('selection weight cap wrong: ' + JSON.stringify({ rowBg: cap.rowBg, selection: cap.selectionBg }))

    /* ---- 4. reset returns to follow-the-theme, and follows the (new) accent ---- */
    await browser.evaluate(tune("T.tuneResetRole('tableHover')"))
    await sleep(browser, 170)
    const reset = await browser.evaluate(READ)
    if (reset.tableVar === '' && reset.rowBg === reset.auto15) {
      pass('reset role: inline var removed, hover returns to color-mix(current accent 15%, bg-base): ' + reset.rowBg)
    } else fail('reset tableHover did not restore accent-bound wash: ' + JSON.stringify({ var: reset.tableVar, rowBg: reset.rowBg, expected: reset.auto15 }))
    if (reset.selectionBg === reset.auto30) pass('reset role: selection returns to the default 2× auto wash (accent 30%) with tableHover: ' + reset.selectionBg)
    else fail('selection did not reset with tableHover: ' + JSON.stringify({ selection: reset.selectionBg, auto30: reset.auto30 }))
    const resetTune = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.readTune())"))
    if (resetTune.roles.tableHover.alpha === 15 && resetTune.roles.tableHover.hex === '') pass('reset restores alpha 15 / hex "" (default state)')
    else fail('reset state wrong: ' + JSON.stringify(resetTune.roles.tableHover))

    /* ---- 5. custom colour on dark predicts light; scheme flip applies it ---- */
    await browser.evaluate(tune("T.tuneWrite('tableHover', 'hex', '#3366ff'); T.tuneWrite('tableHover', 'alpha', 40)"))
    await sleep(browser, 170)
    const pred = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneReadModel().light.tableHover)"))
    if (pred.src === 'auto' && pred.hex !== '' && pred.alpha === 40 && pred.hex !== '#3366ff') {
      pass('dark custom tableHover predicts a light-scheme colour (auto) with the same alpha: ' + pred.hex)
    } else fail('light prediction of tableHover wrong: ' + JSON.stringify(pred))
    await browser.evaluate("document.body.removeAttribute('data-ds-dark-theme')")
    await sleep(browser, 260)
    const light = await browser.evaluate(READ)
    const predRgb = pred.hex.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16))
    const expectedLight = `rgba(${predRgb[0]}, ${predRgb[1]}, ${predRgb[2]}, 0.4)`
    if (light.rowBg === expectedLight) {
      pass('switch to light: the predicted tableHover colour applies with alpha 0.4: ' + light.rowBg)
    } else fail('light tableHover not applied: ' + JSON.stringify({ rowBg: light.rowBg, expectedLight, var: light.tableVar }))
    const expectedLightSelection = `rgba(${predRgb[0]}, ${predRgb[1]}, ${predRgb[2]}, 0.8)`
    if (light.selectionBg === expectedLightSelection) pass('switch to light: selection follows the predicted tableHover colour at 2× alpha 40 → 0.8: ' + light.selectionBg)
    else fail('light selection did not follow tableHover at 2× weight: ' + JSON.stringify({ selection: light.selectionBg, expectedLightSelection }))

    /* non-table text must not be painted by the table-hover rule */
    const para = await browser.evaluate("(() => { const p = document.getElementById('para'); const cs = getComputedStyle(p); return { bg: cs.backgroundColor, color: cs.color } })()")
    if (para.bg === 'rgba(0, 0, 0, 0)') pass('ordinary paragraph outside tables is untouched by the table-hover wash')
    else fail('paragraph wrongly painted: ' + JSON.stringify(para))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' table-hover check(s) failed'); process.exit(1) }
  console.log('all table-hover checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

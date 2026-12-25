/**
 * tune-colors.test.js — 颜色微调（深浅双档案）、审批弹窗形态、「搜索模型」描边
 *
 * The tuning section stores BOTH schemes in one JSON archive:
 *
 *   tintProfiles = {"light":{role:{hex,bright,alpha,src}}, "dark":{…}}
 *
 * `src: "user"` means the value was picked in that scheme; `"auto"` means it was
 * PREDICTED from the other side and cached. The assertions here are about that
 * contract, not about pixels:
 *
 *   1. a live edit writes the ACTIVE scheme as user and predicts the OTHER side
 *      into the same archive (auto), so flipping schemes is a lookup;
 *   2. an `auto` slot is re-derived on every edit, a `user` slot never is;
 *   3. a scheme flip re-applies the cached side (inline vars move, token layer
 *      already carries both schemes` values);
 *   4. legacy flat fields (v1.2.11–v1.2.13) still render as both schemes;
 *   5. the approval-shape switch keeps working, and input/search fields focus
 *      without the blue stroke (the product rule since v1.2.28).
 *
 * The fake `theme.overrideTokens` both RECORDS the registration and applies the
 * scheme-appropriate value to <body>, the way the app does with the real layer;
 * assertions therefore read computed custom properties, not the map we built.
 *
 * Usage: node test/tune-colors.test.js   (Node 22+, Chrome/Edge, CHROME_PATH)
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { launch } = require(path.join(__dirname, 'fixtures', 'chrome-cdp.js'))
const { BROWSER_SETTINGS_SCOPE_SNIPPET } = require(path.join(__dirname, 'fixtures', 'settings-scope.browser.js'))

const ROOT = path.resolve(__dirname, '..')
const CLIENT = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-bg-layer-1:#f2f2ec;--dsw-alias-label-primary:#101110;
    --dsw-alias-label-secondary:#4a4c48;--dsw-alias-border-l1:#d8d9d5;--dsw-alias-border-l2:#b6b8b3;
    --dsw-alias-border-l4:#d8d9d5;--dsw-alias-state-business-primary:#4b93ff;--dsw-focus-ring-color:#4b93ff}
  .XyZ_searchRow{position:relative;padding:8px}
  .XyZ_search{display:flex;padding:5px 7px;border:0 solid transparent;border-radius:8px;background:#f5f5f0}
  .XyZ_search input{border:0;background:transparent;width:200px}
  .plainfield{border:0;padding:4px}
  /* Mimic the app's two blue focus mechanisms the theme must neutralise:
     a field container that flips its border on :focus-within, and a control
     that draws its ring from --dsw-focus-ring-color. */
  .Zz_customBlock{padding:8px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:8px}
  .Zz_customBlock:focus-within{border-color:var(--dsw-alias-state-business-primary)}
  .Zz_searchField{padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px}
  .Zz_searchField:focus-within{border-color:var(--dsw-alias-state-business-primary);outline:2px solid var(--dsw-alias-state-business-primary)}
  .Zz_fieldInput{border:0;outline:none;background:transparent;width:200px}
  [data-approval-key]{display:flex;align-items:center}
  [data-approval-key] > [class*='_card']{padding:10px;background:#f5f5f0}
  .Xyz_frame{position:relative;background:#e8e8e2}
  .Xyz_centerCol{position:relative}
  .Xyz_root{background:#ffffff}
  .Xyz_sidebarCol{background:#f2f2ec}
</style></head><body>
  <div role="menu">
    <div class="XyZ_searchRow"><div class="XyZ_search"><input id="q" role="searchbox" aria-label="搜索模型"></div></div>
  </div>
  <input id="bare" class="plainfield" role="searchbox" aria-label="bare">
  <div data-question-key="Q1"><div class="Zz_customBlock"><textarea id="ans" class="Zz_fieldInput"></textarea></div></div>
  <div class="Zz_searchField"><input id="fieldinput" class="Zz_fieldInput" role="searchbox" aria-label="field"></div>
  <div data-approval-key="k1"><div class="AbC123_card">approval</div></div>
  <div class="Xyz_frame"><div class="Xyz_centerCol"><div class="Xyz_root">conversation</div></div><div class="Xyz_sidebarCol">sidebar</div></div>
</body></html>`

let failures = 0
const pass = (m) => console.log('ok    ' + m)
const fail = (m) => { console.error('FAIL  ' + m); failures++ }

async function boot(browser, values, options) {
  const opts = options || {}
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('#q') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__tokens = [];
    window.__prefs = __endfieldSettingsScope(${JSON.stringify(values || {})});
    ${opts.dark ? "document.body.setAttribute('data-ds-dark-theme', '');" : ''}
    ${opts.legacy ? '' : ''}
    window.__exports = window.__MOD__.factory(() => null);
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder;
        if (n === 'theme') return { overrideTokens: function (name, map) {
          window.__tokens.push(map);
          Object.keys(map).forEach(function (k) {
            var v = map[k];
            if (v && typeof v === 'object') {
              var dark = document.body.hasAttribute('data-ds-dark-theme');
              document.body.style.setProperty(k, dark ? v.dark : v.light);
            } else document.body.style.setProperty(k, v);
          });
          return function () {
            Object.keys(map).forEach(function (k) { document.body.style.removeProperty(k); });
          };
        } };
        return undefined;
      },
      effect: function (f) { var d = f(); if (typeof d === 'function') window.__dispose = d; return d; }
    })
  `)
  if (opts.legacy) {
    // The legacy flat keys are no longer declared, so the fixture's initial
    // section filter would drop them. `set` writes them straight into the
    // section, which is exactly what an old profile document holds.
    await browser.evaluate(`window.__prefs.set('tintAccent', ${JSON.stringify(opts.legacy.accent || '')});` +
      `window.__prefs.set('tintAccentBright', '100');` +
      `window.__prefs.set('tintAccentAlpha', '100');` +
      `window.__exports.__tune.syncTune()`)
  }
  await browser.sleep(220)
}

const cssVar = (name) => `getComputedStyle(document.body).getPropertyValue(${JSON.stringify(name)}).trim()`
const storedProfile = `JSON.parse(window.__prefs.get('tintProfiles') || '{}')`

async function main() {
  const browser = await launch()
  try {
    /* ================= 1. authoring in light predicts dark ================= */
    await boot(browser, { enabled: '1', watermark: '0' })

    await browser.evaluate("window.__exports.__tune.tuneWrite('accent', 'hex', '#c05a2b')")
    await browser.sleep(60)
    const afterAccent = JSON.parse(await browser.evaluate(`JSON.stringify(${storedProfile})`))
    const lightAccent = afterAccent.light && afterAccent.light.accent
    const darkAccent = afterAccent.dark && afterAccent.dark.accent
    if (lightAccent && lightAccent.hex === '#c05a2b' && lightAccent.src === 'user') pass('在亮色下编辑：亮色槽记为 user')
    else fail('light slot after edit: ' + JSON.stringify(lightAccent))
    if (darkAccent && darkAccent.src === 'auto' && /^#[0-9a-f]{6}$/.test(darkAccent.hex) && darkAccent.hex !== '#c05a2b') {
      pass('同一份档案里深色槽被自动预测并缓存（auto, ' + darkAccent.hex + '）')
    } else fail('dark slot should be an auto prediction: ' + JSON.stringify(darkAccent))

    const predictedLighter = await browser.evaluate(
      "window.__exports.__tune.tuneContrast(window.__exports.__tune.tunePredictColour('accent','#c05a2b','dark','#101110'), '#101110') > " +
      "window.__exports.__tune.tuneContrast('#c05a2b', '#101110')")
    if (predictedLighter) pass('预测规则：深色侧的强调色比浅色侧更亮（对比度更高）')
    else fail('dark accent prediction should be lighter than the authored one')

    const lightVar = await browser.evaluate(cssVar('--edge-accent'))
    if (lightVar === '#c05a2b') pass('亮色模式下 --edge-accent 用亮色槽')
    else fail('--edge-accent expected #c05a2b, got ' + JSON.stringify(lightVar))

    /* ---- flip to dark: cached prediction applies with no re-prediction ---- */
    await browser.evaluate("document.body.setAttribute('data-ds-dark-theme', ''); window.__exports.__tune.syncTune()")
    await browser.sleep(80)
    const darkVar = await browser.evaluate(cssVar('--edge-accent'))
    if (darkVar === darkAccent.hex) pass('切到深色：直接套用缓存的深色槽（' + darkVar + '），无需重新预测')
    else fail('dark --edge-accent expected the cached ' + darkAccent.hex + ', got ' + JSON.stringify(darkVar))
    const afterFlip = JSON.parse(await browser.evaluate(`JSON.stringify(${storedProfile})`))
    if (JSON.stringify(afterFlip) === JSON.stringify(afterAccent)) pass('切换模式不写档案（缓存就是缓存，不是每次重算）')
    else fail('a scheme flip should not rewrite the archive')

    /* ================= 2. a user slot is never overwritten ================= */
    // Seeded archive: dark authored by hand, light auto.
    await boot(browser, {
      enabled: '1', watermark: '0',
      tintProfiles: JSON.stringify({
        light: { accent: { hex: '#aaaaaa', bright: 100, alpha: 100, src: 'auto' } },
        dark: { accent: { hex: '#00ff00', bright: 100, alpha: 100, src: 'user' } },
      }),
    })
    await browser.evaluate("window.__exports.__tune.tuneWrite('ink', 'hex', '#101418')")
    await browser.sleep(60)
    const seeded = JSON.parse(await browser.evaluate(`JSON.stringify(${storedProfile})`))
    if (seeded.dark.accent.hex === '#00ff00' && seeded.dark.accent.src === 'user') pass('在亮色下编辑不会覆盖深色侧手工选的值')
    else fail('user-authored dark slot was overwritten: ' + JSON.stringify(seeded.dark.accent))
    const lightInk = seeded.light.ink
    const darkInk = seeded.dark.ink
    if (lightInk.hex === '#101418' && lightInk.src === 'user' && darkInk.src === 'auto' && darkInk.hex !== '#101418') {
      pass('同一编辑同时写入亮色（user）与深色预测（auto）')
    } else fail('ink slots wrong: ' + JSON.stringify({ light: lightInk, dark: darkInk }))

    /* ================= 3. surfaces / ink flip lightness ================= */
    const paperDark = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tunePredictSlot('paper', {hex:'#fafafa',bright:100,alpha:100,src:'user'}, 'dark', '#101110'))"))
    const paperLightness = await browser.evaluate(
      `window.__exports.__tune.tuneToHsl(${JSON.stringify(paperDark.hex)}).l`)
    if (paperDark.src === 'auto' && paperLightness < 0.12) pass('表面色预测：浅色 #fafafa 在深色侧变成近黑（L=' + paperLightness.toFixed(2) + '）')
    else fail('paper prediction wrong: ' + JSON.stringify({ paperDark, paperLightness }))

    const inkDark = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tunePredictSlot('ink', {hex:'#101418',bright:100,alpha:100,src:'user'}, 'dark', '#101110'))"))
    const inkLightness = await browser.evaluate(`window.__exports.__tune.tuneToHsl(${JSON.stringify(inkDark.hex)}).l`)
    if (inkDark.src === 'auto' && inkLightness > 0.85) pass('文字墨色预测：近黑墨在深色侧变成近白（L=' + inkLightness.toFixed(2) + '）')
    else fail('ink prediction wrong: ' + JSON.stringify({ inkDark, inkLightness }))

    /* ================= 4. token layer carries BOTH schemes ================= */
    await boot(browser, {
      enabled: '1', watermark: '0',
      tintProfiles: JSON.stringify({
        light: {
          paper: { hex: '#fafafa', bright: 100, alpha: 100, src: 'user' },
          line: { hex: '#333333', bright: 100, alpha: 100, src: 'user' },
          ink: { hex: '#112233', bright: 100, alpha: 100, src: 'user' },
        },
        dark: {
          paper: { hex: '#1b1b1b', bright: 100, alpha: 100, src: 'auto' },
          line: { hex: '#444444', bright: 100, alpha: 100, src: 'auto' },
          ink: { hex: '#eeeeee', bright: 100, alpha: 100, src: 'auto' },
        },
      }),
    })
    const tokenMap = await browser.evaluate('JSON.stringify(window.__tokens[window.__tokens.length - 1])')
    const map = JSON.parse(tokenMap)
    if (map['--dsw-alias-bg-base'].light === '#fafafa' && map['--dsw-alias-bg-base'].dark === '#1b1b1b') {
      pass('token 层同时携带深浅两套值（切换模式不需要重新注册）')
    } else fail('token map not per-scheme: ' + JSON.stringify({ light: map['--dsw-alias-bg-base'].light, dark: map['--dsw-alias-bg-base'].dark }))
    const lightInkVar = await browser.evaluate(cssVar('--dsw-alias-label-primary'))
    if (lightInkVar === '#112233') pass('亮色模式下墨色 token 用亮色槽')
    else fail('light ink token expected #112233, got ' + JSON.stringify(lightInkVar))

    /* ================= 5. legacy flat fields still render ================= */
    await boot(browser, { enabled: '1', watermark: '0' }, { legacy: { accent: '#c05a2b' } })
    const legacyVar = await browser.evaluate(cssVar('--edge-accent'))
    if (legacyVar === '#c05a2b') pass('旧版扁平字段（v1.2.11–v1.2.13 的 tintAccent）仍被读取并渲染')
    else fail('legacy accent should still apply, got ' + JSON.stringify(legacyVar))
    const legacyModel = JSON.parse(await browser.evaluate('JSON.stringify(window.__exports.__tune.tuneReadModel())'))
    if (legacyModel.light.accent.hex === '#c05a2b' && legacyModel.dark.accent.hex === '#c05a2b'
      && legacyModel.light.accent.src === 'user' && legacyModel.dark.accent.src === 'user') {
      pass('迁移结果：两套档案都保留下旧值，且都标为手动（不会被下一次编辑覆盖）')
    } else fail('legacy migration model wrong: ' + JSON.stringify({ light: legacyModel.light.accent, dark: legacyModel.dark.accent }))

    /* ================= 6. backdrop / caret / focus / decor ================= */
    await boot(browser, {
      enabled: '1', watermark: '0',
      tintProfiles: JSON.stringify({
        light: {
          backdrop: { hex: '#112233', bright: 100, alpha: 60, src: 'user' },
          caret: { hex: '#ff0000', alpha: 100, src: 'user' },
          focus: { hex: '#00aaff', alpha: 60, src: 'user' },
        },
        dark: {
          backdrop: { hex: '#223344', bright: 100, alpha: 80, src: 'auto' },
          caret: { hex: '#ff8888', alpha: 100, src: 'auto' },
          focus: { hex: '#88ddff', alpha: 60, src: 'auto' },
        },
      }),
      tintDecor: '50',
    })
    const backdropVar = await browser.evaluate(cssVar('--edge-backdrop'))
    if (backdropVar === 'rgba(17, 34, 51, 0.600)') pass('背景底色：颜色 + 不透明度合成到 --edge-backdrop')
    else fail('--edge-backdrop expected rgba(17, 34, 51, 0.600), got ' + JSON.stringify(backdropVar))
    const backdropAttr = await browser.evaluate("document.body.hasAttribute('data-endfield-backdrop')")
    if (backdropAttr) pass('背景底色开启时写 data-endfield-backdrop')
    else fail('backdrop attribute should be present')
    const frameBg = await browser.evaluate("getComputedStyle(document.querySelector('.Xyz_frame')).backgroundColor")
    if (frameBg === 'rgba(17, 34, 51, 0.6)') pass('app frame 铺上背景底色')
    else fail('frame background expected rgba(17, 34, 51, 0.6), got ' + frameBg)
    const sidebarBg = await browser.evaluate("getComputedStyle(document.querySelector('.Xyz_sidebarCol')).backgroundColor")
    if (sidebarBg === 'rgba(0, 0, 0, 0)') pass('侧栏的不透明填充被清掉，底色连成一片')
    else fail('sidebar should be transparent under a backdrop, got ' + sidebarBg)
    const caretVar = await browser.evaluate(cssVar('--edge-caret'))
    if (caretVar === '#ff0000') pass('光标颜色从亮色槽读取')
    else fail('--edge-caret expected #ff0000, got ' + JSON.stringify(caretVar))
    const ringVar = await browser.evaluate(cssVar('--edge-focus-ring'))
    if (ringVar === 'rgba(0, 170, 255, 0.600)') pass('焦点环颜色 + 不透明度从亮色槽读取')
    else fail('--edge-focus-ring expected rgba(0, 170, 255, 0.600), got ' + JSON.stringify(ringVar))
    const wmAlpha = await browser.evaluate(cssVar('--edge-wm-alpha'))
    if (Math.abs(Number(wmAlpha) - 0.065) < 0.0005) pass('装饰强度 50% 把水印 alpha 从 0.13 缩到 0.065')
    else fail('--edge-wm-alpha expected 0.065, got ' + JSON.stringify(wmAlpha))

    /* flip: the dark cached slots take over */
    await browser.evaluate("document.body.setAttribute('data-ds-dark-theme', ''); window.__exports.__tune.syncTune()")
    await browser.sleep(80)
    const darkBackdrop = await browser.evaluate(cssVar('--edge-backdrop'))
    const darkCaret = await browser.evaluate(cssVar('--edge-caret'))
    const darkWm = await browser.evaluate(cssVar('--edge-wm-alpha'))
    if (darkBackdrop === 'rgba(34, 51, 68, 0.800)' && darkCaret === '#ff8888') {
      pass('切到深色：背景底色与光标改用缓存槽（含各自的 alpha）')
    } else fail('dark slots not applied: ' + JSON.stringify({ darkBackdrop, darkCaret }))
    if (Math.abs(Number(darkWm) - 0.0425) < 0.0005) pass('装饰强度的深色基准也跟着切换（0.085 × 50%）')
    else fail('--edge-wm-alpha expected 0.0425 in dark, got ' + JSON.stringify(darkWm))

    /* ================= 7. reset ================= */
    await boot(browser, { enabled: '1', watermark: '0' })
    await browser.evaluate("window.__exports.__tune.tuneWrite('accent', 'hex', '#c05a2b'); window.__exports.__tune.tuneResetRole('accent')")
    await browser.sleep(60)
    const afterReset = JSON.parse(await browser.evaluate(`JSON.stringify(${storedProfile})`))
    const resetLight = afterReset.light && afterReset.light.accent
    const resetDark = afterReset.dark && afterReset.dark.accent
    if (resetLight && resetLight.hex === '' && resetLight.src === 'auto' && resetDark && resetDark.hex === '' && resetDark.src === 'auto') {
      pass('重置该角色：当前模式与自动预测的另一侧都回到「跟随主题」')
    } else fail('reset should clear both auto slots: ' + JSON.stringify({ light: resetLight, dark: resetDark }))
    const resetLightVar = await browser.evaluate(cssVar('--edge-accent'))
    if (resetLightVar === '#fff500') pass('重置后强调色回到配色表')
    else fail('untuned --edge-accent expected #fff500, got ' + JSON.stringify(resetLightVar))

    /* ================= 8. approval shape ================= */
    await boot(browser, {
      enabled: '1', watermark: '0', approvalNative: '1',
      tintProfiles: JSON.stringify({ light: { ink: { hex: '#112233', bright: 100, alpha: 100, src: 'user' } }, dark: {} }),
    })
    const nativeAttr = await browser.evaluate("document.body.getAttribute('data-endfield-approval')")
    if (nativeAttr === 'native') pass('审批开关把 data-endfield-approval=native 写到 body')
    else fail('approval attribute expected "native", got ' + JSON.stringify(nativeAttr))
    const nativePos = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).position")
    if (nativePos === 'static') pass('默认样式模式下白条的 position:fixed 不再命中')
    else fail('native approval should be position static, got ' + nativePos)
    const nativeCardBg = await browser.evaluate("getComputedStyle(document.querySelector('[class*=\\'_card\\']')).backgroundColor")
    if (nativeCardBg === 'rgb(232, 232, 226)') pass('默认样式仍戴主题的颜色（卡片纸底来自 --edge-paper）')
    else fail('native approval card should keep the theme paper colour, got ' + nativeCardBg)

    await boot(browser, { enabled: '1', watermark: '0' })
    const themedPos = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).position")
    const themedZ = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).zIndex")
    if (themedPos === 'fixed' && themedZ === '1000') pass('默认状态下白条是 fixed / z-index 1000（主题形态未动）')
    else fail('themed approval expected fixed/1000, got ' + themedPos + '/' + themedZ)

    /* ================= 9. 输入框 / 搜索框：聚焦无蓝色描边 ================= */
    const noline = (sel) => `(() => { const cs = getComputedStyle(document.querySelector(${JSON.stringify(sel)})); return { style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, border: cs.borderTopColor, shadow: cs.boxShadow }; })()`

    await browser.evaluate("document.getElementById('q').focus()")
    const wrapper = await browser.evaluate(noline('.XyZ_search'))
    const searchInput = await browser.evaluate(noline('#q'))
    if (wrapper.style === 'none' && searchInput.style === 'none') {
      pass('「搜索模型」整组输入框不再画蓝色描边（容器与输入框都没有 outline）')
    } else fail('search field still draws a focus ring: ' + JSON.stringify({ wrapper, searchInput }))

    /* 询问功能的回答框：app 在 :focus-within 把 border 翻成 business-primary（蓝），
       主题必须把它退回中性 line 色，同时去掉 textarea 自己的环。 */
    await browser.evaluate("document.getElementById('ans').focus()")
    const answerInput = await browser.evaluate(noline('#ans'))
    const answerBlock = await browser.evaluate(noline('.Zz_customBlock'))
    if (answerInput.style === 'none' && answerBlock.border === 'rgb(182, 184, 179)' && answerBlock.border !== 'rgb(75, 147, 255)') {
      pass('「询问」回答框聚焦后没有蓝色描边，容器边框退回主题 line 色')
    } else fail('question answer field still blue: ' + JSON.stringify({ answerInput, answerBlock }))

    /* 其它同形搜索容器（side files / schedule / trajectory 等同一机制）。 */
    await browser.evaluate("document.getElementById('fieldinput').focus()")
    const otherField = await browser.evaluate(noline('.Zz_searchField'))
    if (otherField.style === 'none' && otherField.border === 'rgb(182, 184, 179)' && otherField.shadow === 'none') {
      pass('同形搜索容器（_searchField）：outline / 蓝色 border / box-shadow 全部清掉')
    } else fail('similar search container still blue: ' + JSON.stringify(otherField))
    const squareRadius = await browser.evaluate("getComputedStyle(document.querySelector('.XyZ_search')).borderRadius")
    await browser.evaluate("document.body.classList.add('theme-endfield-round')")
    const roundRadius = await browser.evaluate("getComputedStyle(document.querySelector('.XyZ_search')).borderRadius")
    if (squareRadius === '0px' && roundRadius === '8px') pass('取消描边不影响容器圆角跟随模式：直角 0px / 圆角 8px')
    else fail('wrapper radius should follow the mode, got ' + squareRadius + '/' + roundRadius)

    /* 只对输入类控件取消；按钮/链接的键盘环（issue #43）必须还在。 */
    if (CLIENT.includes(':focus-visible:not(input):not(textarea)') && CLIENT.includes('outline: 2px solid var(--edge-focus-ring')) {
      pass('非输入控件仍保留主题键盘环（只有输入框被排除）')
    } else fail('the global keyboard ring for non-input controls disappeared')

    /* ================= 10. presets（保存 / 冲突 / 套用 / 删除） ================= */
    await boot(browser, { enabled: '1', watermark: '0' })
    await browser.evaluate("window.__exports.__tune.tuneWrite('accent', 'hex', '#c05a2b')")
    await browser.evaluate("window.__exports.__tune.tuneWrite('paper', 'hex', '#fafafa')")
    await browser.sleep(60)
    const saveWarm = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneSavePreset('暖夜'))"))
    if (saveWarm.ok === true && saveWarm.name === '暖夜') pass('保存微调：返回 ok 与预设名')
    else fail('save preset failed: ' + JSON.stringify(saveWarm))

    const presetsJson = JSON.parse(await browser.evaluate("JSON.parse(window.__prefs.get('tintPresets') || '[]').length"))
    const storedPresets = JSON.parse(await browser.evaluate("JSON.stringify(JSON.parse(window.__prefs.get('tintPresets') || '[]'))"))
    if (presetsJson === 1 && storedPresets[0].name === '暖夜') pass('预设单独存进 tintPresets（一个 JSON 数组字段）')
    else fail('preset storage wrong: ' + JSON.stringify({ count: presetsJson, first: storedPresets[0] && storedPresets[0].name }))
    const savedLight = storedPresets[0].profiles.light.accent.hex
    const savedDark = storedPresets[0].profiles.dark.accent.hex
    if (savedLight === '#c05a2b' && /^#[0-9a-f]{6}$/.test(savedDark) && savedDark !== savedLight) {
      pass('快照包含深浅两套（亮色槽 ' + savedLight + ' / 深色自动预测 ' + savedDark + '）')
    } else fail('preset should snapshot both schemes: ' + JSON.stringify({ savedLight, savedDark }))

    const conflict = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneSavePreset(' 暖夜 '))"))
    if (conflict.ok === false && conflict.code === 'conflict') pass('重名（含首尾空格）被拒绝，返回 conflict')
    else fail('duplicate name should be refused: ' + JSON.stringify(conflict))
    await browser.evaluate("window.__exports.__tune.tuneSavePreset('Warm')")
    const caseConflict = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneSavePreset('warm'))"))
    if (caseConflict.ok === false && caseConflict.code === 'conflict') pass('重名检查不区分大小写（Warm / warm 冲突）')
    else fail('case-insensitive conflict failed: ' + JSON.stringify(caseConflict))
    const emptyName = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneSavePreset('   '))"))
    if (emptyName.ok === false && emptyName.code === 'empty') pass('空名称被拒绝')
    else fail('empty name should be refused: ' + JSON.stringify(emptyName))
    const longName = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneSavePreset('x'.repeat(41)))"))
    if (longName.ok === false && longName.code === 'too-long') pass('超过 40 字符的名称被拒绝')
    else fail('long name should be refused: ' + JSON.stringify(longName))

    await browser.evaluate("window.__exports.__tune.tuneReset()")
    await browser.sleep(60)
    if ((await browser.evaluate("window.__exports.__tune.tuneActivePreset()")) === '') pass('手动改动后不再等于任何预设（自定义）')
    else fail('after reset the archive should read as custom')
    const applyWarm = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneApplyPreset('暖夜'))"))
    await browser.sleep(60)
    const activeAfterApply = await browser.evaluate("window.__exports.__tune.tuneActivePreset()")
    const restoredAccent = await browser.evaluate(cssVar('--edge-accent'))
    if (applyWarm.ok === true && activeAfterApply === '暖夜' && restoredAccent === '#c05a2b') {
      pass('套用预设：档案恢复、活动预设识别为「暖夜」、界面同步')
    } else fail('apply preset failed: ' + JSON.stringify({ applyWarm, activeAfterApply, restoredAccent }))

    await browser.evaluate("window.__exports.__tune.tuneWrite('accent', 'hex', '#00ff00')")
    await browser.sleep(40)
    if ((await browser.evaluate("window.__exports.__tune.tuneActivePreset()")) === '') pass('套用后再手调，活动预设回到「自定义」')
    else fail('manual edit after apply should clear the active preset')

    /* ---- 刷新预设：用当前微调覆盖同名预设 ---- */
    const warmBeforeRefresh = await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneReadPresets().find((p) => p.name === 'Warm'))")
    const refresh = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneRefreshPreset('暖夜'))"))
    await browser.sleep(40)
    const presetsAfterRefresh = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneReadPresets())"))
    const refreshed = presetsAfterRefresh.find((p) => p.name === '暖夜')
    const warmAfterRefresh = await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneReadPresets().find((p) => p.name === 'Warm'))")
    const activeAfterRefresh = await browser.evaluate("window.__exports.__tune.tuneActivePreset()")
    if (refresh.ok === true && refresh.name === '暖夜'
        && refreshed !== undefined && refreshed.profiles.light.accent.hex === '#00ff00'
        && activeAfterRefresh === '暖夜') {
      pass('刷新预设：当前微调写回同名预设，活动预设重新识别为「暖夜」')
    } else {
      fail('refresh preset failed: ' + JSON.stringify({ refresh, light: refreshed && refreshed.profiles.light.accent, activeAfterRefresh }))
    }
    if (warmAfterRefresh === warmBeforeRefresh) pass('刷新预设不影响其它预设')
    else fail('refresh touched another preset: ' + JSON.stringify({ before: warmBeforeRefresh, after: warmAfterRefresh }))
    const refreshMissing = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tuneRefreshPreset('不存在'))"))
    if (refreshMissing.ok === false && refreshMissing.code === 'missing') pass('刷新的预设不存在时返回 missing')
    else fail('refresh missing preset should be refused: ' + JSON.stringify(refreshMissing))

    const del = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneDeletePreset('暖夜'))"))
    const remaining = await browser.evaluate("window.__exports.__tune.tuneReadPresets().length")
    const applyDeleted = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.tuneApplyPreset('暖夜'))"))
    if (del.ok === true && remaining === 1 && applyDeleted.ok === false && applyDeleted.code === 'missing') {
      pass('删除预设：列表移除，再套用返回 missing')
    } else fail('delete preset failed: ' + JSON.stringify({ del, remaining, applyDeleted }))

    /* ================= 11. pure model ================= */
    await browser.evaluate("window.__exports.__tune.tuneReset()")
    await browser.sleep(40)
    const empty = JSON.parse(await browser.evaluate("JSON.stringify(window.__exports.__tune.readTune())"))
    if (empty.roles && empty.roles.accent && empty.roles.decor && empty.customised === false) {
      pass('readTune(): 未设置时是无微调视图（roles + decor 伪槽 + customised=false）')
    } else fail('readTune shape wrong: ' + JSON.stringify(Object.keys(empty)))
    const shade = await browser.evaluate("window.__exports.__tune.tuneShade('#808080', 50)")
    if (shade === '#404040') pass('tuneShade 按 50% 缩放通道')
    else fail('tuneShade expected #404040, got ' + shade)
    const roles = await browser.evaluate("window.__exports.__tune.TUNE_ROLES.join(',')")
    if (roles === 'backdrop,accent,caret,focus,ink,paper,line,mask,tableHover') pass('TUNE_ROLES 覆盖全部九个颜色角色（含视频蒙版与表格悬浮）')
    else fail('TUNE_ROLES wrong: ' + roles)

    /* ---- 视频蒙版：关系型默认值 + 跨模式预测 + 实际渲染 ---- */
    const maskDefaults = empty.roles.mask
    if (maskDefaults && maskDefaults.hex === '' && maskDefaults.bright === 100 && maskDefaults.alpha === 20) {
      pass('视频蒙版默认：颜色跟随强调色、亮度对齐主题背景、不透明度 20%')
    } else fail('video mask defaults wrong: ' + JSON.stringify(maskDefaults))
    const maskPred = JSON.parse(await browser.evaluate(
      "JSON.stringify(window.__exports.__tune.tunePredictSlot('mask', {hex:'',bright:100,alpha:20,src:'user'}, 'dark', '#101110'))"))
    if (maskPred.src === 'auto' && maskPred.hex === '' && maskPred.alpha === 20) {
      pass('视频蒙版跨模式预测保留「跟随强调色」与 20% 不透明度')
    } else fail('video mask prediction wrong: ' + JSON.stringify(maskPred))
    const maskParsed = await browser.evaluate("(() => {" +
      "const raw = getComputedStyle(document.body).getPropertyValue('--edge-video-mask').trim();" +
      "const m = /^rgba?\\(([^)]+)\\)$/.exec(raw);" +
      "if (m === null) return null;" +
      "const parts = m[1].split(',').map((x) => Number(x.trim()));" +
      "if (parts.length < 3) return null;" +
      "const alpha = parts.length > 3 ? parts[3] : 1;" +
      "const bg = getComputedStyle(document.body).getPropertyValue('--dsw-alias-bg-base').trim();" +
      "const hex = /^#([0-9a-f]{6})$/i.exec(bg);" +
      "const lift = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) };" +
      "const lum = (r, g, b) => 0.2126 * lift(r) + 0.7152 * lift(g) + 0.0722 * lift(b);" +
      "return { alpha, maskLum: lum(parts[0], parts[1], parts[2]), bgLum: hex === null ? null : lum(parseInt(hex[1].slice(0, 2), 16), parseInt(hex[1].slice(2, 4), 16), parseInt(hex[1].slice(4, 6), 16)) };" +
      "})()")
    if (maskParsed !== null && Math.abs(maskParsed.alpha - 0.2) < 0.001) {
      pass('视频蒙版实际渲染为 20% 不透明度的 rgba 层')
    } else fail('video mask alpha wrong: ' + JSON.stringify(maskParsed))
    if (maskParsed !== null && maskParsed.bgLum !== null && Math.abs(maskParsed.maskLum - maskParsed.bgLum) < 0.04) {
      pass('视频蒙版默认亮度与主题背景对齐（差 ' + Math.abs(maskParsed.maskLum - maskParsed.bgLum).toFixed(3) + '）')
    } else fail('video mask luminance should match the theme background: ' + JSON.stringify(maskParsed))
  } finally {
    /* ---- 视频蒙版可写、可重置（角色级默认 20%） ---- */
    const maskWritten = await browser.evaluate("(() => { window.__exports.__tune.tuneWrite('mask','alpha',80); return window.__exports.__tune.readTune().roles.mask })()")
    if (maskWritten.alpha === 80 && maskWritten.src === 'user') {
      pass('视频蒙版滑条写入当前模式（alpha 80, src user）')
    } else fail('video mask write wrong: ' + JSON.stringify(maskWritten))
    const maskReset = await browser.evaluate("(() => { window.__exports.__tune.tuneResetRole('mask'); return window.__exports.__tune.readTune().roles.mask })()")
    if (maskReset.hex === '' && maskReset.alpha === 20) {
      pass('重置视频蒙版回到角色默认（跟随强调色、20% 不透明度），不是 100%')
    } else fail('video mask reset wrong: ' + JSON.stringify(maskReset))

    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' tune check(s) failed'); process.exit(1) }
  console.log('all tune-colour checks passed')
}

main().catch((error) => { console.error('FAIL  ' + (error && error.stack ? error.stack : error)); process.exit(1) })

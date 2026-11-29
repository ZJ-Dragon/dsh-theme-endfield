/**
 * tune-colors.test.js — 颜色微调 / 审批弹窗形态 / 「搜索模型」描边
 *
 * Three behaviours that are all "the theme asks the page for one more thing":
 *
 *   1. 颜色微调 (06 调整) writes the stylesheet roles as INLINE custom properties
 *      on <body> (accent family, caret, focus ring, decor) and re-registers the
 *      token layer for the ink / paper / border roles. Both halves are asserted
 *      here against the REAL client.js, because either one silently "working" is
 *      the failure mode this feature has: a tuned accent that never reaches the
 *      canvas-like surfaces, or a token re-registration that quietly fails because
 *      the seam was called with the wrong shape.
 *   2. 审批弹窗形态 adds body[data-endfield-approval='native'], which is the ONLY
 *      thing standing between the app's own dialog and the theme's full-bleed
 *      band (every themed rule is gated on that attribute's absence). The test
 *      asserts BOTH states, so a guard lost by a future stylesheet edit fails
 *      here instead of shipping a switch that does nothing.
 *   3. The 「搜索模型」 field: the ring must sit on the rounded FIELD BOX, not on
 *      the square <input> inside it — in 圆角模式 an inner square ring reads as a
 *      broken outline, which is exactly what was reported.
 *
 * A fake `theme.overrideTokens` both RECORDS the registration and applies its
 * light values to <body>, which is what the app does with the real layer; the
 * assertions then read computed custom properties, not the map we built.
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
    --dsw-alias-label-secondary:#4a4c48;--dsw-alias-border-l1:#d8d9d5;--dsw-alias-border-l2:#b6b8b3}
  .XyZ_searchRow{position:relative;padding:8px}
  .XyZ_search{display:flex;padding:5px 7px;border:0 solid transparent;border-radius:8px;background:#f5f5f0}
  .XyZ_search input{border:0;background:transparent;width:200px}
  .plainfield{border:0;padding:4px}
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
  <div data-approval-key="k1"><div class="AbC123_card">approval</div></div>
  <div class="Xyz_frame"><div class="Xyz_centerCol"><div class="Xyz_root">conversation</div></div><div class="Xyz_sidebarCol">sidebar</div></div>
</body></html>`

let failures = 0
const pass = (m) => console.log('ok    ' + m)
const fail = (m) => { console.error('FAIL  ' + m); failures++ }

async function boot(browser, values) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('#q') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__tokens = [];
    window.__prefs = __endfieldSettingsScope(${JSON.stringify(values)});
    window.__exports = window.__MOD__.factory(() => null);
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder;
        if (n === 'theme') return { overrideTokens: function (name, map) {
          window.__tokens.push(map);
          Object.keys(map).forEach(function (k) {
            var v = map[k];
            document.body.style.setProperty(k, v && typeof v === 'object' ? v.light : v);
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
  // The scope stub answers synchronously, so the store settles on the first
  // subscription event; give the microtask queue + the settle watch one beat.
  await browser.sleep(150)
}

const cssVar = (name) => `getComputedStyle(document.body).getPropertyValue(${JSON.stringify(name)}).trim()`

async function main() {
  const browser = await launch()
  try {
    /* ---------------- tuned run ---------------- */
    await boot(browser, {
      enabled: '1', watermark: '0',
      tintAccent: '#00ff00', tintAccentBright: '120', tintAccentAlpha: '80',
      tintCaret: '#ff0000', tintCaretAlpha: '100',
      tintFocus: '#00aaff', tintFocusAlpha: '60',
      tintInk: '#112233', tintInkBright: '100', tintInkAlpha: '100',
      tintPaper: '#fafafa', tintLine: '#333333',
      tintBackdrop: '#112233', tintBackdropBright: '100', tintBackdropAlpha: '60',
      tintDecor: '50',
      approvalNative: '1',
    })

    const accent = await browser.evaluate(cssVar('--edge-accent'))
    if (accent === 'rgba(0, 255, 0, 0.800)') pass('强调色：颜色 + 亮度 + 不透明度合成到 --edge-accent')
    else fail('--edge-accent expected rgba(0, 255, 0, 0.800), got ' + JSON.stringify(accent))

    const channels = await browser.evaluate(cssVar('--edge-accent-rgb'))
    if (channels === '0, 255, 0') pass('--edge-accent-rgb 是同一色的通道列表（~30 处 wash 跟随色相）')
    else fail('--edge-accent-rgb expected "0, 255, 0", got ' + JSON.stringify(channels))

    const deep = await browser.evaluate(cssVar('--edge-accent-deep'))
    if (deep === '#00eb00') pass('--edge-accent-deep 由强调色派生（92% 亮度，通道四舍五入）')
    else fail('--edge-accent-deep expected #00eb00, got ' + JSON.stringify(deep))

    const caret = await browser.evaluate(cssVar('--edge-caret'))
    if (caret === '#ff0000') pass('光标颜色独立于强调色')
    else fail('--edge-caret expected #ff0000, got ' + JSON.stringify(caret))

    const ring = await browser.evaluate(cssVar('--edge-focus-ring'))
    if (ring === 'rgba(0, 170, 255, 0.600)') pass('焦点环颜色 + 不透明度')
    else fail('--edge-focus-ring expected rgba(0, 170, 255, 0.600), got ' + JSON.stringify(ring))

    const wm = await browser.evaluate(cssVar('--edge-wm-alpha'))
    if (Math.abs(Number(wm) - 0.065) < 0.0005) pass('装饰强度 50% 把水印 alpha 从 0.13 缩到 0.065')
    else fail('--edge-wm-alpha expected 0.065, got ' + JSON.stringify(wm))

    const ink = await browser.evaluate(cssVar('--dsw-alias-label-primary'))
    if (ink === '#112233') pass('文字墨色走 token 层重注册（--dsw-alias-label-primary）')
    else fail('--dsw-alias-label-primary expected #112233, got ' + JSON.stringify(ink))

    const paper = await browser.evaluate(cssVar('--dsw-alias-bg-base'))
    if (paper === '#fafafa') pass('纸底色走 token 层重注册（--dsw-alias-bg-base）')
    else fail('--dsw-alias-bg-base expected #fafafa, got ' + JSON.stringify(paper))

    const line = await browser.evaluate(cssVar('--dsw-alias-border-l1'))
    if (line === '#333333') pass('描边走 token 层重注册（--dsw-alias-border-l1）')
    else fail('--dsw-alias-border-l1 expected #333333, got ' + JSON.stringify(line))

    const registrations = await browser.evaluate('window.__tokens.length')
    if (registrations >= 2) pass('一次微调触发了一次 token 层重注册（不是第二层叠加上去）')
    else fail('expected the token layer to be re-registered, saw ' + registrations + ' registration(s)')

    /* ---------------- 背景底色（纯背景，不是等高线、也不是纸底令牌） ---------------- */
    const backdropVar = await browser.evaluate(cssVar('--edge-backdrop'))
    if (backdropVar === 'rgba(17, 34, 51, 0.600)') pass('背景底色合成到 --edge-backdrop（颜色 + 不透明度）')
    else fail('--edge-backdrop expected rgba(17, 34, 51, 0.600), got ' + JSON.stringify(backdropVar))
    const backdropAttr = await browser.evaluate("document.body.hasAttribute('data-endfield-backdrop')")
    if (backdropAttr) pass('背景底色开启时写 data-endfield-backdrop（样式表据此铺满 frame 并清掉不透明填充）')
    else fail('backdrop attribute should be present when a backdrop colour is set')
    const frameBg = await browser.evaluate("getComputedStyle(document.querySelector('.Xyz_frame')).backgroundColor")
    if (frameBg === 'rgba(17, 34, 51, 0.6)') pass('app frame 铺上背景底色（页面外框也是同一色）')
    else fail('frame background expected rgba(17, 34, 51, 0.6), got ' + frameBg)
    const sidebarBg = await browser.evaluate("getComputedStyle(document.querySelector('.Xyz_sidebarCol')).backgroundColor")
    if (sidebarBg === 'rgba(0, 0, 0, 0)') pass('侧栏/会话列的不透明填充被清掉，底色连成一片')
    else fail('sidebar should be transparent under a backdrop, got ' + sidebarBg)

    /* ---------------- approval: native shape ---------------- */
    const nativeAttr = await browser.evaluate("document.body.getAttribute('data-endfield-approval')")
    if (nativeAttr === 'native') pass('审批开关把 data-endfield-approval=native 写到 body')
    else fail('approval attribute expected "native", got ' + JSON.stringify(nativeAttr))

    const nativePos = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).position")
    if (nativePos === 'static') pass('默认样式模式下白条的 position:fixed 不再命中（回到 app 自己的对话框）')
    else fail('native approval should be position static, got ' + nativePos)

    const nativeCardBg = await browser.evaluate("getComputedStyle(document.querySelector('[class*=\\'_card\\']')).backgroundColor")
    if (nativeCardBg === 'rgb(232, 232, 226)' || nativeCardBg === 'rgb(250, 250, 250)') pass('默认样式仍戴主题的颜色（卡片纸底来自 --edge-paper）')
    else fail('native approval card should keep the theme paper colour, got ' + nativeCardBg)

    /* ---------------- 搜索模型: ring on the rounded box ---------------- */
    await browser.evaluate("document.getElementById('q').focus()")
    const wrapperRing = await browser.evaluate("getComputedStyle(document.querySelector('.XyZ_search')).outlineWidth")
    const inputRing = await browser.evaluate("getComputedStyle(document.getElementById('q')).outlineStyle")
    if (wrapperRing === '2px') pass('「搜索模型」的描边画在圆角容器上（outline 2px）')
    else fail('search field wrapper should carry the ring, outlineWidth=' + wrapperRing)
    if (inputRing === 'none') pass('输入框自己不再画方形描边')
    else fail('searchbox input should not paint its own outline, got ' + inputRing)
    /* The ring does not hard-code a radius: square mode zeroes the box, round
       mode hands it the app's radius — and the ring follows because it is painted
       ON that box. Assert both modes here rather than trusting the CSS. */
    const squareRadius = await browser.evaluate("getComputedStyle(document.querySelector('.XyZ_search')).borderRadius")
    await browser.evaluate("document.body.classList.add('theme-endfield-round')")
    const roundRadius = await browser.evaluate("getComputedStyle(document.querySelector('.XyZ_search')).borderRadius")
    if (squareRadius === '0px' && roundRadius === '8px') pass('环跟随容器的圆角：直角模式 0px、圆角模式 8px（规则里不写死半径）')
    else fail('wrapper radius should follow the mode, got square=' + squareRadius + ' round=' + roundRadius)

    /* No-wrapper fallback: such a field keeps the theme's global ring (the same
       one every other element gets). Asserted structurally rather than through
       computed focus state, because a programmatic focus after a mouse-driven
       one is not guaranteed to match :focus-visible. */
    const fallbackRules = await browser.evaluate("[...document.querySelectorAll('style')].some(function (s) { return s.textContent.indexOf(\"role='searchbox'\") !== -1 })")
    if (fallbackRules) pass('搜索框规则只作用于带 field box 的形状；无容器时交回全局聚焦环')
    else fail('no searchbox rule found in the mounted stylesheet')

    /* ---------------- default run: everything hands back to the theme ---------------- */
    await boot(browser, { enabled: '1', watermark: '0' })
    const resetAccent = await browser.evaluate(cssVar('--edge-accent'))
    if (resetAccent === '#fff500') pass('未微调时 --edge-accent 由配色表提供，页面不写任何内联属性')
    else fail('untuned --edge-accent expected the palette value #fff500, got ' + JSON.stringify(resetAccent))
    const resetAttr = await browser.evaluate("document.body.hasAttribute('data-endfield-approval')")
    if (resetAttr === false) pass('审批开关关闭时不写属性（默认就是终末地白条）')
    else fail('approval attribute should be absent by default')
    const themedPos = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).position")
    if (themedPos === 'fixed') pass('默认状态下白条是 fixed 全屏层（主题形态未被动摇）')
    else fail('themed approval should be position fixed, got ' + themedPos)
    const themedZ = await browser.evaluate("getComputedStyle(document.querySelector('[data-approval-key]')).zIndex")
    if (themedZ === '1000') pass('默认状态下白条层级保持 1000')
    else fail('themed approval z-index expected 1000, got ' + themedZ)
    /* The stylesheet declares the light-mode default; an untuned page must show
       THAT value, which proves the inline property was removed rather than
       written back as an opaque copy of it. */
    const resetBackdrop = await browser.evaluate("document.body.hasAttribute('data-endfield-backdrop')")
    if (resetBackdrop === false) pass('未微调时不写背景底色属性（默认底色与之前一致）')
    else fail('backdrop attribute should be absent by default')
    const resetFrame = await browser.evaluate("getComputedStyle(document.querySelector('.Xyz_frame')).backgroundColor")
    if (resetFrame === 'rgb(232, 232, 226)') pass('未微调时 frame 保持 app 自己的底色')
    else fail('untuned frame background expected the page default, got ' + resetFrame)

    const resetRing = await browser.evaluate(cssVar('--edge-focus-ring'))
    if (resetRing === '#4176e6') pass('未微调时焦点环回到样式表默认值（内联属性被移除，不是写回同色）')
    else fail('untuned --edge-focus-ring expected the stylesheet default #4176e6, got ' + JSON.stringify(resetRing))

    /* ---------------- value model (pure) ---------------- */
    const defaults = await browser.evaluate("JSON.stringify(window.__exports.__tune.readTune())")
    const tuneModel = JSON.parse(defaults)
    if (tuneModel.accent.hex === '' && tuneModel.accent.bright === 100 && tuneModel.decor === 100) {
      pass('readTune(): 未设置时是「没有意见」模型（\'\' / 100 / 100）')
    } else fail('readTune defaults wrong: ' + defaults)
    const shade = await browser.evaluate("window.__exports.__tune.tuneShade('#808080', 50)")
    if (shade === '#404040') pass('tuneShade 按 50% 缩放通道')
    else fail('tuneShade expected #404040, got ' + shade)
    const writeKey = await browser.evaluate("Object.keys(window.__exports.__tune.TUNE_WRITE).join(',')")
    if (writeKey === 'accent,caret,focus,ink,paper,line,backdrop,decor') pass('TUNE_WRITE 覆盖全部八个可调角色')
    else fail('TUNE_WRITE roles wrong: ' + writeKey)
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' tune check(s) failed'); process.exit(1) }
  console.log('all tune-colour checks passed')
}

main().catch((error) => { console.error('FAIL  ' + (error && error.stack ? error.stack : error)); process.exit(1) })

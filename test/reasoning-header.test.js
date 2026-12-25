/**
 * reasoning-header.test.js — 展开「思考过程」时，sticky 的展开/折叠控件行不能在背景层上变成纯黑/纯白。
 *
 * 根因：DSH 0.3.0-rc.5 的 ReasoningRow.module.css 给展开后的披露头加了
 *   .root[data-expanded] [data-open] [data-disclosure-header] {
 *     position: sticky; top: 0; z-index: 1; background: var(--dsw-alias-bg-base);
 *   }
 * 普通模式下这道底和对话纸底相同，看起来是隐形的；但视频背景（html[data-endfield-video-on]）、
 * 等高线（html[data-endfield-contour-on]）或微调「背景底色」（body[data-endfield-backdrop]）
 * 会把对话列/根节点清成透明，于是这条 sticky 头就变成一条纯黑（暗色 bg-base）/纯白（亮色
 * bg-base）的横条。修复：只在这三种背景层激活时把这块披露头的背景清成透明（普通模式保留
 * 宿主的 bg-base，滚动遮挡行为不变）；只命中 data-variant="think" 的 ReasoningRow，不碰
 * 其它 DisclosureRow。
 *
 * Usage: node test/reasoning-header.test.js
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

const CSS = `
html,body{height:100%;margin:0}
.T1_frame{position:relative;display:grid;grid-template-columns:180px 1fr;height:100vh;overflow:hidden;background:#101110}
.T1_sidebarCol{background:#101110;overflow:hidden}
.T1_centerCol{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:#0f1110}
.T1_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#0b0c0b}
.T1_convScroll{flex:1;min-height:0;overflow-y:auto;padding:20px}
.T1_think{display:flex;flex-direction:column;color:#898d89}
.T1_thinkBody{padding:4px 0 4px 22px;color:#f5f5f0;font-size:13px}
/* DSH ReasoningRow.module.css's expanded sticky header rule (semantic mirror) */
.T1_think[data-expanded] [data-open] [data-disclosure-header],
.T1_other[data-expanded] [data-open] [data-disclosure-header] {
  position: sticky; top: 0; z-index: 1;
  background: var(--dsw-alias-bg-base);
}
.T1_header{display:flex;align-items:center;min-height:24px}
.T1_row{display:flex;align-items:center;height:24px;color:#898d89;font-size:13px}
.T1_other{margin-top:12px;color:#898d89}
`

const pageFor = (dark) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body ${dark ? 'data-ds-dark-theme' : ''}>
<div class="T1_frame" id="frame">
  <div class="T1_sidebarCol"><div style="padding:12px">sidebar</div></div>
  <div class="T1_centerCol" id="centerCol">
    <div class="T1_root" data-phase="active">
      <div class="T1_convScroll" data-conversation-scroll>
        <div class="T1_think" id="think" data-variant="think" data-state="ok" data-expanded>
          <div class="T1_disc" data-open>
            <div class="T1_header" data-disclosure-header>
              <div class="T1_row" data-disclosure-row data-expandable role="button" tabindex="0" aria-expanded="true">
                <span class="T1_leading">&#8963;</span><span class="T1_title">思考过程</span>
              </div>
            </div>
            <div class="T1_thinkBody"><p>先看页面结构，再定位样式。</p><p>然后跑一遍回归。</p></div>
          </div>
        </div>
        <div class="T1_other" id="other" data-expanded>
          <div data-open>
            <div class="T1_header" data-disclosure-header id="otherHeader">
              <div class="T1_row" data-disclosure-row>工具调用</div>
            </div>
            <div>工具调用 body</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
</body></html>`

async function boot(browser, dark, prefs) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(pageFor(dark)) })
  await browser.until("document.querySelector('#think') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__prefs = __endfieldSettingsScope(${JSON.stringify(prefs)})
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
  await browser.sleep(450)
}

const READ = `(() => {
  const bg = (el) => getComputedStyle(el).backgroundColor
  const thinkHeader = document.querySelector('#think [data-disclosure-header]')
  const otherHeader = document.getElementById('otherHeader')
  const col = document.getElementById('centerCol')
  const probe = document.createElement('div')
  probe.style.background = 'var(--dsw-alias-bg-base)'
  probe.style.position = 'absolute'; probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const base = getComputedStyle(probe).backgroundColor
  probe.remove()
  return {
    videoOn: document.documentElement.hasAttribute('data-endfield-video-on'),
    contourOn: document.documentElement.hasAttribute('data-endfield-contour-on'),
    backdrop: document.body.hasAttribute('data-endfield-backdrop'),
    videoLayer: document.querySelector('[data-endfield-video]') !== null,
    think: bg(thinkHeader), other: bg(otherHeader), base, col: bg(col),
  }
})()`

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

;(async () => {
  const browser = await launch()
  try {
    /* ================= dark, video background on ================= */
    await boot(browser, true, { enabled: '1', loader: '0', video: '1', videoSound: '0', watermark: '0', contour: '0', palette: 'valley' })
    const d = await browser.evaluate(READ)
    if (d.videoOn && d.videoLayer && d.col === TRANSPARENT) pass('dark + video: video layer mounted and the conversation column is transparent')
    else fail('video fixture not active: ' + JSON.stringify(d))
    if (d.think === TRANSPARENT) {
      pass('dark + video: expanded reasoning sticky toggle row has a transparent background (no black bar)')
    } else fail('dark + video: reasoning toggle row still paints a solid bar: ' + JSON.stringify({ think: d.think, base: d.base }))
    if (d.other !== TRANSPARENT && d.other === d.base) {
      pass('control: a non-thinking disclosure header keeps its host bg-base (' + d.other + ')')
    } else fail('control disclosure header wrong: ' + JSON.stringify({ other: d.other, base: d.base }))

    /* video off: host sticky fill must remain (plain mode unchanged) */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(400)
    const plain = await browser.evaluate(READ)
    if (!plain.videoOn && plain.think === plain.base && plain.base !== TRANSPARENT) {
      pass('video off: plain mode keeps the host bg-base on the sticky row (' + plain.think + ')')
    } else fail('plain mode should keep host sticky fill: ' + JSON.stringify(plain))

    /* contour marker on (video off): transparent too */
    await browser.evaluate("document.documentElement.setAttribute('data-endfield-contour-on', '')")
    await browser.sleep(80)
    const c = await browser.evaluate(READ)
    if (c.contourOn && c.think === TRANSPARENT) pass('contour background: sticky reasoning row becomes transparent')
    else fail('contour mode did not clear sticky row: ' + JSON.stringify(c))
    await browser.evaluate("document.documentElement.removeAttribute('data-endfield-contour-on')")
    await browser.sleep(80)
    const cOff = await browser.evaluate(READ)
    if (cOff.think === cOff.base) pass('contour off: host fill returns')
    else fail('contour off did not restore host fill: ' + JSON.stringify(cOff))

    /* backdrop attribute: transparent too */
    await browser.evaluate("document.body.setAttribute('data-endfield-backdrop', '')")
    await browser.sleep(80)
    const b = await browser.evaluate(READ)
    if (b.backdrop && b.think === TRANSPARENT) pass('背景底色 (data-endfield-backdrop): sticky reasoning row becomes transparent')
    else fail('backdrop mode did not clear sticky row: ' + JSON.stringify(b))
    await browser.evaluate("document.body.removeAttribute('data-endfield-backdrop')")
    await browser.sleep(80)

    /* collapsed reasoning: the host sticky rule doesn't apply at all */
    await browser.evaluate("document.getElementById('think').removeAttribute('data-expanded')")
    await browser.sleep(80)
    const collapsed = await browser.evaluate(READ)
    if (collapsed.think === TRANSPARENT) pass('collapsed reasoning row is transparent in plain mode (host rule only targets data-expanded)')
    else fail('collapsed reasoning row unexpected bg: ' + JSON.stringify(collapsed.think))
    await browser.evaluate("document.getElementById('think').setAttribute('data-expanded', '')")

    /* video back on: transparent again */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '1')")
    await browser.sleep(450)
    const back = await browser.evaluate(READ)
    if (back.videoOn && back.think === TRANSPARENT && back.other === back.base) {
      pass('video on again: thinking row transparent, non-thinking control still opaque')
    } else fail('video-on reapply wrong: ' + JSON.stringify(back))

    /* ================= light, video background on ================= */
    await boot(browser, false, { enabled: '1', loader: '0', video: '1', videoSound: '0', watermark: '0', contour: '0', palette: 'valley' })
    const l = await browser.evaluate(READ)
    if (l.videoOn && l.think === TRANSPARENT && l.other === l.base && l.base !== TRANSPARENT) {
      pass('light + video: reasoning sticky row transparent (no white bar); control keeps paper bg-base (' + l.base + ')')
    } else fail('light video mode wrong: ' + JSON.stringify(l))
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(400)
    const lp = await browser.evaluate(READ)
    if (lp.think === lp.base && lp.base !== TRANSPARENT) pass('light, video off: host paper fill retained (' + lp.think + ')')
    else fail('light plain mode sticky fill lost: ' + JSON.stringify(lp))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' reasoning-header check(s) failed'); process.exit(1) }
  console.log('all reasoning-header checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

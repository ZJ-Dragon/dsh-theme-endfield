/**
 * plugin-page.test.js — 两个插件页交互回归（DSH 0.3.0-rc.5）：
 *
 * 1. 一级子页面的视频策略（v1.2.40 起）：保留视频层跨面板继续播放，仅一级界面纯色。
 *    v1.2.36 曾在一级主面板（mainPanel[data-global-panel]）期间拆掉视频层，返回时
 *    视频重新挂载 → 重播。现在不拆：video 层/相位/音乐跨面板连续，JS 在 <html> 写
 *    data-endfield-video-panel，CSS 在主面板激活时把 _centerCol / _rightbarCol /
 *    _bottomRow 恢复纸底（Windows 的 caption 条也恢复 sidebar-fill），左侧栏继续
 *    透明显示视频。插件页 sticky 标题栏 / 自动化任务页的 bg-base 因此仍然是纯色，
 *    只是背景不再是"没有视频"，而是视频在侧边栏可见、内容区被纸底盖住。
 *
 * 2. 插件页「添加插件」primary 按钮 hover 时错误高亮。
 *    用户微调把暗色 accent 调成 #fff952、亮度 97、alpha 79%。--edge-accent 是
 *    rgba(247,242,80,.79)，但 syncTune 以前把 hover 用的 --edge-accent-deep 写成
 *    tuneShade() 的 hex（丢 alpha）→ hover 变成不透明 rgb(227,223,74)：比静止态
 *    更亮更实，看起来像错误高亮。现在 --edge-accent-deep 保留同一个 alpha，
 *    hover 只是正常地暗 8%。这里用与 DSH Button primary 相同的 token 链
 *    （--dsw-alias-button-primary-fill → brand-primary；hover → --edge-accent-deep）
 *    复现并断言；onpaper（文字墨色替代）仍保持不透明。
 *
 * Usage: node test/plugin-page.test.js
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

const FRAME_CSS = `
html,body{height:100%;margin:0}
.T1_frame{position:relative;display:grid;grid-template-columns:200px 1fr;height:100vh;overflow:hidden;background:#101110}
.T1_sidebarCol{background:#101110;overflow:hidden}
.T1_centerCol{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:#0f1110}
.T1_mainPanel{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0}
.T1_page{display:flex;flex-direction:column;height:100%;box-sizing:border-box;padding:0 32px;background:transparent;color:#f5f5f0}
.T1_pageBar{position:relative;padding:24px 0 12px}
/* host sticky titlebar backdrop — the solid strip reported on the plugin page */
.T1_pageBar::before{content:'';position:absolute;inset:0;background:var(--dsw-alias-bg-base);z-index:-1}
.T1_schedulePage{background:var(--dsw-alias-bg-base)}
.T1_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#0b0c0b}
.T1_convScroll{flex:1;min-height:0;overflow-y:auto;padding:12px 20px}
`

const panelHtml = (kind) => kind === 'schedules'
  ? `<section class="T1_page T1_schedulePage" data-schedule-page><div class="T1_pageBar"><h1>自动化任务</h1></div><p>任务列表</p></section>`
  : `<section class="T1_page" data-plugin-panel><div class="T1_pageBar" data-plugin-bar><h1>插件</h1><button id="addPlugin" class="testPrimary">添加插件</button></div><p>已安装插件列表</p></section>`

const CONV_HTML = `<div class="T1_root" data-phase="active"><div class="T1_convScroll" data-conversation-scroll><p>conversation transcript</p></div></div>`
const PANEL_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${FRAME_CSS}</style></head>
<body data-ds-dark-theme>
<div class="T1_frame" id="frame">
  <div class="T1_sidebarCol" data-slot="sidebar"><div style="padding:12px">sidebar</div></div>
  <div class="T1_centerCol" id="centerCol">
    <div class="T1_mainPanel" id="mainPanel" data-global-panel="true">${panelHtml('plugins')}</div>
  </div>
</div>
</body></html>`

const TUNE_CSS = FRAME_CSS + `
.testPrimary{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border:0;border-radius:0;
  background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-size:13px}
.testPrimary:hover{background:var(--dsw-alias-button-primary-hover)}
`
const TUNE_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${TUNE_CSS}</style>
<style>body{--dsw-alias-button-primary-fill:var(--dsw-alias-brand-primary);--dsw-alias-label-primary-foreground:#0f1115}</style>
</head><body data-ds-dark-theme>
<div class="T1_frame" id="frame">
  <div class="T1_sidebarCol"><div style="padding:12px">sidebar</div></div>
  <div class="T1_centerCol" id="centerCol">
    <div class="T1_mainPanel" id="mainPanel">${CONV_HTML}
      <div style="position:absolute;top:20px;right:20px"><button id="addPlugin" class="testPrimary">添加插件</button></div>
    </div>
  </div>
</div>
</body></html>`

async function openPage(browser, html) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(html) })
  await browser.until("document.querySelector('#centerCol') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
}

async function boot(browser, html, prefs) {
  await openPage(browser, html)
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

const VIDEO_STATE = `(() => {
  const frame = document.getElementById('frame')
  const col = document.getElementById('centerCol')
  const probe = document.createElement('div')
  probe.style.background = 'var(--dsw-alias-bg-base)'
  probe.style.position = 'absolute'; probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const base = getComputedStyle(probe).backgroundColor
  probe.remove()
  const clip = document.querySelector('[data-endfield-video-clip]')
  return {
    exists: document.querySelector('[data-endfield-video]') !== null,
    clips: document.querySelectorAll('[data-endfield-video-clip]').length,
    host: frame.hasAttribute('data-endfield-video-host'),
    htmlOn: document.documentElement.hasAttribute('data-endfield-video-on'),
    panelMarker: document.documentElement.hasAttribute('data-endfield-video-panel'),
    colBg: getComputedStyle(col).backgroundColor,
    bgBase: base,
    titleBg: document.querySelector('.T1_pageBar') ? getComputedStyle(document.querySelector('.T1_pageBar'), '::before').backgroundColor : null,
    pageBg: document.querySelector('.T1_page') ? getComputedStyle(document.querySelector('.T1_page')).backgroundColor : null,
    panel: window.__exports.__video.videoOnFirstLevelPanel(),
    phase: window.__exports.__video.videoPhase(),
    state: window.__exports.__video.videoPageState(),
    sameClip: window.__clip !== undefined && clip === window.__clip,
  }
})()`

;(async () => {
  const browser = await launch()
  try {
    /* ============ 1. first-level panels: keep video playing, make content solid ============ */
    await boot(browser, PANEL_PAGE, { enabled: '1', loader: '0', video: '1', videoSound: '0', watermark: '0', contour: '0', palette: 'valley' })
    const p0 = await browser.evaluate(VIDEO_STATE)
    await browser.evaluate("window.__clip = document.querySelector('[data-endfield-video-clip]')")
    if (p0.exists && p0.clips === 4 && p0.host && p0.htmlOn && p0.panel && p0.panelMarker && p0.phase !== 'idle') {
      pass('booted on the Plugins panel: the video layer is mounted and the panel marker is set (no teardown)')
    } else fail('video should be mounted + marked on the Plugins panel: ' + JSON.stringify(p0))
    if (p0.colBg !== 'rgba(0, 0, 0, 0)' && p0.colBg === p0.bgBase) {
      pass('Plugins panel: centre column is solid bg-base (' + p0.colBg + '), covering the video in the content area')
    } else fail('Plugins panel centre column not solid bg-base: ' + JSON.stringify({ colBg: p0.colBg, bgBase: p0.bgBase }))
    if (p0.titleBg && p0.titleBg !== 'rgba(0, 0, 0, 0)') pass('Plugins titlebar keeps its solid backdrop: ' + p0.titleBg)
    else fail('plugins titlebar not solid: ' + JSON.stringify(p0.titleBg))

    /* switch to a conversation: same layer, no remount, content transparent again */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.removeAttribute('data-global-panel')
      mp.innerHTML = ${JSON.stringify(CONV_HTML)}
    })()`)
    await browser.sleep(550)
    const c1 = await browser.evaluate(VIDEO_STATE)
    if (c1.exists && c1.clips === 4 && c1.host && c1.htmlOn && !c1.panel && c1.state === 'session' && !c1.panelMarker && c1.sameClip) {
      pass('back to a conversation: the SAME video layer stays mounted (no remount/reload), panel marker cleared')
    } else fail('conversation switch after panel wrong: ' + JSON.stringify(c1))
    if (c1.colBg === 'rgba(0, 0, 0, 0)') pass('conversation: centre column is transparent for the video again')
    else fail('conversation centre column still opaque: ' + JSON.stringify(c1.colBg))

    /* switch to the Schedules panel: layer stays, content becomes solid again */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.setAttribute('data-global-panel', 'true')
      mp.innerHTML = ${JSON.stringify(panelHtml('schedules'))}
    })()`)
    await browser.sleep(550)
    const s1 = await browser.evaluate(VIDEO_STATE)
    if (s1.exists && s1.clips === 4 && s1.host && s1.htmlOn && s1.panel && s1.panelMarker && s1.phase !== 'idle' && s1.sameClip) {
      pass('switching to the Schedules panel keeps the same video layer playing (no teardown, no remount)')
    } else fail('video layer not kept on Schedules: ' + JSON.stringify(s1))
    if (s1.colBg !== 'rgba(0, 0, 0, 0)' && s1.colBg === s1.bgBase) pass('Schedules panel: centre column restored to solid bg-base (' + s1.colBg + ')')
    else fail('Schedules centre column not solid: ' + JSON.stringify({ colBg: s1.colBg, bgBase: s1.bgBase }))
    if (s1.pageBg && s1.pageBg !== 'rgba(0, 0, 0, 0)') pass('Schedules page root keeps its host bg-base (opaque, no video behind): ' + s1.pageBg)
    else fail('Schedules page root not opaque: ' + JSON.stringify(s1.pageBg))

    /* and back to the conversation again: still the same layer */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.removeAttribute('data-global-panel')
      mp.innerHTML = ${JSON.stringify(CONV_HTML)}
    })()`)
    await browser.sleep(550)
    const c2 = await browser.evaluate(VIDEO_STATE)
    if (c2.exists && c2.host && c2.htmlOn && !c2.panel && !c2.panelMarker && c2.sameClip && c2.colBg === 'rgba(0, 0, 0, 0)') {
      pass('Schedules -> conversation: same video layer, transparent centre, marker cleared')
    } else fail('Schedules -> conversation state wrong: ' + JSON.stringify(c2))

    /* ================= 2. Add plugin hover: translucent accent must stay translucent ================= */
    await boot(browser, TUNE_PAGE, { enabled: '1', loader: '0', video: '0', watermark: '0', contour: '0', palette: 'valley' })
    await browser.evaluate(`(() => {
      window.__exports.__tune.tuneWrite('accent', 'hex', '#fff952')
      window.__exports.__tune.tuneWrite('accent', 'bright', 97)
      window.__exports.__tune.tuneWrite('accent', 'alpha', 79)
      window.__exports.__tune.syncTune()
    })()`)
    await browser.sleep(350)
    const tok = await browser.evaluate(`(() => {
      const cs = getComputedStyle(document.body)
      const btn = document.getElementById('addPlugin'); const b = getComputedStyle(btn)
      return { accent: cs.getPropertyValue('--edge-accent').trim(), deep: cs.getPropertyValue('--edge-accent-deep').trim(),
        onpaper: cs.getPropertyValue('--edge-accent-onpaper').trim(), rgb: cs.getPropertyValue('--edge-accent-rgb').trim(),
        bg: b.backgroundColor, fg: b.color }
    })()`)
    if (tok.accent === 'rgba(247, 242, 80, 0.790)' && tok.deep === 'rgba(227, 223, 74, 0.790)' && tok.onpaper === '#d3cf44') {
      pass('tuned accent (alpha 79): --edge-accent-deep keeps the same alpha; onpaper text ink stays opaque')
    } else fail('accent-derived tokens wrong: ' + JSON.stringify(tok))
    if (tok.bg === 'rgba(247, 242, 80, 0.79)') pass('Add plugin button rest state is the tuned translucent accent: ' + tok.bg)
    else fail('Add plugin rest background wrong: ' + JSON.stringify(tok.bg))
    const r = await browser.evaluate("(() => { const b = document.getElementById('addPlugin').getBoundingClientRect(); return { x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2) } })()")
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y })
    await browser.sleep(180)
    const hv = await browser.evaluate("(() => { const b = getComputedStyle(document.getElementById('addPlugin')); return { hover: document.getElementById('addPlugin').matches(':hover'), bg: b.backgroundColor, color: b.color } })()")
    if (hv.hover && hv.bg === 'rgba(227, 223, 74, 0.79)') {
      pass('Add plugin hover keeps alpha 0.79 and only deepens the hue (no opaque bright flash): ' + hv.bg)
    } else fail('Add plugin hover highlight wrong: ' + JSON.stringify(hv))
    const baseSum = 247 + 242 + 80, hoverSum = 227 + 223 + 74
    if (hoverSum < baseSum) pass('hover is darker than rest (correct hover direction)')
    else fail('hover not darker than rest: ' + JSON.stringify({ baseSum, hoverSum }))

    /* default (alpha 100) remains fully opaque: palette deep value untouched */
    await browser.evaluate("window.__exports.__tune.tuneReset(); window.__exports.__tune.syncTune()")
    await browser.sleep(200)
    const reset = await browser.evaluate("(() => { const cs = getComputedStyle(document.body); return { accent: cs.getPropertyValue('--edge-accent').trim(), deep: cs.getPropertyValue('--edge-accent-deep').trim() } })()")
    if (reset.deep === '#e8e000' && reset.accent === '#fff500') pass('reset tuning: palette --edge-accent-deep returns to opaque #e8e000 / #fff500 (no regression at alpha 100)')
    else fail('default accent-deep wrong after reset: ' + JSON.stringify(reset))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' plugin-page check(s) failed'); process.exit(1) }
  console.log('all plugin-page checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

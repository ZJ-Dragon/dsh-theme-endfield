/**
 * video-panel-continuity.test.js — v1.2.40：进入一级主面板再回来，视频不再重播；
 * 侧边栏继续显示并播放视频，只有一级界面（主面板/右栏/底栏/Windows caption 条）纯色。
 *
 * 机制：24-video-bg.js 不再在 [data-global-panel] 时 videoDestroy；视频层/相位/位置/音乐
 * 跨面板连续。JS 在 <html> 写 data-endfield-video-panel，theme.css 在该标记下把
 * _centerCol / _rightbarCol / _bottomRow 的背景恢复成 --dsw-alias-bg-base，并把 Windows
 * caption strip（frame::before）恢复成 sidebar-fill；左侧栏保持透明 → 视频可见。
 *
 * 这里用 Windows 形状 mock（data-windows-titlebar、padding frame + frame::before、
 * 圆角 centerCol、slot sidebar root + sidebar-fill、rightbar、bottomRow）验证：
 *   会话中：视频铺满；进插件页：同一 <video> 节点/相位/currentTime 不变、play() 不再
 *   被调用、主面板/右栏/底栏/caption 纯色、侧栏透明可见视频；回会话：同一节点仍在、
 *   内容区重新透明；进自动化任务页同理；视频关掉时标记与层正确清理。
 *
 * Usage: node test/video-panel-continuity.test.js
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
.T_frame{position:relative;display:grid;grid-template-columns:200px minmax(0,1fr) 120px;grid-template-rows:minmax(0,1fr) 20px;height:100vh;box-sizing:border-box;overflow:hidden;padding-top:32px;background:var(--dsw-specific-sidebar-fill)}
.T_frame::before{content:'';position:absolute;inset:0 0 auto;height:32px;background:var(--dsw-specific-sidebar-fill)}
.T_sidebarCol{grid-column:1;grid-row:1;min-width:0;overflow:hidden;background:var(--dsw-specific-sidebar-fill);border-right:.5px solid var(--dsw-alias-border-l3)}
.Sb_root{display:flex;flex-direction:column;height:100%;box-sizing:border-box;padding:6px 8px;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary);font-size:14px}
.Sb_row{padding:6px 8px;border-radius:6px}
.T_centerCol{grid-column:2;grid-row:1;min-width:0;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base);border-radius:16px 0 0 0}
.T_mainPanel{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0}
.T_rightbarCol{grid-column:3;grid-row:1;min-width:0;overflow:hidden;background:var(--dsw-alias-bg-base)}
.T_bottomRow{grid-column:1/-1;grid-row:2;min-width:0;min-height:0;overflow:auto;background:var(--dsw-alias-bg-base)}
.T_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}
.T_convScroll{flex:1;min-height:0;overflow-y:auto;padding:20px}
.T_page{display:flex;flex-direction:column;height:100%;box-sizing:border-box;padding:0 24px;background:transparent;color:var(--dsw-alias-label-primary)}
.T_pageBar{position:relative;padding:20px 0 10px}
.T_pageBar::before{content:'';position:absolute;inset:0;background:var(--dsw-alias-bg-base);z-index:-1}
.T_schedulePage{background:var(--dsw-alias-bg-base)}
`

const CONV_HTML = `<div class="T_root" data-phase="active"><div class="T_convScroll" data-conversation-scroll><p>conversation transcript</p></div></div>`
const pluginHtml = `<section class="T_page" data-plugin-panel><div class="T_pageBar"><h1>插件</h1></div><p>已安装插件列表</p></section>`
const scheduleHtml = `<section class="T_page T_schedulePage" data-schedule-page><div class="T_pageBar"><h1>自动化任务</h1></div><p>任务列表</p></section>`

const PAGE = `<!doctype html><html data-windows-titlebar><head><meta charset="utf-8"><style>${CSS}</style></head>
<body data-ds-dark-theme>
<div class="T_frame" id="frame">
  <div class="T_sidebarCol" id="sidebarCol">
    <div data-slot="sidebar" style="display:contents">
      <div class="Sb_root" id="sidebarRoot"><div class="Sb_row">会话</div><div class="Sb_row">插件</div></div>
    </div>
  </div>
  <div class="T_centerCol" id="centerCol">
    <div class="T_mainPanel" id="mainPanel">${CONV_HTML}</div>
  </div>
  <div class="T_rightbarCol" id="rightbarCol">right panel</div>
  <div class="T_bottomRow" id="bottomRow">bottom seat</div>
</div>
</body></html>`

const READ = `(() => {
  const bg = (id) => getComputedStyle(document.getElementById(id)).backgroundColor
  const probe = (expr) => {
    const d = document.createElement('div'); d.style.background = expr
    d.style.position = 'absolute'; d.style.visibility = 'hidden'; document.body.appendChild(d)
    const v = getComputedStyle(d).backgroundColor; d.remove(); return v
  }
  const frame = document.getElementById('frame')
  const clip = document.querySelector('[data-endfield-video-clip]')
  return {
    videoOn: document.documentElement.hasAttribute('data-endfield-video-on'),
    panelMarker: document.documentElement.hasAttribute('data-endfield-video-panel'),
    host: frame.hasAttribute('data-endfield-video-host'),
    layer: document.querySelector('[data-endfield-video]') !== null,
    clips: document.querySelectorAll('[data-endfield-video-clip]').length,
    sameClip: window.__clip !== null && clip === window.__clip,
    sameWrap: window.__wrap !== null && document.querySelector('[data-endfield-video]') === window.__wrap,
    phase: window.__exports.__video.videoPhase(),
    plays: window.__plays,
    center: bg('centerCol'), right: bg('rightbarCol'), bottom: bg('bottomRow'),
    sidebarCol: bg('sidebarCol'), sidebarRoot: bg('sidebarRoot'),
    frameBg: bg('frame'), caption: getComputedStyle(frame, '::before').backgroundColor,
    pageBg: document.querySelector('.T_page') ? getComputedStyle(document.querySelector('.T_page')).backgroundColor : null,
    titleBg: document.querySelector('.T_pageBar') ? getComputedStyle(document.querySelector('.T_pageBar'), '::before').backgroundColor : null,
    bgBase: probe('var(--dsw-alias-bg-base)'), sidebarFill: probe('var(--dsw-specific-sidebar-fill)'),
  }
})()`
const TRANSPARENT = 'rgba(0, 0, 0, 0)'

;(async () => {
  const browser = await launch()
  try {
    await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
    await browser.until("document.querySelector('#mainPanel') !== null")
    await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
    await browser.evaluate(CLIENT)
    await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
      window.__prefs = __endfieldSettingsScope({ enabled: '1', loader: '0', video: '1', videoSound: '0', watermark: '0', contour: '0', palette: 'valley' })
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
    await browser.sleep(550)

    /* snapshot the live video nodes and count any further play() calls */
    await browser.evaluate(`(() => {
      window.__clip = document.querySelector('[data-endfield-video-clip]')
      window.__wrap = document.querySelector('[data-endfield-video]')
      window.__phase = window.__exports.__video.videoPhase()
      window.__plays = 0
      HTMLMediaElement.prototype.play = function () { window.__plays += 1; return Promise.resolve() }
    })()`)

    const c0 = await browser.evaluate(READ)
    if (c0.videoOn && c0.layer && c0.clips === 4 && c0.phase !== 'idle' && c0.center === TRANSPARENT && c0.sidebarRoot === TRANSPARENT) {
      pass('conversation: video layer mounted, centre transparent, sidebar root transparent (video shows through)')
    } else fail('initial conversation state wrong: ' + JSON.stringify(c0))

    /* ---- enter the Plugins panel: same layer keeps playing; content goes solid ---- */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.setAttribute('data-global-panel', 'true')
      mp.innerHTML = ${JSON.stringify(pluginHtml)}
    })()`)
    await browser.sleep(500)
    const p = await browser.evaluate(READ)
    if (p.layer && p.host && p.videoOn && p.panelMarker && p.sameClip && p.sameWrap && p.phase === c0.phase && p.plays === 0) {
      pass('enter Plugins: same <video>/wrap stay mounted, phase ' + c0.phase + ' preserved, no play() call — no replay')
    } else fail('entering Plugins restarted or remounted video: ' + JSON.stringify({ p, c0phase: c0.phase }))
    if (p.sidebarCol === TRANSPARENT && p.sidebarRoot === TRANSPARENT && p.caption === p.sidebarFill) {
      pass('Plugins: sidebar stays transparent (video visible) and Windows caption strip becomes solid sidebar-fill')
    } else fail('Plugins sidebar/caption state wrong: ' + JSON.stringify({ sidebarCol: p.sidebarCol, sidebarRoot: p.sidebarRoot, caption: p.caption, sidebarFill: p.sidebarFill }))
    if (p.center === p.bgBase && p.right === p.bgBase && p.bottom === p.bgBase) {
      pass('Plugins: centre column, rightbar and bottom row all restored to solid bg-base (' + p.center + ')')
    } else fail('Plugins content surfaces not solid: ' + JSON.stringify({ center: p.center, right: p.right, bottom: p.bottom, bgBase: p.bgBase }))
    if (p.titleBg && p.titleBg !== TRANSPARENT) pass('Plugins titlebar backdrop remains solid: ' + p.titleBg)
    else fail('Plugins titlebar not solid: ' + JSON.stringify(p.titleBg))

    /* ---- back to conversation: same layer, no replay, content transparent again ---- */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.removeAttribute('data-global-panel')
      mp.innerHTML = ${JSON.stringify(CONV_HTML)}
    })()`)
    await browser.sleep(500)
    const c1 = await browser.evaluate(READ)
    if (c1.sameClip && c1.sameWrap && c1.phase === c0.phase && c1.plays === 0 && !c1.panelMarker && c1.videoOn) {
      pass('back to conversation: same layer, phase ' + c1.phase + ' still preserved, zero new play() calls — no replay')
    } else fail('returning from Plugins replayed video: ' + JSON.stringify({ c1, c0phase: c0.phase }))
    if (c1.center === TRANSPARENT && c1.right === TRANSPARENT && c1.bottom === TRANSPARENT && c1.caption === TRANSPARENT && c1.sidebarRoot === TRANSPARENT) {
      pass('back to conversation: centre/right/bottom/caption transparent again, sidebar still transparent')
    } else fail('conversation surfaces not transparent after return: ' + JSON.stringify(c1))

    /* ---- Schedules panel: same again, page root solid ---- */
    await browser.evaluate(`(() => {
      const mp = document.getElementById('mainPanel')
      mp.setAttribute('data-global-panel', 'true')
      mp.innerHTML = ${JSON.stringify(scheduleHtml)}
    })()`)
    await browser.sleep(500)
    const s = await browser.evaluate(READ)
    if (s.sameClip && s.sameWrap && s.phase === c0.phase && s.plays === 0 && s.panelMarker && s.center === s.bgBase && s.sidebarRoot === TRANSPARENT) {
      pass('Schedules panel: same layer keeps playing (no replay), centre solid, sidebar transparent + caption solid')
    } else fail('Schedules panel state wrong: ' + JSON.stringify(s))
    if (s.pageBg && s.pageBg !== TRANSPARENT && s.pageBg === s.bgBase) pass('Schedules page root opaque bg-base: ' + s.pageBg)
    else fail('Schedules page root not opaque: ' + JSON.stringify(s.pageBg))

    /* ---- video off while on a first-level panel: marker/teardown clean, sidebar returns to solid ---- */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(450)
    const off = await browser.evaluate(READ)
    if (!off.videoOn && !off.layer && !off.panelMarker && off.sidebarRoot === off.sidebarFill) {
      pass('video off on a panel: layer removed, panel marker cleared, sidebar root returns to solid sidebar-fill')
    } else fail('video-off cleanup wrong: ' + JSON.stringify(off))

    /* ---- video back on while still on the Schedules panel: remounts marked, content solid ---- */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '1')")
    await browser.sleep(500)
    const on = await browser.evaluate(READ)
    if (on.videoOn && on.layer && on.panelMarker && on.center === on.bgBase && on.sidebarRoot === TRANSPARENT && on.caption === on.sidebarFill) {
      pass('video re-enabled on a panel: layer mounts, marker set, content stays solid, sidebar transparent again')
    } else fail('video-on-on-panel state wrong: ' + JSON.stringify(on))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' video-panel-continuity check(s) failed'); process.exit(1) }
  console.log('all video-panel-continuity checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

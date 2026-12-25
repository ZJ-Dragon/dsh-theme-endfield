/**
 * video-windows-sidebar.test.js — Windows 上视频背景被左侧边栏遮挡的回归。
 *
 * 根因：SidebarRoot.module.css 在 .root 上画 background: var(--dsw-specific-sidebar-fill)，
 * 只有 :global([data-platform='darwin']) .root { background: transparent }（macOS 原生
 * vibrancy 用）。Windows 没有这条 darwin 规则：主题虽然清了 .sidebarCol 自身、会话列、
 * 右栏、标题栏 ::before 与 Windows 标题栏 probe，SidebarRoot 的内层 .root 仍是不透明的
 * sidebar-fill。视频层是 z-index:-1（位于所有 in-flow 内容之下），于是整块侧边栏把
 * 视频挡住；等高线没事是因为它的层是 z-index:0（会画在 in-flow 背景之上），而视频为了
 * 不盖住应用图标必须保持 -1，所以要在视频激活时把这一层背景清掉。
 *
 * 修复：仅当视频 host 存在时，把 sidebar slot 锚点（data-slot="sidebar"，display:contents）
 * 的直接子元素 SidebarRoot 根节点（class 后缀 _root）背景清成透明；嵌套的其它 *_root
 * 不受影响。普通（视频关）时仍保留宿主 sidebar-fill。
 *
 * Usage: node test/video-windows-sidebar.test.js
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
.T_frame{position:relative;display:grid;grid-template-columns:220px 1fr;grid-template-rows:minmax(0,1fr) auto;height:100vh;box-sizing:border-box;overflow:hidden;background:var(--dsw-alias-bg-base)}
.T_sidebarCol{grid-column:1;grid-row:1;min-width:0;overflow:hidden;background:var(--dsw-specific-sidebar-fill);border-right:.5px solid var(--dsw-alias-border-l3)}
.Sb_root{display:flex;flex-direction:column;height:100%;padding:6px 8px;box-sizing:border-box;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary);font-size:14px}
.Sb_collapsed{width:48px}
.Sb_brand{font-weight:600;padding:8px 4px}
.Sb_row{padding:6px 8px;border-radius:6px;background:var(--dsw-alias-interactive-bg-hover)}
.T_centerCol{grid-column:2;grid-row:1;min-width:0;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base)}
.T_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}
.T_convScroll{flex:1;min-height:0;overflow-y:auto;padding:20px}
/* Windows host shape: padded frame, caption strip painted by frame::before, rounded centre */
html[data-windows-titlebar] .T_frame { padding-top: 32px; background: var(--dsw-specific-sidebar-fill); }
html[data-windows-titlebar] .T_frame::before { content: ''; position: absolute; inset: 0 0 auto; height: 32px; background: var(--dsw-specific-sidebar-fill); }
html[data-windows-titlebar] .T_centerCol { background: var(--dsw-alias-bg-base); border-radius: 16px 0 0 0; }
html[data-windows-titlebar] .T_sidebarCol { border-right: none; }
`

const pageFor = (dark) => `<!doctype html><html data-windows-titlebar><head><meta charset="utf-8"><style>${CSS}</style></head>
<body ${dark ? 'data-ds-dark-theme' : ''}>
<!-- Windows shell title-bar colour probe (hidden span with inline sidebar-fill) -->
<span id="winProbe" style="position:absolute;width:1px;height:1px;overflow:hidden;background-color:var(--dsw-specific-sidebar-fill)"></span>
<div class="T_frame" id="frame">
  <div class="T_sidebarCol" id="sidebarCol">
    <div data-slot="sidebar" style="display:contents">
      <div class="Sb_root" id="sidebarRoot">
        <div class="Sb_brand">DeepSeek</div>
        <div class="Sb_row">会话</div>
        <div class="Sb_row">插件</div>
        <div class="Nested_root" id="nestedRoot" style="background:#123456;padding:4px">nested root</div>
      </div>
    </div>
  </div>
  <div class="T_centerCol" id="centerCol">
    <div class="T_root" data-phase="active">
      <div class="T_convScroll" data-conversation-scroll><p>conversation</p></div>
    </div>
  </div>
</div>
</body></html>`

async function boot(browser, dark) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(pageFor(dark)) })
  await browser.until("document.querySelector('#sidebarRoot') !== null")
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
  await browser.sleep(450)
}

const READ = `(() => {
  const bg = (el, pseudo) => getComputedStyle(el, pseudo || null).backgroundColor
  const probe = document.createElement('div')
  probe.style.background = 'var(--dsw-specific-sidebar-fill)'
  probe.style.position = 'absolute'; probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const fill = getComputedStyle(probe).backgroundColor
  probe.remove()
  return {
    videoOn: document.documentElement.hasAttribute('data-endfield-video-on'),
    videoLayer: document.querySelector('[data-endfield-video]') !== null,
    root: bg(document.getElementById('sidebarRoot')),
    col: bg(document.getElementById('sidebarCol')),
    frame: bg(document.getElementById('frame')),
    frameBefore: bg(document.getElementById('frame'), '::before'),
    center: bg(document.getElementById('centerCol')),
    nested: bg(document.getElementById('nestedRoot')),
    probe: bg(document.getElementById('winProbe')),
    fill,
  }
})()`

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

;(async () => {
  const browser = await launch()
  try {
    await boot(browser, true)
    const d = await browser.evaluate(READ)
    if (d.videoOn && d.videoLayer) pass('dark Windows fixture: video layer mounted, html video marker present')
    else fail('video layer not mounted in fixture: ' + JSON.stringify(d))
    if (d.root === TRANSPARENT) {
      pass('dark Windows + video: SidebarRoot inner root background is transparent (video visible through the sidebar)')
    } else fail('Windows sidebar root still opaque over video: ' + JSON.stringify({ root: d.root, fill: d.fill }))
    if (d.col === TRANSPARENT && d.center === TRANSPARENT && d.frame === TRANSPARENT && d.frameBefore === TRANSPARENT) {
      pass('existing clears still hold: sidebar column, frame, frame::before and centre column transparent')
    } else fail('background clears incomplete: ' + JSON.stringify({ col: d.col, center: d.center, frame: d.frame, frameBefore: d.frameBefore }))
    if (d.probe === TRANSPARENT) pass('Windows titlebar probe reports transparent to setTitleBarOverlay')
    else fail('Windows titlebar probe still opaque: ' + JSON.stringify(d.probe))
    if (d.nested === 'rgb(18, 52, 86)') pass('nested *_root inside the sidebar keeps its own background (selector is scoped to the slot root)')
    else fail('nested root wrongly cleared: ' + JSON.stringify(d.nested))

    /* video off: the host sidebar fill must come back (normal Windows look) */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(400)
    const off = await browser.evaluate(READ)
    if (!off.videoOn && off.root === off.fill && off.fill !== TRANSPARENT) {
      pass('video off: SidebarRoot returns to the host sidebar-fill (' + off.fill + ')')
    } else fail('video off should restore sidebar fill: ' + JSON.stringify(off))

    /* video on again + collapsed rail */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '1')")
    await browser.sleep(450)
    await browser.evaluate("document.getElementById('sidebarRoot').classList.add('Sb_collapsed')")
    await browser.sleep(80)
    const back = await browser.evaluate(READ)
    if (back.videoOn && back.root === TRANSPARENT) pass('video on again (collapsed rail too): sidebar root transparent')
    else fail('collapsed/video-on state not transparent: ' + JSON.stringify(back))

    /* light scheme */
    await boot(browser, false)
    const l = await browser.evaluate(READ)
    if (l.videoOn && l.root === TRANSPARENT && l.nested === 'rgb(18, 52, 86)') {
      pass('light + video: sidebar root transparent (no white block); nested root untouched')
    } else fail('light video sidebar wrong: ' + JSON.stringify(l))
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(400)
    const lo = await browser.evaluate(READ)
    if (lo.root === lo.fill && lo.fill !== TRANSPARENT) pass('light, video off: host sidebar fill retained (' + lo.fill + ')')
    else fail('light plain sidebar fill missing: ' + JSON.stringify(lo))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' video-windows-sidebar check(s) failed'); process.exit(1) }
  console.log('all video-windows-sidebar checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

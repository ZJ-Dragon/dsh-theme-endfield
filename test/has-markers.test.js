/**
 * has-markers.test.js — the theme must ship ZERO CSS :has() selectors.
 *
 * WHY. A performance audit on 2026-12-18 measured the theme's :has() rules as
 * the dominant interaction cost: appending transcript tokens for 3s on a
 * ~1100-node mock DOM cost 0.888s of RecalcStyleDuration with the full theme
 * stylesheet vs 0.012s with no theme and 0.028s once every :has() rule was
 * removed. Chromium invalidates/re-matches the ancestor chain for the whole
 * :has family on each mutation, so removing any single group did not help —
 * all of them had to go.
 *
 * WHAT REPLACED THEM. The JS that mounts a layer / observes the page now writes
 * explicit marker attributes, and the stylesheet matches those:
 *   [class*='_frame']:has(> [data-endfield-video])   -> [data-endfield-video-host] (+ html[data-endfield-video-on])
 *   [class*='_frame']:has(> [data-endfield-contour]) -> [data-endfield-contour-host] (+ html[data-endfield-contour-on])
 *   [class$='_root']:has(> [data-endfield-watermark]) -> [data-endfield-watermark-host]
 *   body:has([data-approval-key])                     -> body[data-endfield-approval-open]
 *   [role=presentation]:has(> _confirmation dialog)   -> [data-endfield-confirmation-layer]
 *   _headerActions _label:has(> svg)                  -> [data-endfield-preset-chip]
 *
 * This test pins: (1) the delivered bundle and stylesheet contain no :has( at
 * all; (2) every marker is written while its feature is on and removed when the
 * feature/layer goes away (no stale state); (3) the marker rules still produce
 * the same computed effects (isolation, transparent frame fills) as the old
 * :has rules.
 *
 * Usage: node test/has-markers.test.js
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { launch } = require(path.join(__dirname, 'fixtures', 'chrome-cdp.js'))
const { BROWSER_SETTINGS_SCOPE_SNIPPET } = require(path.join(__dirname, 'fixtures', 'settings-scope.browser.js'))

const ROOT = path.resolve(__dirname, '..')
const CLIENT = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')
const SOURCE_CSS = fs.readFileSync(path.join(ROOT, 'src/styles/theme.css'), 'utf8')

let failures = 0
const pass = (m) => console.log('ok    ' + m)
const fail = (m) => { console.error('FAIL  ' + m); failures++ }

/* ---------- 1. static: zero :has() in shipped CSS / bundle ---------- */
if (SOURCE_CSS.includes(':has(')) fail('src/styles/theme.css still contains :has(')
else pass('src/styles/theme.css contains no :has() selectors')
if (CLIENT.includes(':has(')) fail('client.js still contains :has( — the CSS bundle is embedded in it')
else pass('client.js contains no :has() selectors')

const BASE_CSS = `
html,body{height:100%;margin:0}
body{--dsw-alias-bg-base:#101110;--dsw-alias-bg-layer-1:#181a18;--dsw-alias-label-primary:#f5f5f0;--dsw-alias-label-secondary:#4a4c48;--dsw-alias-label-tertiary:#898d89;--dsw-alias-border-l1:#343633;--dsw-alias-border-l2:#4a4d49;--dsw-alias-bg-overlay:#1c1e1c;--dsw-specific-sidebar-fill:#101110;--dsw-specific-input-major:#181a18}
.x_frame{position:relative;display:grid;grid-template-columns:220px 1fr;height:100vh;overflow:hidden;background:rgb(1,2,3)}
.x_sidebarCol{background:var(--dsw-specific-sidebar-fill);overflow:hidden}
.x_centerCol{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:rgb(4,5,6)}
.x_header{flex:none;height:52px;display:flex;align-items:center;padding:0 20px}
.x_headerActions{display:flex;gap:8px;align-items:center}
.x_label{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:rgb(200,200,200);color:rgb(90,90,90)}
.x_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:rgb(7,8,9)}
.x_convScroll{flex:1;min-height:0;overflow-y:auto;padding:12px 20px}
.x_composerSeat{flex:none;padding:8px 20px 16px}
.presentation{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px}
.k_dialog{width:380px;background:#1c1e1c;color:#f5f5f0;padding:20px}
[data-approval-key]{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.5)}
.bandCard{width:300px;height:80px;background:#f5f5f0}
`

/* ---------- 2. watermark + approval + confirmation + preset chip ---------- */
const MARKERS_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
<body data-ds-dark-theme>
<div class="x_frame">
  <div class="x_sidebarCol" data-slot="sidebar"><div style="padding:12px">rows</div></div>
  <div class="x_centerCol">
    <header class="x_header"><div class="x_headerActions">
      <span class="x_label" id="chip"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>创造模式</span>
      <span class="x_label" id="plain">Jobs</span>
    </div></header>
    <div class="x_root" data-phase="active">
      <div class="x_convScroll" data-conversation-scroll><div data-chat-flow><p>transcript</p></div></div>
      <div class="x_composerSeat" data-composer-seat></div>
    </div>
  </div>
</div>
<div data-approval-key id="band"><div class="bandCard"></div></div>
<div class="presentation" role="presentation" id="layer"><div role="dialog" class="k_dialog k_confirmation" id="confirm">确认启用完全权限？</div></div>
</body></html>`

const MARKERS_READ = `(() => {
  const root = document.querySelector('.x_root')
  const layer = document.getElementById('layer')
  const chip = document.getElementById('chip')
  const plain = document.getElementById('plain')
  const rootCs = getComputedStyle(root)
  return {
    watermark: {
      el: document.querySelector('[data-endfield-watermark]') !== null,
      host: root.hasAttribute('data-endfield-watermark-host'),
      isolation: rootCs.isolation,
      position: rootCs.position,
    },
    approvalOpen: document.body.hasAttribute('data-endfield-approval-open'),
    confirmationLayer: layer.hasAttribute('data-endfield-confirmation-layer'),
    chip: chip.hasAttribute('data-endfield-preset-chip'),
    chipBg: getComputedStyle(chip).backgroundColor,
    plain: plain.hasAttribute('data-endfield-preset-chip'),
    plainBg: getComputedStyle(plain).backgroundColor,
  }
})()`

/* ---------- 3. video / contour host markers ---------- */
const LAYER_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
<body data-ds-dark-theme>
<div class="x_frame" id="frame">
  <div class="x_sidebarCol" data-slot="sidebar"><div style="padding:12px">rows</div></div>
  <div class="x_centerCol" id="col">
    <div class="x_root" data-phase="active">
      <div class="x_convScroll" data-conversation-scroll><div data-chat-flow><p>transcript</p></div></div>
    </div>
  </div>
</div>
</body></html>`

async function boot(browser, html, prefs) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(html) })
  await browser.until("document.querySelector('.x_centerCol') !== null")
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
          for (var k in tokens) { try { document.body.style.setProperty(k, tokens[k][scheme]) } catch (e) {} }
          return function () {}
        } }
        return undefined
      },
      effect: function (f) { return f() },
    })
  `)
  await browser.sleep(350)
}

;(async () => {
  const browser = await launch()
  try {
    /* ============ A. watermark + approval + confirmation + preset chip ============ */
    await boot(browser, MARKERS_PAGE, { enabled: '1', loader: '0', video: '0', contour: '0', watermark: '1', watermarkPersist: '1' })
    const a = await browser.evaluate(MARKERS_READ)
    if (a.watermark.el && a.watermark.host && a.watermark.isolation === 'isolate' && a.watermark.position === 'relative') {
      pass('watermark: host marker written and isolation+position applied without :has')
    } else fail('watermark marker/effect wrong: ' + JSON.stringify(a.watermark))
    if (a.approvalOpen) pass('approval panel present -> body[data-endfield-approval-open] set')
    else fail('approval marker missing')
    if (a.confirmationLayer) pass('risk-confirmation dialog -> presentation parent marked')
    else fail('confirmation-layer marker missing')
    if (a.chip && !a.plain) pass('preset-chip marker set only on the header label with a direct <svg>')
    else fail('preset-chip marker wrong: ' + JSON.stringify({ chip: a.chip, plain: a.plain }))
    if (a.chipBg === 'rgb(255, 245, 0)' && a.plainBg !== 'rgb(255, 245, 0)') {
      pass('preset chip still painted with the accent; the plain label is untouched')
    } else fail('preset chip paint wrong: ' + JSON.stringify({ chipBg: a.chipBg, plainBg: a.plainBg }))

    /* Teardown: removing the approval panel + dialog must clear their markers, and a
       label that loses its direct <svg> must drop the chip marker; the watermark
       host marker stays while the mark is mounted. */
    await browser.evaluate(`(() => {
      document.getElementById('band').remove()
      document.getElementById('confirm').remove()
      const chip = document.getElementById('chip')
      chip.removeChild(chip.querySelector('svg'))
      document.body.appendChild(document.createElement('span'))
    })()`)
    await browser.sleep(250)
    const cleared = await browser.evaluate(MARKERS_READ)
    if (!cleared.approvalOpen && !cleared.confirmationLayer) {
      pass('markers clear when the approval / confirmation panels unmount (no stale body/layer attrs)')
    } else fail('stale markers after removal: ' + JSON.stringify({ approvalOpen: cleared.approvalOpen, confirmationLayer: cleared.confirmationLayer }))
    if (!cleared.chip && cleared.watermark.host) {
      pass('preset-chip marker updates when the label loses its icon; watermark marker persists')
    } else fail('marker update/cleanup wrong: ' + JSON.stringify({ chip: cleared.chip, wmHost: cleared.watermark.host }))

    /* ============ B. video host markers + cleanup ============ */
    await boot(browser, LAYER_PAGE, { enabled: '1', loader: '0', video: '1', videoSound: '0', contour: '0', watermark: '0' })
    const v = await browser.evaluate(`(() => {
      const frame = document.getElementById('frame')
      const col = document.getElementById('col')
      const root = document.querySelector('.x_root')
      return {
        mounted: document.querySelector('[data-endfield-video]') !== null,
        host: frame.hasAttribute('data-endfield-video-host'),
        htmlOn: document.documentElement.hasAttribute('data-endfield-video-on'),
        frameBg: getComputedStyle(frame).backgroundColor,
        colBg: getComputedStyle(col).backgroundColor,
        rootBg: getComputedStyle(root).backgroundColor,
      }
    })()`)
    if (v.mounted && v.host && v.htmlOn && v.frameBg === 'rgba(0, 0, 0, 0)' && v.colBg === 'rgba(0, 0, 0, 0)' && v.rootBg === 'rgba(0, 0, 0, 0)') {
      pass('video: frame + html markers written; opaque frame/centerCol fills are cleared without :has')
    } else fail('video marker/effect wrong: ' + JSON.stringify(v))
    const vAfter = await browser.evaluate(`(() => {
      window.__exports.__video.videoDestroy()
      return {
        host: document.getElementById('frame').hasAttribute('data-endfield-video-host'),
        htmlOn: document.documentElement.hasAttribute('data-endfield-video-on'),
        layer: document.querySelector('[data-endfield-video]') !== null,
      }
    })()`)
    if (!vAfter.host && !vAfter.htmlOn && !vAfter.layer) pass('video: host + html markers removed when the layer tears down')
    else fail('video markers leaked after destroy: ' + JSON.stringify(vAfter))

    /* ============ C. contour host markers + teardown via pref toggle ============ */
    await boot(browser, LAYER_PAGE, { enabled: '1', loader: '0', video: '0', contour: '1', watermark: '0' })
    const c = await browser.evaluate(`(() => {
      const frame = document.getElementById('frame')
      const root = document.querySelector('.x_root')
      return {
        mounted: document.querySelector('[data-endfield-contour]') !== null,
        host: frame.hasAttribute('data-endfield-contour-host'),
        htmlOn: document.documentElement.hasAttribute('data-endfield-contour-on'),
        frameBg: getComputedStyle(frame).backgroundColor,
        rootBg: getComputedStyle(root).backgroundColor,
      }
    })()`)
    if (c.mounted && c.host && c.htmlOn && c.frameBg === 'rgba(0, 0, 0, 0)' && c.rootBg === 'rgba(0, 0, 0, 0)') {
      pass('contour: frame + html markers written; opaque frame/column fills are cleared without :has')
    } else fail('contour marker/effect wrong: ' + JSON.stringify(c))
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-contour', '0')")
    await browser.sleep(300)
    const cAfter = await browser.evaluate(`(() => ({
      host: document.getElementById('frame').hasAttribute('data-endfield-contour-host'),
      htmlOn: document.documentElement.hasAttribute('data-endfield-contour-on'),
      layer: document.querySelector('[data-endfield-contour]') !== null,
    }))()`)
    if (!cAfter.host && !cAfter.htmlOn && !cAfter.layer) pass('contour: host + html markers removed when contour is switched off')
    else fail('contour markers leaked after teardown: ' + JSON.stringify(cAfter))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' has-marker check(s) failed'); process.exit(1) }
  console.log('all has-marker checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

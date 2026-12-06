/**
 * composer-stroke.test.js — the composer card must ship WITHOUT its 1px input
 * stroke.
 *
 * DSH draws the stroke as an elevation hairline: the composer card sets
 * `--dsw-elevation-stroke-color: var(--dsw-alias-border-l2)` and the
 * `--dsw-elevation-soft` shadow paints it. The theme's requested look is a
 * borderless input box, so client.js must force that variable transparent —
 * including the glass tier, which otherwise paints it with --edge-glass-edge.
 *
 * The fixture reproduces the real mechanism (a candidate stroke colour + a
 * box-shadow that consumes it) instead of asserting a CSS string, so the test
 * fails if the rule stops overriding the app's own value.
 *
 * Usage: node test/composer-stroke.test.js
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
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-label-primary:#101110;
    --dsw-alias-border-l2:#b6b8b3;--dsw-alias-bg-layer-1:#f2f2ec}
  .C_frame{position:relative;height:100%;background:#e8e8e2;display:grid;grid-template-columns:220px 1fr;overflow:hidden}
  .C_centerCol{display:flex;flex-direction:column;overflow:hidden;min-width:0;background:#e8e8e2}
  .C_root{position:relative;flex:1;background:#e8e8e2}
  .C_sidebarCol{background:#f2f2ec}
  /* The app's real stroke mechanism: a candidate colour consumed by the shadow. */
  [data-composer-card]{
    width:420px;height:80px;margin:12px auto;background:var(--dsw-specific-input-major,#f2f2ec);
    --dsw-elevation-stroke-color:var(--dsw-alias-border-l2);
    box-shadow:0 0 0 1px var(--dsw-elevation-stroke-color), 0 8px 24px rgba(0,0,0,.12);
  }
</style></head><body>
  <div class="C_frame"><div class="C_sidebarCol"></div>
    <div class="C_centerCol">
      <div class="C_root" data-phase="hero"></div>
      <div data-composer-card id="card"></div>
    </div>
  </div></body></html>`

async function boot(browser, values) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('[data-composer-card]') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__prefs = __endfieldSettingsScope(${JSON.stringify(values || {})});
    window.__exports = window.__MOD__.factory(() => null);
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder;
        if (n === 'theme') return { overrideTokens: function () { return function () {} } };
        return undefined;
      },
      effect: function (f) { var d = f(); if (typeof d === 'function') window.__dispose = d; return d; }
    })
  `)
  await browser.sleep(250)
}

const readCard = "(() => { const el = document.querySelector('[data-composer-card]'); const cs = getComputedStyle(el); return { stroke: cs.getPropertyValue('--dsw-elevation-stroke-color').trim(), shadow: cs.boxShadow, bg: cs.backgroundColor }; })()"

;(async () => {
  const browser = await launch()
  try {
    // theme ON: stroke forced transparent, fill and soft shadow survive
    await boot(browser, { enabled: '1' })
    const on = await browser.evaluate(readCard)
    if (on.stroke === 'transparent') pass('composer input stroke is cancelled (elevation stroke variable → transparent)')
    else fail('composer stroke still painted: ' + JSON.stringify(on))
    if (!/rgba\(0, 0, 0, 0\)[^,]*,/.test(on.shadow) || /rgb\(182, 184, 179\)/.test(on.shadow)) {
      fail('composer box-shadow still contains the hairline: ' + JSON.stringify(on))
    } else {
      pass('the elevation hairline in box-shadow is transparent; the soft shadow stays')
    }
    if (on.bg !== 'rgba(0, 0, 0, 0)') pass('the input fill stays (only the stroke was removed)')
    else fail('composer card lost its fill: ' + JSON.stringify(on))

    // glass tier: it re-colours the stroke with --edge-glass-edge, must still be cancelled
    await browser.evaluate("document.body.setAttribute('data-endfield-glass','strong'); window.__exports.__tune && 0")
    await browser.sleep(80)
    const glass = await browser.evaluate(readCard)
    if (glass.stroke === 'transparent') pass('glass tier cannot bring the input stroke back')
    else fail('glass tier re-painted the input stroke: ' + JSON.stringify(glass))

    // theme OFF: the app's own stroke is untouched
    await boot(browser, { enabled: '0' })
    const off = await browser.evaluate(readCard)
    if (off.stroke === 'var(--dsw-alias-border-l2)' || off.stroke === '#b6b8b3') pass('with the theme off the app keeps its own stroke')
    else fail('theme-off should not touch the composer stroke: ' + JSON.stringify(off))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' composer-stroke check(s) failed'); process.exit(1) }
  console.log('all composer-stroke checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

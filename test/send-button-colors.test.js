/**
 * send-button-colors.test.js — DSH 0.3.0 regression: the send button must follow
 * the theme palette/tuning again.
 *
 * THE DEFECT. Until 0.2.x the send button's fill lived in the theme's body-token
 * block, which won by stylesheet order (the theme sheet is injected after the
 * app's). 0.3.0 inserts plugin styles through Solid's StyleSet, which PREPENDS
 * every new style tag to <head>, so the earlier-loaded design-platform sheet now
 * wins for equal specificity: `--dsw-alias-button-info-fill` fell back to
 * DeepSeek blue and the send key stopped following 谷地黄/武陵青/微调. The icon
 * colour rules were also scoped on composer seat/hero classes that the update
 * re-hashed; [data-composer-card] is the stable anchor the app declares.
 *
 * THE FIX UNDER TEST. The alias-token mappings now live in the theme's
 * overrideTokens layer, which the app's presenter writes INLINE on <body> — inline
 * beats any stylesheet whatever the injection order. The icon/hover rule gains
 * [data-composer-card] in its scope.
 *
 * The fixture deliberately appends the app-palette stylesheet AFTER the theme
 * mounts, reproducing the 0.3.0 cascade outcome instead of relying on the mock
 * page's own order. Three boots: light, dark, and theme OFF (the control proves
 * the fixture really is DeepSeek blue without the override layer).
 *
 * Usage: node test/send-button-colors.test.js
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

/* The app's real design-platform values for the send button in both schemes
   (0.3.0: fill = deepseek-500/400, hover one step, on-color = neutral-00). The
   page appends this sheet AFTER boot to model the 0.3.0 cascade. */
const LATE_APP_STYLE = `
  body { --dsw-alias-button-info-fill: #2f6fed; --dsw-alias-button-info-hover: #1d5bd6;
         --dsw-alias-label-on-color: #ffffff; --dsw-alias-state-business-primary: #2f6fed; }
  body[data-ds-dark-theme] { --dsw-alias-button-info-fill: #4d93f8; --dsw-alias-button-info-hover: #2f6fed;
         --dsw-alias-label-on-color: #ffffff; --dsw-alias-state-business-primary: #4d93f8; }
`

const pageFor = (dark) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-bg-layer-1:#f2f2ec;--dsw-alias-label-primary:#101110;
    --dsw-alias-label-tertiary:#757874;--dsw-alias-border-l1:#d8d9d5;--dsw-alias-border-l2:#b6b8b3;
    --dsw-alias-border-l4:#9a9d98;--dsw-alias-state-business-primary:#2f6fed;
    --dsw-alias-button-info-fill:#2f6fed;--dsw-alias-button-info-hover:#1d5bd6;--dsw-alias-label-on-color:#ffffff}
  body[data-ds-dark-theme]{--dsw-alias-bg-base:#101110;--dsw-alias-bg-layer-1:#181a18;--dsw-alias-label-primary:#f5f5f0;
    --dsw-alias-label-tertiary:#898d89;--dsw-alias-border-l1:#343633;--dsw-alias-border-l2:#4a4d49;
    --dsw-alias-border-l4:#5f6460;--dsw-alias-state-business-primary:#4d93f8;
    --dsw-alias-button-info-fill:#4d93f8;--dsw-alias-button-info-hover:#2f6fed;--dsw-alias-label-on-color:#ffffff}
  body{--dsw-alias-bg-overlay:#f2f2ec;--dsw-alias-label-secondary:#4a4c48;--dsw-alias-label-caption:#757874;
    --dsw-alias-bg-module-platform:#f2f2ec;--dsw-alias-interactive-bg-hover:rgba(0,0,0,.06)}
  /* The app's send control (InputBar.module.css .primary, 0.3.0) */
  .Zz_primary{display:grid;place-items:center;width:32px;height:32px;border:none;border-radius:999px;
    background:var(--dsw-alias-button-info-fill);color:var(--dsw-alias-label-on-color);cursor:pointer}
  .Zz_primary:hover:not(:disabled){background:var(--dsw-alias-button-info-hover)}
  .Zz_frame{height:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}
  .Zz_root{flex:1;background:var(--dsw-alias-bg-base)}
  .Zz_composerHero{display:flex;flex-direction:column;padding:8px;background:var(--dsw-alias-bg-layer-1)}
  [data-composer-card]{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px;
    min-height:96px;background:var(--dsw-specific-input-major,#f2f2ec)}
</style></head><body ${dark ? 'data-ds-dark-theme' : ''}>
  <div class="Zz_frame"><div class="Zz_root" data-phase="hero"></div>
    <div class="Zz_composerHero"><div data-composer-card id="card">
      <button class="Zz_primary" id="send" aria-label="Send">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M8 1 15 15 8 12 1 15Z" fill="currentColor"/></svg>
      </button>
    </div></div>
  </div></body></html>`

const READ = `(() => {
  const btn = document.querySelector('#send')
  const cs = getComputedStyle(btn)
  const bodyStyle = document.body.style
  const inline = (name) => bodyStyle.getPropertyValue(name).trim()
  return {
    bg: cs.backgroundColor,
    color: cs.color,
    inline: {
      fill: inline('--dsw-alias-button-info-fill'),
      hover: inline('--dsw-alias-button-info-hover'),
      business: inline('--dsw-alias-state-business-primary'),
    },
    computedBody: {
      fill: getComputedStyle(document.body).getPropertyValue('--dsw-alias-button-info-fill').trim(),
    },
  }
})()`

async function boot(browser, dark, enabled) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(pageFor(dark)) })
  await browser.until("document.querySelector('#send') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__tokens = null
    window.__prefs = __endfieldSettingsScope({ enabled: '${enabled ? '1' : '0'}', loader: '0', watermark: '0' })
    window.__MOD__.factory(() => null).apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder
        if (n === 'theme') return {
          overrideTokens: function (source, tokens) {
            window.__tokens = tokens
            /* Model the app presenter: inline-apply the active scheme's value on
               <body>. Inline wins over every stylesheet regardless of order. */
            var scheme = document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
            for (var name in tokens) {
              try { document.body.style.setProperty(name, tokens[name][scheme]) } catch (e) {}
            }
            return function () {}
          },
        }
        return undefined
      },
      effect: function (f) { var d = f(); return d },
    })
  `)
  await browser.sleep(220)
  /* 0.3.0 cascade: the app palette sheet is the winner among stylesheets. Append
     it AFTER the theme mounted so that is literally true in this page too. */
  await browser.evaluate(`(() => { const s = document.createElement('style'); s.id = 'late-app'; s.textContent = ${JSON.stringify(LATE_APP_STYLE)}; document.head.appendChild(s) })()`)
  await browser.sleep(120)
}

;(async () => {
  const browser = await launch()
  try {
    /* ---------- light: ink fill, white arrow ---------- */
    await boot(browser, false, true)
    const light = await browser.evaluate(READ)
    if (light.bg === 'rgb(16, 17, 16)' && light.color === 'rgb(255, 255, 255)') {
      pass('light: send button is ink-filled with a white arrow (theme), not DeepSeek blue')
    } else fail('light send button wrong: ' + JSON.stringify(light))
    if (light.inline.fill === '#101110' && light.inline.hover === '#2a2b28' && light.inline.business === '#101110') {
      pass('light: fill / hover / business tokens are written inline on <body> (order-proof seam)')
    } else fail('light token layer incomplete: ' + JSON.stringify(light.inline))

    /* ---------- dark: accent fill, ink arrow ---------- */
    await boot(browser, true, true)
    const dark = await browser.evaluate(READ)
    if (dark.bg === 'rgb(255, 245, 0)' && dark.color === 'rgb(16, 17, 16)') {
      pass('dark: send button follows the accent (signal yellow) with ink arrow')
    } else fail('dark send button wrong: ' + JSON.stringify(dark))
    if (dark.inline.fill === 'var(--edge-accent)' && dark.inline.hover === 'var(--edge-accent)') {
      pass('dark: tokens point at --edge-accent (palette + 颜色微调 re-resolve without re-registration)')
    } else fail('dark token layer incomplete: ' + JSON.stringify(dark.inline))

    /* ---------- theme OFF: the fixture really is the stock blue ---------- */
    await boot(browser, true, false)
    const off = await browser.evaluate(READ)
    if (off.bg === 'rgb(77, 147, 248)' && off.inline.fill === '') {
      pass('theme off: the stock DeepSeek blue is intact (the fixture is not vacuous)')
    } else fail('theme-off control wrong: ' + JSON.stringify(off))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' send-button colour check(s) failed'); process.exit(1) }
  console.log('all send-button colour checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

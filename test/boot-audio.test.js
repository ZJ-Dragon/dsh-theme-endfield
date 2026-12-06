/**
 * boot-audio.test.js — the page-load login voice (开机音频) must still fire.
 *
 * The voice is the one sound this theme plays through the HOST (a subprocess
 * player), not through the page, so it cannot be heard in a browser test. What
 * CAN regress silently is the page→host trigger:
 *
 *   1. the client fires exactly ONE POST /theme-endfield/audio/boot per load;
 *   2. it fires only after the authoritative settings section settled — before
 *      that the stored switch is unknown and the shipped default is OFF;
 *   3. the switch off means no request at all;
 *   4. the video background does not interfere: the trigger is independent of it.
 *
 * The host side (route → subprocess) is covered by audio-notify.test.js.
 *
 * Usage: node test/boot-audio.test.js
 */
'use strict'

const fs = require('fs')
const path = require('path')
const { launch } = require(path.join(__dirname, 'fixtures', 'chrome-cdp.js'))
const { BROWSER_SETTINGS_SCOPE_SNIPPET } = require(path.join(__dirname, 'fixtures', 'settings-scope.browser.js'))

const ROOT = path.resolve(__dirname, '..')
const CLIENT = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')

let failures = 0
const pass = (message) => console.log('ok    ' + message)
const fail = (message) => { console.error('FAIL  ' + message); failures++ }

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-label-primary:#101110}
  .B_frame{position:relative;height:100%;background:#e8e8e2;display:grid;grid-template-columns:220px 1fr;overflow:hidden}
  .B_centerCol{display:flex;flex-direction:column;overflow:hidden;min-width:0;background:#e8e8e2}
  .B_root{position:relative;flex:1;background:#e8e8e2}
  .B_sidebarCol{background:#f2f2ec}
</style></head><body>
  <div class="B_frame"><div class="B_sidebarCol"></div>
    <div class="B_centerCol"><div class="B_root" data-phase="hero"></div></div>
  </div></body></html>`

async function boot(browser, values, readyDelayMs) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('.B_root') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__bootPosts = [];
    window.fetch = function (url, options) {
      if (String(url).indexOf('/theme-endfield/audio/boot') >= 0) {
        window.__bootPosts.push({ url: String(url), body: options && options.body ? String(options.body) : '' });
      }
      return Promise.resolve({ json: function () { return Promise.resolve({ played: true }); } });
    };
    window.__prefs = __endfieldSettingsScope(${JSON.stringify(values || {})}, ${readyDelayMs ? JSON.stringify({ readyDelayMs }) : 'undefined'});
    window.__exports = window.__MOD__.factory(() => null);
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder;
        if (n === 'theme') return { overrideTokens: function () { return function () {} } };
        return undefined;
      },
      effect: function (f) { var d = f(); if (typeof d === 'function') window.__dispose = d; return d; }
    });
  `)
  await browser.sleep(700)
}

;(async () => {
  /* 1. switch on (section arrives late, like the real Host fetch): one POST */
  const browser = await launch()
  try {
    await boot(browser, { enabled: '1', bootAudio: '1', video: '0', contour: '0', watermark: '0' }, 250)
    const early = await browser.evaluate("window.__bootPosts.length")
    const posts = await browser.evaluate("JSON.stringify(window.__bootPosts)")
    const parsed = JSON.parse(posts)
    if (parsed.length === 1) pass('boot audio fires exactly one host request per page load (settled section)')
    else fail('expected exactly one boot-audio request, got ' + JSON.stringify(parsed))
    if (parsed.length === 1 && parsed[0].url === '/theme-endfield/audio/boot' && parsed[0].body === '{}') {
      pass('the request is the real page-load form (not a preview)')
    } else fail('boot-audio request shape wrong: ' + JSON.stringify(parsed))
    if (early === parsed.length) pass('the request waits for the settled settings section (no premature fire)')
    else fail('boot audio fired before the section settled')

    /* 2. with the video background ON the trigger must be unchanged */
    await boot(browser, { enabled: '1', bootAudio: '1', video: '1', videoSound: '0', contour: '0', watermark: '0' }, 250)
    const withVideo = await browser.evaluate("window.__bootPosts.length")
    if (withVideo === 1) pass('the video background does not interfere with the boot voice')
    else fail('boot audio did not fire with the video background on: ' + withVideo)

    /* 3. switch off: no request at all */
    await boot(browser, { enabled: '1', bootAudio: '0', video: '0', contour: '0', watermark: '0' }, 150)
    const off = await browser.evaluate("window.__bootPosts.length")
    if (off === 0) pass('boot audio off means no request')
    else fail('boot audio off still fired ' + off + ' request(s)')
  } finally {
    await browser.close()
  }

  console.log('')
  if (failures) { console.error(failures + ' boot-audio check(s) failed'); process.exit(1) }
  console.log('all boot-audio checks passed')
})().catch((error) => { console.error('FAIL  ' + (error && error.stack ? error.stack : error)); process.exit(1) })

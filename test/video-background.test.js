/**
 * video-background.test.js — the second background scheme (video) and its mask.
 *
 * The feature is a page-driven phase machine borrowed from
 * `Perses/EndFieldLOGIN`: A (crouch loop) on the new-session page, B (stand up)
 * → C (walk) on entering a conversation, and C → B_rev → A when returning to the
 * new-session page. This suite pins the parts that can silently rot:
 *
 *   1. the layer mounts INSIDE the app frame and every clip COVERS (no bars);
 *   2. the page state drives the phases, including the deferred-navigation rule
 *      (B / B_rev ignore input and remember it, exactly like the source player);
 *   3. 视频背景 / 等高线 / 水印 are mutually exclusive;
 *   4. the mask ships at 20% opacity and its colour/luminance are computed from
 *      the 06 调整 archive;
 *   5. the host serves the six media files with byte ranges.
 *
 * Usage: node test/video-background.test.js
 */
'use strict'

const fs = require('fs')
const path = require('path')
const { launch } = require(path.join(__dirname, 'fixtures', 'chrome-cdp.js'))
const { BROWSER_SETTINGS_SCOPE_SNIPPET } = require(path.join(__dirname, 'fixtures', 'settings-scope.browser.js'))

const ROOT = path.resolve(__dirname, '..')
const CLIENT = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')
const host = require(path.join(ROOT, 'index.js'))

let failures = 0
const pass = (message) => console.log('ok    ' + message)
const fail = (message) => { console.error('FAIL  ' + message); failures++ }

/* ------------------------------------------------------------------ *
 * 0. Host: the media route resolver
 * ------------------------------------------------------------------ */
{
  const keys = Object.keys(host.MEDIA_FILES)
  if (keys.length === 6 && host.MEDIA_FILES['video/A.mp4'] === 'video/mp4' && host.MEDIA_FILES['audio/rest.m4a'] === 'audio/mp4') {
    pass('media manifest lists the four clips and two music files')
  } else fail('media manifest wrong: ' + JSON.stringify(host.MEDIA_FILES))
  for (const key of keys) {
    const file = path.join(ROOT, 'media', key)
    if (!fs.existsSync(file) || fs.statSync(file).size < 1024) fail('media file missing or empty: ' + key)
  }
  const full = host.resolveMediaRequest('/theme-endfield/media/video/A.mp4')
  const ranged = host.resolveMediaRequest('/theme-endfield/media/video/A.mp4', 'bytes=0-99')
  const suffix = host.resolveMediaRequest('/theme-endfield/media/video/A.mp4', 'bytes=-100')
  const missing = host.resolveMediaRequest('/theme-endfield/media/video/nope.mp4')
  const traversal = host.resolveMediaRequest('/theme-endfield/media/../package.json')
  const tooFar = host.resolveMediaRequest('/theme-endfield/media/video/A.mp4', 'bytes=99999999-')
  const rangeOk = ranged.status === 206 && ranged.start === 0 && ranged.end === 99 && ranged.total > 1000
  const suffixOk = suffix.status === 206 && suffix.end === suffix.total - 1 && suffix.start === suffix.total - 100
  if (full.status === 200 && rangeOk) pass('media route: 200 full file, 206 byte range')
  else fail('media route range handling wrong: ' + JSON.stringify({ full, ranged }))
  if (suffixOk) pass('media route: suffix range (bytes=-100) keeps the file tail')
  else fail('media route suffix range wrong: ' + JSON.stringify(suffix))
  if (missing.status === 404 && traversal.status === 404 && tooFar.status === 416) {
    pass('media route: unknown path / traversal / out-of-range are refused')
  } else fail('media route refusal wrong: ' + JSON.stringify({ missing, traversal, tooFar }))
}

/* ------------------------------------------------------------------ *
 * 1. Page + boot helper
 * ------------------------------------------------------------------ */
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-bg-layer-1:#f2f2ec;--dsw-alias-label-primary:#101110;
    --dsw-alias-label-secondary:#4a4c48;--dsw-alias-border-l1:#d8d9d5}
  .Vid_frame{position:relative;height:100%;display:grid;grid-template-columns:220px 1fr;overflow:hidden;background:#e8e8e2}
  .Vid_centerCol{display:flex;flex-direction:column;overflow:hidden;min-width:0;background:#e8e8e2}
  .Vid_sidebarCol{background:#f2f2ec}
  .Vid_root{position:relative;flex:1;background:#e8e8e2}
  .Vid_composerSeat{height:90px;background:#e8e8e2}
</style></head><body>
  <div class="Vid_frame">
    <div class="Vid_sidebarCol">sidebar</div>
    <div class="Vid_centerCol">
      <div class="Vid_root" data-phase="hero"><div class="hero-head">hero</div></div>
      <div class="Vid_composerSeat">composer</div>
    </div>
  </div>
</body></html>`

async function boot(browser, values, options) {
  const opts = options || {}
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(PAGE) })
  await browser.until("document.querySelector('.Vid_root') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(`(() => {
    window.__audios = [];
    window.__vols = [];
    window.__seeks = [];
    window.__audioPlays = [];
    var OrigAudio = window.Audio;
    window.Audio = function (src) {
      var a = new OrigAudio(src);
      a.__src = String(src);
      a.__plays = 0;
      a.__pauses = 0;
      var p = a.play.bind(a);
      var q = a.pause.bind(a);
      a.play = function () { a.__plays++; window.__audioPlays.push({ src: a.__src.split('/').pop(), at: Date.now() }); if (window.__playSucceeds) return Promise.resolve(); return p(); };
      a.pause = function () { a.__pauses++; return q(); };
      Object.defineProperty(a, 'volume', {
        configurable: true,
        get: function () { return this.__vol === undefined ? 1 : this.__vol; },
        set: function (v) { this.__vol = v; window.__vols.push(Number(Number(v).toFixed(3))); },
      });
      Object.defineProperty(a, 'currentTime', {
        configurable: true,
        get: function () { return this.__t === undefined ? 0 : this.__t; },
        set: function (v) { this.__t = v; window.__seeks.push({ src: a.__src.split('/').pop(), value: v }); },
      });
      window.__audios.push(a);
      return a;
    };
    window.Audio.prototype = OrigAudio.prototype;
  })()`)
  await browser.evaluate(CLIENT)
  /* Load the client module (factory) SEPARATELY from applying it. DSH can load
     the module well before it mounts the plugin, and that gap is exactly what
     broke the first version of the startup delay: the old deadline ran from
     module evaluation, so it had already expired by mount time. `applyDelayMs`
     reproduces the gap so the test pins the corrected origin (first enabled
     sync / plugin start). */
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    /* createScopeAtApply models a real page load: the settings section is still
       'loading' while apply() runs, and only settles (readyDelayMs) afterwards.
       Deferring the scope to the apply step makes its ready timer start there. */
    window.__prefs = ${opts.createScopeAtApply === true ? 'null' : '__endfieldSettingsScope(' + JSON.stringify(values || {}) + ', { readyDelayMs: ' + (opts.readyDelayMs || 0) + ' })'};
    window.__playSucceeds = ${opts.playSucceeds === true};
    window.__setPhase = function (phase) {
      const root = document.querySelector('.Vid_root');
      root.setAttribute('data-phase', phase);
      const scrolls = document.querySelectorAll('[data-conversation-scroll]');
      for (const node of scrolls) node.remove();
      if (phase === 'active') {
        const scroll = document.createElement('div');
        scroll.setAttribute('data-conversation-scroll', '');
        root.appendChild(scroll);
      }
      document.body.appendChild(document.createElement('span'));
    };
    window.__exports = window.__MOD__.factory(() => null);
    window.__moduleAt = Date.now();
  `)
  if (opts.applyDelayMs) await browser.sleep(opts.applyDelayMs)
  await browser.evaluate(`
    if (!window.__prefs) window.__prefs = __endfieldSettingsScope(${JSON.stringify(values || {})}, { readyDelayMs: ${opts.readyDelayMs || 0} });
    window.__applyAt = Date.now();
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder;
        if (n === 'theme') return { overrideTokens: function () { return function () {} } };
        return undefined;
      },
      effect: function (f) { var d = f(); if (typeof d === 'function') window.__dispose = d; return d; }
    })
  `)
  await browser.sleep(260)
}

const clipOf = (phase) => `document.querySelector('[data-endfield-video-clip="${phase}"]')`
const hasOn = (phase) => `(() => { const c = ${clipOf(phase)}; return c !== null && c.hasAttribute('data-endfield-video-on') })()`

async function fireEnded(browser, phase) {
  await browser.evaluate(`(() => { const c = ${clipOf(phase)}; if (c !== null) c.dispatchEvent(new Event('ended')); })()`)
  await browser.sleep(80)
}

async function main() {
  /* ---------------- 2. hero page = A loop ---------------- */
  const browser = await launch()
  try {
    await boot(browser, { enabled: '1', video: '1', videoSound: '0', contour: '0', watermark: '0' })

    const mounted = await browser.evaluate("(() => { const w = document.querySelector('.Vid_frame > [data-endfield-video]'); return w !== null })()")
    if (mounted) pass('video layer mounts as a direct child of the app frame')
    else fail('video layer did not mount inside the app frame')

    const clips = await browser.evaluate("document.querySelectorAll('[data-endfield-video-clip]').length")
    const muted = await browser.evaluate("Array.prototype.every.call(document.querySelectorAll('[data-endfield-video-clip]'), (c) => c.muted && c.hasAttribute('playsinline'))")
    if (clips === 4 && muted) pass('four phase clips (A / B / B_rev / C) are present and muted')

    else fail('clips wrong: ' + JSON.stringify({ clips, muted }))

    /* COVER, not contain: both the wrapper and the visible clip must fill the
       frame, and object-fit must be cover so no aspect ratio can letterbox. */
    const cover = await browser.evaluate(`(() => {
      const frame = document.querySelector('.Vid_frame').getBoundingClientRect();
      const wrap = document.querySelector('[data-endfield-video]').getBoundingClientRect();
      const clip = ${clipOf('A')};
      const box = clip.getBoundingClientRect();
      const fit = getComputedStyle(clip).objectFit;
      return {
        fit,
        wrapFull: Math.abs(wrap.width - frame.width) < 1 && Math.abs(wrap.height - frame.height) < 1,
        clipFull: Math.abs(box.width - frame.width) < 1 && Math.abs(box.height - frame.height) < 1,
      };
    })()`)
    if (cover.fit === 'cover' && cover.wrapFull && cover.clipFull) pass('the footage covers the whole frame (object-fit: cover, no letterbox)')
    else fail('video does not cover the frame: ' + JSON.stringify(cover))

    const stacking = await browser.evaluate(`(() => {
      const wrap = document.querySelector('[data-endfield-video]');
      const frame = document.querySelector('.Vid_frame');
      const clip = document.querySelector('[data-endfield-video-clip][data-endfield-video-on]');
      const mask = document.querySelector('[data-endfield-video-mask]');
      const wrapCs = getComputedStyle(wrap);
      return {
        frameIsolation: getComputedStyle(frame).isolation,
        wrapIsolation: wrapCs.isolation,
        wrapZ: wrapCs.zIndex,
        clipZ: getComputedStyle(clip).zIndex,
        maskZ: mask === null ? null : getComputedStyle(mask).zIndex,
        maskTransform: mask === null ? null : getComputedStyle(mask).transform,
      };
    })()`)
    if (stacking.frameIsolation === 'isolate' && stacking.wrapZ === '-1' && stacking.wrapIsolation === 'isolate'
      && stacking.clipZ === '0' && stacking.maskZ === '2' && stacking.maskTransform !== 'none') {
      pass('video paints below ALL app content (frame stacking context + z-index -1) and the mask above the clip')
    } else fail('video stacking is not explicit: ' + JSON.stringify(stacking))

    const surface = await browser.evaluate(`(() => {
      const center = document.querySelector('.Vid_centerCol');
      return { background: getComputedStyle(center).backgroundColor };
    })()`)
    if (surface.background === 'rgba(0, 0, 0, 0)' || surface.background === 'transparent') {
      pass('the conversation column surface is cleared so the footage shows in sessions')
    } else fail('conversation column still paints an opaque surface over the video: ' + JSON.stringify(surface))

    const srcs = await browser.evaluate("Array.prototype.map.call(document.querySelectorAll('[data-endfield-video-clip]'), (c) => c.getAttribute('src'))")
    const srcsOk = srcs.every((src) => src.startsWith('/theme-endfield/media/video/'))
    if (srcsOk) pass('clips load from the host media route')
    else fail('clip sources wrong: ' + JSON.stringify(srcs))

    const hero = await browser.evaluate("window.__exports.__video.videoPhase()")
    const heroOn = await browser.evaluate(hasOn('A'))
    if (hero === 'A' && heroOn) pass('new-session page starts (and stays) on the A loop')
    else fail('hero phase wrong: ' + JSON.stringify({ hero, heroOn }))

    /* ---------------- 3. the mask ---------------- */
    const maskStyle = await browser.evaluate(`(() => {
      const mask = document.querySelector('[data-endfield-video-mask]');
      if (mask === null) return null;
      const parts = getComputedStyle(mask).getPropertyValue('--edge-video-mask').trim();
      return { background: getComputedStyle(mask).backgroundColor, hasVar: parts !== '' };
    })()`)
    const maskAlpha = maskStyle === null ? NaN : Number((String(maskStyle.background).match(/rgba?\([^)]*?,\s*([0-9.]+)\s*\)/) || [])[1])
    if (maskStyle !== null && maskStyle.hasVar && Math.abs(maskAlpha - 0.2) < 0.002) {
      pass('mask sits above the footage at 20% opacity by default')
    } else fail('mask wrong: ' + JSON.stringify({ maskStyle, maskAlpha }))

    /* ---------------- 3b. dark scheme = inverted footage only ---------------- */
    const invert = await browser.evaluate(`(() => {
      const clip = document.querySelector('[data-endfield-video-clip][data-endfield-video-on]');
      const mask = document.querySelector('[data-endfield-video-mask]');
      const ui = document.querySelector('.hero-head');
      const read = () => ({
        clip: getComputedStyle(clip).filter,
        mask: mask === null ? null : getComputedStyle(mask).filter,
        ui: ui === null ? null : getComputedStyle(ui).filter,
      });
      const light = read();
      document.body.setAttribute('data-ds-dark-theme', '');
      const dark = read();
      document.body.removeAttribute('data-ds-dark-theme');
      const back = read();
      return { light, dark, back };
    })()`)
    if (invert.light.clip === 'none' && invert.dark.clip === 'invert(1)' && invert.back.clip === 'none') {
      pass('dark scheme inverts the footage and light restores it (no reload, no playback sync)')
    } else fail('footage does not follow the color scheme: ' + JSON.stringify(invert))
    if (invert.dark.mask === 'none' && invert.light.mask === 'none' && invert.dark.ui === 'none') {
      pass('the mask and the app UI are NOT inverted with the footage')
    } else fail('inversion leaked outside the footage: ' + JSON.stringify(invert))

    /* ---------------- 3c. DSH startup: music waits 1.2s for the boot voice ---------------- */
    {
      const delayBrowser = await launch()
      try {
        /* The real page load runs apply() while settings are still 'loading' (video
           reads as default-off there); the video mounts on the settle reconcile.
           This used to wipe the startup fade/delay state, so the assertions below
           pin the corrected behaviour (see the WHY note in 24-video-bg.js). */
        await boot(delayBrowser, { enabled: '1', video: '1', videoSound: '1', contour: '0', watermark: '0' }, { applyDelayMs: 900, playSucceeds: true, readyDelayMs: 300, createScopeAtApply: true })
        const early = await delayBrowser.evaluate("JSON.stringify(window.__audioPlays.filter((p) => p.src === 'loop.m4a'))")
        if (early === '[]') pass('startup: no background music inside the first ~260ms (boot voice has the floor)')
        else fail('background music started before the 1.5s startup delay elapsed: ' + early)
        await delayBrowser.sleep(1900)
        const plays = JSON.parse(await delayBrowser.evaluate("JSON.stringify(window.__audioPlays.filter((p) => p.src === 'loop.m4a'))"))
        const applyAt = await delayBrowser.evaluate('window.__applyAt')
        const moduleAt = await delayBrowser.evaluate('window.__moduleAt')
        const firstAt = plays.length ? plays[0].at : 0
        const delta = firstAt - applyAt
        if (plays.length >= 1 && delta >= 1300 && delta <= 2800) {
          pass('startup: the first music play lands ~1.5s after the plugin boot (Δ=' + delta + 'ms)')
        } else fail('startup music delay wrong: ' + JSON.stringify({ plays, moduleAt, applyAt, delta }))
        const earlyGain = await delayBrowser.evaluate("(() => { const a = window.__audios.filter((x) => x.__src.indexOf('loop.m4a') >= 0)[0]; return a ? a.volume : -1; })()")
        if (earlyGain > 0.02 && earlyGain < 0.9) pass('startup: the music fades in from near-silence (volume ' + earlyGain + ' shortly after it starts)')
        else fail('startup music did not ramp up: volume=' + earlyGain)
        await delayBrowser.sleep(2200)
        const settledGain = await delayBrowser.evaluate("(() => { const a = window.__audios.filter((x) => x.__src.indexOf('loop.m4a') >= 0)[0]; return a ? a.volume : -1; })()")
        if (settledGain >= 0.98) pass('startup: the 2s ramp lands on full volume (' + settledGain + ')')
        else fail('startup fade-in never reached full volume: ' + settledGain)
      } finally {
        await delayBrowser.close()
      }
    }

    /* ---------------- 4. hero → active: A → B → C ---------------- */
    await browser.evaluate("window.__setPhase('active')")
    await browser.sleep(120)
    const afterEnter = await browser.evaluate("window.__exports.__video.videoPhase()")
    const bOn = await browser.evaluate(hasOn('B'))
    if (afterEnter === 'B' && bOn) pass('entering a conversation plays B (stand up) once')
    else fail('enter transition wrong: ' + JSON.stringify({ afterEnter, bOn }))

    await fireEnded(browser, 'B')
    const afterB = await browser.evaluate("window.__exports.__video.videoPhase()")
    const cOn = await browser.evaluate(hasOn('C'))
    if (afterB === 'C' && cOn) pass('B ends on C (walk), as the source storyboard does')
    else fail('B→C transition wrong: ' + JSON.stringify({ afterB, cOn }))

    /* ---------------- 5. active → hero: C → B_rev → A ---------------- */
    await browser.evaluate("window.__setPhase('hero')")
    await browser.sleep(120)
    const afterReturn = await browser.evaluate("window.__exports.__video.videoPhase()")
    const revOn = await browser.evaluate(hasOn('B_rev'))
    if (afterReturn === 'B_rev' && revOn) pass('returning to the new-session page plays B_rev (the CBA link)')
    else fail('return transition wrong: ' + JSON.stringify({ afterReturn, revOn }))
    await fireEnded(browser, 'B_rev')
    const backToA = await browser.evaluate("window.__exports.__video.videoPhase()")
    if (backToA === 'A') pass('B_rev lands back on the A loop (ring closed)')
    else fail('B_rev did not land on A: ' + backToA)

    /* ---------------- 6. navigation during a transition is DEFERRED, not lost ---------------- */
    await browser.evaluate("window.__setPhase('active')")
    await browser.sleep(120)
    // While B is playing, go back to hero; then let B finish: the machine must
    // honour the remembered state and turn the ring instead of parking on C.
    await browser.evaluate("window.__setPhase('hero')")
    await browser.sleep(60)
    const stillB = await browser.evaluate("window.__exports.__video.videoPhase()")
    await fireEnded(browser, 'B')
    const deferred = await browser.evaluate("window.__exports.__video.videoPhase()")
    if (stillB === 'B' && deferred === 'B_rev') pass('input during B is ignored but remembered (lands on B_rev, not C)')
    else fail('deferred navigation wrong: ' + JSON.stringify({ stillB, deferred }))
    await fireEnded(browser, 'B_rev')
    const deferredEnd = await browser.evaluate("window.__exports.__video.videoPhase()")
    if (deferredEnd === 'A') pass('deferred ring closes back on A')
    else fail('deferred ring did not close: ' + deferredEnd)

  } finally {
    await browser.close()
  }

  const browser2 = await launch()
  try {
    await boot(browser2, { enabled: '1', video: '1', videoSound: '0', contour: '1', watermark: '1', contourRenderer: 'canvas' })
    const state = await browser2.evaluate(`(() => ({
      video: document.querySelector('[data-endfield-video]') !== null,
      contour: document.querySelector('[data-endfield-contour]') !== null,
      watermark: document.querySelector('[data-endfield-watermark]') !== null,
    }))()`)
    if (state.video && !state.contour && !state.watermark) {
      pass('video background suppresses contour + watermark at runtime (exclusive scheme)')
    } else fail('exclusivity broken: ' + JSON.stringify(state))
  } finally {
    await browser2.close()
  }


  /* ---------------- 9. music fade-out aligned to C's end ---------------- */
  {
    const browserAudio = await launch()
    try {
      await boot(browserAudio, { enabled: '1', video: '1', videoSound: '1', contour: '0', watermark: '0' })
      const fadePure = await browserAudio.evaluate(`({
        start: window.__exports.__video.videoFadeFor(0, 35.2),
        fadeStart: window.__exports.__video.videoFadeFor(33.2, 35.2),
        nearEnd: window.__exports.__video.videoFadeFor(34.7, 35.2),
        atEnd: window.__exports.__video.videoFadeFor(35.2, 35.2),
        unknownDuration: window.__exports.__video.videoFadeFor(3, NaN),
      })`)
      const pureOk = fadePure.start === 1 && Math.abs(fadePure.fadeStart - 0.8) < 0.01
        && Math.abs(fadePure.nearEnd - 0.2) < 0.01 && fadePure.atEnd === 0 && fadePure.unknownDuration === 1
      if (pureOk) pass('fade curve: full volume until the last 2.5s, 0 on the final frame')
      else fail('fade curve wrong: ' + JSON.stringify(fadePure))

      // Walk into C, then give the clip the timing metadata the real file has.
      await browserAudio.evaluate("window.__setPhase('active')")
      await browserAudio.sleep(120)
      await fireEnded(browserAudio, 'B')
      const inC = await browserAudio.evaluate("window.__exports.__video.videoPhase()")
      await browserAudio.evaluate(`(() => {
        const clip = document.querySelector('[data-endfield-video-clip="C"]');
        Object.defineProperty(clip, 'duration', { configurable: true, value: 35.2 });
        Object.defineProperty(clip, 'currentTime', { configurable: true, writable: true, value: 33.2 });
        clip.dispatchEvent(new Event('durationchange'));
        return true;
      })()`)
      await browserAudio.sleep(160)
      const midFade = await browserAudio.evaluate("window.__vols.slice(-6)")
      if (inC === 'C' && midFade.some((v) => Math.abs(v - 0.8) < 0.02)) {
        pass('C at 2s-from-end: music volume is already ramping down (0.8x)')
      } else fail('fade did not start mid-C: ' + JSON.stringify({ inC, midFade }))

      await browserAudio.evaluate(`(() => {
        const clip = document.querySelector('[data-endfield-video-clip="C"]');
        clip.currentTime = 35.2;
        return true;
      })()`)
      await browserAudio.sleep(200)
      const atEnd = await browserAudio.evaluate(`(() => {
        const rest = window.__audios.filter((a) => a.__src.indexOf('rest.m4a') >= 0)[0];
        return { vols: window.__vols.slice(-6), restPauses: rest ? rest.__pauses : -1 };
      })()`)
      const lastVol = atEnd.vols.length ? atEnd.vols[atEnd.vols.length - 1] : -1
      if (lastVol === 0 && atEnd.restPauses >= 1) {
        pass('C reaches its final frame: music volume hits 0 and the track is paused')
      } else fail('music did not fade out at C end: ' + JSON.stringify(atEnd))

      // The video's `ended` is the authoritative stop; it must also silence the track.
      await fireEnded(browserAudio, 'C')
      const endedState = await browserAudio.evaluate(`(() => {
        const rest = window.__audios.filter((a) => a.__src.indexOf('rest.m4a') >= 0)[0];
        return { pauses: rest ? rest.__pauses : -1, phase: window.__exports.__video.videoPhase() };
      })()`)
      if (endedState.pauses >= atEnd.restPauses + 1 && endedState.phase === 'C') {
        pass('C ended pauses the music and holds the final frame')
      } else fail('C ended did not silence the music: ' + JSON.stringify(endedState))
    } finally {
      await browserAudio.close()
    }
  }

  /* ---------------- 10. A→B: page mutations must not restart the music ---------------- */
  {
    const browserSwap = await launch()
    try {
      await boot(browserSwap, { enabled: '1', video: '1', videoSound: '1', contour: '0', watermark: '0' })
      /* let the 1.5s startup hold elapse so this section measures the A→B transport */
      await browserSwap.sleep(1700)
      await browserSwap.evaluate("window.__setPhase('active')")
      await browserSwap.sleep(180)
      const phase = await browserSwap.evaluate("window.__exports.__video.videoPhase()")
      const read = `(() => {
        const rest = window.__audios.filter((a) => a.__src.indexOf('rest.m4a') >= 0)[0];
        return { seeks: window.__seeks.length, plays: rest ? rest.__plays : -1 };
      })()`
      const before = await browserSwap.evaluate(read)
      /* Streaming mutates the DOM constantly, and the page-wide observer fans
         every batch out to videoSyncHook → syncVideo → the music transport. The
         old transport reset rest.currentTime = 0 there, which is the stutter. */
      await browserSwap.evaluate("for (let i = 0; i < 12; i++) document.body.appendChild(document.createElement('span'))")
      await browserSwap.sleep(260)
      const after = await browserSwap.evaluate(read)
      if (phase === 'B' && before.seeks === 1 && after.seeks === before.seeks) {
        pass('A→B: page mutations do not re-seek the music (no restart/stutter)')
      } else fail('music transport is not idempotent: ' + JSON.stringify({ phase, before, after }))
      if (after.plays === before.plays) pass('A→B: the rest track is not replayed on every reconcile')
      else fail('rest track replayed during A→B: ' + JSON.stringify({ before, after }))

      // Returning to the hero page DURING B is deferred (source rule); end B and
      // the ring must land on B_rev with exactly one hard cut back to the loop.
      await browserSwap.evaluate("window.__setPhase('hero')")
      await browserSwap.sleep(140)
      const stillB = await browserSwap.evaluate("window.__exports.__video.videoPhase()")
      await fireEnded(browserSwap, 'B')
      const back = await browserSwap.evaluate("window.__exports.__video.videoPhase()")
      const seeksOnReturn = await browserSwap.evaluate("window.__seeks.filter((x) => x.src === 'loop.m4a').length")
      if (stillB === 'B' && back === 'B_rev' && seeksOnReturn === 1) {
        pass('the deferred ring lands on B_rev and hard-cuts the loop back exactly once')
      } else fail('deferred ring after the idempotent transport is wrong: ' + JSON.stringify({ stillB, back, seeksOnReturn }))
    } finally {
      await browserSwap.close()
    }
  }

  /* ---------------- 8. off = no layer ---------------- */
  const browser3 = await launch()
  try {
    await boot(browser3, { enabled: '1', video: '0', videoSound: '1', contour: '0', watermark: '0' })
    const off = await browser3.evaluate("document.querySelector('[data-endfield-video]') === null")
    if (off) pass('video off leaves the app background untouched')
    else fail('video layer mounted while the switch is off')
  } finally {
    await browser3.close()
  }

  console.log('')
  if (failures) { console.error(failures + ' video-background check(s) failed'); process.exit(1) }
  console.log('all video-background checks passed')
}

main().catch((error) => { console.error('FAIL  ' + (error && error.stack ? error.stack : error)); process.exit(1) })

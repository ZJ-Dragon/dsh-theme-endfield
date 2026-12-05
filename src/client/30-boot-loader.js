
    /* ---------- boot loading screen (settings-toggleable, default OFF) ----------
       Recreates the Endfield launcher boot screen: a full-viewport black plate with
       an 8px signal-yellow progress rail down the left edge, a meter group (tick +
       percentage + status line) that rides the fill end, and the centred ENDFIELD
       wordmark. It plays once per page load, then fades out and removes itself.

       Default OFF as requested: a loading plate that covers the app is opt-in, and
       an off switch must cost nothing, so nothing is built or timed until enabled.

       Geometry is not guessed — it is measured off the reference frame (1340x731):
         rail width 8px, fill 57.5% of viewport height at the captured moment,
         meter left edge x=24, tick 4x15px, digits cap-height 28px (~39px Arial),
         status line 15px below the digits in #666.
       Those ratios are reproduced here as em/percentage values so they hold at any
       viewport size. */
    const LOADER_KEY = 'dsh-theme-endfield-loader'
    // Default OFF (=== '1' rather than !== '0'): opt-in, per the request.
    const isLoaderOn = () => prefsGet(LOADER_KEY) === '1'
    let loaderEl = null
    let loaderRaf = null
    let loaderTick = null
    let loaderFuse = null
    let loaderExitTimer = null
    let loaderPlateH = 0
    let loaderMeterH = 0
    // Last-resort hard kill. Deliberately NOT cleared by clearLoaderTimers(): the
    // completion flourish calls that to stop the progress clocks, and this timer has
    // to outlive it so a stalled flourish can still never leave the app covered.
    let loaderKill = null
    let loaderDone = false
    /* The DOMContentLoaded deferral runLoader can install while <body> is still
       missing; the run's dispose effect removes it (removeEventListener is a no-op
       once a { once } listener has fired). */
    let loaderDomReadyPending = null
    /* Keeps the cached plate/meter heights honest across resizes without reading
       layout inside the frame loop (see step()). */
    let loaderMetricsRo = null
    const clearLoaderTimers = () => {
      if (loaderRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(loaderRaf)
      loaderRaf = null
      if (loaderTick !== null && typeof clearInterval === 'function') clearInterval(loaderTick)
      loaderTick = null
      if (loaderFuse !== null && typeof clearTimeout === 'function') clearTimeout(loaderFuse)
      loaderFuse = null
      if (loaderExitTimer !== null && typeof clearTimeout === 'function') clearTimeout(loaderExitTimer)
      loaderExitTimer = null
      if (loaderMetricsRo !== null && typeof loaderMetricsRo.disconnect === 'function') {
        try { loaderMetricsRo.disconnect() } catch (e) { /* already gone */ }
      }
      loaderMetricsRo = null
    }
    /** Remove the plate and release every timer/handle it owns. Idempotent. */
    const destroyLoader = () => {
      clearLoaderTimers()
      if (loaderKill !== null && typeof clearTimeout === 'function') clearTimeout(loaderKill)
      loaderKill = null
      if (loaderEl && loaderEl.parentNode) loaderEl.parentNode.removeChild(loaderEl)
      loaderEl = null
      loaderPlateH = 0
      loaderMeterH = 0
      contourResumeAfterLoader()
    }
    /* One boot animation. The progress value is derived from elapsed WALL-CLOCK time,
       never accumulated per frame, so it cannot drift.

       Two clocks drive the same `step`, deliberately:
         requestAnimationFrame — smooth, vsync-aligned updates while the tab paints;
         setInterval           — a coarse fallback that keeps advancing when rAF is
                                 throttled or suspended (background/occluded tab, an
                                 embedded webview, a headless renderer that stops
                                 painting after first paint).
       rAF alone is NOT safe here: when it stalls, a full-screen plate would stay on
       screen forever. Because progress is time-based and `step` is idempotent for a
       given instant, running from both clocks is harmless — whichever fires first
       just renders the current value.

       `loaderFuse` is the last line of defence: a single timeout that force-finishes
       the plate even if both clocks stop, so the app can never stay covered. */
    /* 启动加载动画音. The sound is played by the HOST (lib/audio.js) — the page
       only reports that the plate started, so volume, debounce, the custom-sound
       directory and the slot switch all stay in one place. `audioBootSent` makes
       this exactly once per page load, which is the loader's own contract: the
       预览 button re-runs the plate deliberately and must not re-ring a boot
       sound, and neither must a toggle-on. */
    let audioBootSent = false
    const playBootChime = () => {
      if (audioBootSent) return
      audioBootSent = true
      // Master switch, slot switch and volume are the host's call; the page only
      // avoids the round-trip when the feature is switched off outright.
      if (typeof isAudioOn === 'function' && !isAudioOn()) return
      try {
        previewSlot('boot').catch(() => { /* host bridge absent: boot stays silent */ })
      } catch (e) { /* keep going */ }
    }
    const runLoader = () => {
      // The plate is themed BY this theme: with the master switch off its
      // stylesheet is gone and the plate would render as stray unstyled text in
      // the page flow (the percentage and status rows are real DOM text), so an
      // off switch must not be able to start it — including the settings 预览
      // button and the toggle-on path, which both land here.
      if (!isEnabled()) return
      if (loaderDone || loaderEl !== null) return
      if (typeof document === 'undefined') return
      // The plate is a <body> child. If the client bundle is evaluated before the
      // body exists, defer to DOMContentLoaded instead of silently skipping the
      // animation (loaderDone stays false, so the retry is the real first run).
      if (!document.body) {
        if (typeof document.addEventListener === 'function') {
          /* Kept in a variable the run's dispose effect can remove: a bundle that
             evaluated pre-body and a run disposed before DOMContentLoaded must not
             wire the dead closure back into the page. */
          loaderDomReadyPending = () => { runLoader() }
          document.addEventListener('DOMContentLoaded', loaderDomReadyPending, { once: true })
        }
        return
      }
      loaderDone = true
      playBootChime()
      contourPauseForLoader()

      const el = document.createElement('div')
      el.setAttribute('data-endfield-loader', '')
      // Same translation-proofing as the watermark: every glyph the plate shows is
      // brand/UI chrome drawn from CSS `content` or set as textContent on elements
      // marked notranslate, so "translate this page" cannot rewrite ENDFIELD.
      el.setAttribute('translate', 'no')
      el.setAttribute('lang', 'en')
      el.setAttribute('aria-hidden', 'true')
      el.className = 'notranslate'
      /* Poster layout, following the supplied key-art reference (1184x685).
         The brand block is a LEFT-aligned stack that sits in the right third of
         the plate: kicker, END, FIELD, then a detail cluster and the tagline, all
         sharing one left rhythm line. No localized chip — the reference wordmark is
         latin-only, so every glyph here comes from CSS content() and the plate
         carries no translatable DOM text at all.
         The meter (tick + percent + status) RIDES THE FILL END: its top follows the
         rail's fill height, matching the launcher reference where the readout sits
         just under the leading edge of the yellow bar.
         `-wipe` is the completion flourish: once the rail reaches 100% it expands
         from the rail into a full-screen yellow sweep to the right, then the whole
         plate fades out. It is a separate layer so the sweep can cover the brand
         block and meter without disturbing their layout. */
      el.innerHTML =
        '<div data-endfield-loader-tex></div>' +
        '<div data-endfield-loader-track></div>' +
        '<div data-endfield-loader-fill></div>' +
        '<div data-endfield-loader-meter>' +
        '<span data-endfield-loader-tick></span>' +
        '<span data-endfield-loader-pct></span>' +
        '<span data-endfield-loader-status></span>' +
        '</div>' +
        '<div data-endfield-loader-brand>' +
        '<span data-endfield-loader-kicker></span>' +
        '<span data-endfield-loader-word data-endfield-loader-word1></span>' +
        '<span data-endfield-loader-word data-endfield-loader-word2></span>' +
        '<span data-endfield-loader-detail>' +
        '<span data-endfield-loader-chev></span>' +
        '<span data-endfield-loader-sub></span>' +
        '<span data-endfield-loader-seq></span>' +
        '<span data-endfield-loader-squares>' +
        '<i data-on></i><i data-on></i><i data-on></i><i></i><i></i><i></i>' +
        '<i data-on></i><i data-on></i><i></i><i></i><i></i><i></i>' +
        '</span>' +
        '</span>' +
        '<span data-endfield-loader-tag></span>' +
        '</div>' +
        '<div data-endfield-loader-wipe></div>'
      document.body.appendChild(el)
      loaderEl = el

      const fill = el.querySelector('[data-endfield-loader-fill]')
      const meter = el.querySelector('[data-endfield-loader-meter]')
      const pct = el.querySelector('[data-endfield-loader-pct]')
      const status = el.querySelector('[data-endfield-loader-status]')
      /* Seed the readout BEFORE measuring: the empty meter is much shorter than
         the finished percentage/status group, and the cached height is what keeps
         the group inside the plate later without measuring it every frame. */
      if (pct) pct.textContent = '0%'
      if (status) status.textContent = 'Connecting...'
      const DURATION = 1750
      const start = (typeof performance !== 'undefined' && typeof performance.now === 'function')
        ? performance.now()
        : Date.now()
      const now = () => ((typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now())
      /* These two numbers are the ONLY layout reads the plate ever performs. They
         are taken once at mount and refreshed by a ResizeObserver when the viewport
         (or the readout's own size) changes — never from the animation frame. */
      const measureLoader = () => {
        if (!loaderEl) return
        const plateH = loaderEl.clientHeight || Math.ceil(loaderEl.getBoundingClientRect().height)
        if (plateH > 0) loaderPlateH = plateH
        if (meter) {
          const meterH = Math.ceil(meter.getBoundingClientRect().height)
          if (meterH > 0) loaderMeterH = meterH
        }
      }
      loaderPlateH = el.clientHeight || Math.ceil(el.getBoundingClientRect().height) || 0
      loaderMeterH = meter ? Math.ceil(meter.getBoundingClientRect().height) : 0
      if (typeof ResizeObserver === 'function') {
        loaderMetricsRo = new ResizeObserver(measureLoader)
        try {
          loaderMetricsRo.observe(el)
          if (meter) loaderMetricsRo.observe(meter)
        } catch (e) {
          try { loaderMetricsRo.disconnect() } catch (cleanup) { /* nothing wired */ }
          loaderMetricsRo = null
        }
      }
      /* Completion sequence, in order:
           WIPE_MS  the rail expands rightward into a full-screen yellow sweep;
           EXIT_MS  the whole plate (yellow included) fades to transparent.
         The fuse below must outlast WIPE_MS + EXIT_MS, or it would tear the plate
         down mid-flourish. */
      const WIPE_MS = 520
      const EXIT_MS = 620
      let finished = false
      /* ONE FRAME CHAIN. The previous version had a subtle but severe defect: the
         interval fallback called step(), and step() re-armed a NEW rAF chain on
         every call, so the number of live chains grew by one every 60ms.
         Measured with the plate up, before this fix: ~626 step() calls/s (≈10
         concurrent chains), 3,589 forced layout reads in 1.9s, and one 216ms
         frame stall. One chain plus a watchdog keeps the same wall-clock progress
         with one frame's worth of work per frame, and still advances in a
         throttled/background tab where rAF is suppressed. */
      let loaderLastTick = start
      let loaderTextAt = -Infinity
      let flourishDriver = null
      const armFrame = (fn) => {
        if (loaderEl === null) return
        if (loaderRaf !== null) return
        if (typeof requestAnimationFrame !== 'function') return
        loaderRaf = requestAnimationFrame(() => {
          loaderRaf = null
          loaderLastTick = now()
          fn()
        })
      }
      const watchdog = () => {
        if (loaderEl === null) return
        if (now() - loaderLastTick < 200) return
        if (finished) { if (flourishDriver !== null) flourishDriver(); return }
        step()
      }
      /* Play the yellow sweep, then fade out, then remove. Guarded so the frame
         chain, the watchdog and the fuse can all reach the end without stacking
         timers, restarting the sweep, or double-removing the node.

         Both phases are driven from JS on the same wall-clock basis as the
         progress ramp, NOT from a CSS transition. Measured reason: a CSS
         transition is not a reliable animation primitive in every renderer this
         plate can run in — in the verification renderer a transition declared this
         way emitted no transitionrun/start/end events at all and the computed
         width stayed pinned at its start value indefinitely, which would leave a
         10px stub on screen instead of a sweep. Driving it here means the flourish
         advances wherever the progress ramp advances, and it stays measurable. */
      const finish = () => {
        if (finished) return
        finished = true
        // Stop the progress clocks but keep the plate: the flourish reuses these
        // handles, so clearLoaderTimers() must not be what tears the node down.
        clearLoaderTimers()
        if (loaderEl === null) return
        const plate = loaderEl
        const wipeEl = plate.querySelector('[data-endfield-loader-wipe]')
        const hasRaf = typeof requestAnimationFrame === 'function'
        const hasTimeout = typeof window !== 'undefined' && typeof window.setTimeout === 'function'
        // Someone who asked for less motion gets the plate gone, not a flourish.
        const reduceMotion = typeof window !== 'undefined'
          && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (reduceMotion || (!hasRaf && !hasTimeout)) { destroyLoader(); return }
        plate.setAttribute('data-endfield-loader-wiping', '')
        // JS owns opacity from here, so the stylesheet transition must not fight it.
        plate.style.transition = 'none'
        const t0 = now()
        let exitMarked = false
        const flourish = () => {
          if (loaderEl === null) return
          loaderLastTick = now()
          const elapsed = now() - t0
          // phase 1 — sweep out of the rail across the full width
          const wt = Math.min(1, elapsed / WIPE_MS)
          const eased = 1 - Math.pow(1 - wt, 3)
          if (wipeEl) {
            wipeEl.style.opacity = '1'
            /* scaleX, not width: a full-screen width animation reflows and
               repaints the plate every frame (see the CSS note on the wipe). */
            wipeEl.style.transform = 'scaleX(' + eased.toFixed(4) + ')'
          }
          // phase 2 — fade the whole plate, yellow included
          const fadeMs = elapsed - WIPE_MS
          if (fadeMs > 0) {
            if (!exitMarked) { exitMarked = true; plate.setAttribute('data-endfield-loader-exit', '') }
            plate.style.opacity = Math.max(0, 1 - fadeMs / EXIT_MS).toFixed(3)
          }
          if (elapsed >= WIPE_MS + EXIT_MS) { destroyLoader(); return }
          armFrame(flourish)
        }
        flourishDriver = flourish
        // First frame synchronously so the sweep never starts from a blank frame.
        flourish()
        if (typeof setInterval === 'function') loaderTick = setInterval(watchdog, 250)
        if (hasTimeout) loaderExitTimer = window.setTimeout(destroyLoader, WIPE_MS + EXIT_MS + 400)
      }
      const step = () => {
        if (finished || loaderEl === null) return
        loaderLastTick = now()
        const t = Math.min(1, (now() - start) / DURATION)
        // easeOutCubic: quick climb, gentle settle onto 100%.
        const eased = 1 - Math.pow(1 - t, 3)
        const value = Math.round(eased * 100)
        /* scaleY, not height: the fill grows on the compositor, and — the point of
           this rewrite — nothing has to READ layout afterwards to place the meter. */
        if (fill) fill.style.transform = 'scaleY(' + eased.toFixed(4) + ')'
        /* Text mutates the body subtree, and the page-wide MutationObserver in
           16-watermark used to run a full hero measurement on every such
           mutation. 10Hz is imperceptible for a percentage and cuts those wakeups;
           the observer also skips loader-only batches now. */
        const at = now()
        if (value >= 100 || at - loaderTextAt >= 100) {
          if (pct) {
            const shown = value + '%'
            if (pct.textContent !== shown) pct.textContent = shown
          }
          if (status) {
            const label = value < 45 ? 'Connecting...' : (value < 99 ? 'Updating...' : 'Ready')
            if (status.textContent !== label) status.textContent = label
          }
          loaderTextAt = at
        }
        /* Meter follows the fill's leading edge, driven by the SAME eased value so
           the bar and its readout can never disagree. Positioned in px and clamped
           with the CACHED plate/meter heights: the group is ~90px tall, so a raw
           percentage would push it off the bottom as the fill nears 100%. GAP keeps
           the tick just below the leading edge (per the reference, the readout
           trails the edge). */
        if (meter) {
          const SAFE_BOTTOM = 64
          if (value >= 100) {
            /* Anchor the completed readout from the bottom. At this point the
               percentage and status have their final font metrics, so bottom
               anchoring is more reliable than a cached offset. */
            meter.style.transform = ''
            meter.style.setProperty('top', 'auto', 'important')
            meter.style.setProperty('bottom', SAFE_BOTTOM + 'px', 'important')
          } else {
            meter.style.removeProperty('bottom')
            meter.style.removeProperty('top')
            const GAP = 10
            const plateH = loaderPlateH || 0
            const raw = eased * plateH + GAP
            const maxTop = Math.max(0, plateH - loaderMeterH - SAFE_BOTTOM)
            /* translateY, not top: same movement, no layout, no rect read. */
            meter.style.transform = 'translateY(' + Math.min(raw, maxTop).toFixed(1) + 'px)'
          }
        }
        if (t >= 1) {
          el.setAttribute('data-endfield-loader-complete', '')
          // Hold the completed frame for a beat so 100% is actually readable.
          if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
            if (loaderExitTimer === null) loaderExitTimer = window.setTimeout(finish, 220)
          } else finish()
          return
        }
        armFrame(step)
      }
      // Paint the first frame synchronously: the plate must never flash at 0%/empty.
      step()
      // Watchdog for rAF throttling/suspension; it never opens a second chain.
      if (typeof setInterval === 'function') loaderTick = setInterval(watchdog, 250)
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        // Fuse: if every clock stalls, force the completion sequence.
        loaderFuse = window.setTimeout(() => { finished = false; finish() }, DURATION + 1600)
        // Hard kill: covers the flourish itself stalling. Outlasts fuse + wipe +
        // fade, then removes the node unconditionally, so the app can never stay
        // covered.
        loaderKill = window.setTimeout(destroyLoader, DURATION + 1600 + WIPE_MS + EXIT_MS + 400)
      } else if (loaderRaf === null && loaderTick === null) {
        destroyLoader()
      }
    }

    /* The first authoritative settings section can land AFTER apply() has run (the
       Host serves it over the wire), and until it does every prefsGet falls back
       to the schema default — for the loader that default is '0' ("default off"),
       so the boot-time call in apply() is a silent no-op and the plate never plays
       however the user has it stored. That is the whole "the startup animation
       stopped appearing" symptom, and it is invisible to any test whose fixture
       scope answers 'ready' from the first synchronous read.

       This closes the window. The store calls it once, on the first real section
       of the page load — which IS the "once per page load" moment the boot-time
       call is trying to hit — and the guards below keep every other case out:
         - a section that changes LATER (another window, a reverting host) never
           reaches here at all, because the store fires this hook only once;
         - a plate already played or mid-play is left alone;
         - a user who has answered this question in-session (the settings toggle)
           outranks a section that was still in flight when they answered it. What
           enforces that is prefsGetValue overlaying prefsLocalEdited, so
           isLoaderOn() already reads the session value; the prefsEdited check
           below merely pins the same intent at this call site instead of leaning
           on the overlay's internals. The plain 预览 button needs neither guard:
           runLoader() sets loaderDone the instant it starts. */
    onPrefsSettled = () => {
      if (loaderDone || loaderEl !== null) return
      if (prefsEdited.has('loader')) return
      if (!isEnabled()) return
      if (!isLoaderOn()) return
      runLoader()
    }

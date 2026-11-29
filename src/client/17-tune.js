
    /* ---------- 颜色微调（fine-tune） ----------
       THE ONE RULE THIS BLOCK MUST NOT BREAK: theme switching stays the
       one-click "form". The palette (谷地黄/武陵青/重燃赤/浸蓝/基石蓝)、圆角、
       玻璃 are a single decision each and keep owning the DEFAULT look; nothing
       here changes what a palette does. What this block adds is the opposite of
       a palette — a set of per-role nudges layered ON TOP of whatever the
       palette produced, for users who want the shape but one colour to sit
       differently.

       WHY VALUES ARE STRINGS LIKE EVERYTHING ELSE. The whole namespace stores
       strings (docs/features.md), and three literals carry the entire contract:
         tint<Role>        ''  = follow the theme, else '#rrggbb'
         tint<Role>Bright  '100' = untouched, 60..140 = shade multiplier
         tint<Role>Alpha   '100' = opaque, 0..100 = alpha of the painted colour
       '' / '100' / '100' means "no opinion", so an install that upgrades into
       this block renders byte-for-byte as before, and a corrupt stored value
       (anything that is not one of those shapes) falls back to the same place
       instead of blanking a role.

       TWO APPLICATION LAYERS, because the theme paints in two:
         · stylesheet roles (accent family, caret, focus ring, watermark,
           contour stroke) are read from --edge-* declared on <body>, so they
           are written as INLINE custom properties on <body>: inline beats the
           stylesheet's body rule, and REMOVING the property hands the role
           straight back to whichever palette class is active.
         · app token roles (ink / paper / borders) live in the
           theme.overrideTokens layer (--dsw-*). A stylesheet declaration
           cannot beat the inline tokens the app writes on body, and the token
           layer is exactly the seam that exists for this — so those roles are
           re-registered through the service, debounced because a slider drag
           would otherwise dispose/re-register on every pixel.

       WHAT THE ALPHA DOES *NOT* DO. It applies to the colour this role PAINTS
       (solid accent fills, caret, focus ring, ink/paper/border tokens). The ~30
       rgba() washes derive their alpha from --edge-accent-rgb plus their own
       literal alphas, so they follow the chosen HUE but keep their designed
       wash strength; the watermark alpha and contour stroke take the separate
       「装饰强度」 control, which is the only knob that is allowed to move them.
    */
    const TUNE_ACCENT_KEY = 'dsh-theme-endfield-tint-accent'
    const TUNE_ACCENT_BRIGHT_KEY = 'dsh-theme-endfield-tint-accent-bright'
    const TUNE_ACCENT_ALPHA_KEY = 'dsh-theme-endfield-tint-accent-alpha'
    const TUNE_CARET_KEY = 'dsh-theme-endfield-tint-caret'
    const TUNE_CARET_ALPHA_KEY = 'dsh-theme-endfield-tint-caret-alpha'
    const TUNE_FOCUS_KEY = 'dsh-theme-endfield-tint-focus'
    const TUNE_FOCUS_ALPHA_KEY = 'dsh-theme-endfield-tint-focus-alpha'
    const TUNE_INK_KEY = 'dsh-theme-endfield-tint-ink'
    const TUNE_INK_BRIGHT_KEY = 'dsh-theme-endfield-tint-ink-bright'
    const TUNE_INK_ALPHA_KEY = 'dsh-theme-endfield-tint-ink-alpha'
    const TUNE_PAPER_KEY = 'dsh-theme-endfield-tint-paper'
    const TUNE_PAPER_BRIGHT_KEY = 'dsh-theme-endfield-tint-paper-bright'
    const TUNE_PAPER_ALPHA_KEY = 'dsh-theme-endfield-tint-paper-alpha'
    const TUNE_LINE_KEY = 'dsh-theme-endfield-tint-line'
    const TUNE_LINE_BRIGHT_KEY = 'dsh-theme-endfield-tint-line-bright'
    const TUNE_LINE_ALPHA_KEY = 'dsh-theme-endfield-tint-line-alpha'
    const TUNE_BACKDROP_KEY = 'dsh-theme-endfield-tint-backdrop'
    const TUNE_BACKDROP_BRIGHT_KEY = 'dsh-theme-endfield-tint-backdrop-bright'
    const TUNE_BACKDROP_ALPHA_KEY = 'dsh-theme-endfield-tint-backdrop-alpha'
    const TUNE_DECOR_KEY = 'dsh-theme-endfield-tint-decor'
    const APPROVAL_NATIVE_KEY = 'dsh-theme-endfield-approval-native'
    /* The watermark strengths the stylesheet ships (theme.css: --edge-wm-alpha).
       Mirrored here because the decor control multiplies them from JS when it is
       not at 100% — an inline custom property wins over BOTH the light rule and
       the dark-scheme rule, so the base has to be picked per scheme by hand. */
    const TUNE_WM_ALPHA = { light: 0.13, dark: 0.085 }
    const TUNE_HEX = /^#[0-9a-f]{6}$/i
    /* Every custom property this block may write, so a reset can name them all
       instead of remembering them per role. */
    const TUNE_VARS = [
      '--edge-accent', '--edge-accent-rgb', '--edge-accent-deep', '--edge-accent-onpaper',
      '--edge-caret', '--edge-focus-ring', '--edge-wm-alpha', '--edge-backdrop',
    ]
    const tuneIsDark = () => {
      if (typeof document === 'undefined' || document.body === null) return false
      return document.body.hasAttribute('data-ds-dark-theme')
    }
    /** A stored colour as a usable hex, or '' meaning "follow the theme". */
    const tuneReadHex = (key) => {
      let raw = ''
      try { raw = String(prefsGet(key) || '').trim() } catch (e) { raw = '' }
      return TUNE_HEX.test(raw) ? raw.toLowerCase() : ''
    }
    /** A stored percentage, clamped; `fallback` is the no-opinion value. */
    const tuneReadPct = (key, min, max, fallback) => {
      const parsed = Number.parseInt(prefsGet(key), 10)
      if (!Number.isFinite(parsed)) return fallback
      return Math.min(max, Math.max(min, parsed))
    }
    const tuneReadBright = (key) => tuneReadPct(key, 60, 140, 100)
    const tuneReadAlpha = (key) => tuneReadPct(key, 0, 100, 100)
    /** `#rrggbb` as channels. Only ever called with a TUNE_HEX match. */
    const tuneRgb = (hex) => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    })
    const tuneHexOf = (rgb) => '#' + [rgb.r, rgb.g, rgb.b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
    /** Multiply every channel: the "brightness" control. 100 = untouched. */
    const tuneShade = (hex, percent) => {
      const rgb = tuneRgb(hex)
      const k = percent / 100
      return tuneHexOf({ r: rgb.r * k, g: rgb.g * k, b: rgb.b * k })
    }
    /** The same colour at `alpha` (0..100), as a CSS colour string. */
    const tuneWithAlpha = (hex, alpha) => {
      if (alpha >= 100) return hex
      const rgb = tuneRgb(hex)
      return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha / 100).toFixed(3)})`
    }
    const tuneChannels = (hex) => {
      const rgb = tuneRgb(hex)
      return `${rgb.r}, ${rgb.g}, ${rgb.b}`
    }
    /** The whole tuning section as plain values, with every fallback applied. */
    const readTune = () => ({
      accent: { hex: tuneReadHex(TUNE_ACCENT_KEY), bright: tuneReadBright(TUNE_ACCENT_BRIGHT_KEY), alpha: tuneReadAlpha(TUNE_ACCENT_ALPHA_KEY) },
      caret: { hex: tuneReadHex(TUNE_CARET_KEY), alpha: tuneReadAlpha(TUNE_CARET_ALPHA_KEY) },
      focus: { hex: tuneReadHex(TUNE_FOCUS_KEY), alpha: tuneReadAlpha(TUNE_FOCUS_ALPHA_KEY) },
      ink: { hex: tuneReadHex(TUNE_INK_KEY), bright: tuneReadBright(TUNE_INK_BRIGHT_KEY), alpha: tuneReadAlpha(TUNE_INK_ALPHA_KEY) },
      paper: { hex: tuneReadHex(TUNE_PAPER_KEY), bright: tuneReadBright(TUNE_PAPER_BRIGHT_KEY), alpha: tuneReadAlpha(TUNE_PAPER_ALPHA_KEY) },
      line: { hex: tuneReadHex(TUNE_LINE_KEY), bright: tuneReadBright(TUNE_LINE_BRIGHT_KEY), alpha: tuneReadAlpha(TUNE_LINE_ALPHA_KEY) },
      /* 背景底色: a flat colour UNDER everything (the contour sheet paints on top
         of it, panels keep their own paper). Distinct from 纸底色, which moves the
         app's paper/layer TOKENS — this one only paints the page base and clears
         the opaque fills that would hide it. */
      backdrop: { hex: tuneReadHex(TUNE_BACKDROP_KEY), bright: tuneReadBright(TUNE_BACKDROP_BRIGHT_KEY), alpha: tuneReadAlpha(TUNE_BACKDROP_ALPHA_KEY) },
      decor: tuneReadPct(TUNE_DECOR_KEY, 0, 100, 100),
    })
    /** Whether any role is actually tuned (used by the panel's status readout). */
    const tuneIsCustomised = () => {
      const tune = readTune()
      return tune.accent.hex !== '' || tune.caret.hex !== '' || tune.focus.hex !== ''
        || tune.ink.hex !== '' || tune.paper.hex !== '' || tune.line.hex !== '' || tune.backdrop.hex !== '' || tune.decor !== 100
    }
    /* The token layer is owned by 41-mount-tokens.js (one registration for the
       whole theme, disposed with the run). The tuner only asks it to rebuild,
       through this hook, so there is never a second competing layer. */
    let tuneTokenHook = () => {}
    /* Same shape for the contour sheet: its stroke alpha lives in a JS table,
       not in CSS, so a decor change has to ask the renderer to repaint. */
    let tuneContourHook = () => {}
    let tuneTokenTimer = null
    /** Re-register the token layer, coalescing a slider drag into one rebuild. */
    const tuneScheduleTokens = () => {
      if (typeof setTimeout !== 'function') { tuneTokenHook(); return }
      if (tuneTokenTimer !== null) return
      tuneTokenTimer = setTimeout(() => {
        tuneTokenTimer = null
        try { tuneTokenHook() } catch (e) { /* a token rebuild must never break a render */ }
      }, 120)
    }
    /** Write or drop one inline custom property on body. */
    const tuneVar = (style, name, value) => {
      if (value === null) style.removeProperty(name)
      else style.setProperty(name, value)
    }
    /**
     * Apply the stylesheet half of the tuning to <body>.
     *
     * Removing a property (rather than writing the palette's value back) is what
     * keeps the palette switch free: with no inline property, the palette class
     * is once again the only thing deciding that role.
     */
    const syncTune = () => {
      if (typeof document === 'undefined' || document.body === null) return
      const style = document.body.style
      if (!style || typeof style.setProperty !== 'function') return
      const tune = readTune()
      if (tune.accent.hex !== '') {
        const accent = tuneShade(tune.accent.hex, tune.accent.bright)
        tuneVar(style, '--edge-accent', tuneWithAlpha(accent, tune.accent.alpha))
        tuneVar(style, '--edge-accent-rgb', tuneChannels(accent))
        /* The two derived steps the stylesheet defines per palette: the hover/
           pressed step (≈8% darker) and the "survives on cream as a fill" step
           (≈14.5% darker). Derived from the tuned accent so a filled button and
           its hover state stay one colour family. */
        tuneVar(style, '--edge-accent-deep', tuneShade(accent, 92))
        tuneVar(style, '--edge-accent-onpaper', tuneShade(accent, 85.5))
      } else {
        for (const name of ['--edge-accent', '--edge-accent-rgb', '--edge-accent-deep', '--edge-accent-onpaper']) tuneVar(style, name, null)
      }
      /* 背景底色: the attribute is what gates the fill-clearing rules in the
         stylesheet (the same shape as the approval switch), so it rides the same
         body the inline variable does. Both halves are feature-detected for the
         in-process test stand-ins. */
      if (tune.backdrop.hex !== '') {
        tuneVar(style, '--edge-backdrop', tuneWithAlpha(tuneShade(tune.backdrop.hex, tune.backdrop.bright), tune.backdrop.alpha))
      } else {
        tuneVar(style, '--edge-backdrop', null)
      }
      if (typeof document.body.setAttribute === 'function' && typeof document.body.removeAttribute === 'function') {
        if (tune.backdrop.hex !== '') document.body.setAttribute('data-endfield-backdrop', '')
        else document.body.removeAttribute('data-endfield-backdrop')
      }
      tuneVar(style, '--edge-caret', tune.caret.hex === '' ? null : tuneWithAlpha(tune.caret.hex, tune.caret.alpha))
      tuneVar(style, '--edge-focus-ring', tune.focus.hex === '' ? null : tuneWithAlpha(tune.focus.hex, tune.focus.alpha))
      if (tune.decor >= 100) {
        tuneVar(style, '--edge-wm-alpha', null)
      } else {
        const base = TUNE_WM_ALPHA[tuneIsDark() ? 'dark' : 'light']
        tuneVar(style, '--edge-wm-alpha', String(Number((base * (tune.decor / 100)).toFixed(4))))
      }
      tuneScheduleTokens()
      try { tuneContourHook() } catch (e) { /* contour may not be mounted */ }
    }
    /** Drop every inline property, handing all roles back to the theme. */
    const tuneClear = () => {
      if (typeof document === 'undefined' || document.body === null) return
      const style = document.body.style
      if (!style || typeof style.removeProperty !== 'function') return
      for (const name of TUNE_VARS) tuneVar(style, name, null)
    }
    /* The decor control is the one knob whose base value depends on the colour
       scheme, and the scheme can flip while the page is open. Re-apply when the
       attribute changes so a tuned mark does not keep the other scheme's base. */
    let tuneSchemeObserver = null
    const installTuneSchemeObserver = () => {
      if (tuneSchemeObserver !== null) return
      if (typeof MutationObserver !== 'function' || typeof document === 'undefined' || document.body === null) return
      tuneSchemeObserver = new MutationObserver(() => { syncTune() })
      try {
        tuneSchemeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class'] })
      } catch (e) { tuneSchemeObserver = null }
    }
    const installTuneSchemeObserverLate = () => {
      installTuneSchemeObserver()
      syncTune()
    }
    if (typeof document !== 'undefined' && document.body !== null) installTuneSchemeObserver()
    else if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', installTuneSchemeObserverLate, { once: true })
    }

    /* ---------- 审批弹窗形态：终末地白条 / DSH 默认 ----------
       Themed geometry lives entirely in theme.css and is gated on
       `body:not([data-endfield-approval='native'])`. Turning the switch ON adds
       that attribute, which makes the stylesheet's approval block stop matching
       and hands the panel back to the app's own dialog — no DOM surgery, no
       React involvement, and no rules to undo.
       COLOUR STAYS THE THEME'S. The app's dialog paints from the same alias
       tokens this theme overrides (paper/label/border/accent), so the reverted
       shape still wears the theme's colours; the small gated block in the
       stylesheet only pins the card's paper and keyline so the reverted dialog
       cannot fall back to a bluish default surface. */
    const isApprovalNativeOn = () => prefsGet(APPROVAL_NATIVE_KEY) === '1'
    const syncApprovalMode = () => {
      if (typeof document === 'undefined' || document.body === null) return
      const body = document.body
      /* Both methods are feature-detected: the in-process settings tests mount the
         theme on a minimal body stand-in that may expose one and not the other,
         and a throw here would take the whole apply() down with it. */
      if (typeof body.setAttribute !== 'function' || typeof body.removeAttribute !== 'function') return
      if (isEnabled() && isApprovalNativeOn()) body.setAttribute('data-endfield-approval', 'native')
      else body.removeAttribute('data-endfield-approval')
    }

    /* Write one tuning value. Kept as one table (role -> part -> preference key)
       so the panel, the reset and any test read the SAME key for a control: the
       alternative — string-building the key at each call site — is how a control
       ends up writing an undeclared field that schemastery silently passes
       through (the issue #15 shape, one layer down). */
    const TUNE_WRITE = {
      accent: { hex: TUNE_ACCENT_KEY, bright: TUNE_ACCENT_BRIGHT_KEY, alpha: TUNE_ACCENT_ALPHA_KEY },
      caret: { hex: TUNE_CARET_KEY, alpha: TUNE_CARET_ALPHA_KEY },
      focus: { hex: TUNE_FOCUS_KEY, alpha: TUNE_FOCUS_ALPHA_KEY },
      ink: { hex: TUNE_INK_KEY, bright: TUNE_INK_BRIGHT_KEY, alpha: TUNE_INK_ALPHA_KEY },
      paper: { hex: TUNE_PAPER_KEY, bright: TUNE_PAPER_BRIGHT_KEY, alpha: TUNE_PAPER_ALPHA_KEY },
      line: { hex: TUNE_LINE_KEY, bright: TUNE_LINE_BRIGHT_KEY, alpha: TUNE_LINE_ALPHA_KEY },
      backdrop: { hex: TUNE_BACKDROP_KEY, bright: TUNE_BACKDROP_BRIGHT_KEY, alpha: TUNE_BACKDROP_ALPHA_KEY },
      decor: { alpha: TUNE_DECOR_KEY },
    }
    const TUNE_NO_OPINION = { hex: '', bright: 100, alpha: 100 }
    const tuneWrite = (role, part, value) => {
      const keys = TUNE_WRITE[role]
      if (keys === undefined || keys[part] === undefined) return
      prefsSet(keys[part], String(value))
    }
    /** Every role back to "follow the theme" — one write per preference key. */
    const tuneReset = () => {
      for (const role of Object.keys(TUNE_WRITE)) {
        const keys = TUNE_WRITE[role]
        const defaults = role === 'decor' ? { alpha: 100 } : TUNE_NO_OPINION
        for (const part of Object.keys(keys)) tuneWrite(role, part, defaults[part])
      }
    }
    /* Exposed for tests: the value model and the pure colour maths, asserted
       without a browser (test/tune-colors.test.js). */
    module.exports.__tune = { readTune, tuneShade, tuneWithAlpha, tuneChannels, tuneWrite, tuneReset, TUNE_WRITE }

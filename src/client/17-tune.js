
    /* ---------- 颜色微调（fine-tune，深浅双档案） ----------
       THE ONE RULE THIS BLOCK MUST NOT BREAK: theme switching stays the
       one-click "form". The palette / 圆角 / 玻璃 are a single decision each and
       keep owning the DEFAULT look; this block only nudges individual colour
       roles ON TOP of whatever the palette produced.

       TWO SCHEMES, TWO ARCHIVES. The app runs a light and a dark scheme, and a
       nudge that reads well on cream usually reads wrong on ink (an accent lifted
       for cream is muddy on black; an ink that is near-black on cream is
       invisible on black). So a role's value is stored PER SCHEME, and editing one
       side PREDICTS the other side and CACHES it in the same JSON value:

         tintProfiles = '{"light":{"accent":{"hex":"#c05a2b","bright":100,
                          "alpha":100,"src":"user"} , … },"dark":{…,"src":"auto"}}'

       `src` is the authorship flag per role per scheme:
         "user"  the value came from a slider/colour input in that scheme;
         "auto"  the value was predicted from the OTHER scheme and is disposable.
       Edits only ever overwrite `auto` slots, so a value you tuned by hand in
       dark mode is never clobbered by a later edit in light mode. Switching
       schemes then costs a lookup, not a prediction — which is the whole point of
       storing both sides.

       WHAT A PREDICTION IS. Not a perceptual model, and it does not pretend to be:
       a documented heuristic that preserves the RELATIONSHIP the user authored.
         · surfaces / ink / lines / backdrop: invert HSL lightness, keep hue and
           saturation (a warm cream paper becomes a warm charcoal paper);
         · accent / caret / focus: keep hue and saturation, lift lightness by
           +30 points for dark (and drop by 30 for light) so a decorative accent
           stays legible on the other background;
         · focus ring additionally walks its lightness until it reaches 3:1
           against the OTHER scheme's paper (the one role with a hard floor);
         · brightness / opacity are carried over unchanged — they are perceptual
           knobs, not colours.
       A neutral caret/focus (saturation < 15%) inverts instead of shifting, so a
       grey caret does not turn into a pink one.

       STORAGE AND MIGRATION. One JSON string field (`tintProfiles`) instead of
       40 flat fields, plus the single `tintDecor` strength. Installs that tuned
       on v1.2.11–v1.2.13 wrote flat `tintAccent`-style keys; those are no longer
       declared, so they are read out of the RAW section (schemastery passes
       undeclared keys through) and used as BOTH schemes with src "user" — the
       visual result is preserved and the next edit starts predicting again.

       INVALID VALUES never blank a role: a bad hex is "follow the theme", an
       out-of-range number is the shipped default, and an unparsable JSON blob is
       an empty archive.
    */
    const TUNE_PROFILES_KEY = 'dsh-theme-endfield-tint-profiles'
    const TUNE_DECOR_KEY = 'dsh-theme-endfield-tint-decor'
    const TUNE_PRESETS_KEY = 'dsh-theme-endfield-tint-presets'
    /* Bounds: the presets live in one JSON string, so an install that keeps
       saving must not grow the profile patch without limit. */
    const TUNE_PRESET_LIMIT = 50
    const TUNE_PRESET_NAME_LIMIT = 40
    const APPROVAL_NATIVE_KEY = 'dsh-theme-endfield-approval-native'
    const TUNE_SCHEMES = ['light', 'dark']
    /* Playback / render order, also the row order of the 06 group. */
    const TUNE_ROLES = ['backdrop', 'accent', 'caret', 'focus', 'ink', 'paper', 'line', 'mask', 'tableHover']
    /* Which knobs a role actually has. A caret has no "brightness" because it is
       a 1px stroke: scaling it would only change its contrast by accident. */
    const TUNE_ROLE_DIMS = {
      backdrop: ['hex', 'bright', 'alpha'],
      accent: ['hex', 'bright', 'alpha'],
      caret: ['hex', 'alpha'],
      focus: ['hex', 'alpha'],
      ink: ['hex', 'bright', 'alpha'],
      paper: ['hex', 'bright', 'alpha'],
      line: ['hex', 'bright', 'alpha'],
      /* 视频蒙版: the veil over the background video. Its defaults are NOT the
         generic "no opinion" literals: opacity ships at 20% (the value that keeps
         DSH text readable over the footage), while colour ('' = follow the accent)
         and brightness (100 = match the theme background's luminance) are
         relational. See TUNE_ROLE_DEFAULTS. */
      mask: ['hex', 'bright', 'alpha'],
      /* 表格悬浮（v1.2.37）: the hover wash of table rows in conversations.
         hex '' = follow the theme: color-mix(in srgb, var(--edge-accent) <alpha>%,
         var(--dsw-alias-bg-base)) — alpha 15 is exactly the old fixed 15% wash.
         So the opacity knob alone can soften/strengthen the wash without touching
         the accent; once a custom colour is picked the wash becomes that colour
         at <alpha>% opacity and no longer follows the accent at all.
         v1.2.42: ::selection's background follows this role too.
         v1.2.43: ::selection uses the same colour at opacity × 2 (capped at 100),
         computed as --edge-selection-bg; this role now moves table-row hover AND
         selected-text highlight together (label-primary selection text is in CSS). */
      tableHover: ['hex', 'alpha'],
    }
    /* Per-role defaults, so the mask can ship at 20% opacity while every other
       role keeps the '' / 100 / 100 "no opinion" shape. Read by tuneSlot and by
       every reset path, so a reset cannot leave the mask at the generic 100%. */
    const TUNE_ROLE_DEFAULTS = {
      mask: { alpha: 20 },
      tableHover: { alpha: 15 },
    }
    const tuneRoleDefault = (role, part, fallback) => {
      const defaults = TUNE_ROLE_DEFAULTS[role]
      if (defaults !== undefined && defaults[part] !== undefined) return defaults[part]
      return fallback
    }
    const TUNE_HEX = /^#[0-9a-f]{6}$/i
    /* The watermark strengths the stylesheet ships (theme.css: --edge-wm-alpha).
       Mirrored here because the decor control multiplies them from JS when it is
       not at 100% — an inline custom property wins over BOTH the light rule and
       the dark-scheme rule, so the base has to be picked per scheme by hand. */
    const TUNE_WM_ALPHA = { light: 0.13, dark: 0.085 }
    /* Paper the focus ring is measured against when a scheme has no tuned paper. */
    const TUNE_BASE_PAPER = { light: '#e8e8e2', dark: '#101110' }
    /* Every custom property this block may write, so a reset can name them all
       instead of remembering them per role. */
    const TUNE_VARS = [
      '--edge-accent', '--edge-accent-rgb', '--edge-accent-deep', '--edge-accent-onpaper',
      '--edge-caret', '--edge-focus-ring', '--edge-wm-alpha', '--edge-backdrop',
      '--edge-video-mask', '--edge-table-hover', '--edge-selection-bg',
    ]
    /* v1.2.43 — selected-text opacity weight. Table hover paints the translucent
       tableHover wash on the row AND on every descendant (tr:hover, tr:hover *), so
       the layers compound (10% row + 10% cell = 19% effective) while ::selection is
       painted once. To make equal parameter values read as similarly strong, the
       selection background gets the SAME colour at min(100, tableHover.alpha * 2)%.
       This is a fixed design ratio, not a user-facing setting. */
    const TUNE_SELECTION_WEIGHT = 2
    const tuneIsDark = () => {
      if (typeof document === 'undefined' || document.body === null) return false
      return document.body.hasAttribute('data-ds-dark-theme')
    }
    const tuneActiveScheme = () => (tuneIsDark() ? 'dark' : 'light')
    const tuneOtherScheme = (scheme) => (scheme === 'dark' ? 'light' : 'dark')

    /* ---------------- colour maths (hex ↔ HSL, luminance) ---------------- */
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
    const tuneToHsl = (hex) => {
      let r = tuneRgb(hex).r / 255
      let g = tuneRgb(hex).g / 255
      let b = tuneRgb(hex).b / 255
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const l = (max + min) / 2
      let h = 0
      let s = 0
      if (max !== min) {
        const d = max - min
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
        else if (max === g) h = (b - r) / d + 2
        else h = (r - g) / d + 4
        h *= 60
      }
      return { h, s, l }
    }
    const tuneFromHsl = (hsl) => {
      const c = (1 - Math.abs(2 * hsl.l - 1)) * hsl.s
      const hp = ((hsl.h % 360) + 360) % 360 / 60
      const x = c * (1 - Math.abs((hp % 2) - 1))
      let rgb
      if (hp < 1) rgb = [c, x, 0]
      else if (hp < 2) rgb = [x, c, 0]
      else if (hp < 3) rgb = [0, c, x]
      else if (hp < 4) rgb = [0, x, c]
      else if (hp < 5) rgb = [x, 0, c]
      else rgb = [c, 0, x]
      const m = hsl.l - c / 2
      return tuneHexOf({ r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 })
    }
    /** The same hue/saturation, at the lightness whose luminance equals the target. */
    const tuneColourAtLuminance = (hex, target) => {
      const hsl = tuneToHsl(hex)
      let low = 0
      let high = 1
      let best = hex
      for (let i = 0; i < 24; i++) {
        const mid = (low + high) / 2
        const candidate = tuneFromHsl({ h: hsl.h, s: hsl.s, l: mid })
        const luminance = tuneLuminance(candidate)
        best = candidate
        if (Math.abs(luminance - target) < 0.0015) return candidate
        if (luminance < target) low = mid
        else high = mid
      }
      return best
    }
    const tuneLuminance = (hex) => {
      const channel = (v) => {
        v /= 255
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
      }
      const rgb = tuneRgb(hex)
      return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b)
    }
    const tuneContrast = (a, b) => {
      const la = tuneLuminance(a)
      const lb = tuneLuminance(b)
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
    }

    /* ---------------- the archive (per-scheme slots) ---------------- */
    const tuneSlot = (role, raw) => {
      const dims = TUNE_ROLE_DIMS[role]
      const out = {
        hex: '',
        bright: tuneRoleDefault(role, 'bright', 100),
        alpha: tuneRoleDefault(role, 'alpha', 100),
        src: 'auto',
      }
      if (raw === null || typeof raw !== 'object') return out
      if (dims.includes('hex')) {
        const hex = typeof raw.hex === 'string' ? raw.hex.trim() : ''
        out.hex = TUNE_HEX.test(hex) ? hex.toLowerCase() : ''
      }
      if (dims.includes('bright')) {
        const bright = Number.parseInt(raw.bright, 10)
        out.bright = Number.isFinite(bright) ? Math.min(140, Math.max(60, bright)) : tuneRoleDefault(role, 'bright', 100)
      }
      if (dims.includes('alpha')) {
        const alpha = Number.parseInt(raw.alpha, 10)
        out.alpha = Number.isFinite(alpha) ? Math.min(100, Math.max(0, alpha)) : tuneRoleDefault(role, 'alpha', 100)
      }
      out.src = raw.src === 'user' ? 'user' : 'auto'
      return out
    }
    const tuneEmptyProfile = () => {
      const profile = {}
      for (const role of TUNE_ROLES) profile[role] = tuneSlot(role, null)
      return profile
    }
    const tuneEmptyModel = () => {
      const model = {}
      for (const scheme of TUNE_SCHEMES) model[scheme] = tuneEmptyProfile()
      return model
    }
    const tuneSlotHasOwnChoice = (role, slot) => {
      if (slot.hex !== '') return true
      /* mask and tableHover keep meaningful knobs in "follow the theme" mode:
         the mask's opacity/brightness, and tableHover's wash strength (alpha is
         the accent share until a custom colour is chosen). Without counting
         these, alpha-only edits would never read as 已微调 / match a preset. */
      if (role === 'mask') {
        return slot.alpha !== tuneRoleDefault(role, 'alpha', 100)
          || slot.bright !== tuneRoleDefault(role, 'bright', 100)
      }
      if (role === 'tableHover') return slot.alpha !== tuneRoleDefault(role, 'alpha', 100)
      return false
    }
    const tuneModelHasValues = (model) => TUNE_SCHEMES.some((scheme) =>
      TUNE_ROLES.some((role) => tuneSlotHasOwnChoice(role, model[scheme][role])))

    /* Installations that tuned on v1.2.11–v1.2.13 wrote flat keys. They are no
       longer declared by the schema, so they are only readable through the RAW
       section (schemastery passes undeclared keys through). Both schemes get the
       same values and src "user": the visual result is preserved exactly, and the
       next edit resumes predicting the other side. */
    const TUNE_LEGACY_FIELDS = {
      backdrop: ['tintBackdrop', 'tintBackdropBright', 'tintBackdropAlpha'],
      accent: ['tintAccent', 'tintAccentBright', 'tintAccentAlpha'],
      caret: ['tintCaret', 'tintCaretBright', 'tintCaretAlpha'],
      focus: ['tintFocus', 'tintFocusBright', 'tintFocusAlpha'],
      ink: ['tintInk', 'tintInkBright', 'tintInkAlpha'],
      paper: ['tintPaper', 'tintPaperBright', 'tintPaperAlpha'],
      line: ['tintLine', 'tintLineBright', 'tintLineAlpha'],
    }
    const tuneModelFromLegacy = () => {
      const raw = prefsRawSection()
      if (raw === null || typeof raw !== 'object') return null
      const model = tuneEmptyModel()
      let found = false
      for (const role of TUNE_ROLES) {
        const legacyKeys = TUNE_LEGACY_FIELDS[role]
        /* A role added after the flat-field era (视频蒙版) has no legacy key; it
           simply has nothing to migrate. */
        if (legacyKeys === undefined) continue
        const [hexKey, brightKey, alphaKey] = legacyKeys
        const hex = typeof raw[hexKey] === 'string' ? raw[hexKey] : ''
        if (!TUNE_HEX.test(hex)) continue
        const slot = tuneSlot(role, {
          hex,
          bright: raw[brightKey],
          alpha: raw[alphaKey],
          src: 'user',
        })
        model.light[role] = tuneSlot(role, slot)
        model.dark[role] = tuneSlot(role, slot)
        found = true
      }
      return found ? model : null
    }
    const tuneReadDecor = () => {
      const parsed = Number.parseInt(prefsGet(TUNE_DECOR_KEY), 10)
      return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 100
    }
    /** The stored archive, with the legacy flat keys folded in when it is empty. */
    const tuneReadModel = () => {
      let model = tuneEmptyModel()
      try {
        const text = prefsGet(TUNE_PROFILES_KEY)
        if (typeof text === 'string' && text !== '') {
          const raw = JSON.parse(text)
          for (const scheme of TUNE_SCHEMES) {
            const stored = raw !== null && typeof raw === 'object' ? raw[scheme] : undefined
            if (stored === undefined || stored === null || typeof stored !== 'object') continue
            for (const role of TUNE_ROLES) model[scheme][role] = tuneSlot(role, stored[role])
          }
        }
      } catch (e) {
        model = tuneEmptyModel()
      }
      if (!tuneModelHasValues(model)) {
        const legacy = tuneModelFromLegacy()
        if (legacy !== null) return legacy
      }
      return model
    }
    /** The active-scheme view the panel and the appliers read. */
    const readTune = () => {
      const model = tuneReadModel()
      const scheme = tuneActiveScheme()
      const decor = tuneReadDecor()
      return {
        scheme,
        other: tuneOtherScheme(scheme),
        /* The panel binds every row the same way, so the scheme-independent
           decor strength rides along as a pseudo-slot (hex stays empty: it is a
           multiplier, not a colour). */
        roles: Object.assign({}, model[scheme], {
          decor: { hex: '', bright: 100, alpha: decor, src: decor === 100 ? 'auto' : 'user' },
        }),
        slots: model,
        decor,
        customised: tuneModelHasValues(model) || decor !== 100,
      }
    }

    /* ---------------- prediction (author one side, cache the other) ---------------- */
    /* Surface-like roles invert lightness: the relationship "this tone sits above
       / below the page" survives, the absolute value does not. The clamps keep
       near-black and near-white out of the 0/100 ends where a hue collapses. */
    const TUNE_INVERT_ROLES = {
      paper: [0.03, 0.97],
      backdrop: [0.03, 0.97],
      ink: [0.05, 0.99],
      line: [0.06, 0.94],
    }
    /** Walk lightness until `colour` clears `ratio` against `against`. */
    const tuneContrastAdjust = (h, s, l, dark, against) => {
      const direction = dark ? 1 : -1
      let next = l
      for (let i = 0; i < 50; i++) {
        const candidate = tuneFromHsl({ h, s, l: next })
        if (tuneContrast(candidate, against) >= 3) return candidate
        next = Math.min(0.98, Math.max(0.02, next + direction * 0.02))
      }
      return tuneFromHsl({ h, s, l: next })
    }
    /**
     * The predicted colour for one role in `target`, given the authored colour.
     *
     * @param role - one of TUNE_ROLES.
     * @param hex - the authored colour (`#rrggbb`).
     * @param target - the scheme being predicted ('light' | 'dark').
     * @param paperHex - the target scheme's paper (used by the focus-ring floor).
     * @returns the predicted `#rrggbb`.
     */
    const tunePredictColour = (role, hex, target, paperHex) => {
      const hsl = tuneToHsl(hex)
      if (role === 'accent' || role === 'caret' || role === 'focus' || role === 'mask' || role === 'tableHover') {
        const neutral = hsl.s < 0.15
        const shifted = target === 'dark'
          ? Math.min(0.96, Math.max(0.45, hsl.l + 0.3))
          : Math.min(0.55, Math.max(0.08, hsl.l - 0.3))
        /* A grey caret has no hue worth preserving; inverting keeps it grey. */
        const lightness = neutral ? 1 - hsl.l : shifted
        if (role === 'focus') return tuneContrastAdjust(hsl.h, hsl.s, lightness, target === 'dark', paperHex)
        return tuneFromHsl({ h: hsl.h, s: hsl.s, l: lightness })
      }
      const bounds = TUNE_INVERT_ROLES[role] || [0.05, 0.95]
      return tuneFromHsl({ h: hsl.h, s: hsl.s, l: Math.min(bounds[1], Math.max(bounds[0], 1 - hsl.l)) })
    }
    /** One auto slot derived from `source`; a "follow the theme" source stays one. */
    const tunePredictSlot = (role, source, target, paperHex) => {
      if (source.hex === '') {
        return tuneSlot(role, { bright: source.bright, alpha: source.alpha, src: 'auto' })
      }
      return tuneSlot(role, {
        hex: tunePredictColour(role, source.hex, target, paperHex),
        bright: source.bright,
        alpha: source.alpha,
        src: 'auto',
      })
    }
    /**
     * Re-derive every AUTO slot of the opposite scheme from `authored`.
     *
     * Never touches a slot whose `src` is "user": that value was chosen by hand in
     * that scheme and a later edit on the other side must not overwrite it. Paper
     * and backdrop are predicted first so the focus ring can be measured against
     * the paper the other scheme will actually have.
     */
    const tunePredictFrom = (model, authored) => {
      const other = tuneOtherScheme(authored)
      for (const role of ['paper', 'backdrop']) {
        if (model[other][role].src !== 'user') model[other][role] = tunePredictSlot(role, model[authored][role], other)
      }
      const paperSlot = model[other].paper
      const paperHex = paperSlot.hex === ''
        ? TUNE_BASE_PAPER[other]
        : tuneShade(paperSlot.hex, paperSlot.bright)
      for (const role of ['line', 'ink', 'accent', 'caret', 'focus', 'tableHover']) {
        if (model[other][role].src !== 'user') model[other][role] = tunePredictSlot(role, model[authored][role], other, paperHex)
      }
      return model
    }

    /* ---------------- writes ---------------- */
    const TUNE_WRITE = {
      backdrop: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      accent: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      caret: { hex: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      focus: { hex: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      ink: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      paper: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      line: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      /* 视频蒙版 lives in the same archive as the other roles; without this entry the
         06 调整 sliders would render but tuneWrite() returns early — a silent no-op. */
      mask: { hex: TUNE_PROFILES_KEY, bright: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      /* 表格悬浮: colour + opacity only (no brightness dimension). alpha is both
         the follow-the-theme accent share and the custom colour's opacity. */
      tableHover: { hex: TUNE_PROFILES_KEY, alpha: TUNE_PROFILES_KEY },
      decor: { alpha: TUNE_DECOR_KEY },
    }
    /** Write the archive back. One key, so the two schemes can never drift apart. */
    const tunePersist = (model) => {
      try { prefsSet(TUNE_PROFILES_KEY, JSON.stringify(model)) } catch (e) { /* transport not ready: the next edit retries */ }
    }
    const tuneWriteSlot = (model, scheme, role, part, value) => {
      const slot = model[scheme][role]
      if (part === 'hex') {
        const hex = String(value).trim()
        slot.hex = TUNE_HEX.test(hex) ? hex.toLowerCase() : ''
      } else if (part === 'bright') {
        const parsed = Number.parseInt(value, 10)
        slot.bright = Number.isFinite(parsed) ? Math.min(140, Math.max(60, parsed)) : tuneRoleDefault(role, 'bright', 100)
      } else if (part === 'alpha') {
        const parsed = Number.parseInt(value, 10)
        slot.alpha = Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : tuneRoleDefault(role, 'alpha', 100)
      }
      slot.src = 'user'
    }
    /* NOTE: no local write queue here. prefsSet already holds edits made before
       the transport is served and replays them onto the first ready section
       (the durable gate in 14-durable-gate.js); a second queue in this block
       would write the archive twice and fight that replay. */
    /** Write one knob of the ACTIVE scheme and predict the other side. */
    const tuneWrite = (role, part, value) => {
      const keys = TUNE_WRITE[role]
      if (keys === undefined || keys[part] === undefined) return
      if (role === 'decor') {
        const parsed = Number.parseInt(value, 10)
        prefsSet(TUNE_DECOR_KEY, String(Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 100))
        return
      }
      const model = tuneReadModel()
      const scheme = tuneActiveScheme()
      tuneWriteSlot(model, scheme, role, part, value)
      tunePredictFrom(model, scheme)
      tunePersist(model)
    }
    /** Every role of the ACTIVE scheme back to "follow the theme". */
    const tuneResetRole = (role) => {
      if (role === 'decor') { prefsSet(TUNE_DECOR_KEY, '100'); return }
      if (TUNE_WRITE[role] === undefined) return
      const model = tuneReadModel()
      const scheme = tuneActiveScheme()
      model[scheme][role] = tuneSlot(role, { src: 'auto' })
      tunePredictFrom(model, scheme)
      tunePersist(model)
    }
    /** Both schemes back to "follow the theme". */
    const tuneReset = () => {
      prefsSet(TUNE_PROFILES_KEY, JSON.stringify(tuneEmptyModel()))
      prefsSet(TUNE_DECOR_KEY, '100')
    }

    /* ---------------- presets（保存微调 / 快速切换） ----------------
       A preset is a NAMED SNAPSHOT of the whole archive: both schemes plus the
       decor strength (the approval shape is not tuning, so it is deliberately
       left out). Presets live in their own JSON array field; applying one just
       copies the snapshot back into `tintProfiles` + `tintDecor`, which keeps
       the archive the single source of truth — a preset can never drift out of
       sync with what is on screen.
       The ACTIVE preset is DERIVED, not stored: a preset is active while the
       current archive is value-identical to it, so any manual edit immediately
       reads as "自定义（未保存）" without an extra flag to keep coherent.
       Names are unique case-insensitively after trimming — two presets that read
       the same in a dropdown are a bug, not a feature. */
    const tunePresetValues = (profiles, decor) => {
      const out = { light: {}, dark: {}, decor }
      for (const scheme of TUNE_SCHEMES) {
        for (const role of TUNE_ROLES) {
          const slot = profiles[scheme][role]
          /* src is authorship metadata, not appearance: two presets that look the
             same are the same preset even when one slot was predicted. */
          out[scheme][role] = { hex: slot.hex, bright: slot.bright, alpha: slot.alpha }
        }
      }
      return out
    }
    const tunePresetSignature = (profiles, decor) => JSON.stringify(tunePresetValues(profiles, decor))
    const tuneNormalizePreset = (raw) => {
      if (raw === null || typeof raw !== 'object') return null
      const name = typeof raw.name === 'string' ? raw.name.trim() : ''
      if (name === '' || Array.from(name).length > TUNE_PRESET_NAME_LIMIT) return null
      const profiles = tuneEmptyModel()
      const source = raw.profiles
      if (source !== null && typeof source === 'object') {
        for (const scheme of TUNE_SCHEMES) {
          const stored = source[scheme]
          if (stored === null || typeof stored !== 'object') continue
          for (const role of TUNE_ROLES) profiles[scheme][role] = tuneSlot(role, stored[role])
        }
      }
      const decorParsed = Number.parseInt(raw.decor, 10)
      return {
        name,
        profiles,
        decor: Number.isFinite(decorParsed) ? Math.min(100, Math.max(0, decorParsed)) : 100,
      }
    }
    /** Every readable preset, in save order; corrupt entries are dropped. */
    const tuneReadPresets = () => {
      try {
        const text = prefsGet(TUNE_PRESETS_KEY)
        if (typeof text !== 'string' || text === '') return []
        const raw = JSON.parse(text)
        if (!Array.isArray(raw)) return []
        const out = []
        for (const entry of raw) {
          const preset = tuneNormalizePreset(entry)
          if (preset === null) continue
          if (out.some((p) => p.name.toLowerCase() === preset.name.toLowerCase())) continue
          out.push(preset)
          if (out.length >= TUNE_PRESET_LIMIT) break
        }
        return out
      } catch (e) {
        return []
      }
    }
    const tunePersistPresets = (list) => {
      try { prefsSet(TUNE_PRESETS_KEY, JSON.stringify(list)) } catch (e) { /* transport not ready */ }
    }
    /** The name of the preset the current archive equals, or '' when customised. */
    const tuneActivePreset = () => {
      const signature = tunePresetSignature(tuneReadModel(), tuneReadDecor())
      const preset = tuneReadPresets().find((entry) => tunePresetSignature(entry.profiles, entry.decor) === signature)
      return preset === undefined ? '' : preset.name
    }
    /**
     * Snapshot the current archive under `rawName`.
     *
     * @returns `{ ok: true, name }` or `{ ok: false, code }` where code is
     *   'empty' | 'too-long' | 'conflict' | 'limit' — the panel maps each to its
     *   own message and keeps the dialog open.
     */
    const tuneSavePreset = (rawName) => {
      const name = typeof rawName === 'string' ? rawName.trim() : ''
      if (name === '') return { ok: false, code: 'empty' }
      if (Array.from(name).length > TUNE_PRESET_NAME_LIMIT) return { ok: false, code: 'too-long' }
      const list = tuneReadPresets()
      const lower = name.toLowerCase()
      if (list.some((entry) => entry.name.toLowerCase() === lower)) return { ok: false, code: 'conflict' }
      if (list.length >= TUNE_PRESET_LIMIT) return { ok: false, code: 'limit' }
      list.push({ name, profiles: tuneReadModel(), decor: tuneReadDecor() })
      tunePersistPresets(list)
      return { ok: true, name }
    }
    /** Copy a preset back into the archive; the theme re-applies through the store. */
    const tuneApplyPreset = (name) => {
      const preset = tuneReadPresets().find((entry) => entry.name === name)
      if (preset === undefined) return { ok: false, code: 'missing' }
      prefsSet(TUNE_PROFILES_KEY, JSON.stringify(preset.profiles))
      prefsSet(TUNE_DECOR_KEY, String(preset.decor))
      return { ok: true, name }
    }
    /**
     * Overwrite the NAMED preset with the CURRENT archive/decor, keeping its name.
     *
     * This is the 「刷新预设」 action: apply a preset, tweak a few knobs, then write
     * the result back under the same name instead of deleting and re-saving it.
     * Matching is case-insensitive (preset names are unique that way), and the
     * stored spelling of the name is preserved.
     *
     * @returns `{ ok: true, name }` or `{ ok: false, code: 'missing' }`.
     */
    const tuneRefreshPreset = (rawName) => {
      const name = typeof rawName === 'string' ? rawName.trim() : ''
      if (name === '') return { ok: false, code: 'missing' }
      const list = tuneReadPresets()
      const lower = name.toLowerCase()
      const index = list.findIndex((entry) => entry.name.toLowerCase() === lower)
      if (index < 0) return { ok: false, code: 'missing' }
      const target = list[index]
      list[index] = { name: target.name, profiles: tuneReadModel(), decor: tuneReadDecor() }
      tunePersistPresets(list)
      return { ok: true, name: target.name }
    }
    const tuneDeletePreset = (name) => {
      const list = tuneReadPresets()
      const next = list.filter((entry) => entry.name !== name)
      if (next.length === list.length) return { ok: false, code: 'missing' }
      tunePersistPresets(next)
      return { ok: true, name }
    }

    /* ---------------- application ---------------- */
    /* The token layer is owned by 41-mount-tokens.js (one registration for the
       whole theme, disposed with the run). The tuner only asks it to rebuild,
       through this hook, so there is never a second competing layer. */
    let tuneTokenHook = () => {}
    /* Set by 42-mount-tail / cleared by unmount: the scheme observer stays
       installed for the whole page, and must not re-apply tuned values to a page
       whose stylesheet has been torn down. */
    let tuneMounted = false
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
     * Apply the stylesheet half of the ACTIVE scheme's archive to <body>.
     *
     * Removing a property (rather than writing the palette's value back) is what
     * keeps the palette switch free: with no inline property, the palette class is
     * once again the only thing deciding that role. On a scheme flip the observer
     * below calls this again, which is what makes the cached other-side values
     * show up instantly.
     */
    const syncTune = () => {
      if (!tuneMounted) return
      if (typeof document === 'undefined' || document.body === null) return
      const style = document.body.style
      if (!style || typeof style.setProperty !== 'function') return
      const tune = readTune()
      const active = tune.roles
      if (active.accent.hex !== '') {
        const accent = tuneShade(active.accent.hex, active.accent.bright)
        tuneVar(style, '--edge-accent', tuneWithAlpha(accent, active.accent.alpha))
        tuneVar(style, '--edge-accent-rgb', tuneChannels(accent))
        /* The two derived steps the stylesheet defines per palette: the hover/
           pressed step (≈8% darker) and the "survives on cream as a fill" step
           (≈14.5% darker). Derived from the tuned accent so a filled button and
           its hover state stay one colour family.
           The hover/deep step MUST keep the tuned accent's alpha. --edge-accent is
           written with tuneWithAlpha(accent, alpha); if --edge-accent-deep dropped
           that alpha it became fully opaque while the button's resting fill stayed
           translucent — e.g. the plugin page 「添加插件」 primary button at tuned
           alpha 79% went from rgba(247,242,80,.79) to opaque rgb(227,223,74) on
           hover: brighter and harder, the opposite of a hover step. Same alpha as
           the base means the hover is simply ~8% darker. onpaper is a legibility
           substitute used as TEXT ink (--dsw-static-deepseek-450), so it stays
           opaque on purpose. */
        tuneVar(style, '--edge-accent-deep', tuneWithAlpha(tuneShade(accent, 92), active.accent.alpha))
        tuneVar(style, '--edge-accent-onpaper', tuneShade(accent, 85.5))
      } else {
        for (const name of ['--edge-accent', '--edge-accent-rgb', '--edge-accent-deep', '--edge-accent-onpaper']) tuneVar(style, name, null)
      }
      /* 背景底色: the attribute is what gates the fill-clearing rules in the
         stylesheet (the same shape as the approval switch), so it rides the same
         body the inline variable does. Both halves are feature-detected for the
         in-process test stand-ins. */
      if (active.backdrop.hex !== '') {
        tuneVar(style, '--edge-backdrop', tuneWithAlpha(tuneShade(active.backdrop.hex, active.backdrop.bright), active.backdrop.alpha))
      } else {
        tuneVar(style, '--edge-backdrop', null)
      }
      if (typeof document.body.setAttribute === 'function' && typeof document.body.removeAttribute === 'function') {
        if (active.backdrop.hex !== '') document.body.setAttribute('data-endfield-backdrop', '')
        else document.body.removeAttribute('data-endfield-backdrop')
      }
      tuneVar(style, '--edge-caret', active.caret.hex === '' ? null : tuneWithAlpha(active.caret.hex, active.caret.alpha))
      tuneVar(style, '--edge-focus-ring', active.focus.hex === '' ? null : tuneWithAlpha(active.focus.hex, active.focus.alpha))
      /* 视频蒙版（06 调整）：a veil above the background video and below the app.
         Defaults are relational, not literals: colour follows the accent, its
         LUMINANCE matches the theme background's (brightness 100), and it ships at
         20% opacity. The luminance match needs the CURRENT accent and paper, so it
         is computed here rather than in CSS; this runs on mount / pref change /
         scheme flip, never per frame. */
      const mask = active.mask
      let maskBase = mask.hex
      if (maskBase === '') {
        let channels = ''
        try { channels = getComputedStyle(document.body).getPropertyValue('--edge-accent-rgb').trim() } catch (e) { channels = '' }
        const parsed = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(channels)
        maskBase = parsed !== null
          ? tuneHexOf({ r: Number(parsed[1]), g: Number(parsed[2]), b: Number(parsed[3]) })
          : TUNE_BASE_PAPER[tuneIsDark() ? 'dark' : 'light']
      }
      const backgroundHex = (() => {
        try {
          const raw = getComputedStyle(document.body).getPropertyValue('--dsw-alias-bg-base').trim()
          const hex = /^#([0-9a-f]{6})$/i.exec(raw)
          if (hex !== null) return '#' + hex[1]
          const rgb = /^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(raw)
          if (rgb !== null) return tuneHexOf({ r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) })
        } catch (e) { /* fall through to the scheme base */ }
        return TUNE_BASE_PAPER[tuneIsDark() ? 'dark' : 'light']
      })()
      const maskLuminance = Math.min(0.98, Math.max(0.004, tuneLuminance(backgroundHex) * (mask.bright / 100)))
      tuneVar(style, '--edge-video-mask', tuneWithAlpha(tuneColourAtLuminance(maskBase, maskLuminance), mask.alpha))

      /* 表格悬浮（v1.2.37）: the table-row hover wash used to be a fixed
         color-mix(accent 15%, bg-base) that only followed 强调色. It is now driven
         by its own role. Since v1.2.43 the text ::selection background is the SAME
         colour at a weighted OPACITY: alpha × TUNE_SELECTION_WEIGHT, capped at 100
         (see --edge-selection-bg below; 17-tune only computes it, ::selection uses it):
           - hex '' + alpha 15 (default): no inline var → the stylesheet fallbacks are
             the exact old table color-mix(accent 15%, bg-base) for table rows and
             color-mix(accent 30%, bg-base) for selection (15 × 2);
           - hex '' + other alpha: same accent-derived mix, with alpha as the share
             for table rows and min(100, alpha × 2) for selection;
           - custom hex: <hex> at <alpha>% opacity for table rows, min(100, alpha×2)%
             for selection, independent of the accent.
         Only these two wash consumers change; every other accent consumer is untouched. */
      const tableHover = active.tableHover
      const selectionAlpha = Math.min(100, tableHover.alpha * TUNE_SELECTION_WEIGHT)
      if (tableHover.hex !== '') {
        tuneVar(style, '--edge-table-hover', tuneWithAlpha(tableHover.hex, tableHover.alpha))
        tuneVar(style, '--edge-selection-bg', tuneWithAlpha(tableHover.hex, selectionAlpha))
      } else if (tableHover.alpha !== tuneRoleDefault('tableHover', 'alpha', 100)) {
        tuneVar(style, '--edge-table-hover', 'color-mix(in srgb, var(--edge-accent) ' + String(tableHover.alpha) + '%, var(--dsw-alias-bg-base))')
        tuneVar(style, '--edge-selection-bg', 'color-mix(in srgb, var(--edge-accent) ' + String(selectionAlpha) + '%, var(--dsw-alias-bg-base))')
      } else {
        tuneVar(style, '--edge-table-hover', null)
        tuneVar(style, '--edge-selection-bg', null)
      }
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
    /* The scheme can flip while the page is open — that is the whole point of the
      两条档案. Re-apply on the attribute change so the cached opposite-side values
       show up without a reload (and re-register the token layer, whose light/dark
       pairs also changed). */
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

    /* Exposed for tests: the archive model, the prediction heuristic and the
       colour maths, asserted without a browser (test/tune-colors.test.js). */
    module.exports.__tune = {
      readTune, tuneReadModel, tunePredictColour, tunePredictSlot, tunePredictFrom,
      tuneShade, tuneWithAlpha, tuneChannels, tuneToHsl, tuneFromHsl, tuneContrast,
      tuneWrite, tuneReset, tuneResetRole, syncTune, TUNE_WRITE, TUNE_ROLES, TUNE_SCHEMES,
      TUNE_PROFILES_KEY, TUNE_DECOR_KEY, TUNE_PRESETS_KEY,
      tuneReadPresets, tuneSavePreset, tuneApplyPreset, tuneDeletePreset, tuneRefreshPreset, tuneActivePreset,
      TUNE_PRESET_LIMIT, TUNE_PRESET_NAME_LIMIT,
    }

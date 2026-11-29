
    let disposeToken = () => {}
    let disposeStyles = () => {}
    let mounted = false
    /* The token layer's BASE map. One entry per --dsw-* the theme claims, each a
       {light, dark} pair. Kept as a function (not a shared object) because the
       颜色微调 block re-registers this layer with derived values, and mutating a
       shared literal across registrations is how one tint would leak into the
       next one. */
    const edgeTokenBase = () => ({
      '--dsw-alias-bg-base': {
        light: '#e8e8e2',
        dark: '#101110',
      },
      '--dsw-alias-bg-layer-1': {
        light: '#f2f2ec',
        dark: '#181a18',
      },
      '--dsw-alias-bg-layer-2': {
        light: '#dcddd6',
        dark: '#1e201d',
      },
      '--dsw-alias-bg-overlay': {
        light: '#f2f2ec',
        dark: '#1c1e1c',
      },
      '--dsw-alias-border-l1': {
        light: '#d8d9d5',
        dark: '#343633',
      },
      '--dsw-alias-border-l2': {
        light: '#b6b8b3',
        dark: '#4a4d49',
      },
      '--dsw-alias-brand-primary': {
        light: '#101110',
        /* The one ACCENT-carrying token in this layer, so it is the one that must
           not be a literal. A token value may itself be a var() reference: the app
           writes these as inline properties on <body>, the palette variables are
           declared on <body> too, so the reference resolves on the same element and
           re-resolves when the palette class flips — no re-registration of this
           layer, no JS repaint. Verified by test/palette-switch.test.js, which
           caught exactly this token still reading #fff500 after a flip. */
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-label-primary': {
        light: '#101110',
        dark: '#f5f5f0',
      },
      '--dsw-alias-label-secondary': {
        light: '#4a4c48',
        dark: '#898d89',
      },
      '--dsw-alias-state-error-primary': {
        light: '#ff3b30',
        dark: '#ff6b61',
      },
      '--dsw-alias-state-success-primary': {
        light: '#2f9e44',
        dark: '#4fbf5c',
      },
      '--dsw-alias-state-warn-primary': {
        light: '#d9822b',
        dark: '#ffb700',
      },
      '--dsw-specific-sidebar-fill': {
        light: '#e8e8e2',
        dark: '#101110',
      },
      /* ---------- menus stay OPAQUE (0.2's translucent menu material) ----------
         Every 0.2 menu is drawn by the shared MenuSurface primitive (shipped by
         @deepseek-ai/dsh-client-ui-primitives, consumed by dsh-client-ui-commands,
         dsh-client-ui-input-trigger, dsh-client-ui-model-selection, …): one
         [data-menu-material="translucent"] box whose ONLY paint is a z-index:-1 child

             .<hash>_material { position:absolute; inset:0; z-index:-1;
               border-radius:inherit;
               background: var(--dsw-menu-surface-fill);
               backdrop-filter: var(--dsw-menu-backdrop-filter); }

         with the two variables coming from the design platform:

             body { --dsw-menu-surface-fill:#f8f9fa94;      (light, 58% alpha)
                    --dsw-specific-menu:var(--dsw-menu-surface-fill); }
             body[data-ds-dark-theme] { --dsw-menu-surface-fill:#43454a73; }  (45%)
             [data-menu-material] { --dsw-menu-backdrop-filter:blur(40px) saturate(150%) }

         So the shipped menu surface is a TRANSLUCENT fill that leans on a 40px
         backdrop blur for its separation — and it is the only surface in the app the
         theme left alone.

         Reported symptom: the slash-command menu read as having NO background at all,
         with the transcript legible straight through it. There is no theme rule to
         blame (the theme paints no menu and sets no backdrop-filter outside glass),
         which fits the mechanism: the blur does not composite in this window (Chromium
         cannot blur a transparent window, which is why the same component ships a
         separate opaque `data-menu-backing` element for macOS only), so the 45% fill
         lands on top of the contour sheet a couple of RGB steps away from the page
         colour — a panel that is technically painted and visually absent.

         The fix is one token, not a selector: the theme already owns an opaque
         popover colour (--dsw-alias-bg-overlay, the app's own "Overlay and popover
         background"), so the menu surface is pinned to it. Every MenuSurface inherits
         it, and so does --dsw-specific-menu, which is defined as
         var(--dsw-menu-surface-fill). A token cannot be renamed out from under us the
         way a hashed class name can.

         The blur is deliberately LEFT IN PLACE: an opaque fill paints over whatever
         the backdrop filter produced, so the platform keeps its own compositing path
         (and its macOS backing element) while the user sees a solid panel. Removing it
         would mean adding a rule that must match a hashed class, for no visual gain.

         Guarded by test/menu-surface.test.js: it renders this exact markup over a
         striped backdrop, proves the shipped default really is translucent (the
         fixture is not vacuous), then runs the real client.js and requires EVERY pixel
         inside the menu to be the opaque overlay colour. check.js pins the token name
         and its value, and selftest.js injects the shipped translucent literal back to
         prove the guard bites. */
      '--dsw-menu-surface-fill': {
        light: 'var(--dsw-alias-bg-overlay)',
        dark: 'var(--dsw-alias-bg-overlay)',
      },
      /* Turn-status label ("Deep diving…") on DSH 0.2, where it stopped being
         gradient text. The label moved from
         @deepseek-ai/dsh-client-ui-conversation (gradient text: background-image
         plus background-clip:text, recoloured by the two rules further down) to
         @deepseek-ai/dsh-client-ui-chat, whose whole rule is

             .<hash>_running {
               --dsw-alias-label-shimmer: var(--dsw-alias-label-deep-diving-shimmer);
               color: var(--dsw-alias-label-deep-diving);
             }

         over a masked-sweep overlay. There is no gradient left to repaint, so the
         label is retinted through the two tokens it actually reads — the same
         seam this layer already uses for every other colour:
             -deep-diving          rests the glyphs
             -deep-diving-shimmer  is what the mask reveals as the sweep
         Both are declared by @deepseek-ai/dsh-client-ui-theme on <body> and
         consumed ONLY by that one chat rule (verified against the shipped 0.2
         bundles), so retinting them here cannot bleed into another surface.
         Values reuse the measured --edge-status-* stops, so the contrast work
         documented on the turn-status rules below still applies unchanged: light
         dips to #6b5d00 / #3f3600, dark lifts to #fff500 / #a08a00, and the
         武陵青 palette swaps both pairs by redefining --edge-status-* on body. */
      '--dsw-alias-label-deep-diving': {
        light: 'var(--edge-status-light)',
        dark: 'var(--edge-status-dark)',
      },
      '--dsw-alias-label-deep-diving-shimmer': {
        light: 'var(--edge-status-light-mid)',
        dark: 'var(--edge-status-dark-mid)',
      },
    })
    /* ---------- 颜色微调 → token roles ----------
       Ink / paper / borders are --dsw-* aliases, and those are the app's inline
       properties on <body>: a stylesheet declaration cannot beat them, so the
       tuning is applied by RE-REGISTERING this layer with derived values (see
       17-tune.js for the value model). Only the roles the user actually tuned are
       rewritten; every other token keeps the value above, so an untouched role
       cannot drift when a neighbour is tuned.
       The derived steps are derived ON PURPOSE:
         paper  layer-1 sits a step lighter, layer-2 a step deeper (light mode)
                or deeper still (dark mode) — one tone, hierarchy preserved;
         line   l2 is the stronger keyline: deeper on cream, lighter on ink;
         ink    secondary text follows the chosen ink at reduced strength so a
                tuned primary never leaves a colder grey next to it. */
    const applyTokenTints = (tokens, tune) => {
      if (tune.paper.hex !== '') {
        const paperAt = (delta) => tuneWithAlpha(
          tuneShade(tune.paper.hex, tune.paper.bright + delta), tune.paper.alpha)
        tokens['--dsw-alias-bg-base'] = { light: paperAt(0), dark: paperAt(0) }
        tokens['--dsw-alias-bg-layer-1'] = { light: paperAt(5), dark: paperAt(6) }
        tokens['--dsw-alias-bg-layer-2'] = { light: paperAt(-6), dark: paperAt(10) }
        tokens['--dsw-alias-bg-overlay'] = { light: paperAt(5), dark: paperAt(6) }
        tokens['--dsw-specific-sidebar-fill'] = { light: paperAt(0), dark: paperAt(0) }
      }
      if (tune.line.hex !== '') {
        const lineAt = (factor) => tuneWithAlpha(
          tuneShade(tune.line.hex, tune.line.bright * factor), tune.line.alpha)
        tokens['--dsw-alias-border-l1'] = { light: lineAt(1), dark: lineAt(1) }
        tokens['--dsw-alias-border-l2'] = { light: lineAt(0.84), dark: lineAt(1.35) }
      }
      if (tune.ink.hex !== '') {
        const inkAt = (factor) => tuneWithAlpha(
          tuneShade(tune.ink.hex, tune.ink.bright * factor), tune.ink.alpha)
        tokens['--dsw-alias-label-primary'] = { light: inkAt(1), dark: inkAt(1) }
        tokens['--dsw-alias-label-secondary'] = { light: inkAt(0.62), dark: inkAt(1.35) }
      }
    }
    /* Re-register the whole token layer. Disposing first is what makes the call
       idempotent: a tuned layer replacing an untuned one (or a second tuned pass
       on the same page) must not leave two registrations fighting. */
    const applyTokenLayer = () => {
      try { disposeToken() } catch (e) { /* the previous layer may be gone with its run */ }
      disposeToken = () => {}
      const tokens = edgeTokenBase()
      let tune = null
      try { tune = readTune() } catch (e) { tune = null }
      if (tune !== null) applyTokenTints(tokens, tune)
      disposeToken = theme.overrideTokens('edge-intelligence-theme', tokens)
    }
    /* 17-tune.js owns the value model; this is the one seam it uses to rebuild
       the layer, so the theme never has two competing token registrations. */
    tuneTokenHook = () => { if (mounted) applyTokenLayer() }
    const mount = () => {
      if (mounted) return
      mounted = true
      applyTokenLayer()
      disposeStyles = insertCss(`

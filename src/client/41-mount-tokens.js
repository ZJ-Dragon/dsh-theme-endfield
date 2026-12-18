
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
      /* Sticky menu group heading (MenuGroup [data-stuck], 0.3.0): app default is
         a bluish gray band; match the opaque overlay the menu surface is pinned
         to so a pinned provider heading blends into the panel, under both the
         palette and 颜色微调. */
      '--dsw-alias-menu-group-header-fill': {
        light: 'var(--dsw-alias-bg-overlay)',
        dark: 'var(--dsw-alias-bg-overlay)',
      },
      /* ---------- DSH 0.3.0: the design platform owns these tokens in a sheet the
         theme's cascade cannot beat ----------
         The send button (and its hover / on-color / business-primary consumers)
         used to be recoloured by the body-token block further down this sheet.
         0.3.0 inserts plugin styles through Solid's StyleSet, which PREPENDS each
         new style tag to <head>: every plugin sheet therefore lands BEFORE the
         earlier ones, so for equal specificity the earlier-loaded design-platform
         sheet (base bundle) wins over this theme's later, non-important body
         rules. The send button fell back to DeepSeek blue this way.
         Alias tokens are the seam the app itself applies INLINE on <body> (the
         theme presenter writes every active.tokens entry as body.style), and
         inline beats any stylesheet regardless of order. So the mappings that
         only lived in the stylesheet move here, as {light, dark} pairs; the CSS
         declarations stay as a harmless fallback for builds without the override
         seam. Values are verbatim copies of that fallback block.
         Guarded by test/send-button-colors.test.js (light / dark / theme-off,
         with the app's stock blue present in the fixture so a missing override is
         visible). */
      '--dsw-alias-bg-multi-select': {
        light: 'rgba(var(--edge-accent-rgb), 0.16)',
        dark: 'rgba(var(--edge-accent-rgb), 0.18)',
      },
      '--dsw-alias-bg-skeleton': {
        light: 'rgba(var(--edge-accent-rgb), 0.12)',
        dark: 'rgba(var(--edge-accent-rgb), 0.14)',
      },
      '--dsw-alias-border-l3': {
        light: '#b6b8b3',
        dark: '#4f534f',
      },
      '--dsw-alias-border-l4': {
        light: '#9a9d98',
        dark: '#5f6460',
      },
      '--dsw-alias-brand-primary-new-colorprimary-new-color': {
        light: '#101110',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-button-info-fill': {
        light: '#101110',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-button-info-hover': {
        light: '#2a2b28',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-interactive-bg-active': {
        light: 'rgba(var(--edge-accent-rgb), 0.26)',
        dark: 'rgba(var(--edge-accent-rgb), 0.28)',
      },
      '--dsw-alias-interactive-bg-hover': {
        light: 'rgba(var(--edge-accent-rgb), 0.16)',
        dark: 'rgba(var(--edge-accent-rgb), 0.18)',
      },
      '--dsw-alias-interactive-bg-hover-accent': {
        light: 'rgba(var(--edge-accent-rgb), 0.14)',
        dark: 'rgba(var(--edge-accent-rgb), 0.22)',
      },
      '--dsw-alias-interactive-bg-hover-solid': {
        light: 'var(--edge-accent)',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-label-primary-bluish': {
        light: '#101110',
        dark: '#f5f5f0',
      },
      '--dsw-alias-markdown-citation': {
        light: 'rgba(var(--edge-accent-rgb), 0.16)',
        dark: 'rgba(var(--edge-accent-rgb), 0.20)',
      },
      '--dsw-alias-markdown-code-block-banner': {
        light: 'rgba(var(--edge-accent-rgb), 0.10)',
        dark: 'rgba(var(--edge-accent-rgb), 0.12)',
      },
      '--dsw-alias-markdown-code-segment-selected': {
        light: 'rgba(var(--edge-accent-rgb), 0.22)',
        dark: 'rgba(var(--edge-accent-rgb), 0.26)',
      },
      '--dsw-alias-markdown-code-segment-unselected': {
        light: 'rgba(var(--edge-accent-rgb), 0.06)',
        dark: 'rgba(var(--edge-accent-rgb), 0.08)',
      },
      '--dsw-alias-markdown-inline-code': {
        light: 'rgba(var(--edge-accent-rgb), 0.14)',
        dark: 'rgba(var(--edge-accent-rgb), 0.18)',
      },
      '--dsw-alias-markdown-tag': {
        light: 'rgba(var(--edge-accent-rgb), 0.18)',
        dark: 'rgba(var(--edge-accent-rgb), 0.22)',
      },
      '--dsw-alias-scrollbar-bg-l1': {
        light: 'transparent',
        dark: 'transparent',
      },
      '--dsw-alias-scrollbar-bg-l2': {
        light: 'transparent',
        dark: 'transparent',
      },
      '--dsw-alias-scrollbar-hover-l1': {
        light: 'var(--edge-accent)',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-scrollbar-hover-l2': {
        light: 'var(--edge-accent)',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-state-business-primary': {
        light: '#101110',
        dark: 'var(--edge-accent)',
      },
      '--dsw-alias-state-business-tertiary': {
        light: 'rgba(var(--edge-accent-rgb), 0.14)',
        dark: 'rgba(var(--edge-accent-rgb), 0.22)',
      },
      '--dsw-specific-bubble': {
        light: '#f2f2ec',
        dark: '#181a18',
      },
      '--dsw-specific-bubble-highlight': {
        light: '#dcddd6',
        dark: '#242624',
      },
      '--dsw-specific-sidebar-nav-item-active': {
        light: 'rgba(var(--edge-accent-rgb), 0.16)',
        dark: 'rgba(var(--edge-accent-rgb), 0.20)',
      },
      '--dsw-specific-sidebar-nav-item-active-accent': {
        light: '#101110',
        dark: 'var(--edge-accent)',
      },
      '--dsw-specific-sidebar-nav-item-hover': {
        light: 'rgba(var(--edge-accent-rgb), 0.12)',
        dark: 'rgba(var(--edge-accent-rgb), 0.16)',
      },
      '--dsw-static-blue-900': {
        light: '#101110',
        dark: '#f5f5f0',
      },
      '--dsw-static-deepseek-100': {
        light: '#dcddd6',
        dark: '#242624',
      },
      '--dsw-static-deepseek-200': {
        light: '#d8d9d5',
        dark: '#2f312e',
      },
      '--dsw-static-deepseek-300': {
        light: '#c8cac5',
        dark: '#3a3c38',
      },
      '--dsw-static-deepseek-400': {
        light: '#757874',
        dark: '#898d89',
      },
      '--dsw-static-deepseek-450': {
        light: 'var(--edge-accent-onpaper)',
        dark: 'var(--edge-accent)',
      },
      '--dsw-static-deepseek-50': {
        light: '#dcddd6',
        dark: '#242624',
      },
      '--dsw-static-deepseek-500': {
        light: '#101110',
        dark: '#f5f5f0',
      },
      '--dsw-static-deepseek-600': {
        light: '#101110',
        dark: '#d8d9d5',
      },
      '--dsw-static-deepseek-800': {
        light: '#3a3c38',
        dark: '#343633',
      },
      '--dsw-static-deepseek-900': {
        light: '#2a2c2a',
        dark: '#242624',
      },
    })
    /* ---------- 颜色微调 → token roles（深浅两套分别落值） ----------
       Ink / paper / borders are --dsw-* aliases, and those are the app's inline
       properties on <body>: a stylesheet declaration cannot beat them, so the
       tuning is applied by RE-REGISTERING this layer (see 17-tune.js for the
       archive model). The layer carries BOTH schemes at once — { light, dark }
       per token — which is why a light/dark flip needs no re-registration here:
       the app picks the value for the scheme it painted, and the cached
       prediction for the other side is already in the map.

       Only roles whose ACTIVE archive slot is set are rewritten, per scheme
       independently: tuning paper in light predicts paper in dark, but a role the
       user never touched keeps the shipped value above. The derived steps are
       derived ON PURPOSE (one tone, hierarchy preserved):
         paper  layer-1 sits a step lighter, layer-2 a step deeper (light mode)
                or deeper still (dark mode);
         line   l2 is the stronger keyline: deeper on cream, lighter on ink;
         ink    secondary text follows the chosen ink at reduced strength so a
                tuned primary never leaves a colder grey next to it. */
    const applyTokenTints = (tokens, model) => {
      for (const scheme of TUNE_SCHEMES) {
        const slots = model[scheme]
        const dark = scheme === 'dark'
        if (slots.paper.hex !== '') {
          const paperAt = (delta) => tuneWithAlpha(
            tuneShade(slots.paper.hex, slots.paper.bright + delta), slots.paper.alpha)
          tokens['--dsw-alias-bg-base'][scheme] = paperAt(0)
          tokens['--dsw-alias-bg-layer-1'][scheme] = paperAt(dark ? 6 : 5)
          tokens['--dsw-alias-bg-layer-2'][scheme] = paperAt(dark ? 10 : -6)
          tokens['--dsw-alias-bg-overlay'][scheme] = paperAt(dark ? 6 : 5)
          tokens['--dsw-specific-sidebar-fill'][scheme] = paperAt(0)
        }
        if (slots.line.hex !== '') {
          const lineAt = (factor) => tuneWithAlpha(
            tuneShade(slots.line.hex, slots.line.bright * factor), slots.line.alpha)
          tokens['--dsw-alias-border-l1'][scheme] = lineAt(1)
          tokens['--dsw-alias-border-l2'][scheme] = lineAt(dark ? 1.35 : 0.84)
        }
        if (slots.ink.hex !== '') {
          const inkAt = (factor) => tuneWithAlpha(
            tuneShade(slots.ink.hex, slots.ink.bright * factor), slots.ink.alpha)
          tokens['--dsw-alias-label-primary'][scheme] = inkAt(1)
          tokens['--dsw-alias-label-secondary'][scheme] = inkAt(dark ? 1.35 : 0.62)
        }
      }
    }
    /* Re-register the whole token layer. Disposing first is what makes the call
       idempotent: a tuned layer replacing an untuned one (or a second tuned pass
       on the same page) must not leave two registrations fighting. */
    const applyTokenLayer = () => {
      try { disposeToken() } catch (e) { /* the previous layer may be gone with its run */ }
      disposeToken = () => {}
      const tokens = edgeTokenBase()
      let model = null
      try { model = tuneReadModel() } catch (e) { model = null }
      if (model !== null) applyTokenTints(tokens, model)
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

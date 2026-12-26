# Optional frosted glass

The `glass` setting is `off` by default. `subtle`, `standard` and `strong` add
bounded local blur (8/14/22 px) to the docked right panel. The composer card
receives the same opaque glass fill **without** the backdrop filter, and the
sidebar receives a static tint/sheen only. Text, native geometry and the selected
palette remain under the theme's existing control. Dark surfaces use their own
opacity levels. Fullscreen panels, dialogs, code blocks and menus are excluded.

The composer card deliberately keeps no `backdrop-filter`: a backdrop filter
(like any filter) makes the element the containing block for `position: fixed`
descendants. The send-button tooltip is fixed-positioned from viewport
coordinates, so blurring the card resolved the tooltip's coords against the
shrunk card box — clipping it past the card's right edge and making its
ResizeObserver re-measure in a loop (visible layout jitter). Keeping the opaque
tint preserves the glass look at none of the cost.

Unsupported backdrop filters use a .96 opaque fill; reduced-transparency uses
an opaque fill and removes blur. Disabling the theme removes the material
attribute and stylesheet. Stronger tiers increase opacity as well as blur, so
background motion competes less with foreground text. Blur still has a GPU cost;
this feature is not a performance optimization and does not promise video FPS.

Table hover and text selection share the dedicated tableHover wash (default 15%
accent tint over the base surface) with label-primary text; since v1.2.42 one
"表格悬浮" tune role moves both, and selection is no longer the full accent with
forced black text. Since v1.2.43 selection uses the same colour at 2× opacity,
capped at 100% (default 15% → 30%): the table rule paints its translucent wash
on the row and every descendant (so those layers compound), while selection is
painted once. This addresses issue #18 independently of whether glass is
enabled.

Validation: `npm run test:glass` (Node 22+, Chrome/Edge; `CHROME_PATH` supported)
checks four light/dark × valley/Wuling combinations, all opacity/blur tiers,
stable geometry, AA text contrast on hovered/selected cells, reduced-transparency,
fullscreen exclusion and teardown. The browser fixture uses isolated temporary
profiles and no account or model requests.

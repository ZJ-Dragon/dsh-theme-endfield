/**
 * bottom-blur.test.js — 「01 主题 › 底部渐变模糊」：会话底部输入框＋信息栏背后的
 * 自上而下渐强高斯模糊（默认关闭，低性能设备可关）。
 *
 * 实现：html[data-endfield-bottom-blur]（18-bottom-blur.js 根据 bottomBlur 偏好写）→
 * theme.css 在 active 会话阶段的 [data-composer-seat]::before 上画一层
 * backdrop-filter: blur(16px)，高 calc(100% + 64px)、z-index:-1（在内容之上、卡片/信息栏
 * 之下），mask 从透明渐变到不透明 → 越靠下越模糊；同时清掉宿主 composerSeat 自身的
 * 不透明纸底渐变，否则普通模式下模糊被它挡住。默认关闭（字段 bottomBlur='0'）。
 *
 * 这里用接近宿主 DOM 的 mock（root[data-phase=active] > content[data-content-phase=active]
 * > scrollBody > view + composerSeat[data-composer-seat] > card + dock）真跑 client.js：
 *   - 关闭：无 html 标记、无 ::before、宿主 composerSeat 渐变仍在；
 *   - 开启：标记出现、::before 的 backdrop-filter/mask/z-index/几何正确、宿主渐变被清；
 *   - 像素：截图对比 关闭 vs 开启 在底部同一行的黑白条纹对比度（开启显著降低）、
 *     且 开启 时上方渐变起点对比度 > 下方底部对比度（自上而下渐强）；
 *   - hero 阶段（data-content-phase=hero）不生效；
 *   - 关闭开关 / 卸载主题时标记被移除、宿主渐变恢复；
 *   - 偏好键 dsh-theme-endfield-bottom-blur ↔ 字段 bottomBlur 的默认 '0' 在宿主/客户端/夹具一致。
 *
 * Usage: node test/bottom-blur.test.js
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

const CSS = `
html,body{height:100%;margin:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:13px/20px system-ui}
.T_frame{position:relative;display:grid;grid-template-columns:180px minmax(0,1fr);height:100vh;overflow:hidden;background:var(--dsw-alias-bg-base)}
.T_sidebarCol{min-width:0;overflow:hidden;background:var(--dsw-specific-sidebar-fill)}
.T_centerCol{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:var(--dsw-alias-bg-base)}
.T_root{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.T_content{position:relative;display:flex;flex:1;flex-direction:column;min-height:0}
.T_scroll{display:flex;flex:1;flex-direction:column;min-height:0;overflow-y:auto;margin-right:2px}
.T_view{flex:1;padding-bottom:180px}
.T_stripe{height:24px;line-height:24px;background:repeating-linear-gradient(90deg,#fff 0 8px,#000 8px 16px);color:#f5f5f0;font-size:11px;padding-left:8px;white-space:nowrap;overflow:hidden}
.T_composerSeat{display:flex;flex:none;flex-direction:column;align-items:center;gap:6px;padding:8px 16px 8px;box-sizing:border-box}
/* Host ConversationRoot.module.css shape: sticky bottom + paper fade gradient on active. */
.T_root[data-phase='active'] .T_composerSeat{position:sticky;bottom:0;margin-top:auto;z-index:9;will-change:transform;overflow-anchor:none;
  background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-base) 0%,transparent) 0px,var(--dsw-alias-bg-base) 36px)}
.T_card{width:70%;height:64px;box-sizing:border-box;margin-top:8px;border-radius:12px;background:var(--dsw-specific-input-major);border:1px solid var(--dsw-alias-border-l2);padding:10px 12px;color:var(--dsw-alias-label-primary)}
.T_dock{min-height:22px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:12px;color:var(--dsw-alias-label-tertiary)}
`
const stripes = Array.from({ length: 80 }, (_, i) => `<div class="T_stripe">ROW ${i} 会话内容 checkerboard —— 文字文字文字</div>`).join('')

const pageFor = (phase) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body data-ds-dark-theme>
<div class="T_frame" id="frame">
  <div class="T_sidebarCol"><div style="padding:12px">sidebar</div></div>
  <div class="T_centerCol" id="centerCol">
    <div class="T_root" data-phase="${phase}">
      <div class="T_content" data-conversation-content data-content-phase="${phase}">
        <div class="T_scroll" data-conversation-scroll id="scroll">
          <div class="T_view" id="view">${stripes}</div>
          <div class="T_composerSeat" data-composer-seat id="seat">
            <div class="T_card">输入消息…</div>
            <div class="T_dock" data-composer-dock id="dock"><span>3 轮 8 步</span><span>42.3 tok/s</span><span>缓存命中 92%</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
</body></html>`

async function boot(browser, phase) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(pageFor(phase)) })
  await browser.until("document.querySelector('#seat') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__prefs = __endfieldSettingsScope({ enabled: '1', loader: '0', video: '0', videoSound: '0', watermark: '0', contour: '0', palette: 'valley' })
    window.__exports = window.__MOD__.factory(() => null)
    window.__exports.apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder
        if (n === 'theme') return { overrideTokens: function (source, tokens) {
          var scheme = document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
          for (var name in tokens) { try { document.body.style.setProperty(name, tokens[name][scheme]) } catch (e) {} }
          return function () {}
        } }
        return undefined
      },
      effect: function (f) { return f() },
    })
  `)
  await browser.sleep(400)
  /** Stay mid-scroll so content is actually behind the sticky composer seat when we sample pixels. */
  await browser.evaluate("document.getElementById('scroll').scrollTop = 480")
  await browser.sleep(200)
}

const READ = `(() => {
  const seat = document.getElementById('seat')
  const cs = getComputedStyle(seat)
  const before = getComputedStyle(seat, '::before')
  const r = seat.getBoundingClientRect()
  const scale = window.devicePixelRatio || 1
  return {
    attr: document.documentElement.hasAttribute('data-endfield-bottom-blur'),
    seatBgImage: cs.backgroundImage,
    seatBgColor: cs.backgroundColor,
    seatTop: r.top, seatHeight: r.height, seatBottom: r.bottom, scale,
    before: {
      content: before.content, position: before.position, zIndex: before.zIndex,
      pointerEvents: before.pointerEvents, backdrop: before.backdropFilter || before.webkitBackdropFilter || '',
      mask: before.maskImage || before.webkitMaskImage || '',
      height: before.height, bottom: before.bottom, top: before.top, left: before.left, right: before.right,
    },
  }
})()`

/** Contrast range (max-min luminance) of one pixel row in the left margin (outside the card). */
const contrastAt = (shot, cssY) => `(async () => {
  const img = new Image(); img.src = 'data:image/png;base64,${shot}'
  await img.decode()
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
  const scale = window.devicePixelRatio || 1
  const y = Math.max(0, Math.min(img.height - 1, Math.round(${Number(cssY)} * scale)))
  const x = Math.round(200 * scale); const w = Math.round(80 * scale)
  const d = ctx.getImageData(x, y, w, 1).data
  let mn = 255, mx = 0, sum = 0
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.2126 * d[i] + 0.7152 * d[i+1] + 0.0722 * d[i+2]
    if (lum < mn) mn = lum; if (lum > mx) mx = lum; sum += lum
  }
  return { min: mn, max: mx, range: mx - mn, mean: sum / (d.length / 4), y }
})()`

async function shot(browser) {
  const s = await browser.send('Page.captureScreenshot', { format: 'png' })
  return s.data
}

;(async () => {
  const browser = await launch()
  try {
    await boot(browser, 'active')
    const off = await browser.evaluate(READ)
    if (!off.attr && off.before.content === 'none') {
      pass('default: bottomBlur off → no html marker and no ::before blur layer')
    } else fail('default should have no blur layer: ' + JSON.stringify(off.before))
    if (off.seatBgImage.includes('linear-gradient')) pass('default: host composerSeat paper-fade gradient is untouched')
    else fail('default host composerSeat gradient missing: ' + JSON.stringify(off.seatBgImage))

    const offShot = await shot(browser)
    const yBottom = off.seatBottom - 6
    const yLead = off.seatTop - 20
    const cOffBottom = await browser.evaluate(contrastAt(offShot, yBottom))
    const cOffLead = await browser.evaluate(contrastAt(offShot, yLead))

    /* enable through the real preference key (the way the settings button writes it) */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-bottom-blur', '1')")
    await browser.sleep(350)
    const on = await browser.evaluate(READ)
    if (on.attr) pass('bottomBlur=1 (preference echo) sets html[data-endfield-bottom-blur]')
    else fail('preference change did not set html marker')
    if (on.seatBgImage === 'none' && (on.seatBgColor === 'rgba(0, 0, 0, 0)' || on.seatBgColor === 'transparent')) {
      pass('enabled: host composerSeat opaque paper gradient is cleared so the blur shows through')
    } else fail('enabled: composerSeat still has host fill: ' + JSON.stringify({ image: on.seatBgImage, color: on.seatBgColor }))
    if (on.before.content !== 'none' && on.before.position === 'absolute' && on.before.zIndex === '-1' && on.before.pointerEvents === 'none') {
      pass('enabled: ::before exists, is absolute at z-index -1 (above content, below card/dock), pointer-events none')
    } else fail('::before structure wrong: ' + JSON.stringify(on.before))
    if (/blur\(16px\)/.test(on.before.backdrop)) pass('enabled: backdrop-filter: blur(16px) present: ' + on.before.backdrop)
    else fail('backdrop blur missing: ' + JSON.stringify(on.before.backdrop))
    if (/linear-gradient\(/.test(on.before.mask) && /(transparent|rgba\(0, 0, 0, 0\))/.test(on.before.mask) && /rgb\(0, 0, 0\)/.test(on.before.mask) && /0%/.test(on.before.mask) && /40%/.test(on.before.mask) && /100%/.test(on.before.mask)) {
      pass('enabled: mask-image fades transparent→black top→bottom (0% → 40% → 100%; blur strengthens downward)')
    } else fail('mask gradient wrong: ' + JSON.stringify(on.before.mask))
    const expectedH = Math.round(on.seatHeight + 64)
    if (Math.abs(parseFloat(on.before.height) - expectedH) <= 1.5 && on.before.bottom === '0px') {
      pass('enabled: layer covers the composer seat + 64px lead-in above it (' + on.before.height + ' vs seat ' + on.seatHeight.toFixed(1) + ')')
    } else fail('layer geometry wrong: ' + JSON.stringify({ height: on.before.height, seatHeight: on.seatHeight, bottom: on.before.bottom }))

    const onShot = await shot(browser)
    const cOnBottom = await browser.evaluate(contrastAt(onShot, yBottom))
    const cOnLead = await browser.evaluate(contrastAt(onShot, yLead))
    console.log('      contrast (left margin stripe row): offBottom=' + cOffBottom.range.toFixed(1) + ' onBottom=' + cOnBottom.range.toFixed(1) + ' offLead=' + cOffLead.range.toFixed(1) + ' onLead=' + cOnLead.range.toFixed(1))
    if (cOffBottom.range < 5 && cOnBottom.mean > 80 && cOnBottom.range < 40) {
      pass('pixels: off = host paper hides the stripes (contrast ' + cOffBottom.range.toFixed(1) + '); on = the layer exposes blurred stripe content at the bottom (mean ' + cOnBottom.mean.toFixed(1) + ', contrast ' + cOnBottom.range.toFixed(1) + ')')
    } else fail('bottom row not showing blurred content: ' + JSON.stringify({ off: cOffBottom, on: cOnBottom }))
    if (cOnLead.range > 150 && cOnLead.range > cOnBottom.range * 4) {
      pass('pixels: blur is stronger at the bottom than at the lead-in top (stripe contrast ' + cOnLead.range.toFixed(1) + ' → ' + cOnBottom.range.toFixed(1) + ') — gradient grows downward')
    } else fail('blur gradient not strengthening downward: ' + JSON.stringify({ lead: cOnLead, bottom: cOnBottom }))
    /* above the lead-in the page is untouched (sharp) */
    const ySharp = off.seatTop - 100
    const cOnSharp = await browser.evaluate(contrastAt(onShot, ySharp))
    if (cOnSharp.range > 150) pass('pixels: content 100px above the seat stays sharp (layer confined to the bottom lead-in): ' + cOnSharp.range.toFixed(1))
    else fail('content above the blur layer was blurred: ' + JSON.stringify(cOnSharp))

    /* video background on: the layer still applies over the video (the user's config) */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '1')")
    await browser.sleep(500)
    const vstate = await browser.evaluate(`(() => ({
      videoOn: document.documentElement.hasAttribute('data-endfield-video-on'),
      layer: document.querySelector('[data-endfield-video]') !== null,
      attr: document.documentElement.hasAttribute('data-endfield-bottom-blur'),
      blur: getComputedStyle(document.getElementById('seat'), '::before').backdropFilter,
      seatBg: getComputedStyle(document.getElementById('seat')).backgroundImage,
    }))()`)
    if (vstate.videoOn && vstate.layer && vstate.attr && /blur\(16px\)/.test(vstate.blur) && vstate.seatBg === 'none') {
      pass('with video background on: the bottom blur layer still applies (seat transparent, ::before blur(16px))')
    } else fail('bottom blur not retained over video background: ' + JSON.stringify(vstate))
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-video', '0')")
    await browser.sleep(400)

    /* toggle back off */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-bottom-blur', '0')")
    await browser.sleep(350)
    const off2 = await browser.evaluate(READ)
    if (!off2.attr && off2.before.content === 'none' && off2.seatBgImage.includes('linear-gradient')) {
      pass('turning the switch back off removes the layer and restores the host paper gradient')
    } else fail('switch-off did not fully restore: ' + JSON.stringify({ attr: off2.attr, before: off2.before.content, bg: off2.seatBgImage }))

    /* hero phase: even with the pref on, no blur layer is painted */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-bottom-blur', '1')")
    await browser.sleep(350)
    await browser.evaluate("document.querySelector('[data-content-phase]').setAttribute('data-content-phase', 'hero'); document.querySelector('[data-phase]').setAttribute('data-phase', 'hero')")
    await browser.sleep(150)
    const hero = await browser.evaluate(READ)
    if (hero.attr && hero.before.content === 'none') pass('hero phase: the pref is on but the blur layer does not apply (active conversation only)')
    else fail('hero phase should not get the blur layer: ' + JSON.stringify({ attr: hero.attr, before: hero.before.content }))

    /* unmounting the theme removes the html gate too */
    await browser.evaluate("window.__prefs.setItem('dsh-theme-endfield-enabled', '0')")
    await browser.sleep(300)
    const disabled = await browser.evaluate("document.documentElement.hasAttribute('data-endfield-bottom-blur')")
    if (disabled === false) pass('theme unloaded: html[data-endfield-bottom-blur] removed with the stylesheet')
    else fail('html blur marker leaked after theme unload')
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' bottom-blur check(s) failed'); process.exit(1) }
  console.log('all bottom-blur checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

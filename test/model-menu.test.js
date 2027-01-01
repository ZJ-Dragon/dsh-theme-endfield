/**
 * model-menu.test.js — 模型选择菜单的三类回归（DSH 0.3.0-rc.4 / rc.5）：
 *
 * 1. 错误高亮（悬停）：0.3.0-rc.4 给带 badge 的模型名新增了 `_badgedName` /
 *    `_badgedNameText` 包裹类。主题的 badge hover 反转规则用
 *    `[class*='_badge' i]` 子串匹配，这两个类名都含 `_badge`，于是：
 *      - 悬停模型名 → 名字整块变成信号黄底黑字（还叠了两层半透明黄）；
 *      - 模型标签里的 badge 也会被反转。
 *    修复：badge 规则排除 `_badgedName` 与 `[data-model-id] *`（模型标签的所有者）。
 *    同时把「会话头部 trigger」的黄色高亮收窄到 `_header` 内，否则打开模型菜单时
 *    模型选择 chip（aria-expanded=true）以及其它 trigger 也会整块变黄。
 *
 * 2. 错误高亮（选中）：DSH 的模型选项带 `_selected`（当前使用中的模型）；主题在
 *    暗色下有一条通用规则把任何 `[class*='selected' i]` 行整块刷成信号黄 + 黑字，
 *    并反转其中的 badge。本意是供 ask_user / 侧栏选中行使用，却误伤了「已选中」
 *    的模型行（DeepSeek-V4.1-Flash 1214 最明显：整行变黄、1214 badge 变黑底黄字）。
 *    修复：暗色 selected 规则排除 `_modelOption`（及其后代/ badge/number 规则），
 *    模型行保留 app 的 `.selected { background: transparent }` + `.optionActive`
 *    的半透明 wash 与正常文字；非模型 selected 行仍有控制组断言。
 *
 * 3. 错误描边：composer 的模型 trigger 在模型菜单弹出/退出（尤其键盘打开 / Esc
 *    关闭把焦点交回 trigger；或选中后 `data-selection-focus`）时同时出现两圈：
 *      - 主题全局 `:focus-visible` 的 2px 蓝 outline（插件层，且无视 app 的
 *        `data-selection-focus` 抑制）；
 *      - DSH 自己的 `.trigger:focus-visible:not([data-selection-focus])` 2px
 *        box-shadow（宿主层，颜色回退到被主题改写的 business-primary → 暗色黄）。
 *    修复：主题对 composer 里 `[class$='_trigger'][aria-haspopup='menu']` 显式
 *    去掉 outline / box-shadow，并把 `--dsw-focus-ring-color` 在本节点设为
 *    transparent（均插件 CSS，不改宿主文件）；其它按钮的键盘环保持不变。
 *
 * 2. 显色差异：0.3.0-rc.4 的 MenuGroup 固定组标题（provider heading）用新令牌
 *    `--dsw-alias-menu-group-header-fill`（app 默认是偏蓝灰 rgba(48,49,54,.94)），
 *    主题未覆盖，滚动固定时在菜单上出现一条灰色横带，与面板（bg-overlay / 用户
 *    微调纸色）不一致。修复：该令牌进入 overrideTokens 层（inline 生效），值 =
 *    `var(--dsw-alias-bg-overlay)`，与菜单材质同色。
 *
 * Fixture 复刻 0.3.0-rc.4 的真实类名与标记（badgedName / data-model-id /
 * data-menu-group-heading[data-stuck] / trigger），并带一个菜单外的普通 badge
 * 作为控制组，证明 badge 反转规则本身没有被删掉。
 *
 * 4. DSH 0.4.0-rc.2：模型选择页和菜单里仍会偶现蓝色按钮描边。原因两条：
 *    (a) 主题全局 :focus-visible 的 !important 蓝 outline 绕过了 DSH 0.4 新增的
 *        [data-dsh-pointer-focus] 指针焦点抑制（鼠标 hover 模型行会程序化 focus 它，
 *        菜单/触发器的 :focus-visible 仍成立 → 蓝圈偶现）；
 *    (b) ModelSelect 新增 [data-model-menu] 整个菜单面（root 的 cell、模型/努力程度
 *        option、detail pane 的 Team Switch/按钮）与 teamMode 情况下的
 *        class="..._trigger ..._teamMode"（旧 [class$='_trigger'] 锚点失配）。
 *    修复见 theme.css：全局焦点环排除 [data-dsh-pointer-focus]；[data-model-menu] 内
 *    outline 清零 + --dsw-focus-ring-color 透明；trigger 锚点加 inline
 *    --dsh-model-anchor 与 class 包含 _trigger 兼容 teamMode。测试的 fixture 也改成
 *    DSH 0.4 形状（data-model-menu、teamMode trigger、menu cell / option / retry /
 *    detail 按钮、host focus.css 的 [data-dsh-pointer-focus] 规则），并验证键盘
 *    焦点下菜单按钮没有描边、菜单外普通按钮的键盘蓝环仍在（控制组）。
 *
 * Usage: node test/model-menu.test.js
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

const pageFor = (dark) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{height:100%;margin:0}
  /* DSH 0.4 focus.css shape: ring colour + width only; pointer focus suppression on the control. */
  :root{--dsw-focus-ring-width:2px}
  :focus-visible{outline-color:var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-width:var(--dsw-focus-ring-width)}
  html body [data-dsh-pointer-focus]:focus-visible:not(:read-write){--dsw-focus-ring-color:transparent;outline-color:transparent}
  body{--dsw-alias-bg-base:#e8e8e2;--dsw-alias-bg-layer-1:#f2f2ec;--dsw-alias-label-primary:#101110;
    --dsw-alias-label-secondary:#4a4c48;--dsw-alias-label-tertiary:#6a6d68;--dsw-alias-label-caption:#5a5d58;
    --dsw-alias-border-l1:#d8d9d5;--dsw-alias-border-l2:#b6b8b3;--dsw-alias-border-l4:#9a9d98;
    --dsw-alias-bg-overlay:#f2f2ec;--dsw-alias-bg-module-platform:#f2f2ec;--dsw-alias-menu-group-header-fill:rgba(248,249,250,.94);
    --dsw-menu-surface-fill:rgba(252,253,254,.7);--dsw-alias-interactive-bg-hover:rgba(38,49,72,.06);
    --dsw-alias-state-business-primary:#2f6fed;--dsw-alias-button-info-fill:#2f6fed;--dsw-alias-label-on-color:#fff}
  body[data-ds-dark-theme]{--dsw-alias-bg-base:#101110;--dsw-alias-bg-layer-1:#181a18;--dsw-alias-label-primary:#f5f5f0;
    --dsw-alias-label-secondary:#898d89;--dsw-alias-label-tertiary:#898d89;--dsw-alias-label-caption:#757874;
    --dsw-alias-border-l1:#343633;--dsw-alias-border-l2:#4a4d49;--dsw-alias-border-l4:#5f6460;
    --dsw-alias-bg-overlay:#1c1e1c;--dsw-alias-bg-module-platform:#2c2e2a;--dsw-alias-menu-group-header-fill:rgba(48,49,54,.94);
    --dsw-menu-surface-fill:rgba(48,49,54,.64);--dsw-alias-interactive-bg-hover:rgba(255,255,255,.08);
    --dsw-alias-state-business-primary:#4d93f8;--dsw-alias-button-info-fill:#4d93f8;--dsw-alias-label-on-color:#fff}
  .Xy_frame{height:100%;background:var(--dsw-alias-bg-base);padding:24px;color:var(--dsw-alias-label-primary)}
  .Xy_header{display:flex;gap:8px;padding:6px;background:var(--dsw-alias-bg-layer-1)}
  .Xy_trigger{border:0;outline:none;background:transparent;color:var(--dsw-alias-label-secondary);padding:4px 8px;border-radius:6px}
  /* DSH ModelSelect's own trigger focus ring (host layer) */
  .Xy_trigger:focus-visible:not([data-selection-focus]){box-shadow:0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary))}
  .Xy_otherButton{border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:4px 8px}
  .Sx_row{padding:6px 8px;border-radius:6px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
  /* 0.3.0-rc.4 model menu (class suffixes copied from ModelSelect.module.css) */
  .Xy_root{position:relative;width:420px;margin:12px 0;color:var(--dsw-alias-label-primary)}
  .Xy_menu{position:relative;isolation:isolate;width:420px;padding:4px;border-radius:12px}
  /* DSH 0.4 root-menu cell + retry + detail-pane buttons (ModelSelect / TeamModePane). */
  .Xy_cell{box-sizing:border-box;display:flex;align-items:center;gap:6px;width:auto;min-width:100%;height:34px;padding:0 8px;border:none;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;text-align:left;cursor:pointer;outline:none}
  .Xy_cell:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
  .Xy_retry{flex:0 0 auto;padding:0;border:none;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
  .Xy_detailButton{border:0;background:transparent;color:var(--dsw-alias-label-primary);padding:4px 8px;border-radius:6px}
  .Xy_detailButton:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
  .Xy_material{position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--dsw-menu-surface-fill);pointer-events:none}
  .Xy_search{display:flex;padding:5px 7px;border-radius:8px}
  .Xy_search input{flex:1;border:0;outline:none;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px}
  .Xy_groups{overflow-y:auto;max-height:300px}
  .Xy_group{position:relative}
  .Xy_heading{position:sticky;top:0;z-index:1;padding:4px 7px 2px;background:transparent;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;font-weight:500}
  .Xy_heading[data-stuck]{background:var(--dsw-alias-menu-group-header-fill)}
  .Xy_option{box-sizing:border-box;display:flex;align-items:center;gap:6px;width:auto;min-width:100%;min-height:34px;padding:5px 7px;border:none;border-radius:8px;outline:none;background:transparent;color:inherit;text-align:left;cursor:pointer}
  .Xy_option:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
  .Xy_optionActive{background:var(--dsw-alias-interactive-bg-hover)}
  .Xy_optionCopy{display:flex;flex:1;flex-direction:column;min-width:0}
  .Xy_modelName{overflow:hidden;color:inherit;font-size:13px;line-height:18px;font-weight:400;white-space:nowrap}
  .Xy_badgedName{display:inline-flex;align-items:center;gap:4px;max-width:100%;vertical-align:baseline;white-space:nowrap}
  .Xy_badgedNameText{min-width:0;overflow:hidden;text-overflow:ellipsis}
  .Xy_badge{flex:none}
  .Xy_tag{display:inline-flex;align-items:center;border-radius:999px;padding:1px 8px;font-size:11px;line-height:17px;font-weight:500;white-space:nowrap}
  .Xy_tag[data-tone='neutral']{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary)}
  .Xy_check{display:grid;place-items:center;flex:0 0 14px;color:var(--dsw-alias-label-primary)}
</style></head><body ${dark ? 'data-ds-dark-theme' : ''}>
  <div class="Xy_frame">
    <header class="Xy_header">
      <button class="Xy_trigger" id="headerTrigger" aria-expanded="true">Jobs</button>
    </header>
    <div data-composer-card id="composerCard">
      <button class="Xy_trigger Xy_teamMode" id="modelTrigger" style="--dsh-model-anchor: --dsh-model-r0" aria-haspopup="menu" aria-expanded="true">DeepSeek-V4.1-Flash 1214</button>
      <button class="Xy_otherButton" id="otherBtn">+</button>
    </div>
    <div class="Xy_root">
      <div class="Xy_menu" id="modelMenu" role="menu" data-model-menu="">
        <div class="Xy_material" aria-hidden="true"></div>
        <button type="button" class="Xy_cell" id="menuCell" role="menuitem">模型 <span>DeepSeek-V4.1-Flash</span></button>
        <button type="button" class="Xy_cell" id="menuCell2" role="menuitem">推理强度 <span>标准</span></button>
        <button type="button" class="Xy_retry" id="menuRetry">重试</button>
        <button type="button" class="Xy_detailButton" id="detailRing">Team 设置</button>
        <div class="Xy_search"><input id="q" placeholder="搜索模型..." role="searchbox"></div>
        <div class="Xy_groups">
          <section data-menu-group class="Xy_group">
            <div data-menu-group-heading class="Xy_heading" id="heading" data-stuck>DeepSeek API</div>
            <button class="Xy_option Xy_modelOption Xy_selected Xy_optionActive" id="row" role="menuitemradio" aria-checked="true" data-highlighted>
              <span class="Xy_optionCopy"><span class="Xy_modelName"><span data-provider-id="deepseek" data-model-id="v41">
                <span class="Xy_badgedName"><span class="Xy_badgedNameText" id="name">DeepSeek-V4.1-Flash</span> <span class="Xy_tag Xy_badge" data-tone="neutral" id="tag">1214</span></span>
              </span></span></span>
              <span class="Xy_check">&#10003;</span>
            </button>
            <button class="Xy_option Xy_modelOption" id="row2" role="menuitemradio" aria-checked="false">
              <span class="Xy_optionCopy"><span class="Xy_modelName">DeepSeek-V4-Pro</span></span>
            </button>
          </section>
        </div>
      </div>
    </div>
    <!-- Control: an ordinary badge OUTSIDE any model label must keep the inversion. -->
    <span class="Xy_tag Xy_badge" id="kpi" data-tone="neutral">usage</span>
    <!-- Control: a non-model selected row must keep the dark solid-accent inversion. -->
    <div class="Sx_row Sx_selected" id="otherSelected">已选中的普通行</div>
  </div></body></html>`

async function boot(browser, dark) {
  await browser.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(pageFor(dark)) })
  await browser.until("document.querySelector('#name') !== null")
  await browser.evaluate('window.__ModuleLoader__={load:m=>{window.__MOD__=m}}')
  await browser.evaluate(CLIENT)
  await browser.evaluate(BROWSER_SETTINGS_SCOPE_SNIPPET + `
    window.__prefs = __endfieldSettingsScope({ enabled: '1', loader: '0', watermark: '0' })
    window.__MOD__.factory(() => null).apply({
      get: function (n) {
        if (n === 'settingsScope') return window.__prefs.binder
        if (n === 'theme') return { overrideTokens: function (source, tokens) {
          window.__tokens = tokens
          var scheme = document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
          for (var name in tokens) document.body.style.setProperty(name, tokens[name][scheme])
          return function () {}
        } }
        return undefined
      },
      effect: function (f) { return f() },
    })
  `)
  await browser.sleep(250)
}

async function hover(browser, id) {
  const r = await browser.evaluate(`(() => { const el = document.getElementById(${JSON.stringify(id)}); const b = el.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) } })()`)
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y })
  await browser.sleep(150)
}

const STYLES = `(() => {
  const bg = (id) => getComputedStyle(document.getElementById(id)).backgroundColor
  const fg = (id) => getComputedStyle(document.getElementById(id)).color
  const bodyStyle = document.body.style
  return {
    row: bg('row'), name: bg('name'), nameFg: fg('name'), tag: bg('tag'), tagFg: fg('tag'),
    otherSelected: { bg: bg('otherSelected'), fg: fg('otherSelected') },
    kpi: bg('kpi'), kpiFg: fg('kpi'),
    heading: bg('heading'), menu: bg('row').length ? getComputedStyle(document.querySelector('.Xy_material')).backgroundColor : null,
    headerTrigger: { bg: bg('headerTrigger'), fg: fg('headerTrigger') },
    modelTrigger: { bg: bg('modelTrigger'), fg: fg('modelTrigger') },
    tokens: {
      headerFill: bodyStyle.getPropertyValue('--dsw-alias-menu-group-header-fill').trim(),
      overlay: bodyStyle.getPropertyValue('--dsw-alias-bg-overlay').trim(),
    },
  }
})()`

;(async () => {
  const browser = await launch()
  try {
    /* ================= dark ================= */
    await boot(browser, true)

    // 1) pinned provider heading matches the menu surface (app default was bluish gray)
    const base = await browser.evaluate(STYLES)
    if (base.heading === base.menu && base.menu === 'rgb(28, 30, 28)') {
      pass('dark: pinned provider heading matches the menu panel (no grey band): ' + base.heading)
    } else fail('pinned heading colour differs from menu surface: ' + JSON.stringify({ heading: base.heading, menu: base.menu }))
    if (base.tokens.headerFill === 'var(--dsw-alias-bg-overlay)') {
      pass('dark: --dsw-alias-menu-group-header-fill is pinned in the override layer to bg-overlay')
    } else fail('heading token not in override layer: ' + JSON.stringify(base.tokens))

    // 1b) selected model row: app's selected state must not trigger the broad dark selected-row inversion
    if (base.row === 'rgba(255, 245, 0, 0.18)' && base.nameFg === 'rgb(245, 245, 240)') {
      pass('dark: selected model row keeps the light option wash and normal ink (no solid-yellow inversion)')
    } else fail('selected model row wrongly highlighted: ' + JSON.stringify({ row: base.row, nameFg: base.nameFg }))
    if (base.tag === 'rgb(44, 46, 42)' && base.tagFg !== 'rgb(0, 0, 0)') {
      pass('dark: the 1214 badge on the selected model row stays neutral (no dark/yellow inversion)')
    } else fail('selected model badge wrongly highlighted: ' + JSON.stringify({ tag: base.tag, tagFg: base.tagFg }))
    if (base.otherSelected.bg === 'rgb(255, 245, 0)' && base.otherSelected.fg === 'rgb(0, 0, 0)') {
      pass('control: an ordinary (non-model) selected row still gets solid accent + black text')
    } else fail('control selected-row inversion lost: ' + JSON.stringify(base.otherSelected))

    // 2) trigger scope: header trigger keeps its accent highlight; model chip must NOT turn yellow
    if (base.headerTrigger.bg === 'rgb(255, 245, 0)' && base.headerTrigger.fg === 'rgb(0, 0, 0)') {
      pass('session-header trigger still gets the accent highlight (intended rule intact)')
    } else fail('header trigger lost its accent highlight: ' + JSON.stringify(base.headerTrigger))
    if (base.modelTrigger.bg === 'rgba(0, 0, 0, 0)' && base.modelTrigger.fg !== 'rgb(0, 0, 0)') {
      pass('model-select trigger no longer turns solid yellow when its menu is open')
    } else fail('model trigger still painted accent: ' + JSON.stringify(base.modelTrigger))

    // 3) hover the model name: row wash stays, the text/badge must NOT invert to signal yellow
    await hover(browser, 'name')
    const onName = await browser.evaluate(STYLES)
    if (onName.name === 'rgba(0, 0, 0, 0)' && onName.tag !== 'rgb(255, 245, 0)' && onName.nameFg === 'rgb(245, 245, 240)') {
      pass('hovering the model name: no yellow block on _badgedNameText; label keeps its ink colour')
    } else fail('model name still highlighted on hover: ' + JSON.stringify(onName))
    if (onName.row === 'rgba(255, 245, 0, 0.18)') pass('the hovered row keeps its themed accent wash (only the text highlight is gone)')
    else fail('row hover wash lost: ' + onName.row)

    // 4) hover the badge inside the model label: informational tag must stay neutral
    await hover(browser, 'tag')
    const onTag = await browser.evaluate(STYLES)
    if (onTag.tag === 'rgb(44, 46, 42)' && onTag.tagFg !== 'rgb(0, 0, 0)') {
      pass('hovering the model badge: stays neutral (no yellow inversion inside a model label)')
    } else fail('model badge still inverts: ' + JSON.stringify(onTag))

    // 5) control: an ordinary badge outside a model label still inverts (rule not deleted)
    await hover(browser, 'kpi')
    const onKpi = await browser.evaluate(STYLES)
    if (onKpi.kpi === 'rgb(255, 245, 0)' && onKpi.kpiFg === 'rgb(0, 0, 0)') {
      pass('control: an ordinary badge outside model labels still inverts to signal yellow')
    } else fail('control badge inversion lost: ' + JSON.stringify(onKpi))

    /* ===== 5b) model trigger focus ring: keyboard-visible focus must show NO stroke ===== */
    /* Make only the model trigger and a control composer button tabbable, reset to a
       pointer-modality page, then Tab to each: Tab establishes keyboard modality, the
       same path that paints :focus-visible chords on the trigger when the menu opens
       or closes (Esc returns focus here / data-selection-focus is set after selecting). */
    await browser.evaluate(`(() => {
      document.querySelectorAll('button,input').forEach((el) => { el.tabIndex = -1 })
      document.getElementById('modelTrigger').tabIndex = 0
      document.getElementById('otherBtn').tabIndex = 0
      document.body.tabIndex = -1
      document.activeElement && document.activeElement.blur && document.activeElement.blur()
      document.body.focus()
    })()`)
    const pressTab = async () => {
      await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await browser.sleep(80)
    }
    const FOCUS_STYLES = `(() => {
      const cs = (id) => getComputedStyle(document.getElementById(id))
      const model = cs('modelTrigger'), other = cs('otherBtn')
      return {
        model: { fv: document.getElementById('modelTrigger').matches(':focus-visible'), outline: model.outlineStyle + ' ' + model.outlineWidth + ' ' + model.outlineColor, shadow: model.boxShadow },
        other: { outline: other.outlineStyle + ' ' + other.outlineWidth + ' ' + other.outlineColor },
      }
    })()`
    await pressTab()
    const focusModel = await browser.evaluate(FOCUS_STYLES)
    const noModelRing = focusModel.model.outline === 'none 0px rgba(0, 0, 0, 0)' || focusModel.model.outline.startsWith('none ')
    if (focusModel.model.fv && noModelRing && focusModel.model.shadow === 'none') {
      pass('keyboard focus on the teamMode model trigger (class ends _teamMode + --dsh-model-anchor) draws no theme outline and no host box-shadow')
    } else fail('teamMode model trigger still ringed on keyboard focus: ' + JSON.stringify(focusModel.model))
    await browser.evaluate("document.getElementById('modelTrigger').setAttribute('data-selection-focus', '')")
    const focusSelected = await browser.evaluate(FOCUS_STYLES)
    if (focusSelected.model.outline.startsWith('none ') && focusSelected.model.shadow === 'none') {
      pass('data-selection-focus state (after picking a model) also shows no stroke')
    } else fail('trigger outlined after selection: ' + JSON.stringify(focusSelected.model))
    await browser.evaluate("document.getElementById('modelTrigger').removeAttribute('data-selection-focus')")
    await pressTab()
    const focusOther = await browser.evaluate(FOCUS_STYLES)
    if (focusOther.other.outline.startsWith('solid 2px')) {
      pass('control: other composer buttons keep the theme keyboard focus ring')
    } else fail('control button lost its keyboard focus ring: ' + JSON.stringify(focusOther.other))

    /* ===== 5c) DSH 0.4 pointer-focus marker: the theme ring must not bypass it ===== */
    await browser.evaluate("document.getElementById('otherBtn').setAttribute('data-dsh-pointer-focus', '')")
    const pointerOther = await browser.evaluate(`(() => {
      const el = document.getElementById('otherBtn'), s = getComputedStyle(el)
      return { outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor }
    })()`)
    const ringVisible = (o) => !(o.outlineStyle === 'none' || o.outlineWidth === '0px'
      || o.outlineColor === 'rgba(0, 0, 0, 0)' || o.outlineColor === 'transparent')
    if (!ringVisible(pointerOther)) {
      pass('DSH 0.4 pointer-focus marker suppresses the theme blue outline globally (control button): ' + JSON.stringify(pointerOther))
    } else fail('theme !important outline bypasses [data-dsh-pointer-focus]: ' + JSON.stringify(pointerOther))
    await browser.evaluate("document.getElementById('otherBtn').removeAttribute('data-dsh-pointer-focus')")
    const otherAgain = await browser.evaluate(FOCUS_STYLES)
    if (otherAgain.other.outline.startsWith('solid 2px')) {
      pass('after removing pointer-focus marker, ordinary keyboard-focused buttons show the theme ring again')
    } else fail('keyboard ring did not return after pointer-focus marker removal: ' + JSON.stringify(otherAgain.other))

    /* ===== 5d) DSH 0.4 model menu surface [data-model-menu]: no button focus outlines ===== */
    const focusViaTab = async (id) => {
      await browser.evaluate(`(() => {
        document.querySelectorAll('button,input,[tabindex]').forEach((el) => { el.tabIndex = -1 })
        document.body.tabIndex = -1
        const el = document.getElementById(${JSON.stringify(id)})
        el.tabIndex = 0
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
        document.body.focus()
      })()`)
      await pressTab()
    }
    const FOCUS_ONE = (id) => `(() => {
      const el = document.getElementById(${JSON.stringify(id)}), s = getComputedStyle(el)
      return { active: document.activeElement && document.activeElement.id, fv: el.matches(':focus-visible'),
        outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor,
        background: s.backgroundColor, ring: s.getPropertyValue('--dsw-focus-ring-color').trim(), shadow: s.boxShadow }
    })()`
    const readOneFocus = async (id) => browser.evaluate(FOCUS_ONE(id))

    await focusViaTab('modelMenu')
    const menuFocus = await readOneFocus('modelMenu')
    if (menuFocus.active === 'modelMenu' && menuFocus.fv && menuFocus.outlineStyle === 'none') {
      pass('model-menu surface itself: no blue outline when keyboard/programmatic focus lands on it')
    } else fail('model-menu surface still outlined: ' + JSON.stringify(menuFocus))

    await focusViaTab('menuCell')
    const cellFocus = await readOneFocus('menuCell')
    if (cellFocus.active === 'menuCell' && cellFocus.fv && cellFocus.outlineStyle === 'none' && cellFocus.ring === 'transparent'
        && cellFocus.background !== 'rgba(0, 0, 0, 0)') {
      pass('root-menu cell: blue outline gone; host keyboard background wash remains (' + cellFocus.background + '), --dsw-focus-ring-color transparent')
    } else fail('root-menu cell focus style wrong: ' + JSON.stringify(cellFocus))

    await focusViaTab('row2')
    const optionFocus = await readOneFocus('row2')
    if (optionFocus.active === 'row2' && optionFocus.fv && optionFocus.outlineStyle === 'none' && optionFocus.ring === 'transparent'
        && optionFocus.background !== 'rgba(0, 0, 0, 0)') {
      pass('model option (role=menuitemradio): blue outline gone; host focus background wash remains (' + optionFocus.background + ')')
    } else fail('model option focus style wrong: ' + JSON.stringify(optionFocus))

    await browser.evaluate("document.getElementById('row2').setAttribute('data-dsh-pointer-focus', '')")
    const pointerOption = await readOneFocus('row2')
    if (pointerOption.outlineStyle === 'none' || !ringVisible(pointerOption)) {
      pass('pointer-focused model option also draws no outline')
    } else fail('pointer-focused model option still outlined: ' + JSON.stringify(pointerOption))
    await browser.evaluate("document.getElementById('row2').removeAttribute('data-dsh-pointer-focus')")

    await focusViaTab('menuRetry')
    const retryFocus = await readOneFocus('menuRetry')
    if (retryFocus.active === 'menuRetry' && retryFocus.fv && retryFocus.outlineStyle === 'none' && retryFocus.ring === 'transparent') {
      pass('menu 重试 button (host has no outline:none) no longer receives the theme blue outline')
    } else fail('menu retry button still outlined: ' + JSON.stringify(retryFocus))

    await focusViaTab('detailRing')
    const detailFocus = await readOneFocus('detailRing')
    if (detailFocus.active === 'detailRing' && detailFocus.fv && detailFocus.outlineStyle === 'none'
        && detailFocus.ring === 'transparent') {
      pass('detail-pane button (host box-shadow ring via --dsw-focus-ring-color): outline gone and focus-ring colour transparent')
    } else fail('detail-pane button focus style wrong: ' + JSON.stringify(detailFocus))

    /* ================= light ================= */
    await boot(browser, false)
    const light = await browser.evaluate(STYLES)
    if (light.heading === light.menu && light.menu === 'rgb(242, 242, 236)') {
      pass('light: pinned provider heading matches the menu panel (no app blue-grey band)')
    } else fail('light pinned heading mismatch: ' + JSON.stringify({ heading: light.heading, menu: light.menu }))
    await hover(browser, 'name')
    const lightName = await browser.evaluate(STYLES)
    if (lightName.name === 'rgba(0, 0, 0, 0)' && lightName.nameFg === 'rgb(16, 17, 16)') {
      pass('light: hovering the model name shows no yellow block and keeps the ink label')
    } else fail('light model name hover wrong: ' + JSON.stringify(lightName))
    if (light.row === 'rgba(255, 245, 0, 0.16)' && light.nameFg === 'rgb(16, 17, 16)' && light.tag === 'rgb(242, 242, 236)') {
      pass('light: selected model row keeps the app wash / ink label / neutral badge')
    } else fail('light selected model row wrong: ' + JSON.stringify({ row: light.row, nameFg: light.nameFg, tag: light.tag }))

    /* light smoke: model menu option still has no theme outline */
    await browser.evaluate(`(() => {
      document.querySelectorAll('button,input').forEach((el) => { el.tabIndex = -1 })
      document.body.tabIndex = -1
      const el = document.getElementById('row2'); el.tabIndex = 0
      document.activeElement && document.activeElement.blur && document.activeElement.blur()
      document.body.focus()
    })()`)
    await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await browser.sleep(80)
    const lightFocus = await browser.evaluate(FOCUS_ONE('row2'))
    if (lightFocus.active === 'row2' && lightFocus.fv && lightFocus.outlineStyle === 'none' && lightFocus.ring === 'transparent') {
      pass('light: model option has no blue outline (host background wash only)')
    } else fail('light model option focus style wrong: ' + JSON.stringify(lightFocus))
  } finally {
    await browser.close()
  }
  console.log('')
  if (failures) { console.error(failures + ' model-menu check(s) failed'); process.exit(1) }
  console.log('all model-menu checks passed')
})().catch((e) => { console.error('FAIL  ' + (e && e.stack ? e.stack : e)); process.exit(1) })

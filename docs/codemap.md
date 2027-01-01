# 项目认知地图（codemap）

> 这份文档回答的不是「这个主题长什么样」（README 已回答），也不是「为什么这样写」（`engineering-notes.md` 已按主题散落记录），
> 而是：**一个新人（或 AI）要在 30 分钟内建立可操作的心智模型，应该先看哪几个接缝、哪些东西一动就炸**。
>
> 三层文档的分工：
>
> | 层 | 文件 | 回答 |
> | --- | --- | --- |
> | 索引 | `README.md` | 它是什么、怎么装、有哪些开关 |
> | 主题文档 | `docs/*.md` | 每个专题的实测数据与决策理由 |
> | **本文件** | `docs/codemap.md` | **系统怎么拼起来、数据怎么流、边界在哪、改哪儿要连带改什么** |
>
> 快照：从 commit `9d96b91`（该提交处的包版本为 `1.2.9`）的源码与构建产物推导，2026-11-29 读取。
> 本文件**与源码冲突时以源码为准**；§10.5 与 §13 列出已知的旧数字与口径不一致。

---

## 0. 60 秒结论

1. **它是一个 DSH 插件包，不是主题 CSS 包**：一个 npm 包同时提供 Host 入口（`index.js`，CommonJS）与浏览器 bundle（`client.js`），两侧都不修改 DSH 自身代码。
2. **零运行时依赖**：唯一的外部能力是 schemastery（由宿主提供）与可选的 cordis peer；任何接缝缺失都必须降级为 no-op，而不是崩掉。
3. **`src/` 是真源，`client.js` / `index.js` / worker embed / 字体 CSS / `sounds/*.wav` 都是生成物**。构建是纯字面拼接，`--check` 逐字节比对，直接改产物会被 CI 判死。
4. **视觉全部落在三个层**：`theme.overrideTokens`（16 个 `--dsw-*` 令牌）→ 一整段模板字面量样式表（`src/styles/theme.css`，3291 行）→ `<body>` 上的几个 class/attribute（配色、圆角、玻璃）。
5. **设置持久化是全局最复杂的一块**（约 1900 行，client 侧 4 个片段 + host 侧 4 个片段），因为它横跨 DSH 的三代设置 API，且每一代失效方式都是**静默**的。
6. **项目的方法论是「测量优先 + 注入式自检」**：颜色是算出来的、几何是量像素得来的、每个护栏都被证明「故意改坏时会失败」。理解这一点，才能理解为什么注释比代码长。

---

## 1. 系统边界与加载链路

```text
DSH profile (例：web)
│
├─ cordis.patch.yml（profile 侧）   ← 由本包的 dsh.bundle.patch 注入
│      insert: [{ id: theme-endfield, name: @zenux/dsh-theme-endfield }]
│      这个 id 同时是设置命名空间（SETTINGS_ENTRY = 'theme-endfield'）
│
├─ Host 进程（Node）
│   require('dsh-theme-endfield') → index.js
│     ├─ Config        41 个 .volatile() 字符串字段 → ctx.settings 投影成表单
│     │                 用户改动经 ctx.configEditor 写回 <profile>/cordis.patch.yml
│     ├─ 音频引擎      lib/audio.js：事件 → 解析 wav → 派生播放器子进程
│     └─ HTTP 路由     /theme-endfield/balance、/theme-endfield/audio/*
│
└─ 浏览器
    /plugins/theme-endfield/client.js   （exports["./client"]）
      window.__ModuleLoader__.load({ id, factory }) → exports.inject = ['theme'] → apply(ctx)
        ├─ theme.overrideTokens('edge-intelligence-theme', {…16 个令牌…})
        ├─ insertCss(`<sarkaz-font.css + theme.css>`)   ← 一个巨型模板字面量
        ├─ <body> class / attribute（配色、圆角、玻璃）
        └─ 功能层：等高线 / 水印 / 滚动动画 / 开机屏 / 雷霆大字 / 余额胶囊 / 注意力观察

    ↕ 设置双向同步：ctx.configForms.get('theme-endfield')（0.1.7+）
                       ctx.settingsScope.bind(...)     （≤0.1.5，回落）
```

**边界原则（贯穿全项目）**：只使用公开 seam（`theme` / `styles` / `slots` / `locale` / `sessions` / `configForms` / `webServer` / `subprocess` / `credentials`）与**语义 DOM 锚点**（`data-*`、CSS-module 类名的*后缀*），绝不 pin 上游的 CSS-module hash、也不往 React 树里塞组件。

---

## 2. 目录地图

| 路径 | 角色 | 能不能手改 |
| --- | --- | --- |
| `src/host/*.js` | Host 源码片段（10 段） | ✅ 真源 |
| `src/client/*.js` | Client 源码片段（25 段） | ✅ 真源 |
| `src/styles/theme.css` | 样式表内容（=`insertCss` 模板字面量本体） | ✅ 真源 |
| `src/styles/sarkaz-font.css` | 内嵌字体 `@font-face`（base64） | ❌ 由 `build-font.js` 生成 |
| `src/contour/contour-worker.js` | Worker 外壳（kernel 用占位符注入） | ✅ 真源 |
| `src/contour/contour-webgl.js` | Worker 里的 WebGL2 画笔 | ✅ 真源 |
| `src/client/21-contour-worker.embed.js` | 内嵌 worker 源字符串 | ❌ 由 `build-contour-worker.js` 生成 |
| `src/**/manifest.js` | 拼接顺序（唯一权威） | ✅ 但顺序即执行顺序，不许重排 |
| `client.js` / `index.js` | 发布产物 | ❌ 生成物 |
| `lib/audio.js` | 音频运行时（解析/音量/播放/上传/诊断环） | ✅ 运行时库，非片段 |
| `lib/slots.js` | 5 个音效槽位的乐谱定义（数据） | ✅ 改完要 `npm run sound:build` |
| `lib/tone.js` | WAV 合成（`renderWav`）、WAV 解析与音量重采样 | ✅ |
| `sounds/*.wav` | 生成的通知音 | ❌ 由 `sound:build` 生成 |
| `scripts/` | 5 个构建入口（host / client / worker / font / sounds）+ 拼接器 `lib/bundle-build.js` | ✅ |
| `check.js` | 样式表静态不变量（513 行） | ✅ 加规则前先看 `selftest.js` |
| `selftest.js` | 对 `check.js` 做「注入式失败验证」 | ✅ 每条新规则都要在这里有对应 case |
| `locale/{zh,en}.json` | **插件卡片**文案（`meta.title` / `meta.description`） | ✅ |
| `test/` | 58 个条目：56 个 `*.test.js` + `fixtures/`、`tools/` | ✅ |
| `docs/` | 专题文档 + 本文件 | ✅ |
| `SECURITY.md` | 产物清单与运行时权限边界（CI `package-check.js` 核对） | ✅ 改 `files` 必须同步 |
| `.github/` | CI 工作流与 5 个检查脚本（不进发布产物） | ✅ |

> 记忆法：**`src/` 写字，`lib/` 跑功能，`scripts/` 拼文件，`check.js` 管红线，`test/` 管行为，`docs/` 管理由。**

---

## 3. 构建链：源码是真源，产物是拼出来的

```text
src/host/manifest.js ──► build-host.js ──────────► index.js            (10 段)
src/client/manifest.js ─► build-client.js ───────► client.js           (27 段)
   ├─ src/styles/sarkaz-font.css ─► build-font.js ─► (内嵌 ttf 的 @font-face)
src/contour/*.js + src/client/20-contour.js 的 kernel 函数
   └─► build-contour-worker.js ─► src/client/21-contour-worker.embed.js
lib/slots.js + lib/tone.js ─► build-sounds.js ──► sounds/*.wav (5 个)
```

### 拼接规则（`scripts/lib/bundle-build.js`）

- **清单顺序 = 执行顺序**：所有片段合起来是**同一个 `function apply(ctx)` 的函数体**，共享作用域；而 `const` 的 TDZ 依赖声明先后，所以「重排片段」等于改语义。
- 片段先归一化为 LF 再拼接，写回时跟随工作区既有行尾 → CRLF 与 LF 检出必须拼出同一逻辑内容。
- 片段必须以换行结尾、且**不得以空行结尾**（否则 CI 的 `git diff --check` 报 "new blank line at EOF"）。
- 拼接后先 `new vm.Script(out)`，解析失败在写盘前就报错。
- `--check` 只报**第一处差异的行号**（整份 diff 在 CI 日志里没法看）。

### 四个「产物未过期」门禁

`npm run check` = `build-host --check` + `build-client --check` + `build-contour-worker --check` + `build-font --check` + `check.js`。

> **工件字节稳定性**是刻意设计：worker 的 JSON.stringify 会把 CRLF 的 `\r` 烘进字符串，所以构建脚本显式 LF 归一化；`build-contour-worker.js` 还用 `replace(placeholder, () => …)` 的函数形式替换，避免内核源码里的 `$&`、`$1` 被当成替换模式（那会让「产物已过期」这道门禁在出错时依旧绿灯）。

### 样式表是「一个模板字面量」

`src/client/41-mount-tokens.js` 打开 ``insertCss(` ``，`src/client/42-mount-tail.js` 用 `` `) `` 关闭，中间依次插入 `sarkaz-font.css` 与 `theme.css`。因此：

- 样式表里出现**反引号** → 字面量提前结束 → 整个 bundle 解析失败；
- 出现 **`${`** → 变成模板插值；
- 出现**提前闭合的注释** → 后续散文变成活的 CSS，粘到下一个选择器上，**整条规则静默失效**（历史事故：`--edge-word` 未定义，品牌块塌到左上角）。

这三条由 `check.js` 机械拦截，且 `selftest.js` 用「故意改坏的副本」证明拦截真的会失败。**护栏本身也要被测试**是本项目的硬性习惯。

---

## 4. Host 半部（`index.js`，11 段）

| 片段 | 职责 | 关键点 |
| --- | --- | --- |
| `00-shell-head.js` | 模块头、两个顶层 `require`（`lib/audio.js`、`lib/slots.js`） | 必须保持普通 CommonJS |
| `10-identity.js` | `NAME`、`SETTINGS_ENTRY='theme-endfield'`、`LEGACY_NAMESPACE`、`FIELD_DEFAULTS` | 45 个字段的默认值与极性都在这一处 |
| `11-schema-specs.js` | 两个 schemastery 拼写、`SCHEMA_SOURCE`/`SCHEMA_MODE` 诊断位 | — |
| `12-schema-resolution.js` | 候选根扫描（`resolutionRoots` / `processSeeds` / `pushLayout`）、`hasVolatile`、`hasVolatileMarker`、`selectBuilder` 所需的候选表 | 约 80 ms 的**求值期**成本会放大启动竞态，故有 fast-path + 进程级 Symbol 缓存 |
| `13-schema-build.js` | `selectBuilder` / `loadSchemastery` / `buildSchemaWith` / `buildSchema` / `const Config = buildSchema(true)` | **`Config` 必须在模块求值期就存在** |
| `14-diagnostics.js` | 缺表单时的 `theme-endfield-diagnostic.json` 报告与「Config 恢复后自动删除」 | 报告含 `schemaMode`、`resolution[]`（resolved / loaded / loadError） |
| `20-audio.js` | 事件接线（inbox / assistant message / approval / questions / turn-stopping）+ `/theme-endfield/audio/*` 桥 | 明确**不监听** `tools/execute` |
| `30-balance-bridge.js` | `/theme-endfield/balance`：先 API key 路由、再账号服务路由；另有 `configPrefScope(ctx, config)` | 失败返回 `{ok:false,why}`（HTTP 200），页面保留旧数字 |
| `40-media.js` | `/theme-endfield/media/*`：六个白名单文件的字节区间服务（视频背景素材） | 支持 `Range`（视频循环/seek 依赖它）；白名单键即路径后缀，`..` 一律 404；`resolveMediaRequest` 是纯函数，测试直接调 |
| `90-apply.js` | 把上面几块接到 `ctx` | Config 的有无决定「报诊断」还是「删旧诊断」 |
| `99-shell-tail.js` | `module.exports = { name, apply, Config, … }` | `Config` 必须是**字面量静态属性** |

### 4.1 schemastery 解析：为什么它是一整个子系统

DSH 的 loader 在**任何插件体运行之前**就从模块命名空间读 `Config`，所以解析必须发生在求值期。三种结局：

| 结局 | 判据 | 后果 |
| --- | --- | --- |
| `native` | 找到带真 `.volatile()` 的副本（≥3.18.4） | 正常投影表单 |
| `synthesized` | 只有 `.extra()`，用 `.extra('volatile', true)` 合成标记 | 照样可编辑（DSH 只读 `meta.volatile`） |
| `undefined` | 两者都不可达 | 该 entry **没有设置表单**，每个开关都只活在页面会话里 |

第三种是最危险的失败：**主题照常工作、开关照常动、下次刷新全部复位**，且没有任何异常。因此 `apply()` 会 warn + 落盘一份 JSON 报告（`14-diagnostics.js`），`Config` 重建成功时再删掉它。

解析顺序（`12-schema-resolution.js`）：

1. **fast path**：直接 `require(spec)` 与 `require.main.require(spec)`，只有在拿到**原生 `.volatile()`** 时才短路（那本来就是 `selectBuilder` 的最高优先级，所以不可能选差）。
2. **结构化扫描**：`resolutionRoots()` 收集 __dirname、main、cwd、6 层祖先、`DSH_HOME`/`~/.dsh` 的 profiles 布局、`processSeeds()` 的 5 层上行、`argv[1]`、`execPath`、APPDATA、PATH 前 40 项；每个根都用 `require.resolve(spec, { paths: [dir] })` 问一次。
3. **已在进程里的副本**：扫 `require.cache`，因为 DSH 自己的设置服务一定 import 过 schemastery。
4. **只缓存成功的扫描**（`cacheableScan`）：`ERR_REQUIRE_ESM_RACE_CONDITION`、半求值模块（`exports === {}`）都是**此刻**的状态，把它负缓存下来就等于把一次瞬时竞态变成永久的「设置不保存」。

### 4.2 `apply(ctx, config)`

1. `Config === undefined` → `reportMissingConfig`；否则 `clearStaleDiagnostic` + debug 一行「哪个副本、哪种模式」。
2. **无条件**挂余额桥（页面不开胶囊就不会请求）。
3. `ctx.inject(['settings'], …)`（没有 `inject` 就直接用默认值起音频引擎）：
   - `settings.configure({ auto: false }, ctx.fiber)`：本插件自带设置页，不要再生成一份自动表单；
   - `typeof settings.register === 'function'` → 走 ≤0.1.5 的 legacy 注册，返回值就是旧世代唯一的活动偏好 scope；
   - `startAudio(scope)`：有 scope 用 scope，否则用 `configPrefScope(ctx, config)`（把每个 `.volatile()` 叶子当 `{get()}` 读，并听 `loader/volatile-update`）。

### 4.3 HTTP 路由

| 路由 | 方法 | 作用 | 限制 |
| --- | --- | --- | --- |
| `/theme-endfield/balance` | GET | 余额：先 `DEEPSEEK_API_KEY` → `api.deepseek.com/user/balance`（8 s 超时、5xx 重试一次），无 key 才走 `deepseekAccount` | 失败也回 200 `{ok:false,why}` |
| `/theme-endfield/audio/state` | GET | 每槽位实际解析到的文件、上传目录、`subprocess` 可用性、诊断环、`attention` 计数 | — |
| `/theme-endfield/audio/preview` | GET / POST | 试听一个槽位（**force** 跳过防抖） | 槽位开关关闭则 409 |
| `/theme-endfield/audio/attention` | POST | 页面报告「屏幕上出现了确认框」 | **不 force**（尊重开关/音量/防抖） |
| `/theme-endfield/audio/upload` | POST（`?slot=`，`?action=remove`） | 上传/恢复某个槽位的 wav，body 是裸二进制 | 8 MB 上限 |

### 4.4 音频事件接线（`src/host/20-audio.js`）

| 事件 | 槽位 | 判定 |
| --- | --- | --- |
| `agent/inbox/claimed` | `turn-start` | 只认根 agent + `source.rpcId`（`humanOnly` 关闭时放宽为 `kind:'user'`） |
| `agent/turn-stopping` | `turn-done` | 该 turn 出现过可见文本；每 turn 只响一次；清理先于所有早退 |
| `approval/request` | `attention` | waterfall：`play()` 抛错也必须 `next()` |
| `user-questions/request` | `attention` | 同上 |
| `agent/error` | **无** | 出错音刻意不接线：不需要人决策的错误保持静音 |
| `tools/execute` | **无** | 历史事故：监听 waterfall 而不 `next()` 会让**所有工具**返回 undefined |

播放运行时（`lib/audio.js`）：解析顺序 = 上传目录 → `audioSoundDir` → 工作区根 → 桌面 → 内置 `sounds/`；防抖 = 每槽位 2.5 s **且**「上一声还没播完」双闸；音量靠**PCM 重采样成缓存文件**（不动系统音量，缓存键含内容哈希）；播放器矩阵 = macOS `afplay` / Windows PowerShell `Media.SoundPlayer`（`-EncodedCommand`）/ Linux `paplay`、`aplay`。

---

## 5. Client 半部（`client.js`，28 段）

### 5.1 装载与幂等

- 产物形如 `window.__ModuleLoader__.load({ id:'dsh-theme-endfield', factory })`，`exports.inject = ['theme']`，`exports.apply = apply`。
- **同一页面会被挂两次**（boot loader + cordis composition），所以有 `window.__dshThemeEndfieldApplied` 标志；但标志单独存在会造成「改了代码页面不变」——HMR 把新 bundle 换进活页面时不走 dispose，标志还在、样式表却是旧的。
  因此配套 `SHEET_MARKER`（`endfield-build/2026-10-06-darker-dim`）：
  - 只有本 build 才写 `window.__dshThemeEndfieldBuild`；「有 flag 无 marker」= 陈旧替换 → 删旧 `<style>` 并重新 apply；
  - marker 同时以注释写在样式表首行（devtools 可直接看出挂的是哪一版）；
  - `test/theme-sheet-refresh.test.js` 断言两者相等 —— **改样式表就要 bump 它**。
- 标志只在 `theme` 服务真的存在时才认领（否则早期 boot 会把标志锁死，之后每次 apply 都直接返回）。
- `insertCss`：动态 Cordis 环境走 `styles.insert`；独立 bundle 直接写 `<style data-plugin="dsh-theme-endfield">`（先删同名旧节点，天然幂等）。

### 5.2 `apply()` 执行顺序地图

片段顺序即执行顺序。下表是「读代码时该按什么顺序理解它」：

| # | 片段 | 装了什么 / 声明了什么 |
| --- | --- | --- |
| 1 | `00-shell-head.js` | 模块壳、`SHEET_MARKER`、`insertCss`、幂等闸门、`apply()` 开场、取 `theme` |
| 2 | `10-prefs-store.js` | 偏好命名空间常量、**45 字段默认值**、`PREFS_KEY_TO_FIELD` 显式映射、`prefsFieldOf` |
| 3 | `11-prefs-fields.js` | 音频/余额相关的 key、URL、阈值、读取器、`previewSlot` |
| 4 | `12-attention.js` | 三个注意力锚点、`reportAttention`、**偏好运行时状态**（`prefsLocal`、`prefsDirty`、`prefsScope`…） |
| 5 | `13-transport.js` | 双 transport 选择、`prefsGet` / `prefsSubscribe` / `prefsEmit` / `prefsMarkSettled` |
| 6 | `14-durable-gate.js` | 写入门、dirty 回放、settle watch、boot 报告、`rebindPrefs(0)`、store 的 `ctx.effect`、圆角/玻璃同步 |
| 7 | `15-palette.js` | 五套配色的 class 表、`activePalette()`（**从 DOM 读**）、`syncPaletteClass` |
| 8 | `16-watermark.js` | 水印挂载点/层叠/透明度、**页面级 MutationObserver**（顺带驱动等高线与滚动动画重挂） |
| 9 | `17-tune.js` | 颜色微调的深浅双档案（JSON）、预测启发式、写入门；背景底色与审批形态的 body 属性 |
| 9a | `18-bottom-blur.js` | 01 主题「底部渐变模糊」：`isBottomBlurOn()`、`syncBottomBlur()` 写 `<html data-endfield-bottom-blur>`（规则在 theme.css） |
| 10 | `20-contour.js` | 等高线内核：地形生成、marching squares、路径缝合、绘制、DPR/密度/扫描边界、Worker 切换、循环与拆除 |
| 11 | `21-contour-worker.embed.js` | 内嵌 worker 源（生成物） |
| 12 | `22-contour-visibility.js` | `visibilitychange` → 暂停/恢复 |
| 13 | `23-scroll-anim.js` | 输出滚动动画（`scroll` 事件补偿 `translateY`） |
| 14 | `24-video-bg.js` | 视频背景：A/B/C/B_rev 相位机、音乐相位锁定、蒙版层、互斥让位 |
| 15 | `30-boot-loader.js` | 开机屏（rAF + interval + 保险丝） |
| 16 | `31-thunder.js` | 雷霆大字（读 `sessions` 的 turn 边界） |
| 17 | `32-attention-watch.js` | 注意力轮询 + MutationObserver |
| 18 | `33-balance-capsule.js` | 余额胶囊 DOM/轮询/防遮挡 |
| 19 | `34-credits.js` | 渠道额度（jet-hub）替换钱包读数 |
| 20 | `40-balance-pricing.js` | 峰谷窗口 + 法定节假日日历 + 挂载/收起 |
| 21 | `41-mount-tokens.js` | `theme.overrideTokens(...)`（16 个令牌）+ 打开样式表字面量 |
| 22 | `sarkaz-font.css` | 内嵌字体 `@font-face`（必须在样式表之前） |
| 23 | `theme.css` | 样式表本体 |
| 24 | `42-mount-tail.js` | 关闭字面量 + `syncRadiusMode/Glass/PaletteClass` |
| 25 | `43-unmount.js` | `unmount()`、**首次挂载块**、`reconcileFromPrefs` |
| 26 | `50-settings-copy.js` | zh/en 字典、`locale` 注册与 `t` |
| 27 | `51-settings-page.js` | `settings.section` 注册：7 组 / 10 个二级折叠子节 |
| 28 | `99-shell-tail.js` | 关闭 `apply`、`exports.name/inject/apply` |

> 读码提示：`mount()` 在 #21 定义、#24 收尾、#25 调用；设置页在挂载**之后**才注册（#26），所以它能依赖所有 `isXxxOn()` 读取器。

### 5.3 生命周期

```text
apply()
 ├─ 偏好：rebindPrefs(0) ──250ms×40──► acquirePrefsScope → prefsBindScope → subscribe
 │                                   （settle watch 20×500ms，boot 报告在 ~10.5s 后一次）
 ├─ #23 首挂块：isEnabled() → mount() → 各 sync*  → （loader/thunder/attention/capsule 按各自开关）
 ├─ #25 设置页 slots.register('settings.section')
 └─ reconcileFromPrefs = …          ← 每次权威 section 变化都跑一遍（含别的窗口的改动）
       开 → mount() + 所有 sync*；关 → unmount() + 停观察器 + 拆胶囊

unmount() 必须释放的 10 组东西
 token 层 / 样式表 / body class+attribute / 开机屏 / 等高线 / 滚动补偿
 雷霆大字（含监听）/ 水印节点+rAF / 注意力轮询 / 余额胶囊
```

**为什么 unmount 要做这么多**：这些节点由主题注入，但样式全部来自主题样式表。样式表一撤，残留节点就从「装饰」变成「文档流里的裸 div」——未定义变量 `var(--edge-wm-alpha)` 还会把水印回落成 `opacity:1` 的巨型 ENDFIELD。卸载清单不是洁癖，是防事故。

**开机屏只跑一次**：`reconcileFromPrefs` 刻意不重放它（中途改设置不该在运行中的 app 上砸一块全屏板）；它只在
①`apply()` 时开关已开；②首次权威 section 落定（`onPrefsSettled`，因为真实页面里 section 总是晚于 `apply()`）；③设置页「预览」时启动。

---

## 6. 偏好子系统（最难的一块）

### 6.1 三代接缝

| DSH | Host 声明 | Client 读法 | 落盘位置 |
| --- | --- | --- | --- |
| ≤0.1.5-rc.2 | `ctx.settings.register(ns, schema)` | `ctx.settingsScope.bind({namespace})` | `<dshHome>/settings.yaml` |
| 0.1.7-rc.1 | `module.exports.Config`（全字段 `.volatile()`） | `ctx.configForms.get(<entryId>)` | `<profile>/cordis.patch.yml` |
| 0.2.1-rc.2+ | 同上 | 同上，但快照**删掉了 `mode`** | 同上（每次写都是 `remote.settings.mutate()`） |

Client 侧 `acquisition` 先找 `configForms`（0.1.7 上 legacy 服务根本不存在），再找 `settingsScope`。

**候选命名空间**（同一个包可能以不同 id 被插入）：`theme-endfield`、`include:theme-endfield`、`dsh-theme-endfield`、`include:dsh-theme-endfield`。绑定策略是「**优先已被服务的候选；否则直接绑第一个**」——ConfigForm 只是共享镜像上的惰性视图，早绑才能接住慢启动晚到的 section；绑错会自愈（重新选择 / settle watch）。

### 6.2 值模型与两张表

- 所有字段都是**字符串**：默认开的存 `'1'`、读 `!== '0'`；默认关的存 `'0'`、读 `=== '1'`；枚举字段存固定字面量。
- `PREFS_KEY_TO_FIELD`（46 条映射，覆盖 45 个字段；`contourRenderer` 同时有带前缀与裸键两种写法）是 **UI 键 → schema 字段**的唯一入口。**绝不可以用「去掉命名空间前缀」推导字段名**：那会把 `dsh-theme-endfield-thunder-anim` 变成 `thunder-anim`，而 schema 声明的是 `thunderAnim` —— schemastery 会把这个未声明键原样留下，声明的字段仍是默认值，于是「开关刷新后复位」（6 个字段受害，issue #15）。
- `PREFS_FIELD_TO_LEGACY_KEY` 是它的反推（只对真有旧拼写的复合字段），用于**修复已被写坏的老存档**。

### 6.3 读路径

```text
prefsGet(key)
  → prefsFieldOf(key)              // 显式表 → 已是字段名 → camelCase 兜底
  → prefsGetValue()
        base = prefsFieldValue（transport 解析出的完整 section）|| 默认值表
        若本会话编辑过：仅把「编辑过的字段」叠在 base 上（缓存按 base 引用失效）
```

只叠加**编辑过的**字段：叠加整份 `prefsLocal` 会把刚取回的真值盖成默认值（水印关掉会读回「开」）。热路径（等高线循环、水印观察器）每帧读多次，所以叠加结果要按 `base` 引用缓存，否则每读一次就要分配一个包含全部字段的新对象。

### 6.4 写路径与「写入门」

```text
prefsSet(key, value)
  ├─ prefsLocal[field] = value; prefsLocalEdited.add(field); prefsEdited.add(field)
  └─ prefsCommit(field, value)
        prefsDurablyServed(snapshot)?
              status==='ready' && writable===true && mode ∈ {undefined,'host'}
        ├─ 是 → prefsWriteField()  → scope.set(field, string)
        │        thenable: false ⇒ 重新标脏 + 安排重试；resolve ⇒ 清脏
        └─ 否 → 标脏 + prefsScheduleRetry()（20×500 ms，就绪即可停止）
```

- **不能只看 `writable`**：host 模式下的 describe 视图即使在命名空间尚未被服务时也报 `writable=true`，旧代码就因此对着未注册的命名空间发写、清掉脏标记、打一行误导性的 `status=unavailable` —— 会话里生效、刷新全丢。
- **`mode` 缺失必须视为可持久**：0.2.1 删除了这个字段，若仍要求 `mode==='host'`，那一代页面上每次编辑都会被永久扣住（并打印 `mode= undefined` 的 boot 报告）。
- `prefsReplayDirty` 的相等判定很讲究：只有「本会话从未编辑过」的字段才能因「宿主已有同值」而清脏；用户**改回默认值**本身是一次真实编辑，必须落盘。
- 迁移（`prefsMigrateLegacy`）：老存档里只有 legacy 拼写键 → 当且仅当声明字段缺席或等于默认值时采用它，否则它不能覆盖真实编辑。迁移通过 `prefsSet` 走同一条写入门，因此自带重放；旧的错误键刻意留在文档里（不重写不属于自己的 section）。

### 6.5 失败时的可观测性

`prefsReportBoot()` 在 ~10.5 s 后**只在非健康状态**打印一行，含 `boundNs / kind / status / mode / writable / valueKeys / settled / dirty / hostServes / candidates`。
`hostServes` 是分辨两种「表单没起来」的唯一线索：

- 我们的 entry id **不在** `hostServes` → Host 半没有导出 Config（去看 `theme-endfield-diagnostic.json`）；
- 在，但 bound 的候选 `status` 不是 ready → Client 绑错了拼写（看 `candidates`）。

---

## 7. 样式层：令牌、变量、层叠

### 7.1 三层结构

| 层 | 载体 | 内容 | 生效方式 |
| --- | --- | --- | --- |
| **L1 令牌层** | `theme.overrideTokens('edge-intelligence-theme', {…})` | 16 个 `--dsw-*`：底色/层/描边/文字/状态色/侧栏/菜单面/深潜标签 | 覆盖 app 的别名令牌，可被 dispose |
| **L2 样式表** | `insertCss(\`…\`)`（`theme.css` + 字体） | 全部选择器规则 | 一个 `<style data-plugin>` 或 `styles.insert` |
| **L3 页面状态** | `<body>` 的 class / attribute | `theme-endfield-wuling|ember|abyss|foundation`、`theme-endfield-round`、`data-endfield-glass` | 一次 class 翻转即可全量重绘 |

**L3 之上还有一层「用户的微调」**：颜色微调把 `--edge-*` 以内联自定义属性写在 `<body>` 上（内联压过样式表 body 规则），并把墨/纸/描边三个令牌角色通过**重新注册** token 层落地——app 的 `--dsw-*` 是内联写在 body 上的，样式表压不过它。重置是移除内联属性，配色 class 随即重新接管，所以「一键配色」与「逐项微调」不会互相锁死。

**为什么配色切换不需要 JS 重绘**：app 把令牌以**内联样式写在 `<body>`**，本主题的令牌值可以是 `var(--edge-accent)`，而配色变量就声明在 `body` 上——同一个元素，class 一翻全部重解析。唯一的例外是 **canvas**（画不出 CSS 变量）：`20-contour.js` 在 `body` 上挂了 `attributes` MutationObserver（过滤 `class` 与 `data-ds-dark-theme`），一变就叫 `contourRefresh(false)` 重画。

### 7.2 变量契约

- `--edge-accent`、`--edge-accent-rgb`（逗号通道列表，给 `rgba()` 用）、`--edge-accent-deep`、`--edge-accent-onpaper`、`--edge-status-light[-mid]`、`--edge-status-dark[-mid]`、`--edge-glow-light|dark`、`--edge-wm-alpha`、`--edge-wordmark[-size]` 由配色块定义，**五套各一份**。
- 派生别名：`--edge-signal / -dim`、`--edge-paper / -panel / -line / -soft`（全部是 `var(--dsw-*)` 的引用）。
- **必须在 `body` 上声明，绝不能在 `:root`**：`--dsw-*` 是 app 写在 body 内联的，`:root` 上引用它们会 guaranteed-invalid → 计算为空 → 该声明整条被丢弃。历史事故：`--edge-line` 在 `:root`，主题滚动条静默失效。
- **应用字体令牌不许被重新声明**（`--dsw-font-family`、`--ds-font-family-code`）：app 用前者渲染 UI 根字体，覆盖它会把页面里所有第三方组件一起改字体（真实事故：余额鲸鱼组件的数字变成 Arial）。主题自己的字面用 `--edge-font`，**只施加在主题拥有的三个节点**（`[data-endfield-loader]`、`[data-endfield-watermark]`、`.endfield-settings`）。
- 强调色一律写 **hex**（canvas 用 8 位 hex 带 alpha）；只有 `--edge-accent-rgb` 保留通道列表。

### 7.3 选择器法则（`test/selector-guard.test.js` 守着）

1. **不 pin CSS-module hash**（`[class*='pXSMma_root']`）——上游一次 rehash 全死（issue #17：33 条同日失效）。
2. **用子串 `[class*='_card']` 而不是后缀 `[class$='_card']`**——上游追加第二个 class 时后缀匹配会静默失配（审批卡的 `<hash>_card <hash>_withSubject` 就是实例）。
3. **泛化后缀必须限定作用域**（`_arrow`、`_add`）。裸 `[class*='_add']` 曾命中 `_addActions` 包装层，把整行刷成实心黄。
4. **不数包装层数**：不要用 `>` 链去追上游结构；按元素自身特征定位（`:has(> svg)`）。
5. **优先用上游自己的 `data-*` e2e 锚点**（`[data-approval-key]`、`[data-question-key]`、`[data-composer-seat]`、`[data-conversation-scroll]`…）。
6. **只换颜色，不接管几何**：几何由 app 决定（预设 chip 的 `flex:1` 拉满事故）。

### 7.4 层叠阶梯（z-index）

| 层 | 值 | 备注 |
| --- | --- | --- |
| 持续水印 | `-1`（会话列内部） | 需要 `isolation:isolate` + `position:relative`，否则逃到根上下文、被列背景盖住 |
| 等高线图 | `0`（app frame 内部） | frame 已是 `position:relative` 且不建堆叠上下文 |
| 余额胶囊 | `900` | 刻意低于 app 自己的模态 |
| 审批遮罩层 | `1000` | 全屏 flex 层，卡片拉伸成白条 |
| 雷霆大字 | `2147482000` | 盖住一切（含 shell overlay） |
| 开机屏 | `2147483000` | 最高 |

**特性关闭 = 零匹配**：等高线/水印/玻璃的规则几乎全部挂在 `:has(> [data-endfield-…])` 或 `body[data-endfield-glass]` 上，开关一关，相关规则整体不再匹配，app 保持原样。

### 7.5 几个必须理解的结构性规则

- **等高线为什么挂在 app frame 里**：`[class$='_frame']`、会话列 `_root`、右栏都画不透明底色，挂在 `<body>` 上会被整块盖住。所以主题把 frame 内的三层不透明填充「中和成透明」，同时用 `:has()` 保证开关关闭时零影响。侧栏之所以仍保持自己的颜色，是因为本主题里 `--dsw-specific-sidebar-fill` 与 `--dsw-alias-bg-base` 本来就是同一个值。
- **审批白条（issue #41）**：白条是 `position:fixed; inset:0`，一旦任何祖先变成「fixed 后代的包含块」（`will-change: transform` 也算！），它就会按那个缩小的盒子布局 → 塌成 720×0 的一条线，只留「等待审批」可见，审批因此耗时 152 秒。修法是**在祖先上释放所有会建立包含块的属性**（`transform/filter/backdrop-filter/perspective/container-type/content-visibility/contain`），而不是给白条加样式——CSS 逃不出包含块。
- **圆角模式**：直角模式用 `body:not(.theme-endfield-round) [class] { border-radius: 0 }` 一次性归零，再把头像/圆点/进度圈/图标按钮**重新还原成圆**——而且必须同时写 `corner-shape: round`：宿主在根上设了 `corner-shape: superellipse(1.5)`（Chrome 139+ 画 squircle），50% 只有在形状为 round 时才是圆。
- **磨砂玻璃**：只给「右栏展开时的 dock 面板」真模糊；`[data-composer-card]` 刻意**不做** `backdrop-filter`（它会成为 fixed 后代的包含块，把发送按钮 tooltip 挤到卡片外并触发 ResizeObserver 抖动）。不支持 `backdrop-filter` / `prefers-reduced-transparency` 时回落为不透明填充。

---

## 8. 功能子系统索引

> 每个子系统都遵循同一套形状：**开关（默认值）→ 同步函数 → 挂载点 → 关键算法/不变量 → 卸载**。

### 8.1 主题与配色（`15-palette.js` + `41/42/43`）
开关 `enabled='1'`、`palette='valley'`、`radius='square'`、`glass='off'`；配色 = 一个 body class；`mount()` = 令牌层 + 样式表；`unmount()` 同时移除 class（否则 `activePalette()` 会报告一个页面已不再使用的配色）。

### 8.2 等高线背景（`20-contour.js` 1778 行 + worker 73 行 + webgl 242 行）
开关 `contour='0'`（默认关）、`contourAnim='1'`、`contourFps='24'`、`contourSpeed='2'`、`contourScrollPause='1'`、`contourTrail='0'`、`contourRenderer='canvas'`。
算法：混合符号高斯凸起叠加 → 等距 marching squares（约 10–20 层）→ 按 **edge id** 缝合成约 85 条折线 → 一次 canvas 路径绘制。刻意**不是**位图平铺/手绘路径：只有一个标量场才能让动画里的环正确合并与分裂。
要点：

- **有界撒点**：高斯超过 ~2.6σ 已数值死亡，只写自己包围盒内的格点 → 4.40 ms/帧（朴素实现 8.30 ms）。
- **视口密度自适应**：`contourLevelsFor` / `contourBumpsFor` 以短边 320→640 px 线性过渡，小屏不再是一团乱线。
- **扫描边界**：每 16 列一块，记录两行顶点的精确 min/max，一次范围扫描复用给所有等值线层。
- **平滑只管中段**：三处真锐角必须保留（`smoothPath` 预算 `CONTOUR_SMOOTH_FULL/LIMIT`）。
- **去斑点**：`CONTOUR_MIN_LEN / RING_BOX / CROSSINGS / MIN_INK` 过滤画布外的残片与自闭合小环。
- **可选 Worker / WebGL**：kernel 函数由构建脚本从 `20-contour.js` 抽出，注入到 `src/contour/contour-worker.js`；任何失败（不支持、transfer 失败、超时、消息错误、上下文丢失）都**latch** 回退主线程 Canvas2D，并在 wrapper 上写 `data-endfield-renderer`。
- **鼠标轨迹**：24 个采样、900 ms 衰减、2700 ms 生命、8 ms/2 px 准入、28 px 核；只作为环境场之后的局部叠加，不进时间历史，所以过期不留残影。
- 开关关闭时**零帧工作**：循环停止、观察器不挂。

### 8.3 背景水印（`16-watermark.js`）
`watermark='1'`、`watermarkPersist='0'`。hero 页：`<body>` 上的 `z-index:0`，跟随标题居中；非 hero（保持显示）：挂进**会话列内部** `z-index:-1`（fixed 的 body 子节点会盖住正文）。
字形用 CSS `content` 画，不进文本节点 → 页面翻译器改不掉品牌名；强度按模式分别给（浅色 0.13 / 深色 0.085，均为「合成对比度」实测值，装饰下限约 1.06:1）。
这个文件还兼任**页面级 MutationObserver**：DOM 一变就重挂水印、等高线、滚动动画（用 O(1) 的「还在吗」检查）。

### 8.4 输出滚动动画（`23-scroll-anim.js`）
`scrollAnim='1'`、`scrollAnimLevel='standard'`（tau 70 ms；soft/snappy 是另两档）。
**绝不写 `scrollTop`**：app 用「写后立刻回读」判断自己是否还要跟随（25 px 阈值），任何改变回读语义的机制（`scroll-behavior:smooth`、patch accessor）都会让它以为用户滚走了、静默停止跟随。做法：监听 scrollport 的 `scroll` 事件，把「本次步进」补偿成对话列的 `translateY`，再逐帧衰减到 0。
门控：只在「步进前已贴底（容差 + 余量）、向下、且不超过 `cap`」时才缓和；`cap` 是安全阈值而不是限幅（不 clamp offset，过大步进直接拒绝）。

### 8.5 开机加载屏（`30-boot-loader.js`）
`loader='0'`。全屏黑底板 + 左侧 8px 信号黄进度轨 + 骑在填充末端的仪表（tick / 百分比 / 状态行）+ 居中 ENDFIELD 字标；几何是按参考帧（1340×731）量出的比例。
安全性：进度由**墙钟时间**推导（不累加，不会漂移）；rAF 与 `setInterval` 双时钟（rAF 被节流时仍有推进）；`loaderFuse` 是最后保险，任何情况下 app 都不会被永久盖住；卸屏动效用 JS 写宽度/透明度（不依赖 CSS transition）。
只在真实页面加载、且样式表已就位时启动；音频只报告「板起来了」，实际发声由 Host 负责。

### 8.6 雷霆大字（`31-thunder.js`）
`thunder='0'`、`thunderAnim='0'`、`thunderStartText` / `thunderDoneText`（留空 = 内置「任务开始」「任务完成」）。
信号源是 `ConversationSnapshot.running`（**边沿触发**，首个值只作基线），当前会话 id 必须按 `row.retainedBy.mainView > 0` 从 `byId` 里扫出来——上游删掉 `current` 字段后，直接读它会 undefined 且**永远静默**（`check.js` 专门守这一条）。
大字下方那行萨卡兹字母**跟随大字**：拉丁播报词取自身字形（`EndfieldByButan` 只覆盖 A–Z/0–9/部分标点），中文词用内置落款（`MISSION START` / `MISSION COMPLETE`）；不给输入框是有意的。

### 8.7 顶部余额胶囊 + 峰谷定价 + 渠道额度（`33/34/40`）
`balanceCapsule='0'`、`creditDisplay='remaining'`、`balanceCapsulePosition='center'`、`balanceCapsuleSidebarHide='0'`、`balanceCapsuleHoverHide='1'`。
数据来自 Host 路由（页面拿不到凭证）。定价在本地算：北京时间工作日 9–12、14–18 为高峰，其余（夜间/周末/法定节假日/**落在周末的调休日**）为低谷半价；UTC+8 固定偏移直接换算，所以与观看者时区无关。**窗口是「最长连续同价段」而不是日历天**（周五晚的低谷一路连到周一 09:00）。节假日日历是**纯数据**（`BALANCE_HOLIDAY_NOTICES`），`check.js` 会拦「当年缺表」「调休日不是周末」「span 展开错名」。
渠道额度：当模型 provider 属于 jet-hub 的 13 个时，胶囊把钱包读数换成该渠道剩余额度（走同一管理 RPC `usage.badge`）；失败画 `--` 而不是 `0`（0 会被读成「额度耗尽」）。

### 8.8 音频通知（Host `20-audio*.js` + `lib/audio.js`；Client `12/32` + 设置页）
总开关 `audioEnabled='0'`（**opt-in**，升级不会自己出声），每槽位开关默认 `'1'`，`audioVolume='100'`、`audioDebounceMs='2500'`、`audioSoundDir=''`、`audioHumanOnly='1'`、`audioDiag='0'`。
5 个合成槽位：`boot`、`turn-start`、`turn-done`、`attention` 已接线；`turn-fail` **刻意不接线**。另有文件槽位 `login`（03 开机的开机音频，`PLAY_SLOT_IDS` 的一员）：它有自己的开关 `bootAudio` 与独立音量 `bootVolume`（`play()` 对 `login` 槽位读 `bootVolume`，其余槽位读 `audioVolume`），`play(..., { ignoreMaster: true })` 绕过通知总开关，宿主路由 `POST /theme-endfield/audio/boot`，页面在首个权威 section 后调用一次（无人工决策的错误保持静音）。
`attention` 之所以要页面观察：某些组合里 `ask_user_question` 在 profile 之外提供，`user-questions/request` 永不触发（实测计数为 0）。页面只负责「屏幕上出现了确认框」，声音的开关/音量/防抖归 Host；页面侧用 `data-approval-key` / `data-plan-review-key` / `data-question-key` 三个语义锚点（类名锚点曾误报 15+8 个组件）。
上传：槽位白名单、PCM wav 校验、≤2.5 s、8 MB 上限、临时文件 + 原子 rename、只写插件自己的目录（「恢复内置」才安全）。

### 8.9 审批白条 / 完全权限确认框（纯 CSS，`theme.css`）
不改 DOM、不接管 React 树：把面板根变成全屏 flex 遮罩层，把卡片拉伸成通栏纸带，白条不透明地盖住中间 → 视觉上「上下有遮罩」。配一段从右缘擦入的入场动效（`prefers-reduced-motion` 下直接静态），胶囊按钮骑在白条下沿，拒绝=深色胶囊+白 ✕，允许=信号黄胶囊+墨色文字（重燃赤下拒绝不能用主信号红）。靶心图标是**画出来的**（两段径向渐变），不用字形——11px 下 `◎` 会糊成一团。

### 8.10 设置页与 i18n（`50/51`）
`slots.register('settings.section', …)`，`order: 35`，`label` 是 thunk（语言切换时导航行自动跟随）。
7 组：`01 主题`、`02 背景`、`03 开机`、`04 动画`、`05 娱乐`、`06 音频`、`07 调整`；10 个二级折叠子节：`contour / watermark / scroll / loader / thunder / balance / slots / sound / reserved / tune`。
`locale` **只在服务存在时才声明**：声明了 namespace 却没有 locale face 会让 `ui-renderer` 抛 `SlotAssemblyError`——一个没有 locale 插件的组合会从「设置页是中文」变成「设置页崩溃」。没有 locale 服务时 `t` 回落 zh 字典，再回落 key 本身（宁可显示 key，也不显示空白行）。

### 8.11 颜色微调（深浅双档案）与审批弹窗形态（预设另含「保存 / 刷新 / 套用 / 删除」四个动作：刷新 = 用当前档案覆盖同名预设，名字与顺序不变）（`17-tune.js` + `41-mount-tokens.js` + 设置页 07 组）
开关：**一个** `tintProfiles`（JSON，两套模式各存一套角色值，`src` 记录 user/auto）+ `tintDecor` + `tintPresets`（命名快照数组）+ `approvalNative`。
默认全是「没有意见」（空串 / `'100'` / `'100'`），升级本身不改任何像素。
档案形状（每个角色每个模式）：
```
{"light":{"accent":{"hex":"#c05a2b","bright":100,"alpha":100,"src":"user"}, …},
 "dark": {"accent":{"hex":"#e9b49b","bright":100,"alpha":100,"src":"auto"} , …}}
```
编辑契约：在**当前模式**下改任何一档 → 该槽标 `user`，并立刻用预测启发式把**另一模式的同一角色**（以及纸底变动后依赖它的焦点环）重算成 `auto` 写回同一 JSON。**`user` 槽永不被覆盖**；切换模式时只是查表，不重算——这是「省去重新预测」的落点。
预测启发式（关系保留，不是绝对取色）：表面/墨/描边/背景底色取反 HSL 明度并夹在 0.03–0.99；强调/光标/焦点环保持色相饱和度、明度 ±30 点；焦点环再走到对另一模式纸底 ≥3:1；中性色（S<15%）走取反。亮度/不透明度原样带过去。
应用分两层：
- **样式表角色**（强调色族 / 光标 / 焦点环 / 水印 / 背景底色）→ 内联 `--edge-*` on body；body 上的属性监听在模式翻转时按缓存重写一遍。重置 = `removeProperty`，角色交还配色 class。
- **令牌角色**（墨 / 纸 / 描边）→ 令牌层的值本来就是 `{light, dark}`，两套档案一次写进**同一个注册**，模式翻转不需要重新注册（`applyTokenTints` 按 scheme 分别落值）。
旧值兼容：v1.2.11–v1.2.13 的扁平键（`tintAccent` 等）已不在 schema 里，客户端从**原始 section**（未声明键会被 schemastery 透传）读出来，作为两套档案的 `user` 值保留。
审批开关只写 `<body data-endfield-approval="native">`；样式表里整个审批区块（含完全权限确认框）每条规则都闸在 `body:not([data-endfield-approval='native'])` 之下，属性一出现整块失配，面板交回 app；另有三条**只改颜色**的原生态规则保证回退后仍戴主题的色。
等高线的装饰强度在 `contourStroke()` 里缩放 alpha 字节（worker 收到同一份 frame 颜色，两条渲染路径一致）。

**预设**（`tintPresets`，JSON 数组 `[{name, profiles:{light,dark}, decor}]`）：保存 = 快照当前两套档案 + 装饰强度，名称去空格、**不区分大小写去重**（重名拒绝、对话框保持打开），上限 50；套用 = 把快照原样写回 `tintProfiles` + `tintDecor`（档案仍是唯一事实来源）；删除两段式。**活动预设是推导出来的**：当前档案与某预设逐值相等时才算「已套用」，任何手调立刻变成「自定义」——没有额外脏标记需要维护。

---

### 8.12 视频背景（`24-video-bg.js` + Host `40-media.js` + `media/`）

`video='0'`、`videoSound='1'`。**第二种背景方案**，与等高线（8.2）、背景水印（8.3）**互斥**。

- 素材：`media/video/{A,B,C,B_rev}.mp4`、`media/audio/{loop,rest}.m4a`，由 Host 的
  `GET /theme-endfield/media/<白名单键>` 提供（支持 Range，`<video>` 的循环/seek 靠它）。
  白名单是六个键，路由读不到别处。
- DOM：图层是**应用外框的直接子节点**（`inset:0; z-index:0`，与等高线同一挂载点），
  内层一个可见的 `<video>`（`object-fit:cover`，只裁切不黑边）+ 蒙版 div。
  外框/对话列/右栏/侧栏/输入区遮罩在挂载期间置透明（`:has(> [data-endfield-video])`）。
- 相位机：页面状态 `hero`（`[class$="_root"][data-phase="hero"]` 存在）→ A 循环；
  `hero → session` → B（一次，`ended` 后）→ C（一次，停末帧）；`session → hero` → B_rev（一次）→ A。
  **转场期间（B / B_rev）的页面切换先记进 `videoPending`**，转场落地到 A/C 时再补播；
  冷启动进会话直接 C；hero 冷启动直接 A。
- 音乐相位锁定：A → `loop` 循环；B → `rest` 从头；C → `rest` 续播；B_rev → 硬切回 `loop`。
  音量取 06 音频的音量；`videoSound='0'` 只关声音。自动播放被拦时在首次
  `pointerdown`/`keydown` 恢复（视频本身静音，总能自动播）。
- 蒙版：`mask` 角色（`tintProfiles` 内，八个角色之一）。颜色默认 `''`＝跟随强调色，亮度默认
  100%＝对齐主题背景亮度（`syncTune` 里按当前 `--edge-accent-rgb` 与 `--dsw-alias-bg-base` 计算），
  不透明度默认 20%（`TUNE_ROLE_DEFAULTS.mask.alpha`，所有重置路径都回到 20 而不是 100）。
  结果写成 body 上的 `--edge-video-mask`，蒙版 div 直接用它。
- 开机音乐延迟 + 渐强：**插件首次启用后的第一次音乐启动**推迟 1.5s，再用 2s 把音量从 0 渐强到目标（让 1.16s 的「Arknights」语音先播完），只消耗一次；之后相位切换（硬切）/声音开关/解锁都即时。实现是 `videoMusicStartupPending` + 一次性定时器 gate，加上 `videoMusicStartupGain` 乘进 `videoApplyVolume()`；计时起点是第一次 enabled 的 `syncVideo()`，**不是**客户端模块求值（DSH 会先 load 后 mount，模块计时会让延迟在挂载前过期）。C 结尾的 2.5s 淡出与启动渐强相互独立。\n- 深色模式只反视频片段：`body[data-ds-dark-theme] [data-endfield-video-clip] { filter: invert(1) }`（源项目就是整帧反色）。应用 UI 与蒙版都不反；切换深浅不重载、不同步播放进度。
- 视频层是外框 stacking context 里的 **`z-index:-1`**（外框 `isolation:isolate`、底色清透明）：画在外框底色之上、所有应用内容之下。正叠层在真实 GPU 上会被视频合成层打乱顺序（蒙版与左上角品牌图标都踩过）。
- 视频挂载期间清掉的外壳底色不止外框：`_centerCol` 与 `_bottomRow` 在 0.2.x 布局 CSS 里也画着 `bg-base`；不清理的话负层视频会被会话列整块盖住（表现为「只有侧栏有视频」）。
- 音乐传输必须幂等：`syncVideo()` 每次页面 mutation 都会被调用；只有相位变化 / 声音开关重新打开 / 元素确实暂停时才 seek/play，否则只重算音量；自动播放被拦时不逐 mutation 重试。
- 蒙版必须显式画在视频之上：外壳 `isolation: isolate`、片段 `z-index:0`、蒙版 `z-index:2` 且 `translateZ(0)` 提层——真实 GPU 的 `<video>` 是合成层/硬件叠加，普通兄弟节点会被它盖住（headless 软件渲染测不出来）。
- 音乐与画面同时结束：C 最后 2.5s 按剩余时间线性淡出（`videoFadeFor`），C 的 `ended` 暂停音轨；`rest.m4a` 184s 远长于 B+C≈38s，不做这件事音乐会盖过停住的末帧。
- 页面观察：自己的 `MutationObserver`（childList/subtree + `data-phase`），用 rAF 合并成
  **每帧最多一次**的 `videoPageState()`（只查 `querySelector` 的存在性，不做 rect 读取）；
  外框晚出现时由 `videoSyncHook`（16 的页面观察器）补挂。
- 互斥：设置层「谁刚被打开谁生效」（打开视频关等高线/水印，反之亦然）；运行时
  `syncContour` / `syncWatermarkVisibility` 在 `isVideoBgOn()` 时直接让位，兜住手改存档。

## 9. 不变量总表（会被 CI 或评审直接打回）

**构建**
1. 只改 `src/`、`lib/`、`scripts/`、`test/`、`docs/`；产物一律重新生成。
2. 片段顺序不可重排；片段必须以换行结尾且不得以空行结尾。
3. 样式表里不许出现反引号或 `${`；CSS 注释必须平衡；顶层不许有散文。

**样式**
4. 任何引用 `--dsw-*` 的 `--edge-*` 必须声明在 `body` 上。
5. 不许声明 `--dsw-font-family` / `--ds-font-family-code`；不许给 `body` 设 `font-family` / `font-feature-settings` / `font-variant-*`。
6. 10 个配色变量必须都被定义；5 套配色块必须都在（`body.theme-endfield-*`）。
7. 菜单面必须是 `var(--dsw-alias-bg-overlay)`（两个模式都是）——绝不能回到平台半透明材质。
8. 选择器：无 hash、用子串、限定作用域、不数包装层；主题只换颜色不接管几何。
9. `999px` / `50%` 附近必须同时写 `corner-shape: round`。

**行为**
10. `prefers-reduced-motion` 覆盖一切动效开关，且保留静态分支。
11. 关掉的特性必须零逐帧工作、零监听器、零定时器。
12. 绝不写 `scrollTop`、绝不用 `scroll-behavior: smooth`；回读误差必须为 0。
13. 装饰层 `pointer-events:none` + `aria-hidden`，可在 document capture 的 `pointerdown` 上点击关闭。
14. 绝不监听 `tools/execute` 而不调用 `next()`。
15. 上传只允许写插件自己的目录；槽位白名单 + 时长/体积/格式校验。

**设置**
16. 所有 Config 字段都是 `.volatile()` 字符串；字段名只能来自 schema（显式映射表），不能前缀推导。
17. 只有 `status==='ready' && writable && mode!=='memory'` 才发真写；否则标脏并重放。
18. 每个声明字段都必须有 `PREFS_KEY_TO_FIELD` 条目；每个 UI 键都必须能落到声明字段。

**可访问性/颜色**
19. 每个文字角色在其**真实**背景上要过 AA 4.5:1；图标下限 3:1；装饰下限约 1.06:1。
20. 强调色是 hex；只有 `--edge-accent-rgb` 是通道列表。
21. 颜色微调只能写内联 `--edge-*` 或重新注册 token 层：**不许**用样式表去覆盖 app 内联的 `--dsw-*`（压不过），也不许另建第二层 token 注册。
22. 审批弹窗的每条主题规则都必须闸在 `body:not([data-endfield-approval='native'])` 之下；默认形态的断言与原生形态的断言都要存在，只测一边等于没测。
23. `client.js` 里 `window.__ModuleLoader__.load({ id })` 的 id 必须**等于 `package.json` 的 name**（client-modules 按包名找 factory；不一致时 bundle 照常执行但永不注册，界面只少一个主题）。`check.js` 钉住这一条，`selftest` 证明它会失败。
24. 任何写进 YAML 的包名只要以 `@` 开头就必须加引号：YAML 的 plain scalar 不能以 `@` 起始，裸写会让整个 profile patch 解析失败、Host 启动即 fatal。
25. 颜色微调的深浅两套档案必须存在**同一个** `tintProfiles` JSON 里：预测结果写 `auto`，编辑写 `user`，**任何路径都不得覆盖 `user` 槽**；模式翻转只能读缓存，不许重算。
26. 预测只能动颜色与派生明度；亮度/不透明度原样带过去，焦点环的 3:1 是唯一硬下限，其余角色不承诺对比度。
27. 预设名去首尾空格后**不区分大小写**必须唯一；冲突时拒绝保存并让用户改名，不许静默覆盖或追加同名的第二条。
28. 套用预设只能写回 `tintProfiles` + `tintDecor` 两个字段，不许让预设成为第二份并行状态；「当前预设」必须由内容比较推导，不许另存活动标记。
29. `login`（开机音频）是只播音、不上传的文件槽位：它属于 `PLAY_SLOT_IDS`，不属于 `SLOT_IDS`；上传白名单与合成脚本都只认 `SLOT_IDS`。
30. 开机音频必须独立于通知总开关（`ignoreMaster`），但音量/防抖/未播完三道闸门一个都不能少；每次页面加载最多触发一次，且只在首个权威 section 之后。
31. 视频背景与等高线、背景水印**互斥**：设置层打开谁关另外两个；运行时 `syncContour` / `syncWatermarkVisibility` 在 `isVideoBgOn()` 时必须直接让位（兼顾手改存档）。
32. 视频必须 `object-fit: cover` 且图层是外框的直接子节点、`inset:0`：换成 `contain` 或 body 级挂载都会出现黑边/被外框底色盖住。
33. 相位机的每次 `videoStart` 必须同时设置可见片段、`loop` 与音乐 transport；转场期间的页面切换只写 `videoPending`，不许半途跳段。
34. 视频蒙版是 `tintProfiles` 里的第八个角色：颜色/亮度是**关系型默认**（跟随强调色 / 对齐背景亮度），不透明度默认 20%，任何重置路径都必须回到 20（`TUNE_ROLE_DEFAULTS`）。

---

## 10. 测试与门禁

### 10.1 三层验证

| 层 | 手段 | 例子 |
| --- | --- | --- |
| **静态护栏** | `check.js` 正则/结构检查 + `selftest.js` 注入式反证 | 反引号、注释提前闭合、`:root` 令牌、菜单面、节假日表 |
| **构建门禁** | 4 个 `--check`（逐字节） | 改 `src` 忘了构建 → CI 报第一处差异行 |
| **行为测试** | 56 个 `*.test.js`：Node 进程内（`vm` + stub `ctx` + stub 设置服务）或 headless Chrome（**真的跑 `client.js`** + 模拟 app DOM） | 配色切换真重绘、白条几何、滚动补偿、音频上传 |

56 个文件里 **31 个需要真实 Chromium**（12 个走 CDP fixture，18 个 shell 出去跑 `--headless=new`）。没有 jsdom、没有 Puppeteer、零运行时依赖。

### 10.2 测试族谱（按「守什么」分类）

| 族 | 文件数 | 代表不变量 |
| --- | --- | --- |
| 静态产物/样式不变量 | 2 | 无 hash 选择器；`999px`/`50%` 必带 `corner-shape: round` |
| 配色与对比度（5 层递进） | 5 | 令牌数学 → 计算样式 → 换类 hover → 真实指针 hover 像素 → 主题关闭态；每条都以「真的重绘/真的可读」为断言 |
| 设置持久化与传输 | 6 | 未服务时**扣住并重放**、`set()===false` 不丢、字段名对表、老拼写修复、locale 键集一致 |
| 字体作用域与内嵌 | 2 | 不重声明 app 字体令牌；内嵌 ttf 的 SHA-256 与 `assets/` 一致 |
| 开机屏与样式表身份 | 3 | 启动屏期间抑制等高线重绘；marker 比对能识别 HMR 陈旧替换 |
| 等高线内核（纯 Node） | 5 | 分块扫描等价于全扫；密度自适应；轨迹有界衰减；尖点统计；Worker 预算对齐 DPR |
| 等高线渲染/挂载 | 10 | 挂载点、真 Worker、可见性、reduced-motion、无斑点、平滑度、覆盖率/性能（后两者非阻塞） |
| 余额/胶囊 | 4 | 北京峰谷与节假日算术；图标像素在 1× 下可辨 |
| 音频与注意力 | 4 | 事件→槽位的静音矩阵；上传校验与「恢复内置」只删自己的文件；每条确认框只响一次 |
| 雷霆大字 | 3 | 只认边沿、`retainedBy.mainView` 解析、点击可关闭且不吞下方控件 |
| 窗口/表面外观 | 7 | 玻璃无 containing-block 陷阱、菜单不透明、水印不挡像素、预设 chip 不被拉满、标题栏探针 |
| 动效与几何 | 3 | 白条入场曲线、包含块释放（#41）、滚动补偿不改变回读语义 |
| 构建/导入新鲜度 | 2 | 复现 DSH web 启动导入路径；worker embed 在 LF/CRLF 下都稳定 |

（表内计数含 `test/tools/thunder-shot.js` 这一个被当作测试调用的截图脚本；`tune-colors` 归入「动效与几何」之外新增的一行「颜色微调 / 弹窗形态」。）

### 10.3 运行口径（三者不是同一个集合）

| 脚本 | 口径（当前） | 说明 |
| --- | --- | --- |
| `npm run check` | 5 步 | 4 个构建校验 + `check.js`（**含 `build-font --check`**） |
| `npm test` | 65 次调用 / 64 个唯一项 | 56 个 `.test.js`（`menu-surface` 跑 dark/light 两次）+ 2 个 `test/tools/*` + 6 个门禁脚本 |
| `npm run test:ci` | 63 次调用 / 62 个唯一项 | 全量减 `contour-coverage` + `contour-perf`，实际执行 **54** 个测试文件 |
| CI 阻塞 job | 2 | `static`（6 个静态门禁）+ `test`（Chrome 冒烟 + `run-tests.js test:ci`，逐条跑、一次报全部失败） |
| CI 非阻塞 job | 1 | `perf`：`test:perf` + `test:coverage`，`continue-on-error`，结果只进摘要 |
| 不在任何门禁里 | — | `test:live`（需本机 GUI）、`shots` / `shots:verify`（人工目视） |

CI 结构（`.github/workflows/ci.yml`）：`static` 与 `test` 阻塞；`verdict` 汇总成**单一 required check** 并贴固定 PR 评论（评论后才是门禁，保证失败时也有反馈）；`perf` 只写摘要。

### 10.4 测试的共享骨架

- `test/fixtures/settings-scope.js`：两代设置接缝的**规范 stub**，section 按 **schema 字段名**建键（而不是 UI 键）——这正是当年 bug 的形状：fixture 和 client 犯了同一个映射错误，两边都过。
- `test/fixtures/settings-scope.browser.js`：同一套 stub 的页面内版本（带 `readyDelayMs` 模拟 Host 取数窗口）。
- `test/fixtures/chrome-cdp.js`：零依赖 headless Chrome 驱动（`--headless=new` + `remote-debugging-port=0` + 裸 WebSocket CDP，1200×800 @1.5 DPR），`boot()` 先导航 data-URL mock app、注入设置 stub、再从磁盘读 **`client.js` 原文**在页面里 eval，然后用假 ctx（`theme`/`settingsScope`/`effect`）调 `apply()`；进程退出统一回收子进程。
- 加载方式：浏览器测试**读构建产物**（不是 `src` 片段）；进程内测试在 `vm` 里 eval `client.js` 并提供假 `__ModuleLoader__`；Host 测试直接 `require('../index.js')` 与 `lib/*.js`。只有 3 个测试碰 `src/`（`sarkaz-font`、`contour-worker-budget`、`worker-eol`）。
- `test/tools/`：截图/目视脚本（`shoot.js`、`verify-shots.js`、`hover-check.js`、`thunder-shot.js`、`live-check.js`），其中 `hover-check`、`thunder-shot` 进 `npm test`。

> **测试写法的硬性要求**：断言要能失败。每个注入式自检必须断言「注入真的生效了」（否则会得到一个永远通过的假测试），并且 fixture 必须照抄真实 DOM 形状——历史上三次「测试替 bug 背书」都是 fixture 写成了代码想要的样子。

### 10.5 门禁口径的已知不一致（别被它们绊住）

1. README 说 `test:ci` 是「全量减去**三**项」，实际只减两项（`contour-coverage`、`contour-perf`）；README 后文写的是对的。
2. `ci.yml` 注释说 `contour-coverage`「跑 5 个随机种子」，但该测试实际只加载一次页面；5 种子循环在 `contour-specks.test.js`（阻塞测试，也断言无空白区）。
3. `npm run check` 含 `build-font --check`，但 `npm test` 与 CI 都不跑它——字体新鲜度由 `sarkaz-font` 的 SHA-256 断言兜底。
4. `npm test` 把三个构建门禁放在**末尾**：过期的 `client.js` 可以先跑过几十个测试；真正先拦住它的是 CI 的 `static` job。
5. 浏览器缺失策略不一致：多数测试直接 `FAIL`，`titlebar-probe` 打印 `skip`（CI 因此必须先装 Chrome）。
6. `settings-config-forms` 在没有 schemastery 的机器上会自跳过 Host `Config` 那一半（正是会坏的那条契约），所以另有 `settings-config-fallback` 用替身 builder 断言字段契约。
7. 所有 CLI 浏览器测试用 `'file:///' + 绝对路径`（严格说只在 Windows 正确），因此 CI 专门有一条探针先验证这种 URL 能打开页面。
8. `check.js` 其实是**第二套静态套件**（节假日年表、深潜令牌、菜单面、雷霆会话解析都在里面），远不止名字暗示的反引号检查。
9. `selftest.js` 会在仓库根写 `.selftest-client.js`（`finally` 里删除）；截图工具写 `.kagent/shots`；其余临时文件都在 `os.tmpdir()`。
10. 少数测试断言的是**源码文本模式**（`corner-shape`、标题栏探针、样式表 marker、worker 预算常量），重构时会「故意失败」——这是设计，不是脆弱。

---

## 11. 坑位档案（症状 → 成因 → 现在的规则）

| 症状 | 成因 | 规则 |
| --- | --- | --- |
| 重启后所有开关复位 | `localStorage` 的 origin 含每次随机端口 | 设置必须落在 Host 命名空间 |
| 改了复合字段，刷新又回到默认 | 用「去前缀」推字段名（`thunder-anim` ≠ `thunderAnim`） | 显式 `PREFS_KEY_TO_FIELD` + 迁移 |
| 开关是新状态，主题不跟 | 读路径把「刚编辑的本地值」压回取回的 section | 只叠加**编辑过**的字段 |
| 「改回默认值」没保存 | 本地值等于默认值就清脏 | 只有「写成功」或「宿主本就持有」才清脏 |
| 主题滚动条没生效 | `--edge-line` 在 `:root`，引用的令牌在 `body` | 令牌引用必须在 `body` 解析 |
| 全站变 Arial、第三方组件丢字面 | 重声明了 app 的根字体令牌 | 字体令牌归 app；主题字面只给自有节点 |
| 品牌块塌到左上角 | 注释提前闭合，散文变成活 CSS，`--edge-word` 未定义 | 顶层散文检查 + 变量必须被定义 |
| 水印盖住下拉菜单 | z-index 与 hero 打平，后者按 DOM 顺序赢 | hero 水印固定 `z-index:0` |
| 六个按钮在黄底上白字（1.05:1） | 主题换了背景没换前景 | 每个填充色都要指名前景色 |
| 回合状态标签没有主题色 | 0.2 把渐变文字改成遮罩扫光，`color:` 不再是杠杆 | 通过 `--dsw-alias-label-deep-diving(-shimmer)` 两个令牌换色 |
| 每个菜单都「没有背景」 | 0.2 半透明材质 + 40px 模糊，叠在等高线上与页面差几个 RGB 步 | 把 `--dsw-menu-surface-fill` pin 成不透明 |
| 预设 chip 变灰、往右拉满 | `>` 链漏掉无 class 的 slot wrapper（同一 bug 犯了两次） | 用后代选择器 + `:has(> svg)`；fixture 用真实 DOM |
| 审批白条塌成一条线 | 祖先 `will-change:transform` 建立了包含块 | 面板在场时释放所有包含块属性 |
| 侧栏高亮两侧留缝 | 三层内缩的算术；改裁剪/圆角都失败 | 照原生结构只换描边颜色 |
| 滚动动画让跟随失效 | `scroll-behavior:smooth` 让写后回读返回旧值 | 永不写 `scrollTop`，只补偿 transform |
| 流式输出时展开思考块抽搐 | 布局重排被当成内容增长 | `visual = delta − layoutDelta` |
| 雷霆大字新版本静默失效 | 上游删了 `sessions.list...current` | 按 `retainedBy.mainView` 扫 `byId`（`check.js` 守） |
| 打开任意卡片就响注意力音 | 类名锚点命中 15+8 个组件 | 只用 `data-*` 语义锚点 |
| 每次工具调用都报 `isError` | 监听了 `tools/execute` waterfall 却没 `next()` | 永不监听 |
| 上传成功但还是旧声 | 解析顺序/时长缓存 | 上传目录优先 + 清缓存 + 原子写 |
| 隐藏的 700 ms 空转 | 重启动画首帧 `dt=0` | 首帧推进一个标称步长 |
| 胶囊两端是椭圆 | 宿主根上 `corner-shape: superellipse(1.5)` | 需要圆就显式 `corner-shape: round` |
| 圆角模式下「搜索模型」输入框出现方框描边 | 聚焦环画在 `input` 上，可见的圆角框是它外层的容器 | 环画在容器上（`:focus-within`），内层 `input` 的环被后代选择器压掉 |
| DSH 启动即崩：`failed to parse overlay … bad indentation` | 把 scoped 包名裸写进 profile 的 `cordis.patch.yml`（`@` 是 YAML 保留起始字符） | 含 `@` / `#` 的标量一律加引号；改 profile 前先用解析器验一遍 |
| 主题整个消失，控制台只有一行 `loaded without registering "<包名>"` | 包名改成 scoped 后，`client.js` 的 `__ModuleLoader__.load` id 还停在旧名 | id 必须等于包名；`check.js` 现在守着，改名前 CI 就会红 |
| 改 profile 文件的那一刻，正在跑的会话被杀掉 | profile 的 patch 是运行时文件：改写触发热重载，Host 重启会终止当前会话 | 改 profile 前先确认不在关键会话里；或改完立刻重启一次，不要边跑边改 |
| 视频背景只有一条黑边 / 视频被应用底色盖住 | 图层挂在 `<body>` 或用了 `object-fit: contain` | 与外框内挂载的等高线同一挂载点，`inset:0` + `cover`，并把外框/列/侧栏/输入区遮罩清成透明（`:has(> [data-endfield-video])`） |
| 转场期间切页面后相位机卡住 | 把 B/B_rev 期间的导航直接丢掉 | 记进 `videoPending`，落地时再补播（15 的 16 条 deferred-navigation 断言就是守这个） |
| 蒙版「没启动」且滑条无效 | 两层原因：① 蒙版是普通 div，被播放中的 `<video>` 合成层/硬件叠加层盖住（软件渲染测试全绿）；② 新增 `mask` 角色时漏了 `TUNE_WRITE` 表项，`tuneWrite()` 静默 return，滑条是空操作 | 外壳 `isolation:isolate` + 片段 `z-index:0` + 蒙版 `z-index:2` + `translateZ(0)`（结构断言）；`TUNE_WRITE.mask` 必须有表项（tune-colors 断言写入 80/user 与重置 20） |
| 视频只在侧栏可见、会话页没有 | 布局 CSS 给 `_centerCol`/`_bottomRow` 也画了不透明 `bg-base`；视频沉到 `z-index:-1` 后被这些底色盖住（等高线在 z-index:0 时不会暴露） | 视频挂载期间把 `_centerCol` 与 `_bottomRow` 背景一并清透明，与侧栏/右栏/外框同一套让位规则 |
| A→B 音乐卡顿/反复启动 | 音乐传输在每次页面 mutation 里都 `currentTime=0` + play（`syncVideo` 被页面观察器每批 mutation 调用） | 传输幂等：仅在相位变化/声音重开/元素暂停时启动；被拦的自动播放不逐次重试 |
| 模型选择菜单里模型名/标签变黄块 | 0.3.0-rc.4 新增 `_badgedName` / `_badgedNameText` 类，含 `_badge` 子串，撞上主题 `[class*='_badge' i]` 悬停反转规则 | badge 规则排除 `_badgedName` 与 `[data-model-id] *`；模型标签里的 badge 不参与反转，行 hover 只留强调色 wash |
| 模型菜单固定 provider 标题出现灰带 | 0.3.0-rc.4 新令牌 `--dsw-alias-menu-group-header-fill` 未被主题覆盖（app 默认偏蓝灰） | 令牌进入 `overrideTokens` 层并设为 `var(--dsw-alias-bg-overlay)`，与菜单材质同色 |
| 模型选择 chip 等 trigger 悬停/展开变黄 | 会话头部 trigger 规则用了裸 `[class$='_trigger']`，模型/权限/用量/账户等 trigger 全被命中 | 收窄到 `[class$='_header'] [class$='_trigger']` |
| Windows 上视频背景被侧边栏整块遮挡 | SidebarRoot 内层 `.root` 画 `background: var(--dsw-specific-sidebar-fill)`，只有宿主 darwin 规则会清它；Windows 保留不透明底，而视频层 z-index:-1 在所有 in-flow 内容之下 | 视频激活时清 `[class$='_sidebarCol'] [data-slot='sidebar'] > [class*='_root']` 背景（必须用子串，折叠状态类会破坏 `$=` 后缀）；只清直接 root，nested *_root 与视频关状态不变；等高线 z-index:0 无需此步 |
| 展开思考过程时控件那一行变纯黑/纯白 | 宿主 ReasoningRow 的展开头 `[data-disclosure-header]` sticky + `background: bg-base`；视频/等高线/背景底色让对话列透明后，它变成实心黑/白条 | 三种背景层激活时（`html[data-endfield-video-on]` / `html[data-endfield-contour-on]` / `body[data-endfield-backdrop]`）把 `[data-variant='think'][data-expanded] … [data-disclosure-header]` 背景清成 transparent；普通模式与其它 DisclosureRow 不变 |
| 会话表格行鼠标悬浮高亮想单独调 / 不想跟随强调色 | 原来 theme.css 的 `tbody tr:hover` 写死 `color-mix(accent 15%, bg-base)`，直接绑 `--edge-accent` | 新微调角色 `tableHover`（微调行「表格悬浮」）：`--edge-table-hover`；默认 hex '' + alpha 15 = 旧 15% 强调色淡染；只调不透明度改强度（0 关闭），选色后 rgba(hex, alpha) 独立于强调色；`17-tune.js` 写入/预测/档案 + `51-settings-page.js` 行 + theme.css 表格块 |
| 会话底部（输入框/信息栏）背后抢视觉焦点 | 可以在 composer seat 背后加 backdrop blur，但 `backdrop-filter` 有 GPU 成本，不能强制开 | 01 主题「底部渐变模糊」开关（默认关，`bottomBlur`）：`html[data-endfield-bottom-blur]` 时 `[data-composer-seat]::before` 上 `backdrop-filter: blur(16px)` + 透明→黑 mask 自上而下渐强（+64px lead-in），清宿主 composerSeat 纸底；仅 active 阶段、hero/一级页不生效 |
| 一级子页面视频 / 进入面板后返回会重播 | v1.2.36 在一级页拆视频层（`videoOnFirstLevelPanel` → `videoDestroy`），回来 `videoMount()` 重建 clip 并 `videoStart(C/A)` 把 currentTime 归零 → 重播；侧栏也没视频 | 视频层不拆、相位/位置/音乐跨面板连续；`html[data-endfield-video-panel]` 标记（`videoSyncPanelMarker`）下恢复 `_centerCol`/`_rightbarCol`/`_bottomRow` 纸底与 Windows caption 条 sidebar-fill；左栏继续透明显示视频；回会话 marker 移除；无 `:has()` |
| 插件页「添加插件」等 primary 按钮 hover 突然变亮/不透明 | 微调 accent 带 alpha 时 `--edge-accent` 半透明，但 hover 用的 `--edge-accent-deep` 用 `tuneShade()` hex 丢 alpha → hover 不透明更亮 | `--edge-accent-deep` 改为 `tuneWithAlpha(tuneShade(accent,92), accent.alpha)`；onpaper（文字墨色）保持不透明 |
| 选中模型（如 DeepSeek-V4.1-Flash 1214）整行变黄、1214 badge 变黑底黄字 | 暗色通用 `[class*='selected' i]` 规则命中模型的 `_selected`（app 语义只是「当前使用」，背景应为透明）；其 badge 规则还命中 `_badgedName` | selected 四条规则排除 `_modelOption`；badge 规则同时排除 `_badgedName` / `[data-model-id] *`；模型行保留 `_optionActive` wash，普通 selected 行不受影响 |
| 鼠标选中文本背景想跟随「表格悬浮」颜色 / 同参数观感比表格淡 | 旧 `::selection` 写死 `color:#000; background: var(--edge-signal, var(--edge-accent))`（实心强调色）；v1.2.42 改为 `--edge-table-hover` 同 alpha，但表格 hover 把 wash 叠在 tr + 所有后代上（alpha 叠加），选区只画一层 → 看起来更淡 | v1.2.42/43：`::selection` 背景 `var(--edge-selection-bg, color-mix(in srgb, var(--edge-accent) 30%, var(--dsw-alias-bg-base)))`，文字 `label-primary`；syncTune 写 `--edge-selection-bg` = tableHover 同色 × `min(100, tableHover.alpha × 2)`（固定 `TUNE_SELECTION_WEIGHT=2`，无设置项，封顶 100%）；默认 15→30、自定义 alpha 同乘；`TUNE_VARS` 清理 |
| 模型选择按键在菜单弹出/退出时被描边 | 主题全局 `:focus-visible` outline（无视 `data-selection-focus`）+ DSH `.trigger:focus-visible` 的 box-shadow（回退 token 被主题映射成 accent/ink） | 插件 CSS 在 `[data-composer-card] …[class$='_trigger'][aria-haspopup='menu'][aria-expanded]` 上关 outline/box-shadow 并把 `--dsw-focus-ring-color` 设 transparent（特异度 (0,5,3)）；其它按钮键盘环保留 |
| 模型选择页/菜单按钮偶现蓝色描边（DSH 0.4.0-rc.2） | 主题全局 `:focus-visible` 的 `!important` 绕过主机 `[data-dsh-pointer-focus]` 指针焦点透明抑制；新增 `[data-model-menu]` 菜单面（cell/option/retry/detail/Switch）；`clsx(trigger, teamMode)` 让 `[class$='_trigger']` 在 Team mode 下失配 | 全局环加 `:not([data-dsh-pointer-focus])`；`[data-model-menu]`（容器+后代）focus-visible `outline:none!important` + `--dsw-focus-ring-color: transparent!important`（保留 host 背景 wash）；trigger 用 `:is([style*='--dsh-model-anchor'], [class$='_trigger'], [class*='_trigger '])`；测试 fixture 升到 DSH 0.4 形状 |
| 刷新预设偶尔无效 / 微调按钮圆角不随方案 | 旧刷新靠 presetPicked 或活动预设猜目标（重载/手调后为空即失效）；微调区 ghostBtnStyle 无 borderRadius（圆角模式仍是方角） | 刷新改为弹窗列出预设、显式选择后覆盖（`openRefreshDialog` / `confirmRefreshPreset`）；`ghostBtnStyle` 与预设列表/确认按钮按 `mode` 给 999px / 0 |
| 微调滑块拖动延迟高（仅记录，未修） | 受控 range 每个 input tick 触发整页 setState 重渲染 + JSON 序列化 + Host 设置写 + syncTune(getComputedStyle + 120ms token 重建) + 回显 reconcile | 后续可做：拖动期间本地 draft + 直接写 CSS 变量、松手 debounce 落盘、拆 memo 子组件、合并 prefs 写入、避免回显全量 reconcile（见 engineering-notes） |
| 流式输出、长会话里输入/滚动发涩 | 样式表里的 `:has()`（视频/等高线/水印状态、审批、确认框、预设 chip）让 Chromium 在每次 DOM 追加时重算祖先链样式；只要残留任意 :has() 就仍昂贵 | 全部换成 JS 属性标记：video/contour/watermark 挂载时写 `data-endfield-*-host` 与 `html[data-endfield-*-on]`，审批/确认框/预设 chip 由页面观察者 `syncPageMarkers` 写 `data-endfield-approval-open` / `data-endfield-confirmation-layer` / `data-endfield-preset-chip`；`selector-guard` 禁止 bundle 出现 `:has(` |
| DSH 升级后发送键/按钮变回 DeepSeek 蓝 | 0.3.0 的插件样式走 Solid StyleSet **前插** `<head>`：更早加载的设计平台样式表赢了主题的普通 body 令牌声明；只写在样式表里的 alias 映射会失效 | 把 alias/static 令牌映射放进 `theme.overrideTokens()` 层（app 内联写 `<body>`，inline 免疫注入顺序）；图标/悬停作用域锚定 `[data-composer-card]` 等语义属性。测试 `send-button-colors` 用「挂载后追加 app 样式表」复现级联 |
| 插件启动的延迟/渐强不生效 | 真实加载时 apply() 期间设置还是 loading（video 读成默认关），第一次 syncVideo 会走 videoDestroy；若 destroy 清掉启动状态，等 settle 后真正挂载时延迟/渐强就丢了 | 启动状态以「插件首次 enabled 的 syncVideo」为起点，arm 放在 video 开关 gate 之前；videoDestroy 不清 `videoMusicStartupPending`/`videoMusicStartupFadePending`，只取消 rAF、复位 gain；测试用 `createScopeAtApply` + `readyDelayMs` 复现 loading 窗口 |
| 输入框聚焦后仍有蓝色描边 | 蓝色有三处来源：主题全局键盘环、app 的 `--dsw-focus-ring-color`、字段容器 `:focus-within` 的 business-primary 边框；只去掉一处仍会看到蓝 | 全局环排除文本输入元素；输入元素上去掉 outline/box-shadow 并把 focus-ring 变量置 transparent、边框退回 line 色；字段容器（`_search`/`_searchField`/`_customBlock`/…）同样清掉 outline/box-shadow 并退回 line 色；非输入控件的键盘环保留 |
| 视频停住后音乐还在响 | `rest.m4a` 184s，B+C 只有 38s | C 最后 2.5s 线性淡出，`ended` 暂停音轨 |
| 视频蒙版重置后不透明度变成 100% | 只给了通用默认（100），没有角色级默认 | `TUNE_ROLE_DEFAULTS.mask.alpha = 20`，tuneSlot/重置/预测三条路径都读它 |
| 开屏动画「一卡一卡」| 兜底 interval 直接调用了会重新排 rAF 的 `step()`，每个 tick 多开一条链：实测 626 次/秒、3,589 次强制布局/1.9s、单帧 216ms；且每帧在写样式后读 rect（写→读→写→读） | 兜底改成「看时间差补一帧」的看门狗，一帧只有一条链；动画只动 transform（scaleY / translateY / scaleX），高度与仪表位置用挂载时缓存值 + ResizeObserver，帧内零 rect |
| 写「没有容器时」的回退规则却完全不生效 | `:has()` 嵌套在另一个 `:has()` 里是**非法选择器**，整条规则被丢弃且无报错 | 用后代选择器表达「在容器里」，用单层 `:has()` 表达「存在容器」 |

> 方法论层面的坑同样记录在案：命中测试判断不了 `pointer-events:none` 的层叠与 `border-radius`；视觉模型的文字描述不能作为颜色结论；虚拟时间会快进过要拍的那一帧；注入式自检必须断言注入生效。详见 `docs/engineering-notes.md` 的「验证方法论」。

---

## 12. 常见改动配方

**加一个设置项**（最容易出错的一条，按序做）
1. `src/host/10-identity.js`：`FIELD_DEFAULTS` 加字段 + 默认值 + 极性注释；
2. `src/client/10-prefs-store.js`：`PREFS_FIELD_DEFAULTS` 加同名字段；`PREFS_KEY_TO_FIELD` 加 `<namespace>-<kebab>` → `<camelCase>`；
3. `src/client/11-prefs-fields.js` 或对应功能片段：加读取器（`!== '0'` / `=== '1'`）与同步函数；
4. `src/client/43-unmount.js`：首挂块与 `reconcileFromPrefs` 都要接上；
5. 若需要生命周期，补进 `unmount()`；
6. `test/fixtures/settings-scope.js` 同步默认值（`test/settings-namespace.test.js` 会对表）；
7. `src/client/50-settings-copy.js` 加 zh + en 两个键（键集必须一致），`51-settings-page.js` 加一行；
8. `docs/features.md` 补一节；
9. `npm run build:client && npm run build:host && npm test`。

**加一个可调颜色角色**
1. `src/client/17-tune.js`：加三（或两）个 `TUNE_*` 常量、写进 `readTune()`、`TUNE_WRITE` 与 `TUNE_VARS`（如果它写内联变量）；
2. `src/client/10-prefs-store.js` + `src/host/10-identity.js`：加同名字段与默认值（`''` / `'100'`），映射表加 kebab 键；
3. `syncTune()` 里写入/移除对应的内联变量；若属令牌角色，改 `41-mount-tokens.js` 的 `applyTokenTints()`；
4. `src/client/51-settings-page.js`：`tuneRow(...)` 加一行（ROW_KEYS 是测试里的清单，记得同步）；
5. `50-settings-copy.js` 加 zh + en 两个键；`test/fixtures/settings-scope*.js` 同步默认值；
6. `test/tune-colors.test.js` 补一条断言；`docs/features.md` 的 06 表格补一行。

**加一套配色**
`15-palette.js`（`PALETTES` + `PALETTE_CLASSES`，顺序即下拉顺序）→ `theme.css` 加 `body.theme-endfield-<name> { …10 个变量… }` → `test/palette-contrast.test.js` 的对比度门限 → `docs/design-language.md`。`check.js` 会检查块是否存在。

**调等高线**
参数都在 `20-contour.js` 顶部常量与 `contourLevelsFor/BumpsFor`；改完必须 `npm run build:worker`（kernel 是抽出来注入的），然后 `npm run test:contour` / `test:smoothness` / `test:cusps` / `test:perf`。

**改 Host 路由或事件**：`src/host/20-audio.js` / `30-balance-bridge.js` → `npm run build:host` → **整进程重启 DSH**（Host 半只在 profile 启动时 import 一次，刷新页面不算）。

**换音效**：改 `lib/slots.js` → `npm run sound:build` → `npm run test:audio`。用户侧则走设置页「上传 wav」（写进 `~/.dsh/theme-endfield/sounds/`）。

---

## 13. 已知债务与刻意不做

1. `audioTurnFail` 有音效、有开关、**没有触发器**（设计如此）。
2. 节假日日历只覆盖已转写的年份；缺当年条目时 `check.js` 会失败（每年 11 月的例行提醒），未收录的年份会把假日按高峰计价。
3. Worker/WebGL 与 Canvas2D **不承诺像素一致**（曲线误差 0.04 像素内）；CPU 完成率 ≠ 显示 FPS。
4. 内嵌字体在 CSP 没有 `data:` 的源时会静默回落系统字体。
5. 玻璃不是性能特性；作曲卡刻意不做真模糊；全屏面板/对话框/代码块/菜单一律排除。
6. `contour-perf` 的 8.3 ms 预算在虚拟化 runner 上会假失败，故非阻塞。
7. `SECURITY.md` 的扫描记录早于音频特性，行号会漂移。
8. **视频背景**：`test/video-background.test.js` 覆盖 Host 素材路由（200/206/416/404/穿越）、图层与外框同级且 `cover` 铺满、hero→B→C→B_rev→A 相位、转场期间导航的 deferred 语义、与等高线/水印的互斥、蒙版 20% 不透明度与亮度对齐；`tune-colors` 另断言蒙版关系型默认与跨模式预测。
9. **文档漂移（重要）**：README 仍说 `test:ci` 是「减去三项」，实际只减两项；`engineering-notes.md` 里若干历史小节的字段数与分组数是当时的快照（现为 **44 字段 / 7 组 10 子节**，以 `FIELD_DEFAULTS` 与设置页实现为准）。§10.5 另有完整清单。
9. 在本仓库直接 `require('./index.js')` 时 `Config === undefined`（仓库里没有 node_modules，schemastery 不可达）——这是**预期**的降级路径，不是 bug；真实安装环境里它由宿主的 schemastery 构建。
10. 少量注释带旧函数名：`src/client/15-palette.js` 末尾仍写着 `syncPalette()`，实际机制已改为 `20-contour.js` 在 `body` 上的属性 MutationObserver + `contourRefresh(false)`——读注释时不要去找不存在的函数。
11. **profile 的 `cordis.patch.yml` 不是仓库文件**：它在运行时被 DSH 读取并热重载，改它等于重启 Host、会杀掉正在跑的会话；而格式错误会让 Host 启动即 fatal（DSH 会把坏文件隔离成 `cordis.patch.yml.bak-*` 再写一份最小的）。改这种文件前先本地解析校验。
12. 分发身份有两套名字，别混：npm 包名是 `@zenux/dsh-theme-endfield`，而 profile entry id 是 `theme-endfield`、旧设置命名空间是 `dsh-theme-endfield`（后者只用于 legacy 回落与 UI 键前缀）。改包名时必须同步 `cordis.patch.yml` 的 `name`——CI 的 `check-patch-yml.js` 现在从 `package.json` 读期望值，不同步会直接红。

---

## 14. 阅读路线

**30 分钟建立认知**：本文件 §0–§7 → `README.md` 首两节 → `docs/features.md` 的开关总览。

**要改设置/持久化**：§6 → `src/client/10/12/13/14` → `docs/engineering-notes.md`「为什么设置必须落在 Host …」。

**要改样式**：§7 → `src/styles/theme.css` 的区块注释（每个区块前面都有实测数据）→ `docs/design-language.md`。

**要改等高线**：§8.2 → `20-contour.js` 顶部注释与内核 → `docs/contour-worker.md` / `contour-scan-bounds.md` / `contour-trail.md`。

**要动测试/CI**：§10 → `docs/testing.md`（按专题列了每个测试守什么）。

**接手 bug**：§11 → 先查 `docs/engineering-notes.md` 的「已修问题归档（十三类）」，它把 bug 按**失效机制**分类，比按功能分类更好查。

---

## 15. 术语表

| 术语 | 含义 |
| --- | --- |
| **片段 / fragment** | `src/` 下参与拼接的小文件；本身不是完整 JS，共享同一个 `apply()` 函数体 |
| **产物 / artifact** | `client.js`、`index.js`、worker embed、`sarkaz-font.css`、`sounds/*.wav`，全部生成 |
| **entry id / 命名空间** | profile patch 里的 `id: theme-endfield`；同时是 `configForms` 的 key |
| **volatile** | schemastery 字段标记；只有 volatile 字段会被投影成可编辑表单、才接受写入 |
| **configForms** | DSH 0.1.7+ 的共享表单服务：`getSnapshot/subscribe/set/unset/mutate` |
| **settingsScope** | ≤0.1.5 的设置接缝：`bind({namespace})` 返回快照/订阅/写入 |
| **durable gate** | 「这次写能不能真正落盘」的判定；不满足就标脏等重放 |
| **section** | 一次从 transport 取回的字段集合；`ready` 才算权威 |
| **settle watch** | 绑定后等待 section 变 ready 的有界观察（20×500 ms） |
| **SHEET_MARKER** | 样式表所属 build 的标识；与幂等标志配对，用来识别 HMR 陈旧替换 |
| **sheet / 等高线图** | 等高线背景层（`[data-endfield-contour]`），挂在 app frame 内部 |
| **seat / composer seat** | 输入区容器（`[data-composer-seat]`），审批面板会替换它——所以它是否建立包含块直接决定白条形状 |
| **band / 白条** | 审批面板的全通栏纸带形态 |
| **jet-hub** | `dsh-codearts-auth` 的管理 RPC 通道，用于渠道额度 |
| **slot** | 音效槽位：`boot` / `turn-start` / `turn-done` / `attention` / `turn-fail` |
| **颜色微调 / tune** | 叠在配色之上的逐角色覆盖（颜色 / 亮度 / 不透明度），不是配色本身；重置 = 交还配色 |
| **装饰强度 / decor** | 唯一作用于水印与等高线描边的透明度旋钮 |
| **双档案 / tintProfiles** | 颜色微调的一个 JSON 字段：light/dark 各一套角色值，`src` 标记 user（手调）或 auto（预测缓存） |
| **预测 / predict** | 从当前模式的档案推另一模式的同一角色；只写 auto 槽，翻转模式时读缓存 |
| **预设 / preset** | `tintPresets` 里的一条命名快照：两套档案 + 装饰强度；套用即写回档案 |
| **活动预设** | 当前档案与某预设逐值相等时推导出的名字；手调后立即变「自定义」 |
| **开机音频 / login** | 03 开机的独立开关（独立分组，平行于背景）：页面加载后播放一次 `sounds/login.wav`（已 +15 dB）；自带开关、独立音量 `bootVolume` 与试听；不随通知总开关、与任何背景方案无关，页面加载最多一次 |
| **背景底色 / backdrop** | `body[data-endfield-backdrop]`：页面最底层的纯色；与等高线层、纸底令牌各自独立，挡住它的不透明填充会被清掉 |
| **原生形态 / native approval** | `body[data-endfield-approval='native']`：审批弹窗回到 DSH 自己的形状，颜色仍归主题 |
| **落款** | 雷霆大字下方那行萨卡兹字形 |


    /* ---------- Settings page: 主题 (own settings.section) ---------- */
    /* Palette copy keys — one map per question the row asks: what is active, and
       what it looks like. Side by side like this, a fifth palette is a data edit
       rather than three more ternaries to get wrong. Both maps are keyed by
       palette id, and PALETTES owns which ids exist and in what order the <select>
       offers them — so the option list, the allow-list in the change handler and
       the runtime class table can never drift apart. */
    const PALETTE_NAME = { valley: 'paletteValley', wuling: 'paletteWuling', ember: 'paletteEmber', abyss: 'paletteAbyss', foundation: 'paletteFoundation' }
    const PALETTE_HINT = { valley: 'paletteHintValley', wuling: 'paletteHintWuling', ember: 'paletteHintEmber', abyss: 'paletteHintAbyss', foundation: 'paletteHintFoundation' }
    const slots = ctx.get('slots')
    const disposeRows = []
    let disposeSettings = () => { disposeRows.forEach((d) => d()) }
    if (slots !== undefined) {
      slots.inject('settings.section', () => {
        const d = slots.register(
        /* `label` is a THUNK, not a string: the slot contract re-evaluates it per
           read, so the nav row follows a language switch with no re-registration.

           `locale` is declared ONLY when a locale service actually exists. It is not
           what drives the re-render — ui-renderer's useLocaleRevision subscribes
           EVERY outlet to the locale revision, so this panel re-renders on a language
           switch either way, and the body reads `t` from the apply closure rather than
           from the injected seat. What declaring it buys is the framework's own
           re-derivation of that seat; what it COSTS when the service is missing is a
           hard failure — ui-renderer throws SlotAssemblyError ("entry declares locale
           namespace ... but no locale face is installed") for an entry declaring a
           namespace with no installed face. Declaring it unconditionally would turn a
           composition without the locale plugin from "settings page in Chinese" into
           "settings page crashes", so the key is spread in only when present. */
        Object.assign(
          { name: 'settings.section', id: 'theme-endfield', order: 35, label: () => t('nav') },
          localeReady ? { locale: ENDFIELD_NS } : {}
        ),
        () => {
          const R = (typeof React !== 'undefined') ? React : ((typeof require === 'function') ? require('react') : null)
          if (!R) return null
          const [enabled, setEnabled] = R.useState(isEnabled())
          const [wmOn, setWmOn] = R.useState(isWatermarkOn())
          const [wmPersist, setWmPersist] = R.useState(isWatermarkPersistOn())
          /* 视频背景（第二种背景，与等高线/水印互斥）+ 视频音频。 */
          const [videoOn, setVideoOn] = R.useState(isVideoBgOn())
          const [videoSound, setVideoSound] = R.useState(isVideoSoundOn())
          const [loaderOn, setLoaderOn] = R.useState(isLoaderOn())
          /* 开机音频 — an independent page-load sound under 03 动画. */
          const [bootAudio, setBootAudio] = R.useState(isBootAudioOn())
          const [bootAudioNote, setBootAudioNote] = R.useState('')
          /* 开机音量（独立于通知音量与视频音量）。 */
          const [bootVolume, setBootVolume] = R.useState(readBootVolume())
          const [contourOn, setContourOn] = R.useState(isContourOn())
          const [contourAnim, setContourAnim] = R.useState(isContourAnimOn())
          const [contourTrailOn, setContourTrailOn] = R.useState(isContourTrailOn())
          const [contourRenderer, setContourRenderer] = R.useState(readContourRenderer())
          const [contourFps, setContourFps] = R.useState(readContourFps())
          const [contourSpeed, setContourSpeed] = R.useState(readContourSpeed())
          const [contourScrollPause, setContourScrollPause] = R.useState(isContourScrollPauseOn())
          const [scrollAnim, setScrollAnim] = R.useState(isScrollAnimOn())
          const [scrollAnimLevel, setScrollAnimLevel] = R.useState(readScrollAnimLevel())
          const [thunderOn, setThunderOn] = R.useState(isThunderOn())
          const [thunderAnim, setThunderAnim] = R.useState(isThunderAnimOn())
          const [balanceOn, setBalanceOn] = R.useState(isBalanceCapsuleOn())
          const [balancePosition, setBalancePosition] = R.useState(readBalanceCapsulePosition())
          const [balanceSidebarHide, setBalanceSidebarHide] = R.useState(isBalanceSidebarHideOn())
          const [balanceHoverHide, setBalanceHoverHide] = R.useState(isBalanceHoverHideOn())
          const [creditDisplay, setCreditDisplay] = R.useState(readCreditDisplay())
          const [palette, setPalette] = R.useState(readPalette())
          const [glass, setGlass] = R.useState(readGlass())
          const [mode, setMode] = R.useState(prefsGet(RADIUS_KEY) || 'square')
          /* 颜色微调 is ONE state object: six roles × (colour, brightness, alpha)
             plus the decor strength. One hook instead of eighteen keeps the
             panel's hook order stable when a role is added, and readTune() is
             already the canonical shape (the runtime reads it the same way). */
          const [tune, setTune] = R.useState(readTune())
          const [approvalNative, setApprovalNative] = R.useState(isApprovalNativeOn())
          const [bottomBlur, setBottomBlur] = R.useState(isBottomBlurOn())
          /* ---------- 微调预设（保存 / 切换） ----------
             A saved preset is a snapshot of BOTH schemes plus the decor strength.
             The dialog is rendered by this panel (no app modal dependency): it is
             a fixed overlay inside the section, so it stays themed, stays inside
             the plugin's own contract, and works with the theme switched off
             because every colour it uses is an app alias token.
             Saving validates the name HERE (empty / too long / duplicate) with the
             same rules the tuner enforces, so the dialog can explain a refusal
             instead of closing on a silent no-op. */
          const [presets, setPresets] = R.useState(tuneReadPresets())
          const [presetDialogOpen, setPresetDialogOpen] = R.useState(false)
          const [presetName, setPresetName] = R.useState('')
          const [presetError, setPresetError] = R.useState('')
          const [presetNote, setPresetNote] = R.useState('')
          const [presetDeleteArmed, setPresetDeleteArmed] = R.useState('')
          /* The preset the user last applied/saved. Kept after manual edits so
             刷新预设 can preselect it; (the refresh dialog asks for an explicit
             target instead of relying on this state, which used to go empty after
             reloads or manual edits and made refresh look like it did nothing). */
          const [presetPicked, setPresetPicked] = R.useState('')
          const [refreshDialogOpen, setRefreshDialogOpen] = R.useState(false)
          const [refreshPicked, setRefreshPicked] = R.useState('')
          const [refreshError, setRefreshError] = R.useState('')

          /* 音频通知 is a HOST feature: the browser only owns its switches and
             the preview buttons. `hostState` mirrors what the host half reports
             over /theme-endfield/audio/state (which file each slot actually
             resolved to), so the panel can show the truth instead of assuming
             the bundled tone is in use. */
          const [audioOn, setAudioOn] = R.useState(isAudioOn())
          const [audioBoot, setAudioBoot] = R.useState(isAudioBootOn())
          const [audioStart, setAudioStart] = R.useState(isAudioStartOn())
          const [audioDone, setAudioDone] = R.useState(isAudioDoneOn())
          const [audioVolume, setAudioVolume] = R.useState(readAudioVolume())
          const [audioHumanOnly, setAudioHumanOnly] = R.useState(isAudioHumanOnly())
          const [audioDiag, setAudioDiag] = R.useState(isAudioDiagOn())
          const [hostState, setHostState] = R.useState(null)
          const [previewNote, setPreviewNote] = R.useState('')
          /* Upload feedback lives in its OWN note, shown on the 「当前音源」 row
             instead of the diagnostics row: what an upload changes is exactly
             what that row lists, and the diagnostics row is where preview
             results already land (they are about playback, not about files). */
          const [soundNote, setSoundNote] = R.useState('')
          /* 二级折叠子节的展开表。一个对象存全部子节（id -> bool），而不是每个
             子节一个 useState：这些子节由同一个 render 函数内联构造，没有独立
             的组件类型，逐节建 hook 既无法命名也无法稳定计数。缺省（未登记）
             即收起，所以每次打开设置页都从最紧凑的目录开始；这是纯 UI 状态，
             不进持久化偏好（durable section 只收功能开关）。测试桩的 setter
             是 no-op，同样依赖「body 始终渲染、仅以 hidden 收起」来在收起态
             下保持整棵行树可遍历。 */
          const [openSubs, setOpenSubs] = R.useState({})
          const toggleSub = (id) => setOpenSubs((prev) => ({ ...prev, [id]: !prev[id] }))
          const refreshHostState = () => {
            if (typeof fetch !== 'function') return
            fetch(AUDIO_STATE_URL, { headers: { accept: 'application/json' } })
              .then((res) => (res.ok ? res.json() : null))
              .then((json) => { if (json) setHostState(json) })
              .catch(() => { /* host bridge absent: the rows simply show no source */ })
          }
          /* Re-sync the panel onto the settings section when it finally arrives.
             Every useState above seeded itself from prefsGet() during the FIRST
             render — which, on a real page load, happens while the Host is still
             sending the section, so each read fell back to the schema default.
             Without this effect the switches stayed frozen at those defaults for
             the whole session (the theme's own surfaces recovered, because
             reconcileFromPrefs re-derives them, but the panel's React state had
             no such path): the user sees their settings "reset after refresh"
             even though the values were on disk and the theme was applying them.

             Subscribing to the store rather than using the one-shot
             onPrefsSettled hook is deliberate — that slot is already claimed by
             the boot loader, and a subscription additionally keeps the panel
             honest when the Host or another surface changes a value mid-session.
             prefsEmit runs on every transport snapshot and on every local edit, so
             this simply re-derives the same reads the initializers used; React
             bails out of the re-render when a value is unchanged.

             `useEffect` is feature-detected the way the rest of this panel
             feature-detects React: it must render on a host (or test double)
             whose React face does not expose the hook rather than throwing
             during render. Losing the effect only costs the live re-sync, which
             is no worse than the behaviour before this fix. */
          if (typeof R.useEffect === 'function') {
            panelMounted = true
            /* Re-derive every switch from the store. Kept as one named function so
               the mount pass and every later subscription event run identical
               reads — a switch can never be re-synced from a different source
               than the one the initializers used. */
            const resyncPanelFromPrefs = () => {
              setEnabled(isEnabled())
              setWmOn(isWatermarkOn())
              setWmPersist(isWatermarkPersistOn())
              setVideoOn(isVideoBgOn())
              setVideoSound(isVideoSoundOn())
              setLoaderOn(isLoaderOn())
              setBootAudio(isBootAudioOn())
              setBootVolume(readBootVolume())
              setContourOn(isContourOn())
              setContourAnim(isContourAnimOn())
              setContourTrailOn(isContourTrailOn())
              setContourRenderer(readContourRenderer())
              setContourFps(readContourFps())
              setContourSpeed(readContourSpeed())
              setContourScrollPause(isContourScrollPauseOn())
              setScrollAnim(isScrollAnimOn())
              setScrollAnimLevel(readScrollAnimLevel())
              setThunderOn(isThunderOn())
              setThunderAnim(isThunderAnimOn())
              setBalanceOn(isBalanceCapsuleOn())
              setBalancePosition(readBalanceCapsulePosition())
              setBalanceSidebarHide(isBalanceSidebarHideOn())
              setBalanceHoverHide(isBalanceHoverHideOn())
              setCreditDisplay(readCreditDisplay())
              setPalette(readPalette())
              setGlass(readGlass())
              setMode(prefsGet(RADIUS_KEY) || 'square')
              setTune(readTune())
              setApprovalNative(isApprovalNativeOn())
              setBottomBlur(isBottomBlurOn())
              setPresets(tuneReadPresets())
              /* The 音频 rows seed themselves from the same store, so they are
                 re-derived here as well — the section can arrive after the
                 panel's first render, which would otherwise leave every audio
                 switch frozen at its schema default for the whole session. */
              setAudioOn(isAudioOn())
              setAudioBoot(isAudioBootOn())
              setAudioStart(isAudioStartOn())
              setAudioDone(isAudioDoneOn())
              setAudioVolume(readAudioVolume())
              setAudioHumanOnly(isAudioHumanOnly())
              setAudioDiag(isAudioDiagOn())
            }
            R.useEffect(() => {
              /* Subscribe FIRST, then re-derive once. A subscription alone is not
                 enough: the panel can finish mounting AFTER the section already
                 settled, in which case the ready transition that would have
                 notified it has already been emitted and no later event is
                 guaranteed (the mirror only re-reads on a Host document change or
                 a reconnect). Running the pass here makes the panel's state
                 converge whenever it mounts, with no dependence on
                 having been present for the transition. */
              const unsubscribe = prefsSubscribe(resyncPanelFromPrefs)
              resyncPanelFromPrefs()
              return unsubscribe
            }, [])
            // One read per panel mount: the host is the only authority on which
            // file each slot resolved to, and re-reading on every render would
            // hammer the route while the user drags the volume slider. Guarded
            // with the effect above, because the in-process settings tests drive
            // this panel with a minimal recording React that has no effect hook
            // at all — an unguarded call would turn "cannot refresh the source
            // read-out" into "the whole panel throws".
            R.useEffect(() => { refreshHostState() }, [])
            /* The 06 rows describe the scheme the page is in. A dark/light flip
               while the panel is open must re-derive them, or an edit would land
               on the scheme the labels no longer describe. */
            if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
              R.useEffect(() => {
                const observer = new MutationObserver(() => setTune(readTune()))
                observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class'] })
                return () => observer.disconnect()
              }, [])
            }
          }
          const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '12px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' }
          /* Which copy key names each 动画强度 level. The level ids are the stored
             literals (SCROLL_ANIM_LEVELS, shared with the runtime), so a level can
             never be stored under a name the row cannot render. */
          const SCROLL_ANIM_LEVEL_COPY = { soft: 'scrollAnimLevelSoft', standard: 'scrollAnimLevelStandard', snappy: 'scrollAnimLevelSnappy' }
          const labelStyle = { color: 'var(--dsw-alias-label-primary)', fontSize: '13px', fontWeight: 500, lineHeight: '1.5' }
          // Sub-label explaining what a switch does, so the row is self-describing.
          const hintStyle = { display: 'block', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px', fontWeight: 400, lineHeight: '1.5', marginTop: '2px' }
          const btnStyleFor = (on, disabled) => {
            /* The switches are themed BY the theme they configure, so while the
               theme is ON the "on" fill reads from the palette variable rather
               than a literal — an inline #fff500 here would keep every enabled
               button yellow while the rest of the UI turned cyan.

               But --edge-accent / --edge-btn-muted live in the theme's own
               stylesheet, which unmount() removes when the theme is switched
               OFF. The hardcoded ink (#000) would then sit on a transparent
               button — invisible in dark mode, where the app panel is dark.
               So when the theme is OFF these buttons fall back to app-native
               tokens (filled chip for "on", outline for "off"), which are the
               same surfaces the rest of the settings page uses. */
            const themed = enabled
            return {
              color: !themed ? 'var(--dsw-alias-label-primary)' : (on ? '#000' : 'var(--dsw-alias-label-primary)'),
              background: !themed
                ? (on ? 'var(--dsw-alias-interactive-bg-hover-solid)' : 'transparent')
                : (on ? 'var(--edge-accent)' : 'var(--edge-btn-muted)'),
              border: '1px solid var(--dsw-alias-border-l2)',
              borderRadius: mode === 'round' ? '999px' : '0',
              padding: '4px 14px',
              fontSize: '12px',
              // A disabled control has to look disabled, not merely ignore clicks.
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.45 : 1,
              whiteSpace: 'nowrap',
            }
          }
          const setGlassValue = (value) => {
            if (!GLASS_OPTIONS.includes(value)) return
            prefsSet(GLASS_KEY, value)
            setGlass(value)
            syncGlass()
          }
          const setContourRendererValue = (value) => {
            if (value !== 'canvas' && value !== 'worker-webgl') return
            prefsSet(CONTOUR_RENDERER_KEY, value)
            setContourRenderer(value)
            syncContour()
          }
          /* ---------- toggles ----------
             EVERY handler below derives its `next` value from the STORE
             (prefsGet / the is* / read* readers), never from the React state
             variable of the same name. Those two can disagree, and when they do
             the toggle writes the WRONG value to the durable section:

               - the initial useState(readPalette()) runs while the Host section
                 is still 'loading', so it seeds the schema DEFAULT;
               - the mount effect re-derives it, but that pass and any later
                 subscription pass only run on a store event, so a panel that
                 mounted mid-transition can still be showing a default;
               - prefsGetValue overlays prefsLocalEdited on top of the fetched
                 section, so the store and the rendered switch are two different
                 reads by construction.

             Reading the store here makes the click a decision about the CURRENT
             durable value rather than about whatever the last render happened to
             capture, so a stale panel can no longer persist a default over a
             real choice. The state setter still runs, so the UI follows. */
          const toggleTheme = () => {
            const next = !isEnabled()
            prefsSet(ENABLED_KEY, next ? '1' : '0')
            setEnabled(next)
            if (next) {
              mount()
              syncWatermarkVisibility()
              syncContour()
              /* The same list the initial mount block and reconcileFromPrefs run:
                 on a scope that is NOT durably served no authoritative echo ever
                 comes back to run reconcileFromPrefs, so every layer gated on its
                 own switch has to be reconciled here or it stays dead until the
                 next page load — the trap the thunder sync used to document. */
              syncScrollAnim()
              syncThunder()
              syncAudioAttentionWatch()
              syncBalanceCapsule()
            } else {
              unmount()
              syncWatermarkVisibility()
            }
          }
          /* 视频背景与等高线/水印互斥：谁被用户刚打开，谁就是当前方案。打开视频
             会把另外两个关掉，打开等高线/水印也会关掉视频——比"打开后被拒绝"
             更符合直觉，也让存储里的组合永远只剩一个为真。 */
          const disableVideoForBackground = () => {
            if (!isVideoBgOn()) return
            prefsSet(VIDEO_KEY, '0')
            setVideoOn(false)
            syncVideo()
          }
          const toggleVideo = () => {
            const next = !isVideoBgOn()
            prefsSet(VIDEO_KEY, next ? '1' : '0')
            setVideoOn(next)
            if (next) {
              prefsSet(CONTOUR_KEY, '0')
              setContourOn(false)
              prefsSet(WATERMARK_KEY, '0')
              setWmOn(false)
            }
            syncContour()
            syncWatermarkVisibility()
            syncVideo()
          }
          const toggleVideoSound = () => {
            const next = !isVideoSoundOn()
            prefsSet(VIDEO_SOUND_KEY, next ? '1' : '0')
            setVideoSound(next)
            syncVideo()
          }
          const toggleContour = () => {
            const next = !isContourOn()
            prefsSet(CONTOUR_KEY, next ? '1' : '0')
            setContourOn(next)
            if (next) disableVideoForBackground()
            syncContour()
          }
          /* Palette switch. Everything visual is carried by the class flip inside
             syncPaletteClass(); the only thing that needs explicit work is the
             contour canvas, because a canvas stroke cannot read a CSS variable.
             The redraw is called directly rather than left to a later observer so
             the sheet changes in the same frame as the rest of the UI.

             A <select> rather than a cycle button. With four palettes, "click
             until the one you want comes around" stopped being a control and
             became a memory game — the button also had to answer a question
             nobody asked ("what is next?") instead of showing the choices. The
             dropdown lists every palette at once and the current one is the
             value, so nothing has to be inferred from the previous state.

             `value` is the OPTION the user picked, not a captured React state:
             after a language switch or a late-served section the panel's state
             can lag, but the intent of a pick is still exactly what the option
             says. PALETTES is the allow-list (the same array the option list is
             built from), so a corrupt or hand-crafted event cannot persist a
             palette no stylesheet defines. */
          const setPaletteValue = (value) => {
            if (PALETTES.indexOf(value) === -1) return
            prefsSet(PALETTE_KEY, value)
            setPalette(value)
            syncPaletteClass()
            if (contourWrap !== null) contourRefresh(false)
          }
          const toggleContourTrail = () => {
            const next = !isContourTrailOn()
            prefsSet(CONTOUR_TRAIL_KEY, next ? '1' : '0')
            setContourTrailOn(next)
            syncContour()
          }
          const toggleContourAnim = () => {
            const next = !isContourAnimOn()
            prefsSet(CONTOUR_ANIM_KEY, next ? '1' : '0')
            setContourAnim(next)
            if (!next) {
              contourScrollPaused = false
              if (contourScrollTimer !== null && typeof clearTimeout === 'function') clearTimeout(contourScrollTimer)
              contourScrollTimer = null
            }
            syncContour()
          }
          const setContourFpsValue = (value) => {
            const next = Number(value)
            if (!CONTOUR_FPS_OPTIONS.includes(next)) return
            prefsSet(CONTOUR_FPS_KEY, String(next))
            setContourFps(next)
          }
          const setContourSpeedValue = (value) => {
            const next = Number(value)
            if (!CONTOUR_SPEED_OPTIONS.includes(next)) return
            prefsSet(CONTOUR_SPEED_KEY, String(next))
            setContourSpeed(next)
          }
          const toggleContourScrollPause = () => {
            const next = !isContourScrollPauseOn()
            prefsSet(CONTOUR_SCROLL_PAUSE_KEY, next ? '1' : '0')
            setContourScrollPause(next)
            if (!next) {
              contourScrollPaused = false
              if (contourScrollTimer !== null && typeof clearTimeout === 'function') clearTimeout(contourScrollTimer)
              contourScrollTimer = null
              contourSwitchSig = ''
              contourApplySwitches()
            }
          }
          /* 输出滚动动画. syncScrollAnim() reads the pref store, so the write above is
             what it acts on: turning it off must RELEASE the offset immediately (a
             disabled feature that leaves a transform on the transcript is worse than
             never having had the feature). Turning it on attaches to whatever port is
             already on screen, so the next streamed step is already smooth. */
          const toggleScrollAnim = () => {
            const next = !isScrollAnimOn()
            prefsSet(SCROLL_ANIM_KEY, next ? '1' : '0')
            setScrollAnim(next)
            syncScrollAnim()
          }
          const setScrollAnimLevelValue = (level) => {
            if (SCROLL_ANIM_LEVELS.indexOf(level) === -1) return
            prefsSet(SCROLL_ANIM_LEVEL_KEY, level)
            setScrollAnimLevel(level)
          }
          const toggleWm = () => {
            const next = !isWatermarkOn()
            prefsSet(WATERMARK_KEY, next ? '1' : '0')
            setWmOn(next)
            if (next) disableVideoForBackground()
            syncWatermarkVisibility()
          }
          const toggleWmPersist = () => {
            const next = !isWatermarkPersistOn()
            prefsSet(WATERMARK_PERSIST_KEY, next ? '1' : '0')
            setWmPersist(next)
            syncWatermarkVisibility()
          }
          /* 开机音频: the switch and its 试听 button both end at the host route;
             the preview is the same call the page makes on load, forced past the
             debounce, so what you hear while testing is the real thing. */
          const toggleBootAudio = () => {
            const next = !isBootAudioOn()
            prefsSet(BOOT_AUDIO_KEY, next ? '1' : '0')
            setBootAudio(next)
          }
          const previewBootAudio = () => {
            playBootAudio(true).then((result) => {
              if (result && result.played === false) setBootAudioNote(String(result.why || ''))
              else setBootAudioNote('')
            })
          }
          /* 开机音量: the host reads this field for the login slot only; the shared
             notification volume is untouched. Preview on release so the slider
             lets the user hear what they just set. */
          const setBootVolumeValue = (next) => {
            const clamped = Math.min(100, Math.max(0, Math.round(next)))
            prefsSet(BOOT_VOLUME_KEY, String(clamped))
            setBootVolume(clamped)
          }
          const toggleLoader = () => {
            const next = !isLoaderOn()
            prefsSet(LOADER_KEY, next ? '1' : '0')
            setLoaderOn(next)
            // Turning it on plays it once right away, so the switch shows what it
            // bought instead of making the user reload to find out.
            if (next) { loaderDone = false; destroyLoader(); runLoader() }
            else destroyLoader()
          }
          const replayLoader = () => {
            loaderDone = false
            destroyLoader()
            runLoader()
          }
          const toggleThunder = () => {
            const next = !isThunderOn()
            prefsSet(THUNDER_KEY, next ? '1' : '0')
            setThunderOn(next)
            /* syncThunder() reads the pref store, so the write above is what it acts
               on. Turning it ON also shows the word once: a switch whose effect only
               appears at some unpredictable later moment gives the user no way to
               tell whether it worked. The preview runs BEFORE the watcher attaches,
               so it cannot be mistaken for a real edge. */
            if (next) showThunder(thunderStartWord(), THUNDER_FOOTER_START)
            else destroyThunder()
            syncThunder()
          }
          const previewThunder = () => { showThunder(thunderDoneWord(), THUNDER_FOOTER_DONE) }
          const toggleBalanceCapsule = () => {
            const next = !isBalanceCapsuleOn()
            prefsSet(BALANCE_KEY, next ? '1' : '0')
            setBalanceOn(next)
            /* syncBalanceCapsule() reads the pref store, so the write above is what
               it acts on. Turning it ON mounts the capsule immediately: the first
               fetch fires inside showBalanceCapsule, so the numbers appear within
               one round-trip instead of after an arbitrary delay. */
            syncBalanceCapsule()
          }
          /* 已用 / 剩余 is a select, not a toggle: the two values are answers to
             "what does the right-hand percentage read", not polarities of one
             switch, and a two-state toggle button cannot show which side is
             live the way the row's 状态 label does. Mirrors setGlassValue:
             validate, persist, then mirror into React state. The capsule
             repaints on the NEXT fetch — creditsApply reads the pref store per
             answer, so no forced RPC is spent on a cosmetic re-read (the 5-min
             floor stays honest). */
          const CREDIT_DISPLAY_OPTIONS = ['remaining', 'used']
          const setCreditDisplayValue = (value) => {
            if (CREDIT_DISPLAY_OPTIONS.indexOf(value) === -1) return
            prefsSet(CREDIT_DISPLAY_KEY, value)
            setCreditDisplay(value)
          }
          /* 停靠位 is a select like the credit readout: three literals, one meaning
             ("where does the pill dock"), no polarity. syncBalanceCapsule() rebuilds
             the live capsule (destroy -> remount) when the position changed, so the
             move is visible immediately; with the capsule off the write simply waits
             for the next mount. */
          const BALANCE_POSITION_SELECT_OPTIONS = BALANCE_POSITION_OPTIONS
          const setBalancePositionValue = (value) => {
            if (BALANCE_POSITION_SELECT_OPTIONS.indexOf(value) === -1) return
            prefsSet(BALANCE_POSITION_KEY, value)
            setBalancePosition(value)
            syncBalanceCapsule()
          }
          /* 防遮挡子开关 are polar toggles like the master switch: each writes
             its default-ON field and mirrors into React state. The live capsule
             picks both values up on its NEXT shade decision (every sidebar
             resize and mousemove re-reads the pref store), so no rebuild is
             needed — but a switch turned OFF while the capsule is currently
             hidden must un-hide it immediately, which syncBalanceCapsule's
             plain re-show does not do. balanceShadeApply() re-derives from the
             store, so calling it (when a pill is live) clears the stale shade
             on the same tick. */
          const toggleBalanceSidebarHide = () => {
            const next = !isBalanceSidebarHideOn()
            prefsSet(BALANCE_SIDEBAR_HIDE_KEY, next ? '1' : '0')
            setBalanceSidebarHide(next)
            if (typeof balanceShadeApply === 'function') balanceShadeApply()
          }
          const toggleBalanceHoverHide = () => {
            const next = !isBalanceHoverHideOn()
            prefsSet(BALANCE_HOVER_HIDE_KEY, next ? '1' : '0')
            setBalanceHoverHide(next)
            if (typeof balanceShadeApply === 'function') balanceShadeApply()
          }
          /* 预览: the opening pose is a one-shot moment — a real load shows it once
             and there is no reload button on the settings page. Remounting the
             capsule is the whole preview: destroyBalanceCapsule() clears the timers
             and the node, and the forced show re-runs the brand pose followed by the
             same collapse into the balance row the real load performs. */
          const previewBalanceBoot = () => {
            if (!isEnabled() || !isBalanceCapsuleOn()) return
            destroyBalanceCapsule()
            showBalanceCapsule(true)
          }
          /* 播报词: same writing rules as the custom sound directory —
             defaultValue + commit on blur/Enter, no per-keystroke state. These
             fields are read at the next task boundary, so echoing every keystroke
             into the settings store would buy nothing. The value is clamped to the
             same limit the renderer applies, so what is stored is exactly what
             will be drawn. 底部字母行没有对应的输入：它跟着大字走——拉丁词直接
             转成字形，中文词落回与播报种类绑定的内置落款，见 31-thunder.js 的
             thunderFooter()。 */
          const applyThunderText = (key, value, limit) => {
            const text = typeof value === 'string' ? clampText(value.trim(), limit) : ''
            prefsSet(key, text)
          }
          const toggleThunderAnim = () => {
            const next = !isThunderAnimOn()
            prefsSet(THUNDER_ANIM_KEY, next ? '1' : '0')
            setThunderAnim(next)
            /* Nothing to reconcile: the next showThunder() reads the switch and marks
               the plate accordingly. Replaying now is what makes the change legible —
               the difference between the two modes is only visible during the entry,
               so a silent toggle would look like it did nothing. */
            showThunder(thunderStartWord(), THUNDER_FOOTER_START)
          }
          const toggleMode = () => {
            const next = (prefsGet(RADIUS_KEY) || 'square') === 'round' ? 'square' : 'round'
            prefsSet(RADIUS_KEY, next)
            setMode(next)
            if (next === 'round') document.body.classList.add('theme-endfield-round')
            else document.body.classList.remove('theme-endfield-round')
          }
          /* ---------- 颜色微调 handlers ----------
             Every control writes ONE preference key through tuneWrite (the table in
             17-tune.js is the single place a role part becomes a key), re-reads the
             whole model, and applies it in the same frame: the CSS-variable half is
             instant, the token half is debounced inside syncTune. The panel state is
             re-derived from the store rather than patched in place, so a control can
             never show a value the theme is not using. */
          const applyTune = (role, part, value) => {
            tuneWrite(role, part, value)
            setTune(readTune())
            syncTune()
          }
          const resetTuneRole = (role) => {
            /* 视频蒙版 has a role-level default of 20% opacity; a generic 100 here
               would make「重置」turn it fully opaque. */
            const defaults = role === 'decor'
              ? { alpha: 100 }
              : { hex: '', bright: tuneRoleDefault(role, 'bright', 100), alpha: tuneRoleDefault(role, 'alpha', 100) }
            for (const part of Object.keys(TUNE_WRITE[role] || {})) tuneWrite(role, part, defaults[part])
            setTune(readTune())
            syncTune()
          }
          const resetTuneAll = () => {
            tuneReset()
            setTune(readTune())
            syncTune()
          }
          const toggleApprovalNative = () => {
            const next = !isApprovalNativeOn()
            prefsSet(APPROVAL_NATIVE_KEY, next ? '1' : '0')
            setApprovalNative(next)
            syncApprovalMode()
          }
          const toggleBottomBlur = () => {
            const next = !isBottomBlurOn()
            prefsSet(BOTTOM_BLUR_KEY, next ? '1' : '0')
            setBottomBlur(next)
            syncBottomBlur()
          }
          const openPresetDialog = () => {
            setPresetName('')
            setPresetError('')
            setPresetDialogOpen(true)
          }
          const closePresetDialog = () => {
            setPresetDialogOpen(false)
            setPresetError('')
          }
          const presetErrorKey = (code) => {
            if (code === 'empty') return 'tunePresetNameEmpty'
            if (code === 'too-long') return 'tunePresetNameTooLong'
            if (code === 'conflict') return 'tunePresetNameConflict'
            return 'tunePresetLimit'
          }
          const savePreset = () => {
            const result = tuneSavePreset(presetName)
            if (!result.ok) {
              setPresetError(t(presetErrorKey(result.code)))
              return
            }
            setPresets(tuneReadPresets())
            setPresetPicked(result.name)
            setPresetDialogOpen(false)
            setPresetName('')
            setPresetError('')
            setPresetNote(t('tunePresetSaved') + t('sep') + result.name)
          }
          const applyPreset = (name) => {
            if (name === '' || name === undefined || name === null) return
            const result = tuneApplyPreset(name)
            if (!result.ok) return
            setTune(readTune())
            syncTune()
            setPresets(tuneReadPresets())
            setPresetPicked(name)
            setPresetDeleteArmed('')
            setPresetNote(t('tunePresetApplied') + t('sep') + name)
          }
          const deletePreset = (name) => {
            if (name === '') return
            /* Two-step delete instead of a second dialog: the first press arms,
               the second removes. Same component, no extra surface to maintain. */
            if (presetDeleteArmed !== name) { setPresetDeleteArmed(name); return }
            tuneDeletePreset(name)
            setPresetDeleteArmed('')
            setPresets(tuneReadPresets())
            if (presetPicked === name) setPresetPicked('')
          }
          /* 刷新预设:点击后先弹窗询问「想要用当前方案覆盖哪个预设」并列出已有
             预设，用户选中后把当前深浅两套微调 + 装饰强度写回该预设。
             旧实现要靠 presetPicked / tuneActivePreset() 猜一个目标：页面重载后
             presetPicked 归零、手调后 activePreset 变空、目标恰被删除时都会让按钮
             直接无效或静默失败；显式选择 + 列表实时刷新后再写入，不再依赖这些
             易失状态。 */
          const refreshDialogDefault = (list) => {
            if (presetPicked !== '' && list.some((p) => p.name === presetPicked)) return presetPicked
            const active = tuneActivePreset()
            if (active !== '' && list.some((p) => p.name === active)) return active
            return ''
          }
          const openRefreshDialog = () => {
            const list = tuneReadPresets()
            setPresets(list)
            setRefreshPicked(refreshDialogDefault(list))
            setRefreshError('')
            setPresetDeleteArmed('')
            setRefreshDialogOpen(true)
          }
          const closeRefreshDialog = () => {
            setRefreshDialogOpen(false)
            setRefreshError('')
          }
          const confirmRefreshPreset = () => {
            if (refreshPicked === '') {
              setRefreshError(t('tunePresetRefreshNeed'))
              return
            }
            const result = tuneRefreshPreset(refreshPicked)
            if (!result.ok) {
              setPresets(tuneReadPresets())
              setRefreshError(t('tunePresetRefreshMissing'))
              return
            }
            setTune(readTune())
            syncTune()
            setPresets(tuneReadPresets())
            setPresetPicked(result.name)
            setPresetDeleteArmed('')
            setPresetNote(t('tunePresetRefreshed') + t('sep') + result.name)
            setRefreshDialogOpen(false)
            setRefreshError('')
          }
          const presetOverlayStyle = {
            position: 'fixed', inset: 0, zIndex: 5000, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            background: 'rgba(6, 6, 6, 0.62)',
          }
          const presetDialogStyle = {
            width: 'min(420px, 90vw)', boxSizing: 'border-box', padding: '20px',
            background: 'var(--dsw-alias-bg-layer-1)',
            color: 'var(--dsw-alias-label-primary)',
            border: '1px solid var(--dsw-alias-border-l2)',
            boxShadow: '0 18px 40px rgba(0, 0, 0, 0.35)',
          }

          /* ---------- 音频通知 handlers ----------
             A switch writes its field and updates local state; the host half
             watches the same namespace, so the next event uses the new value
             without a reload. The preview buttons deliberately do NOT play
             anything in the browser: they ask the host, so what you hear while
             testing is exactly what a real notification will sound like. */
          const showPreviewNote = (result) => {
            if (result && result.played) setPreviewNote(t('audioTestOk'))
            else setPreviewNote(t('audioTestFail') + (result && result.why ? '：' + result.why : ''))
          }
          const playPreview = (slot) => { previewSlot(slot).then(showPreviewNote) }
          const audioTestButton = (slot, labelKey) => R.createElement('button', {
            key: 'audio-test-' + slot,
            type: 'button',
            onClick: () => playPreview(slot),
            style: btnStyleFor(false, !audioOn),
            // Previewing while the master switch is off is refused by the host
            // (volume 0 / disabled), so the button says why instead of failing
            // silently.
            disabled: !audioOn,
            title: audioOn ? '' : t('audioNeedOn'),
          }, t('audioTest') + ' · ' + t(labelKey))
          /* ---------- 上传 / 恢复一个槽位自己的音效 ----------
             The page neither stores nor plays the file: it hands the bytes to
             the host, which validates the wav, writes it into its OWN directory
             and re-resolves the slot. What the panel shows afterwards is the
             host's answer (the 「当前音源」 row), never an assumption — the same
             contract the previews already follow.

             The picker is built on demand rather than kept in the tree: a hidden
             <input type=file> per slot would add five nodes every render for a
             control whose only job is to open the OS dialog, and the slot it
             belongs to travels in the change handler's closure. */
          const applyUploadResult = (result, okKey) => {
            if (result && result.ok) {
              setSoundNote(t(okKey))
              refreshHostState()
              return
            }
            setSoundNote(t('audioUploadFail') + (result && result.why ? t('sep') + result.why : ''))
          }
          const uploadSlot = (slot, file) => {
            setSoundNote('')
            if (file === undefined || file === null) return
            if (typeof fetch !== 'function' || typeof FileReader !== 'function') {
              setSoundNote(t('audioUploadUnsupported'))
              return
            }
            if (typeof file.size === 'number' && file.size > AUDIO_UPLOAD_LIMIT) {
              setSoundNote(t('audioUploadTooBig'))
              return
            }
            const reader = new FileReader()
            reader.onerror = () => setSoundNote(t('audioUploadUnsupported'))
            reader.onload = () => {
              const bytes = reader.result
              if (!(bytes instanceof ArrayBuffer)) {
                setSoundNote(t('audioUploadUnsupported'))
                return
              }
              fetch(AUDIO_UPLOAD_URL + '?slot=' + encodeURIComponent(slot), {
                method: 'POST',
                headers: { 'content-type': 'application/octet-stream' },
                body: bytes,
              })
                .then((res) => res.json().catch(() => ({ ok: false, why: 'bad response' })))
                .then((json) => applyUploadResult(json, 'audioUploadOk'))
                .catch(() => setSoundNote(t('audioUploadFail')))
            }
            reader.readAsArrayBuffer(file)
          }
          const pickSoundFile = (slot) => {
            if (typeof document === 'undefined' || typeof document.createElement !== 'function') return
            const input = document.createElement('input')
            input.type = 'file'
            input.accept = '.wav,audio/wav,audio/x-wav'
            if (typeof input.setAttribute === 'function') input.setAttribute('data-endfield-audio-pick', slot)
            /* A stripped host (or a settings test double) can hand back an element
               without listeners or click(); the picker then cannot report a
               choice, so it does nothing rather than throwing out of an onClick —
               which would take the whole panel render path down with it. */
            if (typeof input.addEventListener !== 'function' || typeof input.click !== 'function') return
            input.addEventListener('change', () => {
              uploadSlot(slot, input.files && input.files[0])
            })
            input.click()
          }
          const restoreSlot = (slot) => {
            setSoundNote('')
            if (typeof fetch !== 'function') return
            fetch(AUDIO_UPLOAD_URL + '?slot=' + encodeURIComponent(slot) + '&action=remove', { method: 'POST' })
              .then((res) => res.json().catch(() => ({ ok: false, why: 'bad response' })))
              .then((json) => applyUploadResult(json, 'audioRestoreOk'))
              .catch(() => setSoundNote(t('audioUploadFail')))
          }
          /* The slot's name is already on the row's left half, so the button
             itself stays a verb; the title carries the format rule that the
             host will enforce anyway. */
          const audioUploadButton = (slot) => R.createElement('button', {
            key: 'audio-upload-' + slot,
            type: 'button',
            onClick: () => pickSoundFile(slot),
            style: btnStyleFor(false, !audioOn),
            disabled: !audioOn,
            title: audioOn ? t('audioUploadHint') : t('audioNeedOn'),
          }, t('audioUpload'))
          /* Only an override this plugin wrote can be restored; a file picked up
             from the configured directory, the workspace or the Desktop is the
             user's own and is never touched from here. */
          const audioRestoreButton = (slot) => {
            const state = slotState(slot)
            if (state === undefined || state.uploaded !== true) return null
            return R.createElement('button', {
              key: 'audio-restore-' + slot,
              type: 'button',
              onClick: () => restoreSlot(slot),
              style: btnStyleFor(false, !audioOn),
              disabled: !audioOn,
              title: t('audioRestoreHint'),
            }, t('audioRestore'))
          }
          const toggleAudio = () => {
            const next = !isAudioOn()
            prefsSet(AUDIO_ENABLED_KEY, next ? '1' : '0')
            setAudioOn(next)
            // The attention watcher is gated on this switch, so it has to be
            // reconciled here as well as on the pref echo.
            syncAudioAttentionWatch()
            if (next) playPreview('turn-done')
          }
          const toggleAudioStart = () => {
            const next = !isAudioStartOn()
            prefsSet(AUDIO_TURN_START_KEY, next ? '1' : '0')
            setAudioStart(next)
            if (next) playPreview('turn-start')
          }
          const toggleAudioBoot = () => {
            const next = !isAudioBootOn()
            prefsSet(AUDIO_BOOT_KEY, next ? '1' : '0')
            setAudioBoot(next)
            // Preview the boot slot itself: the real one fires from the loader,
            // which is awkward to re-trigger from here.
            if (next) playPreview('boot')
          }
          const toggleAudioDone = () => {
            const next = !isAudioDoneOn()
            prefsSet(AUDIO_TURN_DONE_KEY, next ? '1' : '0')
            setAudioDone(next)
            if (next) playPreview('turn-done')
          }
          const setAudioVolumeValue = (next) => {
            const clamped = Math.min(100, Math.max(0, Math.round(next)))
            prefsSet(AUDIO_VOLUME_KEY, String(clamped))
            setAudioVolume(clamped)
          }
          const toggleAudioHumanOnly = () => {
            const next = !isAudioHumanOnly()
            prefsSet(AUDIO_HUMAN_ONLY_KEY, next ? '1' : '0')
            setAudioHumanOnly(next)
          }
          const toggleAudioDiag = () => {
            const next = !isAudioDiagOn()
            prefsSet(AUDIO_DIAG_KEY, next ? '1' : '0')
            setAudioDiag(next)
          }
          const applySoundDir = (value) => {
            const text = typeof value === 'string' ? value.trim() : ''
            prefsSet(AUDIO_SOUND_DIR_KEY, text)
            refreshHostState()
          }
          /** The host's view of one slot, or undefined while it has not answered. */
          const slotState = (slot) => {
            if (hostState === null || !Array.isArray(hostState.slots)) return undefined
            return hostState.slots.find((entry) => entry.id === slot)
          }
          // The two reserved rows have no switch, so their value read-out reports
          // whether the SOUND is previewable instead of pretending to be a toggle.
          const audioTestReady = () => (hostState === null ? true : slotState('attention') !== undefined)
          const sourceSummary = () => {
            const done = slotState('turn-done')
            if (done === undefined) return '—'
            if (done.file === null) return t('audioFileMissing')
            return done.bundled ? t('audioFileBundled') : t('audioFileOwn')
          }
          const sourceDetail = () => {
            const rows = []
            for (const slot of ['boot', 'turn-start', 'turn-done']) {
              const state = slotState(slot)
              const name = slot === 'boot' ? t('audioSlotBoot') : slot === 'turn-start' ? t('audioSlotStart') : t('audioSlotDone')
              rows.push(name + t('sep') + (state === undefined || state.file === null ? t('audioFileMissing') : state.file))
            }
            /* How many intervention requests this host half has actually seen.
               Without it, "no sound" cannot distinguish "the event never reached
               the plugin" from "the plugin chose to stay silent" — the two are
               indistinguishable from the page. Re-open this page (or press 刷新)
               after answering a question to watch the counter move. */
            if (hostState !== null && hostState.attention !== undefined) {
              rows.push(t('audioAttentionRow') + t('sep')
                + t('audioSlotUi') + ' ' + String(hostState.attention.ui)
                + ' / ' + t('audioSlotQuestion') + ' ' + String(hostState.attention.question)
                + ' / ' + t('audioSlotApproval') + ' ' + String(hostState.attention.approval))
            }
            if (hostState !== null && Array.isArray(hostState.log) && hostState.log.length > 0) {
              const last = hostState.log[hostState.log.length - 1]
              rows.push(t('audioDiagRow') + t('sep') + last.kind + (last.detail ? ' ' + last.detail : ''))
            }
            return rows.join('　·　')
          }
          const pageStyle = { maxWidth: '640px', padding: '4px 0 16px' }
          /* 行内文本框（自定义目录、播报词共用）。宽度由调用处补，
             其余属性保持一致，免得两行输入框在同一个面板里长得不一样。 */
          const textFieldStyle = { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 8px', fontSize: '12px' }
          /* The switches are grouped into five concerns so the page can be
             scanned instead of read as a flat list: 主题 (master switch +
             appearance), 背景 (contour sheet + watermark), 动画 (output scroll
             animation + boot loader), 娱乐 (雷霆大字 announcements), 通知 (audio
             notifications).
             Each group is an editorial numbered header; rows keep their stable
             React keys. The last row of each group drops its divider so the next
             group header's own rule is the only line between groups.

             The header shows the group name in the ACTIVE language plus a latin
             all-caps line. Under English both would collapse to the same word, so
             the second line is dropped there rather than printed twice — the latin
             line is editorial styling for the Chinese name, not a translation. */
          const groupTitle = (no, key, first) => {
            const name = t(key)
            const latin = LOCALE_EN[key]
            const parts = [
              R.createElement('span', { key: 'mark', 'aria-hidden': 'true', style: { width: '4px', height: '14px', flex: '0 0 auto', background: 'currentColor' } }),
              R.createElement('span', { key: 'cn', style: { fontSize: '12px', fontWeight: 600, letterSpacing: '0.14em', lineHeight: '1.5' } }, no + ' ' + name),
            ]
            if (latin !== undefined && latin !== name) {
              parts.push(R.createElement('span', { key: 'en', style: { fontSize: '10px', fontWeight: 500, letterSpacing: '0.2em', opacity: 0.72, lineHeight: '1.5' } }, latin))
            }
            return R.createElement('div', {
              key: 'group-title-' + no,
              className: 'endfield-settings-group-title',
              style: {
                display: 'flex', alignItems: 'center', gap: '8px',
                marginTop: first ? '0' : '26px', paddingBottom: '8px',
                borderBottom: '1px solid var(--dsw-alias-border-l1)',
              },
            }, parts)
          }
          /** "<row label>: <on|off>" — one spelling for every status row. */
          const stateOf = (on) => t(on ? 'on' : 'off')
          /* 二级折叠子节（组 > 子节 > 行）。头部是全宽按钮：左侧小刻线 + 中文名
             + 拉丁大写（与组头同一套 editorial 语言，但整体降一级），右侧可选
             状态摘要 + 随展开态翻转的 +/− 刻字箭头；展开态同时由 aria-expanded
             表达，提示不写进行内（收起的九个子节头会把同一段文案重复九次）。
             body 始终渲染、仅以 hidden 属性收起：行不离开元素树，store 订阅、
             disabled 推导与测试的树遍历都不因折叠状态而改变；status 摘要让用户
             在收起时仍能看到该节主开关的读数。类名避开主题 hover 反转规则的
             语义子串（item/row/card/tab…），折叠头的文字颜色全程自持。 */
          const subSection = (id, key, status, rows) => {
            const open = openSubs[id] === true
            const bodyId = 'endfield-sub-' + id
            const head = [
              R.createElement('span', { key: 'mark', 'aria-hidden': 'true', style: { width: '3px', height: '11px', flex: '0 0 auto', background: 'currentColor', opacity: 0.55 } }),
              R.createElement('span', { key: 'cn', style: { fontSize: '12px', fontWeight: 600, letterSpacing: '0.12em', lineHeight: '1.5' } }, t(key)),
            ]
            const latin = LOCALE_EN[key]
            if (latin !== undefined && latin !== t(key)) {
              head.push(R.createElement('span', { key: 'en', style: { fontSize: '10px', fontWeight: 500, letterSpacing: '0.18em', opacity: 0.6, lineHeight: '1.5' } }, latin))
            }
            head.push(R.createElement('span', { key: 'gap', 'aria-hidden': 'true', style: { flex: '1 1 auto' } }))
            if (status !== undefined) {
              head.push(R.createElement('span', { key: 'status', style: { fontSize: '11px', opacity: 0.66, lineHeight: '1.5' } }, status))
            }
            head.push(R.createElement('span', { key: 'arrow', 'aria-hidden': 'true', style: { flex: '0 0 auto', fontSize: '13px', lineHeight: '1' } }, open ? '−' : '+'))
            return R.createElement('div', { key: 'sub-' + id, className: 'endfield-settings-sub' }, [
              R.createElement('button', {
                key: 'head',
                type: 'button',
                className: 'endfield-settings-sub-toggle',
                onClick: () => toggleSub(id),
                'aria-expanded': open,
                'aria-controls': bodyId,
                style: {
                  display: 'flex', alignItems: 'center', gap: '8px', width: '100%',
                  padding: '10px 0', background: 'transparent', border: 'none',
                  borderBottom: '1px solid var(--dsw-alias-border-l1)',
                  color: 'inherit', textAlign: 'left', cursor: 'pointer',
                },
              }, head),
              R.createElement('div', { key: 'sub-body-' + id, id: bodyId, hidden: !open, className: 'endfield-settings-sub-body' }, rows),
            ])
          }
          /* ---------- 颜色微调 rows ----------
             A colour role is the same three controls on every row: the picker
             ('' = follow the theme), the brightness slider where the role is a
             surface or ink (accent / ink / paper / line), and the alpha slider.
             The readout under the label repeats both numbers, because a range
             thumb cannot distinguish 100 from 104. 重置 restores the no-opinion
             literals — which is exactly "follow the palette", not a hard-coded
             grey. */
          const ghostBtnStyle = {
            color: 'var(--dsw-alias-label-secondary)',
            background: 'transparent',
            border: '1px solid var(--dsw-alias-border-l2)',
            /* The tune section's buttons (保存/刷新/删除/重置/取消) follow the
               radius switch like the rest of the panel: pill in 圆角模式, square
               in 直角模式. In 直角模式 the blanket square pass also forces 0, so
               this inline value is what makes 圆角模式 actually round. */
            borderRadius: mode === 'round' ? '999px' : '0',
            padding: '4px 8px',
            fontSize: '11px',
            cursor: 'pointer',
          }
          /* ---------- 颜色微调 rows（深浅双档案） ----------
             The panel always edits the scheme the page is CURRENTLY in, and each
             row says which side that is plus what the other side currently holds:
             a value you tuned by hand ("手动") stays untouched, a derived one
             ("自动预测") is what the other mode will use after a flip. Editing
             never needs a mode picker — the app already tells us the mode — and
             the predicted side is cached in the archive, so flipping modes is a
             lookup instead of a re-prediction. */
          const tuneSchemeLabel = (scheme) => (scheme === 'dark' ? t('tuneSchemeDark') : t('tuneSchemeLight'))
          const tuneSrcLabel = (slot) => {
            if (slot.hex === '') return t('tuneAuto')
            return slot.src === 'user' ? t('tuneSrcUser') : t('tuneSrcAuto')
          }
          const tuneReadout = (role, hasBright) => {
            const slot = tune.roles[role]
            const parts = []
            if (hasBright) parts.push(t('tuneBright') + ' ' + String(slot.bright) + '%')
            parts.push(t('tuneAlpha') + ' ' + String(slot.alpha) + '%')
            return parts.join(' · ')
          }
          const tuneColorInput = (role, label) => R.createElement('input', {
            type: 'color',
            'aria-label': label,
            /* A colour input cannot represent "auto", so it shows a neutral swatch
               while the stored value is '' — the row text is what says whether the
               role is following the theme. */
            value: tune.roles[role].hex === '' ? '#808080' : tune.roles[role].hex,
            onChange: (event) => applyTune(role, 'hex', event.target.value),
            style: {
              width: '32px', height: '24px', padding: '0', flex: '0 0 auto',
              border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent', cursor: 'pointer',
            },
          })
          const tuneRange = (role, part, min, max, label) => R.createElement('input', {
            type: 'range', min, max, step: 1,
            value: tune.roles[role][part],
            'aria-label': label,
            onChange: (event) => applyTune(role, part, Number(event.target.value)),
            style: { width: '92px' },
          })
          const tuneResetButton = (role, label) => R.createElement('button', {
            type: 'button',
            onClick: () => resetTuneRole(role),
            'aria-label': label + ' ' + t('tuneResetTitle'),
            style: ghostBtnStyle,
          }, t('tuneReset'))
          const tuneRow = (role, labelKey, hintKey, hasBright) => {
            /* 装饰强度 is one global multiplier over both schemes' watermark
               bases, so it gets no 亮色/暗色 language — only its own hint. */
            if (role === 'decor') {
              return [
                R.createElement('span', { style: labelStyle },
                  t(labelKey) + t('sep') + String(tune.decor) + '%',
                  R.createElement('span', { style: hintStyle }, t(hintKey))
                ),
                R.createElement('span', {
                  style: { display: 'flex', gap: '8px', alignItems: 'center', flex: '0 0 auto' },
                },
                  tuneRange('decor', 'alpha', 0, 100, t('tuneAlpha')),
                  tuneResetButton('decor', t(labelKey))
                ),
              ]
            }
            return [
              R.createElement('span', { style: labelStyle },
              t(labelKey) + t('sep') + (tune.roles[role].hex === '' ? t('tuneAuto') : tune.roles[role].hex),
              R.createElement('span', { style: hintStyle },
                tuneSchemeLabel(tune.scheme) + ' · ' + tuneSrcLabel(tune.roles[role])
                + ' · ' + tuneReadout(role, hasBright)
                + ' · ' + t('tuneOther') + ': ' + tuneSrcLabel(tune.slots[tune.other][role])
              )
            ),
            R.createElement('span', {
              style: {
                display: 'flex', gap: '8px', alignItems: 'center',
                flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end',
              },
            },
              role === 'decor' ? null : tuneColorInput(role, t(labelKey)),
              hasBright ? tuneRange(role, 'bright', 60, 140, t('tuneBright')) : null,
              tuneRange(role, 'alpha', 0, 100, t('tuneAlpha')),
                tuneResetButton(role, t(labelKey))
              ),
            ]
          }
          const row = (key, last, children) => R.createElement('div', { key, style: last ? { ...rowStyle, borderBottom: 'none' } : rowStyle }, children)
          return R.createElement('div', { className: 'endfield-settings', style: pageStyle }, [
            /* --- 01 主题：总开关在最前，随后是配色与圆角 --- */
            R.createElement('div', { key: 'group-theme' }, [
              groupTitle('01', 'groupTheme', true),
              row('theme', false, [
                R.createElement('span', { style: labelStyle }, t('themeRow') + t('sep') + stateOf(enabled)),
                R.createElement('button', { type: 'button', onClick: toggleTheme, style: btnStyleFor(enabled) }, t(enabled ? 'themeOff' : 'themeOn'))
              ]),
              row('palette', false, [
                R.createElement('span', { style: labelStyle },
                  t('paletteRow') + t('sep') + t(PALETTE_NAME[palette] || PALETTE_NAME.valley),
                  R.createElement('span', { style: hintStyle },
                    t(PALETTE_HINT[palette] || PALETTE_HINT.valley)
                  )
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto', alignItems: 'center' } },
                  // A colour switch should show the colour it offers, not only name it:
                  // the dropdown can only print the name, so the live accent stays
                  // beside it as a chip. --edge-accent only exists while the theme
                  // stylesheet is mounted; with the theme off the chip falls back to
                  // the app's own filled surface so it stays visible.
                  R.createElement('span', {
                    'aria-hidden': 'true',
                    style: {
                      width: '14px',
                      height: '14px',
                      flex: '0 0 auto',
                      background: enabled ? 'var(--edge-accent)' : 'var(--dsw-alias-interactive-bg-hover-solid)',
                      border: '1px solid var(--dsw-alias-border-l2)',
                      borderRadius: mode === 'round' ? '999px' : '0',
                    },
                  }),
                  R.createElement('select', {
                    'aria-label': t('paletteRow'), value: palette,
                    onChange: (event) => setPaletteValue(event.target.value),
                    style: { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                      border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px' },
                  }, PALETTES.map((value) => R.createElement('option', { key: value, value },
                    t(PALETTE_NAME[value] || PALETTE_NAME.valley))))
                )
              ]),
              row('glass', false, [
                R.createElement('span', { style: labelStyle }, t('glassRow'),
                  R.createElement('span', { style: hintStyle }, t('glassHint'))),
                R.createElement('select', {
                  'aria-label': t('glassRow'), value: glass,
                  onChange: (event) => setGlassValue(event.target.value),
                  style: { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px' },
                }, GLASS_OPTIONS.map((value) => R.createElement('option', { key: value, value },
                  t({ off: 'glassOff', subtle: 'glassSubtle', standard: 'glassStandard', strong: 'glassStrong' }[value]))))
              ]),
              row('radius', false, [
                R.createElement('span', { style: labelStyle }, t('radiusRow') + t('sep') + t(mode === 'round' ? 'radiusRound' : 'radiusSquare')),
                R.createElement('button', { type: 'button', onClick: toggleMode, style: btnStyleFor(mode === 'round') }, t(mode === 'round' ? 'radiusToSquare' : 'radiusToRound'))
              ]),
              /* 底部渐变模糊：默认关闭（opt-in）；开启后只在会话底部（输入框 + 统计
                 信息栏）背后画渐强高斯模糊。开关只写 <html> 属性，规则在样式表里闸门。 */
              row('bottom-blur', false, [
                R.createElement('span', { style: labelStyle },
                  t('bottomBlurRow') + t('sep') + stateOf(bottomBlur),
                  R.createElement('span', { style: hintStyle }, t('bottomBlurHint'))
                ),
                R.createElement('button', { type: 'button', onClick: toggleBottomBlur, style: btnStyleFor(bottomBlur) },
                  t(bottomBlur ? 'bottomBlurOff' : 'bottomBlurOn'))
              ]),
              /* 审批弹窗形态：themed band (default) or the app's own dialog. One
                 attribute on <body> decides it; the stylesheet gates its whole
                 approval block on the absence of that attribute, so this switch
                 cannot drift out of sync with a rule that was missed. */
              row('approval', true, [
                R.createElement('span', { style: labelStyle },
                  t('approvalRow') + t('sep') + t(approvalNative ? 'approvalNativeLabel' : 'approvalThemedLabel'),
                  R.createElement('span', { style: hintStyle }, t('approvalHint'))
                ),
                R.createElement('button', { type: 'button', onClick: toggleApprovalNative, style: btnStyleFor(approvalNative) },
                  t(approvalNative ? 'approvalToThemed' : 'approvalToNative'))
              ]),
            ]),
            /* --- 02 背景：等高线 + 水印，各自的主开关在前、附属开关在后 --- */
            R.createElement('div', { key: 'group-bg' }, [
              groupTitle('02', 'groupBg', false),
              subSection('contour', 'subContour', stateOf(contourOn), [
              row('contour', false, [
                R.createElement('span', { style: labelStyle },
                  t('contourRow') + t('sep') + stateOf(contourOn),
                  R.createElement('span', { style: hintStyle },
                    // The sheet follows the palette, so the hint must not name one colour.
                    t(contourOn ? 'contourHintOn' : 'contourHintOff')
                  )
                ),
                R.createElement('button', { type: 'button', onClick: toggleContour, style: btnStyleFor(contourOn) }, t(contourOn ? 'contourOff' : 'contourOn'))
              ]),
              row('contour-anim', false, [
                R.createElement('span', { style: labelStyle },
                  t('contourAnimRow') + t('sep') + stateOf(contourAnim),
                  R.createElement('span', { style: hintStyle },
                    // Say so when the OS preference is overriding the switch, rather
                    // than letting it look like the toggle is broken.
                    (contourAnim && prefersReducedMotion())
                      ? t('contourAnimHintReduced')
                      : t(contourAnim ? 'contourAnimHintOn' : 'contourAnimHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleContourAnim,
                  style: btnStyleFor(contourAnim, !contourOn),
                  // Only meaningful while the layer itself is on.
                  disabled: !contourOn,
                  title: contourOn ? '' : t('contourAnimNeedLayer'),
                }, t(contourAnim ? 'contourAnimOff' : 'contourAnimOn'))
              ]),
              row('contour-trail', false, [
                R.createElement('span', { style: labelStyle },
                  t('contourTrailRow') + t('sep') + stateOf(contourTrailOn),
                  R.createElement('span', { style: hintStyle },
                    // Say so when the selected renderer cannot draw the trail,
                    // rather than letting the switch look broken.
                    (contourTrailOn && contourRenderer === 'worker-webgl')
                      ? t('contourTrailHintWorker')
                      : t('contourTrailHint')
                  )
                ),
                R.createElement('button', {
                  type: 'button', onClick: toggleContourTrail,
                  style: btnStyleFor(contourTrailOn, !contourOn), disabled: !contourOn,
                  title: contourOn ? '' : t('contourAnimNeedLayer'),
                }, t(contourTrailOn ? 'contourTrailOff' : 'contourTrailOn'))
              ]),
              row('contour-renderer', false, [
                R.createElement('span', { style: labelStyle }, t('contourRendererRow'),
                  R.createElement('span', { style: hintStyle }, t('contourRendererHint'))),
                R.createElement('select', { 'aria-label': t('contourRendererRow'), value: contourRenderer,
                  onChange: (event) => setContourRendererValue(event.target.value),
                  style: { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px' } },
                  R.createElement('option', { value: 'canvas' }, t('contourRendererCanvas')),
                  R.createElement('option', { value: 'worker-webgl' }, t('contourRendererWorker')))
              ]),
              row('contour-fps', false, [
                R.createElement('span', { style: labelStyle },
                  t('contourFpsRow') + t('sep') + contourFps + t('contourFpsUnit'),
                  R.createElement('span', { style: hintStyle }, t('contourFpsHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '4px', flex: '0 0 auto' } },
                  ...CONTOUR_FPS_OPTIONS.map((fps) => R.createElement('button', {
                    key: 'fps-' + fps,
                    type: 'button',
                    onClick: () => setContourFpsValue(fps),
                    style: btnStyleFor(contourFps === fps, !contourOn),
                    disabled: !contourOn,
                    title: contourOn ? '' : t('contourAnimNeedLayer'),
                  }, String(fps)))
                )
              ]),
              row('contour-speed', false, [
                R.createElement('span', { style: labelStyle },
                  t('contourSpeedRow') + t('sep') + t(contourSpeed === 1 ? 'contourSpeedSlow' : contourSpeed === 4 ? 'contourSpeedFast' : 'contourSpeedNormal'),
                  R.createElement('span', { style: hintStyle }, t('contourSpeedHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '4px', flex: '0 0 auto' } },
                  ...CONTOUR_SPEED_OPTIONS.map((speed) => R.createElement('button', {
                    key: 'speed-' + speed,
                    type: 'button',
                    onClick: () => setContourSpeedValue(speed),
                    style: btnStyleFor(contourSpeed === speed, !contourOn),
                    disabled: !contourOn,
                    title: contourOn ? '' : t('contourAnimNeedLayer'),
                  }, t(speed === 1 ? 'contourSpeedSlow' : speed === 4 ? 'contourSpeedFast' : 'contourSpeedNormal')))
                )
              ]),
              row('contour-scroll-pause', true, [
                R.createElement('span', { style: labelStyle },
                  t('contourScrollPauseRow') + t('sep') + stateOf(contourScrollPause),
                  R.createElement('span', { style: hintStyle },
                    t(contourScrollPause ? 'contourScrollPauseHintOn' : 'contourScrollPauseHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleContourScrollPause,
                  style: btnStyleFor(contourScrollPause, !contourOn),
                  disabled: !contourOn,
                  title: contourOn ? '' : t('contourAnimNeedLayer'),
                }, t(contourScrollPause ? 'contourScrollPauseOff' : 'contourScrollPauseOn'))
              ]),
              ]),
              subSection('watermark', 'subWatermark', stateOf(wmOn), [
              row('watermark', false, [
                R.createElement('span', { style: labelStyle }, t('watermarkRow') + t('sep') + stateOf(wmOn)),
                R.createElement('button', { type: 'button', onClick: toggleWm, style: btnStyleFor(wmOn) }, t(wmOn ? 'watermarkOff' : 'watermarkOn'))
              ]),
              row('watermark-persist', true, [
                R.createElement('span', { style: labelStyle },
                  t('wmPersistRow') + t('sep') + stateOf(wmPersist),
                  R.createElement('span', { style: hintStyle },
                    t(wmPersist ? 'wmPersistHintOn' : 'wmPersistHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleWmPersist,
                  style: btnStyleFor(wmPersist, !wmOn),
                  // The switch only has meaning while the watermark itself is on.
                  disabled: !wmOn,
                  title: wmOn ? '' : t('wmPersistNeedWm'),
                }, t(wmPersist ? 'wmPersistOff' : 'wmPersistOn'))
              ]),
              ]),
              /* 视频背景：第二种背景方案。与等高线/水印互斥，所以它不挂在任何一个
                 子节里，而是作为 02 组的一条独立背景选择平铺出来。 */
              row('video', false, [
                R.createElement('span', { style: labelStyle },
                  t('videoRow') + t('sep') + stateOf(videoOn),
                  R.createElement('span', { style: hintStyle },
                    t(videoOn ? 'videoHintOn' : 'videoHintOff')
                  )
                ),
                R.createElement('button', { type: 'button', onClick: toggleVideo, style: btnStyleFor(videoOn) }, t(videoOn ? 'videoOff' : 'videoOn'))
              ]),
              row('video-sound', true, [
                R.createElement('span', { style: labelStyle },
                  t('videoSoundRow') + t('sep') + stateOf(videoSound),
                  R.createElement('span', { style: hintStyle }, t('videoSoundHint'))
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleVideoSound,
                  style: btnStyleFor(videoSound, !videoOn),
                  disabled: !videoOn,
                  title: videoOn ? '' : t('videoSoundNeed'),
                }, t(videoSound ? 'videoSoundOff' : 'videoSoundOn'))
              ]),
            ]),
            /* --- 03 开机：开机音频（页面加载音，独立于主题/背景/通知） ---
               它既不是主题表面也不是背景方案：等高线、视频、水印、甚至没有任何
               背景时都照常播放，也不受「音频通知」总开关约束。因此给它自己的组、
               自己的开关与宿主路由；音量仍沿用 06 音频的音量设置。 */
            R.createElement('div', { key: 'group-boot' }, [
              groupTitle('03', 'groupBoot', false),
              row('boot-audio', false, [
                R.createElement('span', { style: labelStyle },
                  t('bootAudioRow') + t('sep') + stateOf(bootAudio),
                  R.createElement('span', { style: hintStyle },
                    bootAudioNote !== '' ? bootAudioNote : t('bootAudioHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  R.createElement('button', {
                    type: 'button',
                    onClick: previewBootAudio,
                    style: btnStyleFor(false, !bootAudio),
                    disabled: !bootAudio,
                    title: bootAudio ? '' : t('bootAudioNeed'),
                  }, t('preview')),
                  R.createElement('button', { type: 'button', onClick: toggleBootAudio, style: btnStyleFor(bootAudio) }, t(bootAudio ? 'bootAudioOff' : 'bootAudioOn'))
                )
              ]),
              /* 开机音量：只给 login 槽位用，与 06 音频的音量互不影响；试听在松手时
                 走同一条宿主路由，听到的就是改完之后的效果。 */
              row('boot-volume', true, [
                R.createElement('span', { style: labelStyle },
                  t('bootVolumeRow') + t('sep') + String(bootVolume) + '%',
                  R.createElement('span', { style: hintStyle }, t('bootVolumeHint'))
                ),
                R.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: '8px', flex: '0 0 auto' } },
                  R.createElement('input', {
                    type: 'range', min: 0, max: 100, step: 5,
                    'aria-label': t('bootVolumeRow'),
                    value: bootVolume,
                    disabled: !bootAudio,
                    onChange: (event) => setBootVolumeValue(Number(event.target.value)),
                    onMouseUp: () => previewBootAudio(),
                    style: { width: '140px', accentColor: enabled ? 'var(--edge-accent)' : undefined },
                  }),
                  R.createElement('span', { style: { ...labelStyle, minWidth: '38px', textAlign: 'right' } }, String(bootVolume) + '%')
                )
              ]),
            ]),
            /* --- 04 动画：输出滚动动画 + 启动加载动画 --- */
            R.createElement('div', { key: 'group-anim' }, [
              groupTitle('04', 'groupAnim', false),
              subSection('scroll', 'subScrollAnim', stateOf(scrollAnim), [
              row('scroll-anim', false, [
                R.createElement('span', { style: labelStyle },
                  t('scrollAnimRow') + t('sep') + stateOf(scrollAnim),
                  R.createElement('span', { style: hintStyle },
                    // Say so when the OS preference is overriding the switch, rather
                    // than letting it look like the toggle is broken.
                    (scrollAnim && prefersReducedMotion())
                      ? t('scrollAnimHintReduced')
                      : t(scrollAnim ? 'scrollAnimHintOn' : 'scrollAnimHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleScrollAnim,
                  style: btnStyleFor(scrollAnim),
                }, t(scrollAnim ? 'scrollAnimOff' : 'scrollAnimOn'))
              ]),
              /* 动画强度 is a level, not a polarity: the three values are points on
                 one smoothing/lag trade-off, so they get a segmented row like FPS
                 and 速度 rather than a toggle. Disabled while the feature is off,
                 because a level for a disabled animation is not a choice. */
              row('scroll-anim-level', false, [
                R.createElement('span', { style: labelStyle },
                  t('scrollAnimLevelRow') + t('sep') + t(SCROLL_ANIM_LEVEL_COPY[scrollAnimLevel]),
                  R.createElement('span', { style: hintStyle }, t('scrollAnimLevelHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '4px', flex: '0 0 auto' } },
                  ...SCROLL_ANIM_LEVELS.map((level) => R.createElement('button', {
                    key: 'scroll-level-' + level,
                    type: 'button',
                    onClick: () => setScrollAnimLevelValue(level),
                    style: btnStyleFor(scrollAnimLevel === level, !scrollAnim),
                    disabled: !scrollAnim,
                    title: scrollAnim ? '' : t('scrollAnimNeedOn'),
                  }, t(SCROLL_ANIM_LEVEL_COPY[level])))
                )
              ]),
              ]),
              subSection('loader', 'subLoader', stateOf(loaderOn), [
              row('loader', true, [
                R.createElement('span', { style: labelStyle },
                  t('loaderRow') + t('sep') + stateOf(loaderOn),
                  R.createElement('span', { style: hintStyle },
                    t(loaderOn ? 'loaderHintOn' : 'loaderHintOff')
                  )
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  // Replay only makes sense while the feature is on; it lets the user
                  // re-watch the animation without reloading the page.
                  R.createElement('button', {
                    type: 'button',
                    onClick: replayLoader,
                    // The master switch gates this too: the plate is styled by the
                    // stylesheet the master switch removes, so previewing while the
                    // theme is off has nothing to show (runLoader refuses as well).
                    style: btnStyleFor(false, !loaderOn || !enabled),
                    disabled: !loaderOn || !enabled,
                    title: loaderOn ? '' : t('loaderNeed'),
                  }, t('preview')),
                  R.createElement('button', { type: 'button', onClick: toggleLoader, style: btnStyleFor(loaderOn) }, t(loaderOn ? 'loaderOff' : 'loaderOn'))
                )
              ]),
              ]),
            ]),
            /* --- 05 娱乐：雷霆大字（主开关 + 入场动画子开关） --- */
            R.createElement('div', { key: 'group-fun' }, [
              groupTitle('05', 'groupFun', false),
              subSection('thunder', 'subThunder', stateOf(thunderOn), [
              row('thunder', false, [
                R.createElement('span', { style: labelStyle },
                  t('thunderRow') + t('sep') + stateOf(thunderOn),
                  R.createElement('span', { style: hintStyle },
                    t(thunderOn ? 'thunderHintOn' : 'thunderHintOff')
                  )
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  // Same affordance as the boot animation: let the user see the
                  // effect now instead of waiting for the next task boundary.
                  R.createElement('button', {
                    type: 'button',
                    onClick: previewThunder,
                    style: btnStyleFor(false, !thunderOn),
                    disabled: !thunderOn,
                    title: thunderOn ? '' : t('thunderNeed'),
                  }, t('preview')),
                  R.createElement('button', { type: 'button', onClick: toggleThunder, style: btnStyleFor(thunderOn) }, t(thunderOn ? 'thunderOff' : 'thunderOn'))
                )
              ]),
              row('thunder-anim', false, [
                R.createElement('span', { style: labelStyle },
                  t('thunderAnimRow') + t('sep') + stateOf(thunderAnim),
                  R.createElement('span', { style: hintStyle },
                    // Say so when the OS preference is overriding the switch, rather
                    // than letting it look like the toggle is broken.
                    (thunderAnim && prefersReducedMotion())
                      ? t('thunderAnimHintReduced')
                      : t(thunderAnim ? 'thunderAnimHintOn' : 'thunderAnimHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleThunderAnim,
                  style: btnStyleFor(thunderAnim, !thunderOn),
                  // Only meaningful while the announcement itself is on.
                  disabled: !thunderOn,
                  title: thunderOn ? '' : t('thunderNeed'),
                }, t(thunderAnim ? 'thunderAnimOff' : 'thunderAnimOn'))
              ]),
              /* 播报词：两句话各一个输入框，留空 = 内置文案（值仍写进偏好，
                 所以「清空」本身就是恢复默认，不需要第三个按钮）。 */
              row('thunder-text', false, [
                R.createElement('span', { style: labelStyle },
                  t('thunderTextRow'),
                  R.createElement('span', { style: hintStyle }, t('thunderTextHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  R.createElement('input', {
                    type: 'text',
                    'aria-label': t('thunderTextStart'),
                    defaultValue: thunderStartWord(),
                    placeholder: THUNDER_START,
                    maxLength: THUNDER_TEXT_LIMIT,
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') applyThunderText(THUNDER_START_TEXT_KEY, event.target.value, THUNDER_TEXT_LIMIT)
                    },
                    onBlur: (event) => applyThunderText(THUNDER_START_TEXT_KEY, event.target.value, THUNDER_TEXT_LIMIT),
                    style: Object.assign({}, textFieldStyle, { width: '96px' }),
                  }),
                  R.createElement('input', {
                    type: 'text',
                    'aria-label': t('thunderTextDone'),
                    defaultValue: thunderDoneWord(),
                    placeholder: THUNDER_DONE,
                    maxLength: THUNDER_TEXT_LIMIT,
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') applyThunderText(THUNDER_DONE_TEXT_KEY, event.target.value, THUNDER_TEXT_LIMIT)
                    },
                    onBlur: (event) => applyThunderText(THUNDER_DONE_TEXT_KEY, event.target.value, THUNDER_TEXT_LIMIT),
                    style: Object.assign({}, textFieldStyle, { width: '96px' }),
                  })
                )
              ]),
              ]),
              subSection('balance', 'subBalance', stateOf(balanceOn), [
              /* --- 顶部余额胶囊：同样属于「娱乐」组的悬浮层 --- */
              row('balance-capsule', false, [
                R.createElement('span', { style: labelStyle },
                  t('balanceRow') + t('sep') + stateOf(balanceOn),
                  R.createElement('span', { style: hintStyle },
                    t(balanceOn ? 'balanceHintOn' : 'balanceHintOff')
                  )
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  // Same affordance as the boot plate: the theme draws this opening
                  // pose once per page load, so let the user watch it again without
                  // reloading. Gated on the theme AND the capsule, because the pose is
                  // drawn by the stylesheet the master switch removes.
                  R.createElement('button', {
                    type: 'button',
                    onClick: previewBalanceBoot,
                    style: btnStyleFor(false, !balanceOn || !enabled),
                    disabled: !balanceOn || !enabled,
                    title: balanceOn ? '' : t('balanceNeed'),
                  }, t('preview')),
                  R.createElement('button', {
                    type: 'button',
                    onClick: toggleBalanceCapsule,
                    style: btnStyleFor(balanceOn),
                  }, t(balanceOn ? 'balanceOff' : 'balanceOn'))
                )
              ]),
              /* --- 胶囊位置 + 防遮挡：停靠位是三档 select，行为在胶囊上 ---
                 The select mirrors the credit-display row; the hint names BOTH
                 automatic hiding rules (sidebar open / pointer nearby) so the
                 behaviour is discoverable without reading the source. The row is
                 only meaningful while the capsule is on, but the select stays
                 enabled: writing a dock with the capsule off is a valid
                 pre-configuration that the next mount honours. */
              row('balance-capsule-position', false, [
                R.createElement('span', { style: labelStyle },
                  t('balancePositionRow') + t('sep') + t('balancePosition' + balancePosition.charAt(0).toUpperCase() + balancePosition.slice(1)),
                  R.createElement('span', { style: hintStyle },
                    t('balancePositionHint')
                  )
                ),
                R.createElement('select', {
                  'aria-label': t('balancePositionRow'), value: balancePosition,
                  onChange: (event) => setBalancePositionValue(event.target.value),
                  style: { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px' },
                }, BALANCE_POSITION_SELECT_OPTIONS.map((value) => R.createElement('option', { key: value, value },
                  t('balancePosition' + value.charAt(0).toUpperCase() + value.slice(1)))))
              ]),
              /* --- 防遮挡两个子开关：侧栏展开自动隐藏 / 指针靠近自动隐藏 ---
                 Sidebar-hide ships OFF (opening the sidebar is the user's own
                 deliberate action); hover-hide ships ON (the capsule moving out
                 of the pointer's way is the un-asked-for behaviour). Each toggle
                 can silence its rule individually. The switches stay enabled
                 with the capsule off (a pre-configuration the next mount
                 honours), mirroring the position select above; the hint states
                 what fades and when. */
              row('balance-capsule-sidebar-hide', false, [
                R.createElement('span', { style: labelStyle },
                  t('balanceSidebarHideRow') + t('sep') + stateOf(balanceSidebarHide),
                  R.createElement('span', { style: hintStyle },
                    t(balanceSidebarHide ? 'balanceSidebarHideHintOn' : 'balanceSidebarHideHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleBalanceSidebarHide,
                  style: btnStyleFor(balanceSidebarHide),
                }, t(balanceSidebarHide ? 'off' : 'on'))
              ]),
              row('balance-capsule-hover-hide', false, [
                R.createElement('span', { style: labelStyle },
                  t('balanceHoverHideRow') + t('sep') + stateOf(balanceHoverHide),
                  R.createElement('span', { style: hintStyle },
                    t(balanceHoverHide ? 'balanceHoverHideHintOn' : 'balanceHoverHideHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button',
                  onClick: toggleBalanceHoverHide,
                  style: btnStyleFor(balanceHoverHide),
                }, t(balanceHoverHide ? 'off' : 'on'))
              ]),
              /* --- 渠道额度读数：右侧百分比显示已用 or 剩余 ---
                 The row lives directly under the capsule switch because it only
                 describes that capsule's credits mode; the select mirrors the
                 glass/renderer rows rather than a toggle, and the hint states
                 what changes (the right-hand slot) and what does not (the lead
                 figure always stays the remaining balance). */
              row('credit-display', false, [
                R.createElement('span', { style: labelStyle },
                  t('creditDisplayRow') + t('sep') + t(creditDisplay === 'used' ? 'creditDisplayUsed' : 'creditDisplayRemaining'),
                  R.createElement('span', { style: hintStyle },
                    t(creditDisplay === 'used' ? 'creditDisplayHintUsed' : 'creditDisplayHintRemaining')
                  )
                ),
                R.createElement('select', {
                  'aria-label': t('creditDisplayRow'), value: creditDisplay,
                  onChange: (event) => setCreditDisplayValue(event.target.value),
                  style: { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px' },
                }, CREDIT_DISPLAY_OPTIONS.map((value) => R.createElement('option', { key: value, value },
                  t(value === 'used' ? 'creditDisplayUsed' : 'creditDisplayRemaining'))))
              ]),
              ]),
            ]),
            /* --- 05 音频：两个生效槽位 + 两个预留槽位 ---
               Every row states WHEN it fires, because that is the whole contract
               of this feature; the two reserved rows say outright that they will
               not fire yet, so a switch that does nothing cannot read as broken. */
            R.createElement('div', { key: 'group-audio' }, [
              groupTitle('06', 'groupAudio', false),
              subSection('slots', 'subAudioSlots', stateOf(audioOn), [
              row('audio', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioRow') + t('sep') + stateOf(audioOn),
                  R.createElement('span', { style: hintStyle },
                    t(audioOn ? 'audioHintOn' : 'audioHintOff')
                  )
                ),
                R.createElement('button', { type: 'button', onClick: toggleAudio, style: btnStyleFor(audioOn) }, t(audioOn ? 'audioOff' : 'audioOn'))
              ]),
              /* The boot row pairs two independent switches stacked on the right:
                 the sound's own on/off, and the loader's preview button. They are
                 separate switches because the loader can be on with no sound. */
              row('audio-boot', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioBootRow') + t('sep') + stateOf(audioBoot),
                  R.createElement('span', { style: hintStyle }, t('audioBootHint'))
                ),
                R.createElement('span', { style: { display: 'flex', flexDirection: 'column', gap: '6px', flex: '0 0 auto', alignItems: 'stretch' } },
                  R.createElement('button', {
                    type: 'button', onClick: replayLoader,
                    style: btnStyleFor(false, !loaderOn || !enabled),
                    disabled: !loaderOn || !enabled,
                    title: loaderOn ? '' : t('loaderNeed'),
                  }, t('preview') + ' · ' + t('loaderRow')),
                  R.createElement('button', {
                    type: 'button', onClick: toggleAudioBoot,
                    style: btnStyleFor(audioBoot, !audioOn), disabled: !audioOn,
                    title: audioOn ? '' : t('audioNeedOn'),
                  }, t(audioBoot ? 'audioBootOff' : 'audioBootOn')),
                  audioUploadButton('boot'),
                  audioRestoreButton('boot')
                )
              ]),
              row('audio-start', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioStartRow') + t('sep') + stateOf(audioStart),
                  R.createElement('span', { style: hintStyle }, t('audioStartHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' } },
                  audioTestButton('turn-start', 'audioSlotStart'),
                  audioUploadButton('turn-start'),
                  audioRestoreButton('turn-start'),
                  R.createElement('button', {
                    type: 'button', onClick: toggleAudioStart,
                    style: btnStyleFor(audioStart, !audioOn), disabled: !audioOn,
                    title: audioOn ? '' : t('audioNeedOn'),
                  }, t(audioStart ? 'audioStartOff' : 'audioStartOn'))
                )
              ]),
              row('audio-done', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioDoneRow') + t('sep') + stateOf(audioDone),
                  R.createElement('span', { style: hintStyle }, t('audioDoneHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' } },
                  audioTestButton('turn-done', 'audioSlotDone'),
                  audioUploadButton('turn-done'),
                  audioRestoreButton('turn-done'),
                  R.createElement('button', {
                    type: 'button', onClick: toggleAudioDone,
                    style: btnStyleFor(audioDone, !audioOn), disabled: !audioOn,
                    title: audioOn ? '' : t('audioNeedOn'),
                  }, t(audioDone ? 'audioDoneOff' : 'audioDoneOn'))
                )
              ]),
              row('audio-human', true, [
                R.createElement('span', { style: labelStyle },
                  t('audioHumanOnlyRow') + t('sep') + t(audioHumanOnly ? 'audioHumanOnlyOn' : 'audioHumanOnlyOff'),
                  R.createElement('span', { style: hintStyle },
                    t(audioHumanOnly ? 'audioHumanOnlyHintOn' : 'audioHumanOnlyHintOff')
                  )
                ),
                R.createElement('button', {
                  type: 'button', onClick: toggleAudioHumanOnly,
                  style: btnStyleFor(audioHumanOnly, !audioOn), disabled: !audioOn,
                  title: audioOn ? '' : t('audioNeedOn'),
                }, t(audioHumanOnly ? 'audioHumanOnlyOff' : 'audioHumanOnlyOn'))
              ]),
              ]),
              subSection('sound', 'subAudioSound', String(audioVolume) + '%', [
              row('audio-volume', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioVolumeRow') + t('sep') + String(audioVolume) + '%',
                  R.createElement('span', { style: hintStyle }, t('audioVolumeHint'))
                ),
                R.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: '8px', flex: '0 0 auto' } },
                  R.createElement('input', {
                    type: 'range', min: 0, max: 100, step: 5,
                    'aria-label': t('audioVolumeRow'),
                    value: audioVolume,
                    disabled: !audioOn,
                    onChange: (event) => setAudioVolumeValue(Number(event.target.value)),
                    onMouseUp: () => { previewSlot('turn-done').then(showPreviewNote) },
                    style: { width: '140px', accentColor: enabled ? 'var(--edge-accent)' : undefined },
                  }),
                  R.createElement('span', { style: { ...labelStyle, minWidth: '38px', textAlign: 'right' } }, String(audioVolume) + '%')
                )
              ]),
              row('audio-source', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioFileRow') + t('sep') + sourceSummary(),
                  R.createElement('span', { style: hintStyle, wordBreak: 'break-all' }, sourceDetail()),
                  soundNote === '' ? null : R.createElement('span', { style: hintStyle, color: 'var(--edge-accent)' }, soundNote)
                ),
                R.createElement('button', {
                  type: 'button', onClick: () => { setPreviewNote(''); refreshHostState() },
                  style: btnStyleFor(false),
                }, t('audioRefresh'))
              ]),
              row('audio-dir', true, [
                R.createElement('span', { style: labelStyle },
                  t('audioSoundDirRow') + t('sep') + (readAudioSoundDir() || t('audioSoundDirDefault')),
                  R.createElement('span', { style: hintStyle }, t('audioSoundDirHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto' } },
                  R.createElement('input', {
                    type: 'text',
                    'aria-label': t('audioSoundDirRow'),
                    defaultValue: readAudioSoundDir(),
                    placeholder: t('audioSoundDirDefault'),
                    onKeyDown: (event) => { if (event.key === 'Enter') applySoundDir(event.target.value) },
                    onBlur: (event) => applySoundDir(event.target.value),
                    style: Object.assign({}, textFieldStyle, { width: '200px' }),
                  })
                )
              ]),
              ]),
              /* 预留槽位（需要你回应 / 出错）与诊断日志同节：三行都没有
                 主开关，行内的试听按钮与诊断开关就是这一节的全部。 */
              subSection('reserved', 'subAudioMeta', undefined, [
              row('audio-attention', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioAttentionRow') + t('sep') + stateOf(audioTestReady()),
                  R.createElement('span', { style: hintStyle }, t('audioReservedHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' } },
                  audioTestButton('attention', 'audioSlotAttention'),
                  audioUploadButton('attention'),
                  audioRestoreButton('attention')
                )
              ]),
              row('audio-fail', false, [
                R.createElement('span', { style: labelStyle },
                  t('audioTurnFailRow') + t('sep') + stateOf(audioTestReady()),
                  R.createElement('span', { style: hintStyle }, t('audioReservedHint'))
                ),
                R.createElement('span', { style: { display: 'flex', gap: '8px', flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' } },
                  audioTestButton('turn-fail', 'audioSlotFail'),
                  audioUploadButton('turn-fail'),
                  audioRestoreButton('turn-fail')
                )
              ]),
              row('audio-diag', true, [
                R.createElement('span', { style: labelStyle },
                  t('audioDiagRow') + t('sep') + stateOf(audioDiag),
                  R.createElement('span', { style: hintStyle },
                    previewNote !== '' ? previewNote : t('audioDiagHint')
                  )
                ),
                R.createElement('button', { type: 'button', onClick: toggleAudioDiag, style: btnStyleFor(audioDiag) }, t(audioDiag ? 'audioDiagOff' : 'audioDiagOn'))
              ]),
              ]),
            ]),
            /* --- 06 调整：颜色微调 ------------------------------------------
               The theme switch above stays the one-click "form" (palette +
               radius + glass). This section is the FINE-TUNING layer on top of
               it: every role starts as "follow the theme" and only the roles the
               user actually moves lose that link. Palette switching keeps
               working for every untouched role, and 重置 hands a role back to
               whichever palette is active. */
            R.createElement('div', { key: 'group-tune' }, [
              groupTitle('07', 'groupTune', false),
              subSection('tune', 'subTune',
                tuneSchemeLabel(tune.scheme) + (tune.customised ? ' · ' + t('tuneCustomised') : ''), [
                row('tune-preset', false, [
                  R.createElement('span', { style: labelStyle },
                    t('tunePresetRow') + t('sep') + (tuneActivePreset() === '' ? t('tunePresetCustom') : tuneActivePreset()),
                    R.createElement('span', { style: hintStyle },
                      presetNote !== '' ? presetNote
                        : (presets.length === 0 ? t('tunePresetEmpty') : t('tunePresetHint')))
                  ),
                  R.createElement('span', {
                    style: { display: 'flex', gap: '8px', alignItems: 'center', flex: '0 0 auto', flexWrap: 'wrap', justifyContent: 'flex-end' },
                  },
                    R.createElement('select', {
                      'aria-label': t('tunePresetRow'),
                      value: tuneActivePreset(),
                      disabled: presets.length === 0,
                      onChange: (event) => applyPreset(event.target.value),
                      style: {
                        color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
                        border: '1px solid var(--dsw-alias-border-l2)', padding: '6px 10px', maxWidth: '160px',
                      },
                    }, [
                      R.createElement('option', { key: '__custom', value: '' },
                        tuneActivePreset() === '' ? t('tunePresetCustom') : t('tunePresetPick')),
                    ].concat(presets.map((preset) => R.createElement('option', { key: preset.name, value: preset.name }, preset.name)))),
                    R.createElement('button', { type: 'button', onClick: openPresetDialog, style: ghostBtnStyle }, t('tunePresetSave')),
                    R.createElement('button', {
                      type: 'button',
                      onClick: openRefreshDialog,
                      style: ghostBtnStyle,
                      title: t('tunePresetRefreshTitle'),
                    }, t('tunePresetRefresh')),
                    tuneActivePreset() !== ''
                      ? R.createElement('button', {
                        type: 'button',
                        onClick: () => deletePreset(tuneActivePreset()),
                        style: ghostBtnStyle,
                      }, presetDeleteArmed === tuneActivePreset() ? t('tunePresetDeleteConfirm') : t('tunePresetDelete'))
                      : null
                  )
                ]),
                row('tune-backdrop', false, tuneRow('backdrop', 'tuneBackdropRow', 'tuneBackdropHint', true)),
                row('tune-accent', false, tuneRow('accent', 'tuneAccentRow', 'tuneAccentHint', true)),
                row('tune-caret', false, tuneRow('caret', 'tuneCaretRow', 'tuneCaretHint', false)),
                row('tune-focus', false, tuneRow('focus', 'tuneFocusRow', 'tuneFocusHint', false)),
                row('tune-ink', false, tuneRow('ink', 'tuneInkRow', 'tuneInkHint', true)),
                row('tune-paper', false, tuneRow('paper', 'tunePaperRow', 'tunePaperHint', true)),
                row('tune-line', false, tuneRow('line', 'tuneLineRow', 'tuneLineHint', true)),
                /* 视频蒙版：参数不与被遮的素材或主题共用——颜色默认取强调色、亮度
                   默认对齐主题背景、不透明度默认 20%，三项都能单独改，且浅/深各一套。 */
                row('tune-mask', false, tuneRow('mask', 'tuneMaskRow', 'tuneMaskHint', true)),
                /* 表格悬浮（v1.2.37）：专门控制会话表格行 hover 的淡染；默认跟随主题
                   （强调色 15%），不透明度即强度，选自定义颜色后与强调色脱钩。 */
                row('tune-table-hover', false, tuneRow('tableHover', 'tuneTableHoverRow', 'tuneTableHoverHint', false)),
                row('tune-decor', false, tuneRow('decor', 'tuneDecorRow', 'tuneDecorHint', false)),
                row('tune-reset', true, [
                  R.createElement('span', { style: labelStyle },
                    t('tuneResetRow'),
                    R.createElement('span', { style: hintStyle }, t('tuneResetHint'))
                  ),
                  R.createElement('button', { type: 'button', onClick: resetTuneAll, style: ghostBtnStyle }, t('tuneResetAll'))
                ]),
              ]),
            ]),
            /* The 保存微调 dialog. A fixed overlay inside the section: it is
               themed by the same tokens as the panel and needs no app modal. */
            presetDialogOpen ? R.createElement('div', {
              key: 'preset-dialog',
              className: 'endfield-preset-overlay',
              style: presetOverlayStyle,
              onMouseDown: (event) => { if (event.target === event.currentTarget) closePresetDialog() },
            }, R.createElement('div', {
              key: 'card',
              className: 'endfield-preset-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('tunePresetDialogTitle'),
              style: presetDialogStyle,
            }, [
              R.createElement('div', { key: 'title', style: { ...labelStyle, fontSize: '14px' } }, t('tunePresetDialogTitle')),
              R.createElement('div', { key: 'hint', style: { ...hintStyle, marginTop: '6px' } }, t('tunePresetDialogHint')),
              R.createElement('input', {
                key: 'name',
                type: 'text',
                autoFocus: true,
                value: presetName,
                placeholder: t('tunePresetNamePlaceholder'),
                'aria-label': t('tunePresetNameLabel'),
                onChange: (event) => { setPresetName(event.target.value); if (presetError !== '') setPresetError('') },
                onKeyDown: (event) => {
                  if (event.key === 'Enter') savePreset()
                  else if (event.key === 'Escape') closePresetDialog()
                },
                style: Object.assign({}, textFieldStyle, { width: '100%', marginTop: '12px', boxSizing: 'border-box' }),
              }),
              presetError !== ''
                ? R.createElement('div', {
                  key: 'error',
                  role: 'alert',
                  style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '12px', marginTop: '8px' },
                }, presetError)
                : null,
              R.createElement('div', {
                key: 'actions',
                style: { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' },
              }, [
                R.createElement('button', { key: 'cancel', type: 'button', onClick: closePresetDialog, style: ghostBtnStyle }, t('tunePresetCancel')),
                R.createElement('button', { key: 'save', type: 'button', onClick: savePreset, style: btnStyleFor(true) }, t('tunePresetConfirm')),
              ])
            ])) : null,
            /* 刷新预设 dialog: asks which existing preset to overwrite and lists
               them; confirm writes the current archive back under that name. */
            refreshDialogOpen ? R.createElement('div', {
              key: 'refresh-dialog',
              className: 'endfield-preset-overlay',
              style: presetOverlayStyle,
              onMouseDown: (event) => { if (event.target === event.currentTarget) closeRefreshDialog() },
            }, R.createElement('div', {
              key: 'card',
              className: 'endfield-preset-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('tunePresetRefreshPickPrompt'),
              style: presetDialogStyle,
              onKeyDown: (event) => { if (event.key === 'Escape') closeRefreshDialog() },
            }, [
              R.createElement('div', { key: 'title', style: { ...labelStyle, fontSize: '14px' } }, t('tunePresetRefreshPickPrompt')),
              R.createElement('div', { key: 'hint', style: { ...hintStyle, marginTop: '6px' } }, t('tunePresetRefreshPickHint')),
              presets.length === 0
                ? R.createElement('div', { key: 'empty', style: { ...hintStyle, marginTop: '12px' } }, t('tunePresetRefreshPickEmpty'))
                : R.createElement('div', {
                  key: 'list',
                  role: 'radiogroup',
                  'aria-label': t('tunePresetRefreshPickAria'),
                  style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px', maxHeight: '240px', overflowY: 'auto' },
                }, presets.map((preset) => {
                  const chosen = refreshPicked === preset.name
                  return R.createElement('button', {
                    key: 'pick-' + preset.name,
                    type: 'button',
                    role: 'radio',
                    'aria-checked': chosen,
                    'aria-label': preset.name,
                    onClick: () => { setRefreshPicked(preset.name); if (refreshError !== '') setRefreshError('') },
                    style: Object.assign({}, btnStyleFor(chosen), {
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                      width: '100%', boxSizing: 'border-box', padding: '8px 12px', cursor: 'pointer',
                      textAlign: 'left', whiteSpace: 'normal', fontSize: '12px',
                    }),
                  }, [
                    R.createElement('span', { key: 'name', style: { fontWeight: chosen ? 600 : 400 } }, preset.name),
                    chosen ? R.createElement('span', { key: 'mark', style: { fontSize: '11px', opacity: 0.8 } }, '✓') : null,
                  ])
                })),
              refreshError !== ''
                ? R.createElement('div', {
                  key: 'error',
                  role: 'alert',
                  style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '12px', marginTop: '8px' },
                }, refreshError)
                : null,
              R.createElement('div', {
                key: 'actions',
                style: { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' },
              }, [
                R.createElement('button', { key: 'cancel', type: 'button', onClick: closeRefreshDialog, style: ghostBtnStyle }, t('tunePresetCancel')),
                R.createElement('button', {
                  key: 'confirm',
                  type: 'button',
                  onClick: confirmRefreshPreset,
                  disabled: refreshPicked === '' || presets.length === 0,
                  style: btnStyleFor(true, refreshPicked === '' || presets.length === 0),
                }, t('tunePresetRefreshPickConfirm')),
              ])
            ])) : null,
          ])
        }
      )
      disposeRows.push(d)
      return d
    })
    }

    ctx.effect(() => () => {
      unmount()
      // Release the idempotency flag so a re-apply after this dispose can mount
      // the theme again; leaving it set killed the theme until a hard reload.
      // The build marker goes with it: a disposed page must look un-mounted to
      // the next apply() no matter which build performs it.
      if (typeof window !== 'undefined') {
        window.__dshThemeEndfieldApplied = false
        delete window.__dshThemeEndfieldBuild
      }
      if (watermarkObserver) watermarkObserver.disconnect()
      /* The colour-tuning block owns an attribute observer (for the decor base
         that depends on the colour scheme) and, on an early-boot page, a deferred
         DOMContentLoaded install. Both belong to the run. */
      if (tuneSchemeObserver) tuneSchemeObserver.disconnect()
      tuneSchemeObserver = null
      /* A deferred observer install may still be waiting on DOMContentLoaded when
         the run ends; drop the pending listener so a disposed run is not wired
         back into the page. removeEventListener is a no-op when it never fired
         or already ran ({ once }), so both branches are safe. */
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('DOMContentLoaded', watermarkObserverLate)
        document.removeEventListener('DOMContentLoaded', contourSchemeObserverLate)
        document.removeEventListener('DOMContentLoaded', installTuneSchemeObserverLate)
        // The boot loader's pre-body deferral too: a dead run must not be wired
        // back in to mount an unstyled plate.
        if (loaderDomReadyPending !== null) {
          document.removeEventListener('DOMContentLoaded', loaderDomReadyPending)
          loaderDomReadyPending = null
        }
      }
      if (watermarkRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(watermarkRaf)
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('resize', onWatermarkResize)
      if (watermarkEl && watermarkEl.parentNode) watermarkEl.parentNode.removeChild(watermarkEl)
      if (contourScrollTimer !== null && typeof clearTimeout === 'function') clearTimeout(contourScrollTimer)
      contourScrollTimer = null
      contourScrollPaused = false
      // Both scroll listeners went on in capture mode, so both have to come off the
      // same way — dropping only 'scroll' leaks a scrollend listener per plugin run.
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('scroll', onContourScrollEvent, true)
        window.removeEventListener('scrollend', onContourScrollEndEvent, true)
      }
      // The plate owns a rAF handle and a fixed DOM node; both must go with the run.
      destroyLoader()
      // The contour layer owns a rAF handle, a ResizeObserver, a MutationObserver
      // and two canvases — every one of them has to go with the run.
      contourTeardown()
      if (contourSchemeObserver) contourSchemeObserver.disconnect()
      /* The announcement feature owns two store subscriptions, a retry timeout and
         a hide timeout, all of which outlive the DOM node — unmount() covers the
         switched-off path, but a fiber unload while the theme is ON must release
         them here too, or the callbacks keep firing against a dead run. */
      thunderStopWatch()
      destroyThunder()
      // Same reason as the announcement watcher: a poll that outlives its fiber
      // keeps POSTing against a dead run.
      stopAudioAttentionWatch()
      // Same reason: the capsule owns a 60s balance poll and a fixed DOM node,
      // both of which must go with the run.
      destroyBalanceCapsule()
      videoDestroy()
      disposeSettings()
    })

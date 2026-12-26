
    /* ---------- 视频背景（第二种背景，与等高线 / 水印互斥） ----------
       复用 EndFieldLOGIN 的四段剪辑（A 蹲着挠头循环 / B 起身一次 / C 走路一次
       后停住 / B_rev 倒放回 A）与两段音乐（A 段循环用 [0,27.5408s) 的
       loop.m4a；B/C 用 30.1s 起的 rest.m4a）。素材由 Host 的
       /theme-endfield/media/* 路由提供（见 src/host/40-media.js），客户端只负责
       编排与 DOM。

       页面状态映射（本插件对源播放器的改编）：
         新会话（hero 空白页）   → A 循环
         进入会话（hero→active）  → B（一次）→ C（一次，停住并保持末帧）
         回到新会话（active→hero）→ C → B_rev（倒放，一次）→ A（“CBA 回环”）
       源播放器里 B / B_rev 期间的点击被忽略；这里对应的是：转场期间的页面切换
       先记下来（videoPending），转场落地到 A/C 时再补播另一段，而不是丢事件。

       为什么音乐由页面播而不是走 Host 的音频通知：背景音乐必须与视频相位逐拍
       对齐（B 起播 30.1s 之后的整段、B_rev 一拍硬切回 A 段），Host 子进程播放
       器无法给出这种时序。代价是浏览器自动播放策略：页面加载时先试播，被拦截
       就等第一次 pointerdown / keydown 再恢复——与源播放器一致。 */
    const VIDEO_KEY = 'video'
    const VIDEO_SOUND_KEY = 'videoSound'
    const VIDEO_MEDIA = '/theme-endfield/media'
    const VIDEO_CLIPS = {
      A: VIDEO_MEDIA + '/video/A.mp4',
      B: VIDEO_MEDIA + '/video/B.mp4',
      B_rev: VIDEO_MEDIA + '/video/B_rev.mp4',
      C: VIDEO_MEDIA + '/video/C.mp4',
    }
    const VIDEO_MUSIC = {
      loop: VIDEO_MEDIA + '/audio/loop.m4a',
      rest: VIDEO_MEDIA + '/audio/rest.m4a',
    }
    const VIDEO_PHASES = ['A', 'B', 'B_rev', 'C']
    const isVideoBgOn = () => prefsGet(VIDEO_KEY) === '1'
    /* 视频音频默认开（“视频包含音频”），但开关在 02 背景组里，关掉就只剩画面。 */
    const isVideoSoundOn = () => prefsGet(VIDEO_SOUND_KEY) !== '0'

    let videoWrap = null
    let videoHost = null
    let videoEls = null
    let videoMaskEl = null
    let videoPhase = 'idle'
    let videoDesired = null
    let videoPending = null
    let videoRaf = null
    let videoObserver = null
    let videoAudio = null
    let videoAudioBlocked = false
    let videoUnlockBound = false

    /* Presence-based, NOT rect-based: this runs from a subtree observer during
       token streaming, so it must not force a layout. ConversationRoot carries
       data-phase and only one root is mounted at a time, which is exactly the
       signal needed. */
    const videoPageState = () => {
      if (typeof document === 'undefined' || document.body === null) return null
      if (document.querySelector('[class$="_root"][data-phase="hero"]') !== null) return 'hero'
      if (document.querySelector('[class$="_root"][data-phase="active"]') !== null) return 'session'
      if (document.querySelector('[data-conversation-scroll]') !== null) return 'session'
      return null
    }

    /* DSH first-level subpages (插件 / 自动化任务 and every plugin-contributed main
       panel) render into the same mainPanel slot; ui-layout marks that wrapper
       with data-global-panel whenever an active panel id is set.
       Since v1.2.40 the video layer is NOT torn down here any more: the layer,
       its clips, current phase/position and the music keep running across
       panel <-> conversation switches (v1.2.36 destroyed it and videoMount()
       restarted C/A from currentTime 0 on return — the observed replay).
       While a first-level panel is active we instead mark <html> with
       data-endfield-video-panel; theme.css then paints the host paper back on
       the non-sidebar content areas (centre column, rightbar, bottom row and —
       on Windows — the caption strip via _frame::before). The left sidebar
       stays transparent and keeps showing the footage. This gives "sidebar
       keeps playing, first-level interface stays solid" with zero remount and
       no currentTime reset. The panel state is still detected on every page
       observer tick; the marker is only written while the layer is mounted. */
    const VIDEO_PANEL_ATTR = 'data-endfield-video-panel'
    const videoOnFirstLevelPanel = () => {
      if (typeof document === 'undefined' || document.body === null) return false
      try { return document.querySelector('[data-global-panel]') !== null } catch (e) { return false }
    }
    const videoSyncPanelMarker = () => {
      if (typeof document === 'undefined' || !document.documentElement) return
      const root = document.documentElement
      if (typeof root.setAttribute !== 'function' || typeof root.removeAttribute !== 'function') return
      if (videoWrap !== null && videoOnFirstLevelPanel()) root.setAttribute(VIDEO_PANEL_ATTR, '')
      else root.removeAttribute(VIDEO_PANEL_ATTR)
    }

    /* ---- music, phase-locked ---- */
    const videoEnsureAudio = () => {
      if (videoAudio !== null) return videoAudio
      if (typeof Audio !== 'function') return null
      try {
        const loop = new Audio(VIDEO_MUSIC.loop)
        loop.loop = true
        loop.preload = 'auto'
        const rest = new Audio(VIDEO_MUSIC.rest)
        rest.loop = false
        rest.preload = 'auto'
        videoAudio = { loop, rest }
      } catch (e) {
        videoAudio = null
      }
      return videoAudio
    }
    /* ---- music alignment: fade out with the walk ----
       The music is NOT the same length as the footage: rest.m4a runs 184 s while
       B + C is ~38 s. Without a tail the track would keep singing under C's frozen
       last frame. The source storyboard ends C by slowing to a stop, so the audio
       gets the equivalent: a 2.5 s fade that lands exactly on C's final frame. */
    const VIDEO_MUSIC_FADE_SECONDS = 2.5
    let videoMusicFade = 1
    let videoFadeRaf = null
    /* 启动渐强：只给「插件启动后的第一次音乐启动」用，0→1 用 2s 爬升。之后的
       相位切换仍是硬切（源方案规则），渐强结束后 gain 固定 1，不再影响任何音量。 */
    const VIDEO_MUSIC_FADE_IN_MS = 2000
    let videoMusicStartupGain = 1
    let videoMusicStartupFadePending = true
    let videoMusicFadeInRaf = null
    let videoMusicFadeInStart = 0
    /** Volume multiplier for the music at one C position: 1 until the last 2.5 s. */
    const videoFadeFor = (currentTime, duration) => {
      const total = Number(duration)
      if (!(total > 0)) return 1
      const time = Number(currentTime)
      const remaining = total - (Number.isFinite(time) ? Math.max(0, time) : 0)
      if (remaining <= 0) return 0
      return Math.min(1, remaining / VIDEO_MUSIC_FADE_SECONDS)
    }
    /** One volume write for both tracks, already carrying the fade multiplier. */
    const videoApplyVolume = () => {
      if (videoAudio === null) return
      const base = Math.min(1, Math.max(0, readAudioVolume() / 100)) * videoMusicFade * videoMusicStartupGain
      const volume = Math.min(1, Math.max(0, base))
      try {
        videoAudio.loop.volume = volume
        videoAudio.rest.volume = volume
      } catch (e) { /* older engines: volume write is harmless to skip */ }
    }
    const videoResetFade = () => {
      if (videoFadeRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(videoFadeRaf)
      videoFadeRaf = null
      videoMusicFade = 1
    }
    const videoSyncFade = () => {
      videoFadeRaf = null
      if (videoEls === null || videoPhase !== 'C') return
      const clip = videoEls.C
      const fade = videoFadeFor(clip.currentTime, clip.duration)
      if (fade !== videoMusicFade) {
        videoMusicFade = fade
        videoApplyVolume()
      }
      if (fade <= 0) {
        /* The video is at its final frame: the music must be silent, not merely
           quiet. pause() also keeps a throttled background tab from resuming it. */
        if (videoAudio !== null) {
          try { videoAudio.rest.pause() } catch (e) { /* already gone */ }
        }
        return
      }
      videoStartFadeWatch()
    }
    /** Start watching C's position; no-op until the clip's duration is known. */
    const videoStartFadeWatch = () => {
      if (videoFadeRaf !== null) return
      if (videoEls === null || videoPhase !== 'C') return
      if (typeof requestAnimationFrame !== 'function') return
      if (!(Number(videoEls.C.duration) > 0)) return
      videoFadeRaf = requestAnimationFrame(videoSyncFade)
    }
    const videoBindUnlock = () => {
      if (videoUnlockBound) return
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
      videoUnlockBound = true
      window.addEventListener('pointerdown', videoUnlock, true)
      window.addEventListener('keydown', videoUnlock, true)
    }
    const videoUnbindUnlock = () => {
      if (!videoUnlockBound) return
      videoUnlockBound = false
      if (typeof window === 'undefined' || typeof window.removeEventListener !== 'function') return
      window.removeEventListener('pointerdown', videoUnlock, true)
      window.removeEventListener('keydown', videoUnlock, true)
    }
    const videoTryPlay = (element) => {
      if (element === null) return
      try {
        const played = element.play()
        if (played && typeof played.catch === 'function') {
          played.catch(() => {
            videoAudioBlocked = true
            videoBindUnlock()
          })
        }
      } catch (e) {
        videoAudioBlocked = true
        videoBindUnlock()
      }
    }
    const videoCancelFadeIn = () => {
      if (videoMusicFadeInRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(videoMusicFadeInRaf)
      videoMusicFadeInRaf = null
    }
    /** Ramp the startup gain 0→1 over VIDEO_MUSIC_FADE_IN_MS (2s). Once only. */
    const videoStartFadeIn = () => {
      if (!videoMusicStartupFadePending) return
      videoMusicStartupFadePending = false
      videoMusicStartupGain = 0
      videoMusicFadeInStart = Date.now()
      videoApplyVolume()
      if (typeof requestAnimationFrame !== 'function') {
        videoMusicStartupGain = 1
        videoApplyVolume()
        return
      }
      const step = () => {
        videoMusicFadeInRaf = null
        const elapsed = Date.now() - videoMusicFadeInStart
        const gain = Math.min(1, Math.max(0, elapsed / VIDEO_MUSIC_FADE_IN_MS))
        videoMusicStartupGain = gain
        videoApplyVolume()
        if (gain < 1) videoMusicFadeInRaf = requestAnimationFrame(step)
      }
      videoMusicFadeInRaf = requestAnimationFrame(step)
    }
    /** First music start after the plugin boot goes through the 2s ramp; every
        later start uses the plain transport, so A/B/C cuts stay instant. */
    const videoTryPlayStartupAware = (element) => {
      if (element === null) return
      if (!videoMusicStartupFadePending) {
        videoTryPlay(element)
        return
      }
      videoMusicStartupGain = 0
      videoApplyVolume()
      try {
        const played = element.play()
        if (played && typeof played.then === 'function') {
          played.then(() => videoStartFadeIn(), () => {
            /* Autoplay blocked: put the full gain back so the retry after the
               user's first gesture still starts from a clean, rampable volume. */
            videoMusicStartupGain = 1
            videoApplyVolume()
            videoAudioBlocked = true
            videoBindUnlock()
          })
        } else {
          videoStartFadeIn()
        }
      } catch (e) {
        videoMusicStartupGain = 1
        videoApplyVolume()
        videoAudioBlocked = true
        videoBindUnlock()
      }
    }
    /* One place that maps a phase to the music transport, so video and sound can
       never disagree. Hard cuts, no crossfade — the source's own rule.

       IDEMPOTENT ON PURPOSE. syncVideo() runs on every preference reconcile AND
       on every page mutation (the page-wide observer fans out to videoSyncHook),
       so a transport that seeks/replays unconditionally is re-triggered dozens of
       times per second during streaming. That is exactly what made the A→B
       transition stutter: B's branch reset rest.currentTime = 0 on every call.
       The transport now only (re)starts when the PHASE changed, the sound switch
       was (re)enabled, or the element is actually paused (autoplay unlock / tab
       resume) — otherwise it just re-applies the volume. */
    /* 开机音乐延迟：插件刚启动时先让「Arknights」开机语音播完（语音 1.16s 不变），
       视频背景音乐在插件启动后 1.5s 才允许开始（2026-12-09 定稿；此前试过 1.2s / 1.7s / 2s）。
       只消耗一次：第一次音乐启动被推迟到 deadline 之后，之后的相位切换 / 声音开关 /
       解除自动播放拦截都按原逻辑即时播放（用户要求的「其他不变」）。 */
    const VIDEO_MUSIC_STARTUP_DELAY_MS = 1500
    let videoMusicStartupDeadline = 0
    let videoMusicStartupPending = false
    let videoMusicStartupTimer = null
    /* 「插件刚刚启动」的起点是第一次真正启用后的 sync，而不是客户端模块求值：
       DSH 会先把 client module load 进来、过一段时间才 apply/挂载主题；拿模块求值
       时刻计时，deadline 往往在挂载之前就已经过去，延迟等于没生效（第一版就是这样
       失效的）。第一次 enabled 的 syncVideo() 调一次本函数，之后不再重置。 */
    const videoArmMusicStartupDelay = () => {
      if (videoMusicStartupDeadline !== 0) return
      videoMusicStartupDeadline = Date.now() + VIDEO_MUSIC_STARTUP_DELAY_MS
      videoMusicStartupPending = true
    }
    let videoMusicPhase = null
    const videoSyncMusic = (force) => {
      const audio = videoEnsureAudio()
      if (audio === null) return
      videoApplyVolume()
      if (!isEnabled() || !isVideoSoundOn() || videoWrap === null) {
        audio.loop.pause()
        audio.rest.pause()
        return
      }
      const phase = videoPhase
      /* 启动延迟：首个音乐相位在 deadline 之前只登记一个重试定时器，不播放；
         定时器到点后清除 pending 并重新同步（此时相位可能已经变了）。 */
      if (videoMusicStartupPending && phase !== 'idle') {
        const wait = videoMusicStartupDeadline - Date.now()
        if (wait > 0) {
          if (videoMusicStartupTimer === null && typeof setTimeout === 'function') {
            videoMusicStartupTimer = setTimeout(() => {
              videoMusicStartupTimer = null
              videoMusicStartupPending = false
              videoSyncMusic()
            }, wait)
          }
          return
        }
        videoMusicStartupPending = false
      }
      const switched = force === true || videoMusicPhase !== phase
      if (phase === 'B') {
        audio.loop.pause()
        if (switched) {
          try { audio.rest.currentTime = 0 } catch (e) { /* not seekable yet */ }
        }
        if (!videoAudioBlocked && (switched || audio.rest.paused)) videoTryPlayStartupAware(audio.rest)
      } else if (phase === 'C') {
        audio.loop.pause()
        if (!videoAudioBlocked && !audio.rest.ended && (switched || audio.rest.paused)) videoTryPlayStartupAware(audio.rest)
        videoStartFadeWatch()
      } else if (phase === 'B_rev') {
        audio.rest.pause()
        if (switched) {
          try { audio.loop.currentTime = 0 } catch (e) { /* not seekable yet */ }
        }
        if (!videoAudioBlocked && (switched || audio.loop.paused)) videoTryPlayStartupAware(audio.loop)
      } else if (phase === 'A') {
        audio.rest.pause()
        if (!videoAudioBlocked && (switched || audio.loop.paused)) videoTryPlayStartupAware(audio.loop)
      }
      videoMusicPhase = phase
    }
    const videoUnlock = () => {
      videoUnbindUnlock()
      if (!videoAudioBlocked) return
      videoAudioBlocked = false
      videoSyncMusic()
    }

    /* ---- DOM ---- */
    const videoMount = () => {
      if (videoWrap !== null) return true
      if (typeof document === 'undefined' || document.body === null) return false
      const host = findAppFrame()
      if (host === null) return false
      const wrap = document.createElement('div')
      wrap.setAttribute('data-endfield-video', '')
      wrap.setAttribute('aria-hidden', 'true')
      const els = {}
      for (const phase of VIDEO_PHASES) {
        const clip = document.createElement('video')
        clip.setAttribute('data-endfield-video-clip', phase)
        clip.setAttribute('muted', '')
        clip.setAttribute('playsinline', '')
        clip.setAttribute('preload', 'auto')
        clip.muted = true
        clip.playsInline = true
        clip.loop = false
        clip.src = VIDEO_CLIPS[phase]
        clip.addEventListener('ended', () => { videoOnClipEnded(phase) })
        if (phase === 'C') {
          /* duration is NaN until metadata arrives; the fade needs it, so start
             watching the moment it does. */
          clip.addEventListener('durationchange', () => {
            if (videoPhase === 'C') videoStartFadeWatch()
          })
        }
        wrap.appendChild(clip)
        els[phase] = clip
      }
      const mask = document.createElement('div')
      mask.setAttribute('data-endfield-video-mask', '')
      wrap.appendChild(mask)
      /* Same mount point as the contour sheet: a child of the app frame, inset 0,
         behind the frame's own content. Mounted first so it never covers a node
         that was already painting behind it. */
      host.insertBefore(wrap, host.firstChild)
      videoWrap = wrap
      videoHost = host
      /* Marker attributes replace the stylesheet's old :has child probes: the
         frame carries the host marker and <html> carries the on marker while
         the layer is mounted (see theme.css video block). */
      if (typeof host.setAttribute === 'function') host.setAttribute('data-endfield-video-host', '')
      if (typeof document !== 'undefined' && document.documentElement
        && typeof document.documentElement.setAttribute === 'function') {
        document.documentElement.setAttribute('data-endfield-video-on', '')
      }
      videoEls = els
      videoMaskEl = mask
      /* A reload straight into a conversation settles on C (the walk stands still
         at its end frame) instead of replaying the walk-in; a reload on the hero
         page starts the A loop. */
      videoStart(videoPageState() === 'session' ? 'C' : 'A')
      return true
    }
    const videoOnClipEnded = (phase) => {
      if (videoPhase !== phase) return
      if (phase === 'B') { videoStart('C'); return }
      if (phase === 'B_rev') { videoStart('A'); return }
      if (phase === 'C') {
        /* C ends in a held frame; the music has been fading to 0 over its last
           2.5 s. Make the end explicit anyway: a throttled tab could have missed
           the last fade frame, and a paused element cannot restart itself. */
        if (videoAudio !== null) {
          try { videoAudio.rest.pause() } catch (e) { /* already gone */ }
        }
        videoResetFade()
        videoApplyVolume()
      }
    }
    const videoStart = (phase) => {
      if (videoEls === null || videoPhase === phase) return
      videoPhase = phase
      videoResetFade()
      for (const key of VIDEO_PHASES) {
        const clip = videoEls[key]
        if (key === phase) clip.setAttribute('data-endfield-video-on', '')
        else clip.removeAttribute('data-endfield-video-on')
        if (key !== phase) {
          try { clip.pause() } catch (e) { /* already gone */ }
        }
      }
      const clip = videoEls[phase]
      /* A loops; C plays ONCE and holds its last frame (the source clip's tail is
         slowed to a stop by design). Hard cuts only — the source player's rule. */
      clip.loop = phase === 'A'
      try { clip.currentTime = 0 } catch (e) { /* not seekable yet */ }
      try {
        const played = clip.play()
        if (played && typeof played.catch === 'function') played.catch(() => { /* autoplay-muted is allowed; ignore */ })
      } catch (e) { /* ignore */ }
      videoSyncMusic()
      if (phase === 'C') videoStartFadeWatch()
      /* Resolve a navigation that arrived mid-transition: B or B_rev now landed on
         its settled phase, so honour the remembered page state. */
      if (phase === 'A' || phase === 'C') {
        const pending = videoPending
        videoPending = null
        if (pending !== null) videoApplyDesired(pending)
      }
    }
    /**
     * Drive the phase machine from the page state.
     *
     * @param desired - 'hero' (new-session page) or 'session' (a conversation).
     */
    const videoApplyDesired = (desired) => {
      if (desired === null) return
      videoDesired = desired
      if (videoWrap === null) return
      /* Same contract as the source player: input during B / B_rev is not lost,
         just deferred until the transition lands. */
      if (videoPhase === 'B' || videoPhase === 'B_rev') {
        videoPending = desired
        return
      }
      if (desired === 'hero') {
        if (videoPhase === 'A') return
        if (videoPhase === 'C') { videoStart('B_rev'); return }
        videoStart('A')
        return
      }
      if (videoPhase === 'C') return
      if (videoPhase === 'A') { videoStart('B'); return }
      videoStart('C')
    }
    const videoSyncFromPage = () => {
      if (!isEnabled() || !isVideoBgOn()) return
      if (videoWrap === null && !videoMount()) {
        videoSyncPanelMarker()
        return
      }
      /* On a first-level panel videoPageState() is null → no phase change; the
         current clip simply keeps playing while the sidebar stays visible. */
      const desired = videoPageState()
      if (desired !== null && desired !== videoDesired) videoApplyDesired(desired)
      videoSyncPanelMarker()
    }
    const videoScheduleSync = () => {
      if (videoRaf !== null) return
      if (typeof requestAnimationFrame !== 'function') { videoSyncFromPage(); return }
      videoRaf = requestAnimationFrame(() => {
        videoRaf = null
        videoSyncFromPage()
      })
    }
    const installVideoObserver = () => {
      if (videoObserver !== null) return
      if (typeof MutationObserver !== 'function' || typeof document === 'undefined' || document.body === null) return
      /* Coalesced to one look per frame: the transcript mutates constantly, and a
         phase only changes on route transitions, so a per-batch query would be
         wasted work. data-phase is watched directly because the root can stay the
         same node across a hero→active swap. */
      videoObserver = new MutationObserver(() => { videoScheduleSync() })
      try {
        videoObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-phase', 'data-global-panel'] })
      } catch (e) {
        videoObserver = null
      }
    }

    const videoDestroy = () => {
      if (videoObserver !== null) {
        try { videoObserver.disconnect() } catch (e) { /* already gone */ }
        videoObserver = null
      }
      if (videoRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(videoRaf)
      videoRaf = null
      if (videoMusicStartupTimer !== null && typeof clearTimeout === 'function') clearTimeout(videoMusicStartupTimer)
      videoMusicStartupTimer = null
      /* videoMusicStartupPending is NOT cleared either: the apply()-time sync can
         destroy when the settings snapshot is still 'loading', and the real mount
         happens after settle. The one-shot startup gate belongs to that mount. */
      videoCancelFadeIn()
      videoMusicStartupGain = 1
      /* Deliberately keep videoMusicStartupFadePending: the first sync of a real
         page load destroys (video still default-off in the 'loading' window), and
         the video then mounts on the settle reconcile. The fade belongs to that
         first music start, not to the transient pre-settle state. */
      videoResetFade()
      videoUnbindUnlock()
      if (videoEls !== null) {
        for (const phase of VIDEO_PHASES) {
          const clip = videoEls[phase]
          try {
            clip.pause()
            clip.removeAttribute('src')
            /* load() releases the decoder/network handle; without it a torn-down
               plate can keep a stream alive in engines that buffer aggressively. */
            if (typeof clip.load === 'function') clip.load()
          } catch (e) { /* already gone */ }
        }
      }
      if (videoWrap !== null && videoWrap.parentNode) videoWrap.parentNode.removeChild(videoWrap)
      if (videoHost !== null && typeof videoHost.removeAttribute === 'function') {
        videoHost.removeAttribute('data-endfield-video-host')
      }
      videoHost = null
      if (typeof document !== 'undefined' && document.documentElement
        && typeof document.documentElement.removeAttribute === 'function') {
        document.documentElement.removeAttribute('data-endfield-video-on')
        document.documentElement.removeAttribute(VIDEO_PANEL_ATTR)
      }
      if (videoAudio !== null) {
        try { videoAudio.loop.pause(); videoAudio.rest.pause() } catch (e) { /* already gone */ }
        videoAudio = null
      }
      videoWrap = null
      videoEls = null
      videoMaskEl = null
      videoPhase = 'idle'
      videoMusicPhase = null
      videoDesired = null
      videoPending = null
      videoAudioBlocked = false
    }

    /** Entry point: called on mount, on every preference reconcile, and from the
     *  page observer when the frame appears late. */
    const syncVideo = () => {
      if (!isEnabled()) {
        videoDestroy()
        return
      }
      /* 主题第一次在这个页面启用 = 插件刚刚启动（与客户端模块何时被 load 无关）。
         必须在 video 开关的 gate 之前 arm：真实页面加载时 apply() 跑在设置
         'loading' 窗口里，第一次 syncVideo 读到的是 schema 默认值（video 关），
         旧代码在这里 destroy 并清掉启动渐强状态，等 settle 后 video 才真正挂上，
         渐强就永远不生效了（用户报「渐强没起作用」的根因）。 */
      videoArmMusicStartupDelay()
      if (!isVideoBgOn()) {
        videoDestroy()
        return
      }
      installVideoObserver()
      if (!videoMount()) {
        videoSyncPanelMarker()
        return
      }
      videoApplyVolume()
      if (!isVideoSoundOn()) {
        if (videoAudio !== null) {
          try { videoAudio.loop.pause(); videoAudio.rest.pause() } catch (e) { /* ignore */ }
        }
      } else {
        videoSyncMusic()
      }
      const desired = videoPageState()
      if (desired !== null) videoApplyDesired(desired)
      else if (videoPhase === 'idle') videoApplyDesired('hero')
      videoSyncPanelMarker()
    }
    /* Let the page observer declared in 16-watermark re-attach the layer as the
       app renders (it already fans out to contour and scroll-anim). */
    videoSyncHook = syncVideo

    /* Exposed for tests: the phase machine and the state readers, so a browser
       test can drive phases by dispatching `ended` without real playback. */
    module.exports.__video = {
      syncVideo,
      videoStart,
      videoApplyDesired,
      videoDestroy,
      videoPageState,
      videoOnFirstLevelPanel,
      videoPhase: () => videoPhase,
      videoFadeFor,
      videoMusicFade: () => videoMusicFade,
      videoStartFadeWatch,
      isVideoBgOn,
      isVideoSoundOn,
    }

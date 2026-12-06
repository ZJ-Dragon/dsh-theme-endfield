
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
    const videoApplyVolume = () => {
      if (videoAudio === null) return
      const volume = Math.min(1, Math.max(0, readAudioVolume() / 100))
      try {
        videoAudio.loop.volume = volume
        videoAudio.rest.volume = volume
      } catch (e) { /* older engines: volume write is harmless to skip */ }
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
    /* One place that maps a phase to the music transport, so video and sound can
       never disagree. Hard cuts, no crossfade — the source's own rule. */
    const videoSyncMusic = () => {
      const audio = videoEnsureAudio()
      if (audio === null) return
      videoApplyVolume()
      if (!isEnabled() || !isVideoSoundOn() || videoWrap === null) {
        audio.loop.pause()
        audio.rest.pause()
        return
      }
      if (videoPhase === 'B') {
        audio.loop.pause()
        try { audio.rest.currentTime = 0 } catch (e) { /* not seekable yet */ }
        videoTryPlay(audio.rest)
      } else if (videoPhase === 'C') {
        audio.loop.pause()
        if (!audio.rest.ended) videoTryPlay(audio.rest)
      } else if (videoPhase === 'B_rev') {
        audio.rest.pause()
        try { audio.loop.currentTime = 0 } catch (e) { /* not seekable yet */ }
        videoTryPlay(audio.loop)
      } else if (videoPhase === 'A') {
        audio.rest.pause()
        videoTryPlay(audio.loop)
      }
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
      if (phase === 'B') videoStart('C')
      else if (phase === 'B_rev') videoStart('A')
    }
    const videoStart = (phase) => {
      if (videoEls === null || videoPhase === phase) return
      videoPhase = phase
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
      if (videoWrap === null && !videoMount()) return
      const desired = videoPageState()
      if (desired !== null && desired !== videoDesired) videoApplyDesired(desired)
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
        videoObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-phase'] })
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
      if (videoAudio !== null) {
        try { videoAudio.loop.pause(); videoAudio.rest.pause() } catch (e) { /* already gone */ }
        videoAudio = null
      }
      videoWrap = null
      videoEls = null
      videoMaskEl = null
      videoPhase = 'idle'
      videoDesired = null
      videoPending = null
      videoAudioBlocked = false
    }

    /** Entry point: called on mount, on every preference reconcile, and from the
     *  page observer when the frame appears late. */
    const syncVideo = () => {
      if (!isEnabled() || !isVideoBgOn()) {
        videoDestroy()
        return
      }
      installVideoObserver()
      if (!videoMount()) return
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
      videoPhase: () => videoPhase,
      isVideoBgOn,
      isVideoSoundOn,
    }

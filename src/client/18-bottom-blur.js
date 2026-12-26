    /* ---------- 会话底部渐变模糊（01 主题 › 底部渐变模糊） ----------
       在会话页底部（输入框 composer 卡 + 下方「x 轮 x 步 / token/s / 缓存命中」
       信息栏）背后加一层自上而下渐强的高斯模糊，让对话内容在接近输入区时逐渐虚化，
       避免与输入框和信息栏抢视觉焦点。

       WHY A SEPARATE, DEFAULT-OFF SWITCH: the layer is a real backdrop-filter layer
       (the blur samples moving content — and video when the video background is on);
       low-power machines should be able to keep the faster, plain surface. So the
       host preference ships '0' (same opt-in posture as the other expensive effects),
       and the stylesheet only paints the layer when <html> carries this attribute.

       The layer is a ::before on the host's own composer seat (sticky/absolute at the
       bottom, z-index 9): absolute inset anchored to the bottom, z-index -1 inside the
       seat's stacking context, so it sits ABOVE the conversation content and BELOW
       the card and dock. It is taller than the seat (64px lead-in) and masked with a
       top→bottom transparent→opaque gradient — the Gaussian blur grows stronger
       toward the bottom edge. The host's own opaque composerSeat paper gradient is
       cleared while the feature is on (CSS), otherwise that solid fill would hide
       the blur in normal (non-video) mode. */
    const BOTTOM_BLUR_KEY = 'dsh-theme-endfield-bottom-blur'
    const isBottomBlurOn = () => prefsGet(BOTTOM_BLUR_KEY) === '1'
    const syncBottomBlur = () => {
      if (typeof document === 'undefined' || !document.documentElement || document.body === null) return
      const root = document.documentElement
      if (typeof root.setAttribute !== 'function' || typeof root.removeAttribute !== 'function') return
      if (isEnabled() && isBottomBlurOn()) root.setAttribute('data-endfield-bottom-blur', '')
      else root.removeAttribute('data-endfield-bottom-blur')
    }

    `)
      syncRadiusMode()
      syncGlass()
      syncPaletteClass()
      /* 颜色微调 rides the same mount: the token halves are already in the layer
         applyTokenLayer() just registered, and this writes the stylesheet halves
         (accent family, caret, focus ring, decor) as inline properties. Removing
         them on unmount is what hands every role back to the palette. */
      tuneMounted = true
      syncTune()
      syncVideo()
      /* 审批弹窗形态 is an attribute on <body>, so it belongs to the same
         mount/unmount pair as the class flips above. */
      syncApprovalMode()
      /* 底部渐变模糊: an <html> attribute gate; CSS only paints while it is set. */
      syncBottomBlur()
    }

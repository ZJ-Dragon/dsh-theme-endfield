# media/ — 视频背景素材

这些文件不是手绘图，也不是本项目原创的音乐/画面：它们是仓库作者的另一个项目
[`Perses/EndFieldLOGIN`](https://github.com/ZJ-Dragon/dsh-theme-endfield)（本地路径
`/Users/zenux/DeepSeek Harness/Perses/EndFieldLOGIN`）中对《明日方舟：终末地》登录界面录屏与
登录音乐的再编码产物，用作 DSH 主题的**第二种背景**（与等高线、背景水印互斥）。

| 文件 | 内容 | 源 |
| --- | --- | --- |
| `video/A.mp4` | 蹲下挠头，14.4s，循环 | `output/video/A.mp4`（1.05–15.42s） |
| `video/B.mp4` | 起身，2.87s，播一次 | `output/video/B.mp4`（37.90–40.73s） |
| `video/B_rev.mp4` | 起身倒放，2.87s，回到 A | `output/video/B_rev.mp4`（B 的 `reverse`） |
| `video/C.mp4` | 走路，35.2s，播一次停在末帧 | `output/video/C.mp4`（40.73s 起，尾段 -log 减速） |
| `audio/loop.m4a` | 源曲 [0, 27.540833s)，A 段循环 | `output/audio/music_loop.flac` |
| `audio/rest.m4a` | 源曲 [30.1s, 末]，B 起播、C 续播 | `output/audio/music_rest.flac` |

重编码命令与实测体积见 [docs/engineering-notes.md](../docs/engineering-notes.md#视频背景把-endfieldlogin-的点击状态机改写成页面相位机2026-12-06)。
`scripts/` 里没有构建步骤：这些文件是**提交进仓库的产物**，不随 `npm run check` 重新生成
（源素材不在本仓库，重编码需要 ffmpeg）。

**授权**：画面与音乐的权利属于游戏权利方；本目录仅为个人主题的本地素材，**不属于本项目的 MIT
覆盖范围**，也没有随本项目对外授权。分发或商用前请替换或移除。

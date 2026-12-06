# 发版流程（维护者）

每完成一轮任务，**同时**把代码推到 GitHub、把包发到 npm。下面是这个仓库的实际流程
（2026-12-06 起）。

## 硬性前提

1. **npm 账号**：`zenux`（包名 `@zenux/dsh-theme-endfield`，scope 就是账号本身）。
2. **npm 2FA 是 `auth-and-writes`**：每次 `npm publish` 都需要一次性密码/安全密钥审批。
   - 非交互终端（CI、后台 job、管道）下 npm 无法发起审批，只会直接报 `EOTP`；
   - 必须在真实终端（或伪终端）里发布，npm 会打印
     `https://www.npmjs.com/auth/cli/...`，浏览器里用安全密钥/通行密钥批准即可；
   - 没有可用的 Automation/Bypass-2FA token（账号里现存的 granular token
     `bypass_2fa: false`；npm 已收紧 bypass token，2027-01 起连直接发布也会取消）。
   - 以后若想完全免交互，可给包配置 **Trusted Publisher（OIDC）**：npm 包
     Settings → Trusted Publisher → GitHub Actions（`ZJ-Dragon` /
     `dsh-theme-endfield` / `publish.yml`，允许 npm publish），之后推 `v*` tag 由
     `.github/workflows/publish.yml` 自动发布（含 provenance）。
3. **版本号**：`package.json` 的 version 必须是这轮要发布的新版本（不接受同版本重复发布）。

## 一轮任务的固定步骤

1. **收尾实现**：功能/修复 + 对应测试都完成（新行为必须有测试；UI 改动过样式表的要
   bump `SHEET_MARKER`）。
2. **重建产物**：`node scripts/build-host.js && node scripts/build-client.js`
   （以及 `build-sound` / `build-font` 若源码改了它）；四个 `--check` 必须绿。
3. **全量门禁**：
   ```bash
   node .github/scripts/syntax-check.js
   node scripts/build-host.js --check
   node scripts/build-client.js --check
   node scripts/build-contour-worker.js --check
   node check.js && node selftest.js
   node .github/scripts/whitespace-check.js
   node .github/scripts/package-check.js
   npx js-yaml@4 cordis.patch.yml > /tmp/patch.json && node .github/scripts/check-patch-yml.js /tmp/patch.json
   CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node .github/scripts/run-tests.js test:ci
   ```
4. **版本号 + 提交**：
   - `package.json` 的 version +1（如 1.2.27）；
   - 提交分为「功能提交」和「chore(release): vX.Y.Z」两个 commit（便于回溯）；
   - `git push origin main`。
5. **发 npm**（在真实终端里，前台运行以便 npm 弹出审批）：
   ```bash
   cd <repo>
   npm publish            # publishConfig.access=public，无需 --access
   ```
   浏览器弹出 `npmjs.com/auth/cli/...` 时用安全密钥批准；成功后核对：
   ```bash
   npm view @zenux/dsh-theme-endfield version dist-tags
   ```
6. **GitHub 侧**：push 的 commit 就是发布记录；如果这轮要留 Release，可以
   `git tag vX.Y.Z && git push origin vX.Y.Z`。注意：在 Trusted Publisher 配好之前，
   **不要**推 tag —— `publish.yml` 会尝试 OIDC 发布并失败（red CI）。
7. **记忆**：把版本、变更要点、发布结果写进 `~/.dsh/memory`（details + daily）。

## 安装/升级

```bash
dsh plugin --profile web add @zenux/dsh-theme-endfield
# 已安装：升级到 latest
dsh plugin --profile web update @zenux/dsh-theme-endfield
```

本机 desktop profile 用 `link:` 指向本 checkout（便于边改边测），因此本机发版后只需
重启 DSH 重新加载；远端用户则走上面的 `add/update`。

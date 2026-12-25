# 维护与版本适配

一句话：**DSH 升级不是“装上去试试”，而是一张有先后顺序的核对表**。本页记录插件跟版时实际走过的检查项，以及每一项能证明什么、不能证明什么。

## 核对表

按顺序做，前一项不通过就不要进下一项。

| # | 检查 | 命令 | 通过标准 |
|---|------|------|----------|
| 1 | 组合配置能解析 | `dsh --profile <p> --dump-config` | exit 0；`permission` 段的预设名/沙箱/审批是预期值；`readwrite-gate` 段含 `levels`、`presetLevels`、插件全部 inject 到的服务都在 |
| 2 | 插件能激活 | 同一 profile 换端口冷启动 | 日志里**没有** `did not activate`、`pending (waiting for service: …)`、`composed … match no preset` |
| 3 | 客户端能送达 | 用带 token 的地址取 boot 页，`grep readwrite-gate/client.js` | boot 载荷里出现本插件的 `client.js&rev=…` |
| 4 | 座位仍由本插件接管 | `cordis_inspect_query` → `client Slots listSubTree {root:'conversation.input.permission'}` | occupants 里有本插件的 `{priority:-1, active:true}`，自带控件为 `active:false` |
| 5 | 宿主契约没改名 | `host Service listService` | `permissionPresets`、`sandboxPolicy`、`tools`、`commands`、`userQuestions`、`systemPrompt` 都在；比对 `current`/`catalog`/`resolve` 的签名 |
| 6 | 测试跟着版本 | `AP_DSH_DIR=<checkout> npm test` | 十套全过；`check-seat` 不再解析宿主包时应显式失败而不是静默跳过 |
| 7 | 新增断言能鉴别 | 手工改坏被锁的行为 | 只有目标断言变红，恢复后重新全绿 |

第 2 项要用**隔离端口**的临时 profile，不要动用户正在用的那个：宿主半只在启动时加载，重启用户实例会打断会话。

## 每项证据能证明什么

| 证据 | 能证明 | 不能证明 |
|------|--------|----------|
| 文件 md5 与工作副本一致 | 装的是这份代码 | 这份代码能跑 |
| 安装目录 mtime 早于进程启动时间 | 进程读到了这份文件 | 插件已激活（还可能是依赖服务缺失） |
| `--dump-config` 通过 | 补丁语法与合并顺序正确 | 运行时构造成功 |
| 冷启动无报错 | 整套组合能构造 | 浏览器里的控件真的渲染了（要看第 3、4 项） |
| boot 页含 `client.js&rev=` | 客户端半被预加载 | 模块执行没抛错（要看界面或探针） |
| 座位 occupants | 注册成功、优先级正确 | 组件渲染成功（error boundary 会吞掉渲染期异常） |

最后一行是这套文档里最贵的教训：**注册成功不等于渲染成功**。控件在渲染期抛错会被 slot 的 error boundary 静默卸载，用户看到的是“这里什么都没有”。

## 版本特有的坑

### `0.3.0-rc.5`

- **slot 核心换了文件**：`@deepseek-ai/dsh-client-ui-slots/lib/client.js` 才有座位规则和“同优先级抛错”的错误文案，`lib/index.js` 只是空的宿主入口。`check-seat.mjs` 先读 `lib/client.js`，不要误把空入口当成宿主没有规则。该包的权限字形表现在每档含菜单和触发器两个图标，断言要按图标族计数而不是按出现次数。
- **环境变量兜底回到 `workspace-write`**：`DSH_PERMISSION_MODE` 缺省时沙箱为 `workspace-write`，审批为 `ask`；读取路径以 `dsh-sandbox-policy` 为主。若用环境变量测试完全访问，仍须同时检查预设表能否匹配组合默认值。
- **默认持久化是插件行为**：`grantPersistence` 缺省为 `profile`，使用当前 profile 的 `readwrite_gate_grants` 域。升级后先按[授权存储维护](grant-storage.md)核对后端边界；无法确认时在 profile 配置 `grantPersistence: memory`。面板和 `[persist: …]` 标记会显示降级或故障。
- **`user/message` 以 `source.kind` 区分来源**：只有 `source.kind === 'user'` 的文本块触发引用自动加入；合成注入和日志回放不触发。引用解析使用 `session/event` 的实时事件，不读取会话日志。

### `0.2.2-rc.5`

- **环境变量兜底改了**：`DSH_PERMISSION_MODE` 缺省值从 `workspace-write` 变为 `danger-full-access`，审批随之为 `never`。补丁里“完全访问”的审批表达式必须与宿主同源，否则组合出的 `(sandbox, approval)` 与任何预设都不匹配，`dsh-permission-presets` 直接拒绝构造，日志为 `permission: composed sandbox and approval defaults match no preset`，并且**权限服务与本插件一起不激活**。
- **新增保留预设**：`auto`（自动审查，实验性，无沙箱）与派生状态 `custom`（沙箱/审批不匹配任何预设）。`auto` 由补丁映射到 `full-access` 并带 EXP 徽标；`custom` 故意不映射，按全拒处理，拒绝文案会点名“未映射”。
- **slot 核心不再单独发包**：座位规则编译进 `dsh-web-frontend` 的 dist，`check-seat.mjs` 解析不到 `dsh-client-ui-slots` 时要改读前端包，不能当成“宿主没有这条规则”。
- **多帧 zstd 会话日志**：Node 的 `zstdDecompressSync` 只解第一帧，日志取证基本不可用；别再在这上面耗时间，改用界面自报或探针。

### `0.2.1-alpha.1` 及更早

- 预设 `derive()` 在 `state.preset` 失配时取**第一个** knob 相同的预设，历史上三档都是 `read-only + ask`，会出现“显示无权限但实际不是”。现在各档 knob 已互不相同，但旧 profile 可能仍留着重复的预设覆盖段。

## 升级到新 DSH 的操作顺序

```bash
# 0. 备份插件目录（每轮改动前一份，时间戳命名）
cp -a <repo> <repo>-backup-$(date +%Y%m%d-%H%M%S)-<round>

# 1. 看组合配置（先确认它能不能被解析）
<dsh-dir>/node_modules/.bin/dsh --profile <p> --dump-config | sed -n '/id: permission/,/id: readwrite-gate/p'

# 2. 隔离端口冷启动，看激活错误
<dsh-dir>/node_modules/.bin/dsh --profile <p> --port 10999 --no-open

# 3. 跑测试（显式指定对照的 DSH）
AP_DSH_DIR=<dsh-dir> npm test
```

第 2 步的进程看完就杀，别留在后台。

## 装到用户 profile 时的两种路径

1. **正常路径**：让 DSH 的插件管理功能安装；或 `dsh plugin --profile <p> add dsh-readwrite-gate`（该子命令把参数转给 pnpm）。发布新版本后重装即可。
2. **npm 被 peer 冲突挡住时**：profile 里有其他插件固定了不同版本的 `@deepseek-ai/*` 时，`npm install` 会 `ERESOLVE` 退出。此时用 `rsync -a --exclude .git --exclude node_modules <repo>/ <profile>/node_modules/dsh-readwrite-gate/` 覆盖已安装目录，再确认 `node_modules/dsh-readwrite-gate/package.json` 的版本号是目标版本。
   - 这只是临时对齐：`npm install`、`npm ci` 或插件管理器的重装都可能把它换回仓库版本。
   - 覆盖后必须核对四个运行文件的 md5 与仓库一致（`client.js`、`index.js`、`references.js`、`cordis.patch.yml`），否则“我改了但它没生效”会再次发生。

## 发版

1. `package.json` 版本号 + `CHANGELOG.md` 新增段落（Added / Changed / Fixed，必要时 Docs）。
2. `node --check` 逐个改过的 JS，再 `npm test`（默认的 `AP_DSH_DIR` 已按“最新安装版本优先”解析）。
3. 提交信息写清“为什么”，不只写“改了什么”。
4. 需要用户操作的部分（重启、刷新、重新授权）写进发布说明：**客户端半刷新页面即可，宿主半必须重启 Harness**。
5. 从独立副本打包，不要在 `link:` 安装的目录里 `npm pack`——历史上有一次因此把 profile 依赖改成了 `file:….tgz` 并把 bundle 踢出列表。

## 回滚

- 代码：`git checkout <commit> -- <files>`，或从当轮备份目录 `cp -a` 回去。
- 配置：`cordis.patch.yml` 的预设表是整体替换，回滚时要连同 profile 里的重复覆盖段一起对照，只回滚一边会得到“名字对了、沙箱不对”的混合状态。
- 授权数据：默认存在当前 profile 的授权存储域，设置 `grantPersistence: memory` 时只在内存里；恢复、撤销和回滚见[授权存储维护](grant-storage.md)。

## 已知的环境陷阱

| 现象 | 原因 | 处理 |
|------|------|------|
| 重启后行为没变 | 宿主半只在启动时加载 | 确认进程启动时间晚于文件 mtime |
| 刷新后界面没变 | 浏览器保留了旧模块 | `Ctrl+Shift+R`；确认 `dsh-client-hmr` 在跑 |
| 权限控件位置空白 | 渲染期异常被 error boundary 吞掉 | 现版本会显示「权限控件不可用（缺少 …）」；按提示补契约 |
| 显示「权限未就绪」 | 会话还没发布 `permissions` 投影 | 通常是宿主半没激活（回到第 1、2 项）；不是“正在加载”的常态 |
| 预设名还是旧的 | profile 里另有 `- id: permission` 覆盖段 | `--dump-config` 对照，两处同步或删掉 profile 那段 |

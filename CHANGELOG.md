# Changelog

公开仓库：<https://github.com/kerzeftu/dsh-readwrite-gate>（MIT）。

## 1.9.0 — 2026-12-26

### Added
- 从“无权限”切回其他权限档位时，尚未开始的会话自动恢复进入“无权限”前的代理预设（依次取实际组合的预设、会话记录、部署默认预设）。仅当会话当前仍是 Chat 时恢复，不覆盖用户期间手动选择的预设；已经开始的会话受宿主 `agent-preset/locked` 约束保持原状。
- `test/check-chat-default.mjs` 补充离开无权限后的恢复、部署默认回退、实际组合预设优先、手动选择保护、锁定拒绝、重复无权限事件更新恢复目标及并发切换等用例。

### Docs
- 双语 README、项目概览、权限档位与级别、配置文档补充切回其他档位时自动恢复代理预设的说明和已开始会话的限制。

## 1.8.0 — 2026-12-26

### Added
- “无权限”档位下，新建且尚未开始的会话自动切换到 Chat 代理预设（`chat`）。切换由宿主 `agentPresets.select` 完成并受其锁定规则约束：已经开始的会话保持原预设，委派子会话由派发任务决定，其他档位不自动切换；缺少代理预设服务或切换被拒绝时静默跳过，不影响权限切换本身。
- 新增 `test/check-chat-default.mjs` 并纳入 `npm test`，覆盖无权限自动切换、其他档位隔离、已记录 Chat、已开始会话锁定、并发事件合并、子会话/已销毁会话/缺少服务等边界。

### Docs
- 双语 README、项目概览、权限档与级别文档补充无权限档位的默认 Chat 代理预设说明。

## 1.7.0 — 2026-12-26

### Added
- 新增 `request_access` 工具：模型在可能触发授权弹窗的越界读取或修改前，先提交 `kind`（`read` / `write`）和给用户看的 `reason`。理由按调用者和类型排队，一条理由只消费于下一次对应类型的授权弹窗，并以转义后的字面文本显示在弹窗里。缺少理由的越界访问直接拒绝（`reason-required`），并提示模型先调用 `request_access`；该工具只提交理由，不授予权限。
- 权限提示词补充申请理由流程；授权说明、架构文档和双语 README 同步更新。

### Fixed
- 包管理器命令改为只读子命令白名单：`npm run/test`、未知子命令和脚本执行等一律按 run 目录或前缀目录的 opaque 写处理；`npm pkg` 仅 `get`、`npm version` 仅不带参数时视为只读。
- `git` 改为只读子命令白名单，其余子命令（含带 `--output` 的读取命令）按写处理；`directoryOf` 保留 Windows 盘符根尾分隔符。
- 授权存储加载失败后允许重试；保存失败不再阻断已加载状态；规范路径缓存改为只在当前事件循环轮次内有效；授权请求 ID 改用 v2 JSON 载荷，避免路径中的分隔符破坏解析，同时兼容旧格式。
- 级别表未写 `readScope` / `writeScope` 时，按级别回退范围（`full` 为任意路径，其余为工作区），避免未映射字段导致策略意外放行。
- 客户端仅在目录列表为空时使用兜底选项，不再把已下架预设拼回列表；Windows 路径行保持本平台分隔符；目录选择器的返回值正确透传。

## 1.6.3 — 2026-12-26

### Changed
- composer 中的「额外可读写文件」触发器保留纯图标，并在文件夹右下角显示额外路径数量角标（等宽数字，0 也显示）；文件夹图标略放大到 16px。

## 1.6.2 — 2026-12-26

### Changed
- 面板中的两个框标题改为「额外可读文件/目录」「额外可写文件/目录」（加号菜单入口同步为「额外可读文件/目录」），英文对应改为 files/folders。
- 删除面板里的长段权限说明小字，并让面板标题「额外可读写文件」及其计数与下方读/写卡片的标题、计数左右对齐。
- composer 中的「额外可读写文件」触发器去掉可见文字标签与计数，只保留文件夹图标（计数仍在展开面板标题里）；`title` 与 `aria-label` 继续提供完整名称。

## 1.6.1 — 2026-12-26

### Fixed
- 修复 DSH `0.3.0-rc.5` 下“额外可读文件”按钮不从 composer 显示的问题：该版本把会话状态存储注册为嵌套服务 `uiSession.sessionStatus`，并强制校验服务注入声明；插件的右侧文件控件直接读取 `ctx.uiSession?.sessionStatus` 时抛出 `cannot get property "uiSession.sessionStatus" without inject`，被 slot error boundary 吞掉后整个控件空白。现在改由 `ctx.get('uiSession.sessionStatus')` 安全读取，旧版 `uiSession.sessionStatus` 属性保留回退，同时不把该嵌套服务列为顶层硬依赖，兼容 `0.2.2-rc.5` 等旧版本。
- `test/check-panel.mjs` 新增回归模拟：按 `0.3.0-rc.5` 的注入守卫构造假 `uiSession`，直接读取嵌套属性会使测试失败；并校验该服务通过 `ctx.get` 读取且不在顶层 inject 硬依赖中。

## 1.6.0 — 2026-12-26

### Added
- 用户消息中用 `@` 引用已存在的文件或目录时，自动把该路径加入本对话的只读列表；目录引用记为目录授权。缺失的路径、普通文本路径和非用户来源的消息不会自动授权。
- “额外可读写文件”面板中，只读行新增“加入可写”按钮：一键把该路径加入写列，保留原读行；写入期间按钮禁用并显示“正在加入…”，失败时保留重试入口并显示原因。
- 新增 `check-references.mjs` 测试套件，并扩充面板与宿主存储测试，覆盖引用自动授权、一键加入可写、默认持久化与降级提示。

### Changed
- 额外可读写列表默认保存到当前 profile 的授权存储域（`readwrite_gate_grants`），原对话重启后可恢复；设置 `grantPersistence: memory` 可退回仅本次运行。历史配置名 `protected-backend` 仍被接受，含义与 `profile` 相同。
- `/access-allow list` 增加 `[persist: <mode>]` 标记，面板显示存储位置、降级为内存或存储故障的提示。
- 适配 DSH `0.3.0-rc.5`：`check-seat.mjs` 兼容其 `dsh-client-ui-slots/lib/client.js` 位置和每档菜单/触发器双图标；0.2.x 的检查路径保持不变。

### Docs
- 更新配置、授权、存储维护与界面文档，说明默认持久化、内存退出方式、引用自动授权和“加入可写”按钮。

## Unreleased

### Docs
- 新增[维护与版本适配](docs/maintenance.md)：升级 DSH 的核对表、每项证据能证明与不能证明什么、`0.2.2-rc.5` 特有的坑（环境变量兜底、`auto`/`custom`、slot 核心并入前端包、多帧 zstd 日志）、用户 profile 的两种安装路径与回滚。
- 排障文档补充：控件空白（渲染期异常被 error boundary 吞掉）、`composed sandbox and approval defaults match no preset`、profile 里 `npm install` 被 peer 冲突挡住时的覆盖同步法。
- 测试文档与 `check-seat.mjs` 的 DSH 对照目录改为“已安装版本中最新优先”，不再写死 `0.2.1-alpha.1`。

## 1.5.2 — 2026-12-11

### Fixed
- 修复 `0.2.2-rc.5` 下 composer 里权限控件整个消失的问题：控件的两个注入钩子（`useProjection`、`usePermissionCatalog`）缺少任一个时，旧代码在渲染期抛 `TypeError`，被 slot 的 error boundary 静默吞掉，座位变成空白。现在先检查注入面，缺失时渲染一行红色提示并点名缺的是哪个契约，不再空着。
- 会话尚未发布 `permissions` 投影时不再直接返回 `null`，改渲染“权限未就绪”占位（`pending`），把“暂时没有投影”和“插件坏了”区分开。


## 1.5.1 — 2026-12-11

### Added
- 适配 DSH `0.2.2-rc.5`：选择器新增宿主自带的“自动审查”（`auto`）与“自定义”（`custom`）两档。`auto` 映射到完全访问（预设表里它本就是“无沙箱 + 同模型审查”，审批仍为每次确认），并配 EXP 徽标与独立的风险确认文案；`custom` 不在级别表中，一律 fail-closed 拒绝，并在拒绝文案与 `/access-allow list` 里说明“未映射”。
- 新增 `presetLevels.auto: full-access` 配置项，部署者可用它改变自动审查档的映射；`custom` 故意保持未映射。

### Changed
- `/access-allow list` 的状态行与拒绝原因补上未映射说明，便于用户看出“我选的档位插件不认识”。
- 自测套件可用 `AP_DSH_DIR` 指定被测 DSH 目录（默认 `0.2.2-rc.5`）；`check-seat.mjs` 按 pnpm 布局解析宿主包，字形表断言改为按宿主实况（rc.5 为 4 项、含 `auto`）判定。
- README 兼容表把 `0.2.2-rc.5` 列为主力验证版本，`0.2.1-alpha.1` 标注为仍受支持。

### Fixed
- 修复在 `0.2.2-rc.5` 下无法启动的核心问题：`0.2.2-rc.5` 把 `DSH_PERMISSION_MODE` 的兜底值改为 `danger-full-access`（审批 `never`），而补丁里的“完全访问”仍按旧兜底 `workspace-write` 推导审批；组合出的沙箱/审批与任何预设都不匹配，`dsh-permission-presets` 直接拒绝构造（日志：`permission: composed sandbox and approval defaults match no preset`），权限服务与本插件都不激活。现在补丁的审批表达式与部署侧同一兜底，未设环境变量时正确推导为“完全访问”。
- 修复三处先于本次适配就存在的测试陈旧失败：`check-seat.mjs` 写死旧座位 id `access-permission-files` 与旧宿主路径（现为 `readwrite-gate-files`、按版本解析）；`check-visual.mjs` 写死旧 palette id；`check-gate.mjs` 的子会话缺 `origin: 'subagent'`，导致“委派继承父授权”用例长期红。
- 修复 `levelStatus` 在未映射预设下先命中 `no-access` 名称、看不到“未映射”提示的问题。

## 1.5.0 — 2026-12-02

### Added
- 新增按原对话持久化长期授权、手动白名单和撤销的选项。默认仍使用内存；只有部署者确认 Harness 后端受保护后才启用。拒绝和“仅一次”不保存。
- 新增 Linux、Windows、macOS 的存储兼容性测试，覆盖三个 DSH 版本及独立进程重启后的恢复与撤销。

### Changed
- 调整“无权限”“工作区内读写”“只读”的模型提示：优先使用已有权限，仅在任务确实需要时申请最小读写权限。临时目录和沙箱权限规则不变。

### Fixed
- 修复 Windows 上解析不存在的授权目标时把盘根误当成盘符相对路径的问题；授权与撤销使用相同的真实路径解析。

## 1.4.1 — 2026-11-19

### Fixed
- 修复子 shell、命令替换和括号组里切换的目录、设置的变量影响外层命令的问题。
- 修复条件命令不区分 `cd` 成败的问题：`&&` 只看成功后的命令，`||` 使用原目录，分号或换行接续时两种目录都检查。
- 修复管道两侧互相传递目录的问题。
- 修复 Python heredoc 的路径不按解释器调用目录解析的问题，包括 `cd … && python3 …` 写在同一行的情况。

### Changed
- 调整脚本判定：内联脚本运行中切换目录，或从环境变量、标准输入、路径拼接取得目标时，受限档位说明无法确定访问目标并拒绝，不再按脚本启动目录放行，也不再请求针对猜测目录的授权。命令中能读到的绝对路径仍照常判定。
- 调整写法要求：依赖“换行开头、上一行 `cd` 一定成功”的命令需改用 `&&` 连接。

### Added
- 新增授权提示中的触发原因、判定路径、工作区和相对路径起始基准；无法完整识别命令目标时，说明实际范围不止列出的路径。

## 1.4.0 — 2026-11-15

### Changed
- 路径判定改为“先归形态、再折叠”的单一模型（`classifyPathForm` / `foldPath`）。共享根以
  `server\share` 为锚，`..` 不能退到共享之外；盘符路径最多退到盘根；带锚点的相对 Windows 路径
  借基准路径的盘符或共享根补齐。
- `file:` URL 只有一个解码入口（`fileUrlPath`）：支持 `file:///C:/…`、`file://server/share/…`、
  `localhost` 与百分号转义。手动输入路径复用同一入口，面板与闸门不再可能给出两种路径。

### Fixed
- POSIX 上反斜杠不再被当分隔符：`/etc\passwd` 不会被读成 `/etc/passwd`，`/home/user/a\b` 仍是一层目录。
- 设备路径（`\\?\C:\x`、`\\.\PhysicalDrive0`）与盘符相对路径（`C:work`）不再被当成普通相对路径，
  统一拒绝并给出原因（`device-path` / `drive-relative`）。
- 临时区在原生 Windows 上只认 `os.tmpdir()`，不再因为字面量 `/tmp` 而放行一个不存在的位置。
- `canonicalPathOf` 的父目录回退同时认 `/` 与 `\`；缓存加 2 秒过期，链接改指后不会一直用旧答案。

### Added
- `test/check-paths.mjs`：跨平台的纯词法路径用例（形态、文件 URL、折叠、包含、拒绝原因、POSIX 反斜杠），
  已加入 `npm test`。

## 1.3.1 — 2026-11-15

### Fixed
- 授予目录后「额外可读写文件」的计数不再等到点开面板才更新。此前的刷新只依赖 `userQuestions`
  投影，而该投影从 `tool/call` 与 `tool/result` 折叠——插件的授权页走的是问答服务直调，
  不产生这两个事件，计数因此停在旧值。现在改为订阅会话状态：授权页是 pending interaction，
  应答后该标记消失即重读列表，回合由运行转结束时也重读；读取有节流，其余状态变化不触发。
  不新增定时器，空闲时没有请求，也不会往会话日志写事件。

### Changed
- 客户端注入增加 `uiSession`（只读取 `sessionStatus`），`conversation.input.right` 的注入项增加
  `statusStore`。

### Docs
- `docs/build-refresh-and-portability.md` 增加实施记录：为什么否决周期读取（命令执行会写
  `command/run`/`command/done`）与为什么不能自建推送事件，以及阶段一最终采用的边沿触发方案。

## 1.3.0 — 2026-11-15

### Added
- `LICENSE`：MIT。`package.json` 补 `license`、`engines.node >= 22`、`keywords`，`files` 收录 `LICENSE`。
- 文档中的本机绝对路径全部替换为占位符（`<repo-path>`、`<profile-dir>`、`<dsh-dir>`、`~`），
  测试夹具路径改为与具体机器无关的形式。
- README/配置文档标明已测试版本：DSH `0.2.1-alpha.1`（主力）与 `0.2.2-rc.3`（组合配置+启动验证）。

### Changed
- 插件改用正式名 `dsh-readwrite-gate`（显示名「司门」）：`package.json` 的 `name`、
  `cordis.patch.yml` 的 `- id: readwrite-gate`、客户端模块 id、日志前缀、授权页问题 id、
  座位注册名与 `conversation.input.right` 控件 id 一并更新。**改客户端模块 id 必须重启
  Harness**——只刷新页面会让宿主注册表仍按旧 id 查找，客户端半静默不注册、界面回退到
  宿主自带控件（新增两档因此没有图标）。
- 六套自检从开发目录迁入 `test/`：路径由 `import.meta.url` 推出，夹具改用仓库内 `test/fixtures/`
  （已进 `.gitignore`），宿主相关用例可用 `AP_DSH_DIR` 指定 checkout、缺失时自动跳过；新增
  `test/run-all.mjs` 与 `npm test` 一次跑完七套。`LICENSE` 署名改为 `kerzeftu`，`package.json` 补 `author`。

### Fixed
- `isUrlLike()` 把 `file://…` 也当远程地址，导致 `curl file:///etc/passwd` 这类本地读取在判定里“不涉及路径”；
  现在 `file://` 归为本地路径，只有其他 scheme 才算地址。随包 `test/delegation.test.mjs` 的对应断言同步更新
  （此前该断言锁的是旧行为，跑 `node test/delegation.test.mjs` 会失败）。

### Docs
- 新增 `docs/`：总览、架构、档位与范围、路径判定、授权、界面、配置、开发、测试、排障十份职能文档，
  外加六条设计决策（ADR）与历史归档；`docs/README.md` 是文档地图。
- 根 `README.md` 改为入口：五档表、安装、`/access-allow` 速查、文档索引、已知边界。
- 早期方案草稿移入 `docs/history/`，拆分前的 README 快照一并留档。
- `package.json` 的 `files` 增加 `CHANGELOG.md` 与 `docs`。

## 1.2.0 — 2026-11-15

### Added
- 「工作区内读写」（preset `workspace-access`）与「工作区内编辑」（preset `workspace-write`）两档改名，图标互换；`/tmp` 与 `os.tmpdir()` 默认视为内部路径（平台沙箱本来就允许写），不再逐次弹授权页。
- 权限菜单与「切换到完全访问」确认弹窗改用宿主原版材质（`--dsw-menu-surface-fill`、`--dsw-menu-backdrop-filter`、`--dsw-elevation-prominent`、`--dsw-alias-bg-layer-2`、`--dsw-alias-bg-mask-1`），确认弹窗补齐焦点环、Esc、遮罩点击、原版感叹号与按钮规格。

### Fixed（发布前 review 的修复）
- 路径识别：裸文件名（`cat secret`）按路径处理；前置赋值（`X=/etc/passwd; cat "$X"`）、`dd if=`、`curl file:///…` 计入读；`cp src dst` 只把最后一个操作数当目标；选项值（`-n`、`--max-count` 等）不再被当路径。
- 工具调用：`glob {}`/`grep {pattern}` 缺省搜索目录即工作区根；`present { files: [{ path }] }` 等嵌套路径会被提取；空路径的读调用不再直接放行。
- 相对路径不再被 `/tmp` 吸收：先按请求的 `workdir`/`cwd` 定位成绝对路径，再判定临时区与工作区；路径做 `realpath` 折叠，工作区内软链指向区外时按区外处理；POSIX 下反斜杠不再当分隔符。
- 授权等待期间把级别降到「无权限」（或把该族收窄）时，回答「仅一次」也不再放行。
- 删除只读授权不再抛 `TypeError: Cannot set properties of undefined (setting 'write')`。
- 客户端：projection 迟到不再改变 hook 数量；入口补注入 `sessions`（真实注入约束下曾把加号菜单入口隐藏）；目录浏览器与列表刷新用请求代次丢弃过期响应（旧写请求曾把"添加读取"变成"添加修改"）；resize 监听在关闭时移除。
- 授权改为纯内存的对话态（弹窗走问题服务、答案不进工具日志，日志回放本就无法复现）：`agent/disposed` 不再清缓存，派发的子会话继承父会话的授权。

## 1.1.0 — 2026-11-01

### Added
- **Delegated sessions**（`README.md` → Delegated sessions）：子会话级别沿 `header.parentSession` 向上继承最近祖先；祖先的 standing grants 一并折叠；首行 `<!-- dsh-access-scope: {"write":[…]} -->` 支持逐任务写切片，越界以 `[access: 越界写入]` 拒绝、不弹框。
- 只认 `user/message` 上的标记：assistant 消息或工具输出里引用的同名注释不构成声明。
- 不透明命令按自身 `cd` 到达的目录判定（`opaqueBases`），而不是一律按会话根。
- `test/delegation.test.mjs`：继承、前缀攻击、切片内/外写、越界读授权框、伪造标记、`cd` 判定、URL、箭头函数、fd 复制等用例。

### Fixed
- `file:///…` 等 URL 字面量被误当路径（可能触发授权框或记为写目标）。
- `() => 1` 的 `>` 被误读成重定向。
- `cmd 2>&1` 的 `>&` 未处理：tokenizer 拆出的 `1` 成为新命令 → `unknown-executable` → 命令变 opaque → 在会话根被误判越界写。
- `2>/dev/null`、`>&2` 不再产生写目标。

### Changed
- 开发期草稿 `FIX-PLAN*.md` 移入 `docs/`。
- `files` 补 `README.md`、`test/delegation.test.mjs`。

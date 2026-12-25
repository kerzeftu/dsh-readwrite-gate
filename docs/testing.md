# 测试

## 两处测试，各管一半

| 位置 | 内容 | 跑法 |
|------|------|------|
| `test/delegation.test.mjs` | 委派继承、写切片、解析边角（`file://`、箭头函数、`2>&1`） | `node test/delegation.test.mjs` |
| `test/check-*.mjs` | 九套自检，覆盖宿主行为、界面、路径、引用自动授权和授权存储 | `npm test` |

测试保留在仓库，不随 npm 包发布。默认使用自带桩；`check-seat.mjs` 在能找到宿主 checkout 时，还会验证宿主契约。

## 各套自检测什么

| 脚本 | 断言的层次 | 典型内容 |
|------|------------|----------|
| `check-locale.mjs` | 源码级 | zh/en 字典键集合一致、用到的键都能解析、档位与确认弹窗文案与宿主原版一致、座位注册存在 |
| `check-panel.mjs` | 组件渲染 | 两框结构、计数、空态、行标记、按钮接线（用假 React 渲染真实组件） |
| `check-menu.mjs` | 组件渲染 | 菜单五行、顺序、选中态、切换调用、加号菜单入口的 `available()` |
| `check-visual.mjs` | 源码 + 渲染 | 五档配色、字体几何、材质 token、图标字形、hook 顺序、请求代次、`inject` 声明 |
| `check-gate.mjs` | 行为级 | 直接 import 真 `index.js`，用假 ctx 驱动 `tools/pre-execute`，覆盖读写判定、授权、撤销、继承 |
| `check-seat.mjs` | 规则级 | 复刻宿主 slots 的 `single` 座位规则，验证 `priority: -1` 接管与 inject 两条路径 |
| `check-paths.mjs` | 路径级 | POSIX、Windows 和文件 URL 的路径归类与折叠 |
| `check-references.mjs` | 行为级 | 用户消息中的 `@` 引用提取、只加读、缺路径忽略、非用户来源忽略 |
| `check-grant-storage.mjs` | 行为级 | 持久化与撤销、隔离、委派继承、故障与降权 |

跑法：

```bash
npm test                  # test/run-all.mjs：十套一次跑完并汇总
# 或单跑一套
node test/check-gate.mjs
```

如已安装 DSH，也可将其 `dsh-storage-domain` 和 `dsh-storage-json` 的模块入口依次传入：

```text
node test/check-grant-storage.mjs <domain-module> <json-module>
```

这一路径使用真实 JSON 后端和域路由。默认后端和独立路由各启动四个独立 Node 进程，依次验证授权写入、原对话恢复与撤销、撤销结果恢复与清空，以及清空后授权不再出现。不启动 DSH 网页，也不使用正在运行的 profile。该用例不证明所选后端已做操作系统隔离；部署前仍须检查写入边界。

`0.2.1-alpha.1`、`0.2.1-rc.3` 和 `0.2.2-rc.3` 的存储组件已在 WSL2 Linux Node 和原生 Windows Node 上分别验证。Windows 测试若读不到 WSL 的 pnpm 依赖链接，可在独立测试目录中用 npm 安装同版的两个存储包，再传入其模块入口。

CI 的 `grant-storage` 任务为 Linux、Windows 和 macOS 分别运行这三个版本的真实存储用例。通过矩阵只说明插件与存储组件能在对应平台的 Node 上配合工作，不是 DSH 桌面整机、实际 profile 或操作系统存储隔离的验收。

`check-gate.mjs` 会打印总断言数。`check-visual.mjs` / `check-locale.mjs` / `check-seat.mjs`
支持 `AP_CLIENT=<file>` 指定被测客户端文件，负向对照靠它；`check-seat.mjs` 用 `AP_DSH_DIR` 指向要对照的
DSH checkout（未指定时取已安装版本中最新的一处，优先 `0.2.2-rc.5`）。该套件从宿主包里读字形表与 slot 规则：
`0.2.2-rc.5` 把 slot 核心编译进了 `dsh-web-frontend` 的 dist，解析不到 `dsh-client-ui-slots` 时要改读前端包；
`0.3.0-rc.5` 的 `dsh-client-ui-slots` 则把核心放在 `lib/client.js`（`lib/index.js` 只是空的宿主入口），字形表每档含菜单和触发器两个图标。
不能因此跳过宿主契约断言。夹具目录 `test/fixtures/` 由用例自建，已进 `.gitignore`。

## 加断言的规矩

1. **先让它红**。新断言写完后，故意把被锁的行为改坏（或把修复回退），确认断言变红且只有它红；再恢复。
   历史上至少两次出现“测试全绿但功能是坏的”，原因都是断言无法鉴别。
2. `check(label, actual, expected)` 的参数顺序是“名字、实际、期望”。写反了会得到 `expected "…", got true` 这种看不懂的失败。
3. 断言要锁**行为**而不是锁实现细节。比如“无权限下 `cat secret` 被拒”比“`recordWord` 里有 bare 分支”更稳。
4. 涉及 UI 的断言尽量锁几何/材质 token/字形路径，别锁颜色字面量（主题会变）。

## 负向对照记录（当前已覆盖）

| 改动 | 对照结果 |
|------|----------|
| 去掉授权返回后的级别复查 | 1 FAIL |
| 路径不折叠 `..` | 4 FAIL |
| `extractPaths` 恢复为只看顶层 | 1 FAIL |
| 不继承父会话授权 | 1 FAIL |
| 早退移回 hook 中间 | 1 FAIL |
| `inject` 去掉 `sessions` | 1 FAIL |
| 删掉 resize 清理 | 1 FAIL |
| `insideTempArea` 恒 false | 7 FAIL |
| 两档图标换回 | 2 FAIL |
| 去掉 `priority: -1`（经 `AP_CLIENT` 换入副本） | 11 FAIL |
| 去掉控件的注入面守卫 | `TypeError: props.usePermissionCatalog is not a function` |

## 已知覆盖缺口

- 宿主真实布局、真实主题变量值：测试用桩，颜色需要真机复核。
- `userQuestions.ask` 的真实交互（超时、取消、多 answerer）：只测了拒绝/超时分支。
- 跨会话并发：`liveGrants` 按 session 隔离，但测试里只有单会话与一个派生子会话。

补缺口的方式：先加一条能复现的断言，再决定要不要改代码；不要为了“覆盖率好看”写不可鉴别的断言。

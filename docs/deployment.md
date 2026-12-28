# 从 GitHub 部署 TestDock

V1.1.0 起正式站向访客开放，只有站长控制台需要单独登录。日常发版只更新应用代码与绑定，不修改 DNS、WAF、重定向、数据库表或访问口令。

## 请求如何流转

- 首页和静态资源直接由 Cloudflare 提供。旧链接 `/unlock` 返回首页。仅 `/api/*`、`/m/*` 和 `/auth/*` 优先执行 Web Worker。站长登录页可以打开，查看统计和执行控制操作都需有效的站长会话。
- 浏览器通过同源接口管理 Mock。Web Worker 经 `MOCK` 服务绑定调用 Mock Worker，管理密钥只在服务端使用。外部调用走独立的 HTTPS 主机，必须提供对应地址的调用密钥。
- 两个 Worker 共用一个 D1。Web 使用 `SESSIONS`，Mock 使用 `DB`。Mock 负责用量、限流和历史记录，Durable Object 的闹钟负责回收。普通工具在浏览器计算，只有启用云端功能、检查会话和巡检等动态操作才需要服务器处理。

## 需要哪些权限

| 谁在操作 | 在哪里授权 | 本项目的用途与范围 |
| --- | --- | --- |
| 仓库所有者 | GitHub → Settings → Applications → Installed GitHub Apps | 安装 Cloudflare Workers and Pages 并允许访问 `liu-YLY/testdock`。组织仓库请由组织所有者或 GitHub App 管理员处理 |
| 连接仓库的人 | GitHub → Settings → Applications → Authorized GitHub Apps | 用能访问该仓库的 GitHub 身份授权 Cloudflare。每位连接者单独授权一次 |
| 配置构建的人 | Cloudflare → Workers & Pages | 需要能编辑对应 Worker、设置构建和管理自己的构建令牌。只读权限无法完成连接 |
| 自动部署任务 | Cloudflare → Worker → Settings → Build → API token | 更新已有 Worker 需要 Workers 的 Editor 权限。若支持按 Worker 授权，只选 `testdock` 和 `testdock-mock`。旧式 `Workers Scripts Write` 覆盖所选账号内的所有 Worker |
| 日常提交者 | GitHub 仓库的写入或合并权限 | 只允许可信维护者把变更放入 `main`。提交者无需持有 Cloudflare 令牌 |

GitHub App 的安装决定能访问哪些仓库，个人授权决定当前连接者是谁。公开仓库也要给 App 授权。Cloudflare 通过该集成接收推送、读取代码和回写构建检查。本次 GitHub 安装页列出的权限包括只读元数据（metadata），以及读写仓库管理（administration）、检查（checks）、代码（code）、部署（deployments）和拉取请求（pull requests）。这些权限由 App 申请，安装时应核对实际清单并限制仓库范围。原生构建无需 GitHub PAT 或部署 Webhook。独立巡检使用下文的 Actions Secrets。

部署现有 D1 绑定不需要给构建令牌直接读写 D1 的权限。只有初始化表或直接操作数据库时才单独授权。若要更改路由或域名，另需相应区域的 Workers Routes Write。本项目的日常构建不管理这些资源，也不需要邮箱、证书、KV 或 R2 的写权限。能够部署的代码仍然可以访问运行时绑定，因此合并前要审查依赖、构建脚本和 Worker 代码。

## 首次接入

### 1. 先核对资源

已有实例先核对名称、绑定和主机级访问限制，跳过建库、建表和轮换凭据。新实例先按 [Mock 初始化](../server/README.md#云端联调) 和 [Web 门禁](../server/site/README.md) 准备独立主机、数据库表、限流、运行时凭据与边缘规则。先准备 Mock，再绑定 Web。未完成验证前保持默认阻断。

### 2. 在 GitHub 授权仓库

1. 打开 [Installed GitHub Apps](https://github.com/settings/installations)，找到 **Cloudflare Workers and Pages → Configure**。若提示 `Confirm access`，由本人在 GitHub 完成验证。若尚未安装，从下一节的连接窗口选择 GitHub，按提示安装到仓库所属账号。
2. 在 **Repository access** 选择 **Only select repositories**，搜索并选中 `liu-YLY/testdock`，点 **Save**。已有其他项目时保留它们的勾选。若当前授权全部仓库，先核对其他项目依赖，再决定是否缩小范围。
3. 在 [Authorized GitHub Apps](https://github.com/settings/apps/authorizations) 核对个人授权。首次连接时按 Cloudflare 提示完成授权。只看到仓库下拉选项，还不能证明推送事件能送达。

### 3. 在 Cloudflare 分别连接两个现有 Worker

1. 打开 [Cloudflare 控制台](https://dash.cloudflare.com/)，选对账号，进入 **Workers & Pages → testdock-mock → 设置（Settings）→ 构建（Build）**。在 **Git 存储库** 旁点 **连接（Connect）**。已经连接时直接核对设置，点 **管理（Manage）** 可检查 GitHub App。
2. 选择 GitHub 账号 `liu-YLY`、仓库 `testdock`、生产分支 `main`。保持「禁用构建」关闭，取消「启用预览构建」。监视路径包含 `*`，排除路径留空。核对自动填入的仓库和命令，避免沿用其他项目的默认值。
3. 按下表填写该 Worker 的构建与部署命令。展开 **高级设置**，路径填 `/`。在 API 令牌处选择 **创建新令牌** 并取一个可识别的专用名称，由 Cloudflare 托管。已有 TestDock 构建令牌时直接选用，避免沿用其他项目的令牌。
4. 对照下表在 **构建变量和机密** 填入变量，点击 **连接**。回到设置页确认仓库名、生产分支、构建命令、变量都已保存，且没有 Git 帐户断开提示。首次创建令牌后，在 **My Profile → API Tokens** 找到该名称，点 **Edit**，限定账号和 Workers 编辑权限，移除无关产品和区域权限并保存。
5. 进入 **Workers & Pages → testdock**，重复上述操作，改用 Web 行的命令和变量，选择刚才的同一个 TestDock 令牌。两个 Worker 都要单独连接。

### 4. 对照填写命令和变量

| Worker | 构建命令 | 部署命令 |
| --- | --- | --- |
| `testdock` | `pnpm run build:web` | `npx --yes wrangler@4.173.1 deploy --config .wrangler-web.json` |
| `testdock-mock` | `pnpm run build:mock` | `npx --yes wrangler@4.173.1 deploy --config .wrangler-mock.json` |

| 构建变量 | Web | Mock | 示例或取值位置 |
| --- | --- | --- | --- |
| `NODE_VERSION` | 必填 | 必填 | `24.14.0` |
| `PNPM_VERSION` | 必填 | 必填 | `10.33.0`，与 package.json 一致 |
| `TESTDOCK_D1_ID` | 必填 | 必填 | Cloudflare → D1 → 现有 testdock-mock 数据库的 UUID，两边填同一个值 |
| `TESTDOCK_SITE_ORIGIN` | 必填 | 不填 | Web 的 HTTPS 来源，例如 `https://tools.example.org`，不含尾斜杠，供规范网址和分享卡片使用 |
| `TESTDOCK_MOCK_ORIGIN` | 必填 | 不填 | 例如 `https://mock.example.org`，不带路径或末尾斜杠。该来源会出现在浏览器中，不可包含凭据 |

构建变量与运行时的 **Variables and Secrets** 分开管理。缺少数据库 ID 时构建会失败，不自动创建数据库。

[配置生成脚本](../server/prepare-deploy.mjs) 读取 [Web 模板](../server/site/cloud.json) 或 [Mock 模板](../server/cloud.json)。Web 自动执行公开构建，只上传 `preview/public-site`，保留安全响应头与动态路由。默认 `pnpm build` 只用于本机。生成的配置文件已被 Git 忽略。

运行时主机名、登录和管理摘要由 Cloudflare 管理，`keep_vars` 保留模板未声明的变量。模板中的 `ALLOW_CREATE` 和 `MOCK_BUDGET` 会随代码部署。会话前缀、调用前缀和管理密钥只放 Worker Secrets。不得把运行时凭据复制到构建变量。域名、边缘规则和账号级邮件监控独立维护。

## 怎样判断自动部署已接通

推送一个包含实际文件变更的提交到 `main`，记下提交号。在 GitHub 的提交旁查看检查状态，随后在两个 Worker 各自的 **部署（Deployments）** 里查看构建日志和生效版本。确认两边均由该提交触发，构建和部署都成功，生产流量指向新版本。手动重新部署只能验证部署命令，不能验证推送触发。

| 现象 | 优先检查 |
| --- | --- |
| 可以选到仓库，但出现 Git 帐户断开提示或 404 | 在 GitHub 的 Configure 页面检查 App 仓库范围，检查个人授权。保存后刷新两个 Worker 设置页，再推送新提交。不要直接卸载共享 App |
| GitHub 已有新提交，两个 Worker 都没记录 | 检查提交所在分支、禁用构建开关、监视路径、GitHub App 访问范围和构建额度 |
| 只有一边有记录 | 单独核对另一边的仓库、生产分支和监视路径。一个 Worker 的配置不会同步给另一个 |
| 构建成功但部署失败 | 查看失败步骤的具体错误，核对令牌权限、目标 Worker 名和绑定。不要直接给账号管理员权限 |
| 部署成功但打不开工具箱 | 先做下面的匿名和已登录验收，分别核对入口规则、会话、静态资源和 Mock 服务 |

## 更新、验收和回退

每次推送到 `main` 都会触发两个独立构建，文档变动也会触发。两边可能先后完成，接口变更要兼容上一版。需要改表时先单独评审和执行兼容迁移，确认旧版本仍能运行。只看到一个构建成功时，检查另一个任务，避免把部分更新当作完成。

- 合并前运行 `pnpm typecheck`、`pnpm build`、`pnpm test` 和 `pnpm test:session`。本地预演可在表中部署命令末尾加 `--dry-run`，先使用测试变量执行对应构建。不要提交生成的配置、日志、截图或环境文件。
- 核对两个 Worker 构建记录中的 Git 提交、生产部署和域名。无痕窗口访问首页和工具脚本应返回 200。匿名读取站长统计、未验证创建、未授权外部调用均应被拒绝。登录后核对站长身份、用量和退出。按 [验收清单](../server/site/README.md#验收) 使用合成数据完成联调。
- 若首页出现旧登录页或重定向循环，核对 Web 产物和主机重定向规则。若被拒绝，记录时间、状态码和 Cloudflare Ray ID 检查该主机的规则。若没有 HTTP 响应，先核对 DNS、TLS 和代理。不要把 Cookie、口令、完整请求头或调用地址贴进问题单。
- 构建失败先确认当前在线版本。异常部署先暂停两边自动构建，检查在途任务。若出现越权风险，先按主机封闭入口。回退受影响的 Worker 到兼容版本，复核绑定与边缘规则，保留 D1。再撤销有问题的 Git 变更，确认主分支修复后恢复构建并核对部署。不要回退到已作废的共享会话机制。

参考 Cloudflare 的 [GitHub App 安装与个人授权](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)、[Workers 角色与权限](https://developers.cloudflare.com/workers/authorization/workers/)、[Workers Builds 配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[分支控制](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) 和 [Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)。

## 发布切换与静态资源缓存

Cloudflare 发布期间，HTML 和脚本可能短暂来自不同版本。旧标签页也可能请求新版已移除的文件。参见 [Cloudflare 的版本差异说明](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/)。

- 保持静态资源优先。HTML、恢复脚本和未匹配的资源使用 `no-store`。不要给整个 `/assets/*` 设置长期缓存，否则缺失文件的 404 也可能被缓存。
- [构建脚本](../server/site/build.mjs) 遵守 [Cloudflare 的 100 条响应头规则限制](https://developers.cloudflare.com/workers/static-assets/headers/)。默认策略和隔离的 JSON Worker 各占一条，其余按首页依赖优先、文件大小降序分配。明确列出的指纹文件缓存一小时，公开站用 `public`，受限站用 `private`。
- 公开站初次加载失败时等待两秒，定向重新请求出现 404 的本站静态资源，最多自动刷新一次。用户开始输入、点击或切换工具后不自动刷新。遇到失效的工具链接，在新标签页打开工具，保留原标签页以便复制未保存内容。
- 发布前运行 `pnpm test:public`。发布后检查首页和入口脚本返回 200，过期的脚本和样式路径返回 404 且带 `no-store`。普通刷新和禁用浏览器缓存时均应能进入资料生成页。检查 Cloudflare 缓存规则是否覆盖了站点响应头。

## V1.0.4 至 V1.0.5 升级

1. 先在现有 D1 执行 [来源配额表](../server/site/quota.sql)，按[创建保护和巡检](../server/site/README.md#创建保护和巡检)绑定专用 Turnstile。先增加兼容的绑定和空表，再更新应用。回退到 V1.0.3 不需要删除表。
2. 用密码管理器生成 32 字节随机值，编码成 64 位小写十六进制文本。在 GitHub 仓库 **Settings → Secrets and variables → Actions → New repository secret** 配置 `TESTDOCK_PROBE_KEY` 为该文本、`TESTDOCK_SITE_ORIGIN` 为站点 HTTPS 来源（不带尾斜杠）。只把该文本的 SHA-256 十六进制摘要作为 `PROBE_SHA256` 写入 Web Worker Secret。禁止复用登录口令或管理密钥。
3. 保持上表两个构建命令。Web 部署前执行类型、会话、来源额度及巡检回归。Mock 部署前运行接口与预算测试。任一任务失败都会阻止对应 Worker 的部署。两边不是原子发布，需要分开检查。
4. [GitHub Actions 巡检](../.github/workflows/health.yml) 在主分支推送后等待该提交的两个 Cloudflare 检查通过，最长约 10 分钟。每小时第 17 分钟计划巡检一次，也可在 Actions → TestDock health 手动触发。工作流只读检查结果，不需要 Cloudflare 管理令牌。检查 GitHub 个人 Settings → Notifications → Actions 的邮件偏好。工作流失败由 GitHub 通知，独立于 Cloudflare 账号部署邮件。定时任务可能排队，不能作为实时告警。
5. V1.1.0 巡检验证首页、规范网址、入口脚本、匿名管理接口拒绝及带专用凭据的 `HEAD /api/health`。后者检查首页资源、会话和配额表、Mock 服务及清理积压，只返回状态码。遇到 503 先检查两端暂停开关、服务绑定和 D1，再检查回收任务。不要把巡检请求头写入日志或问题单。轮换密钥时同步更新两端。

## 正式站与受限模式切换

`pnpm run build:web` 同时向资源构建和配置生成传入 `--public`，使用 [open.mjs](../server/site/open.mjs)。`pnpm test:public` 在本机验证匿名访问、分享信息和动态接口不可用时的本地工具。不要在仓库中保存实际部署参数和任何口令。

首次切换先保持原有门禁，核对两个 Worker 的部署与提交号。只在 Web 主机停用旧的验收跳转，并将仅限验收的阻断规则改为保护 HTTPS 和允许的方法。保留独立 Mock 主机的 WAF、密钥校验、Turnstile、限流和用量保护。检查首页正常显示，旧登录页跳到首页，站长统计不可匿名读取。检查 GitHub Actions 的站点巡检。

若需恢复受限访问，先封闭 Web 主机并暂停自动构建，再切回已验收的受限版本，或改用 `pnpm run build:restricted`。恢复[受限入口及初筛规则](../server/site/README.md)、对应的受限巡检和受限构建命令，确认口令、会话与业务接口均正常后再解除临时阻断。只改 Git 提交不会恢复 Cloudflare 边缘规则。

参考 [Turnstile 服务端验证](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) 和 [GitHub 工作流事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)。

## V1.0.6 站长模式

1. 对已部署的受限站，保留原有域名、WAF、会话前缀和验收口令。先在两个 Worker 共用的 D1 执行 [owner.sql](../server/site/owner.sql)。四张新表保存站长会话归属、站长地址标记、独立日计数和公共暂停开关。已有会话、地址和用量均按普通身份处理。
2. 给站长单独生成 32 字节随机数，编码成 64 位小写十六进制文本。将口令写入密码管理器，网址精确匹配本站 HTTPS 来源加 `/owner`。不要和 `/unlock` 共用登录项。把口令文本的 SHA-256 小写十六进制摘要写入 Web Worker 的运行时 Secret `OWNER_SHA256`。不设置该值时无法取得站长权限。不要把口令或摘要写入代码、构建参数、日志和截图。
3. 两个构建命令保持不变。等两个部署均成功，再使用站长功能。正式站直接访问 `/owner`。仅在回退到受限版本时才需先从首页通过验收口令。
4. 站长登录替换当前会话并签发 7 天的独立会话。退出站长模式后，受限站签发新的 8 小时普通会话，公开版则清除会话。更换站长摘要后，旧站长会话无法再授权。丢失设备时也要处理曾保存在设备上的地址密钥。当前管理操作仍需对应地址的管理密钥。
5. 站长控制台只展示当日创建、读取、调用、有效地址数与公共用量。计量按 UTC 日切换。业务预算按请求预占，界面试调后读取记录会额外计量。站长和普通地址的短时限流、清理及平台资源仍会消耗账号额度。站长地址仅保留最近 100 条调用记录，最多 7 天，序号继续递增。调用密钥有效期间，站长退出后外部调用仍可继续。
6. 「暂停公共服务」只暂停普通地址创建、读取和调用。站长地址、健康检查和本地工具不受该开关影响。界面允许普通地址暂停和删除。需要关闭全部云端业务时，仍按原有两端的 `MOCK_DISABLED` 方案操作。恢复公共服务不会恢复已单独暂停的地址。
7. 回退前暂停自动部署，先检查公共开关并停用站长地址。旧版本不识别站长归属和公共暂停，不能靠旧版本保证这两项语义。需要保持暂停时，先对相应主机执行紧急阻断。保留表和历史计数，恢复后核对两个 Worker 和会话状态。

本地 `node tests/owner.mjs` 验证同一临时 D1 上的两端鉴权、来源隔离、100 次边界和独立额度。`pnpm test:session` 覆盖双标签页登录状态、站长地址创建、退出和暂停确认。正式站用合成数据小流量验收，禁止通过压满真实预算验证降级。

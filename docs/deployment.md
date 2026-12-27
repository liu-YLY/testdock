# 从 GitHub 部署 TestDock

代码仓库可公开阅读，线上工具箱仍需登录。使用同一套正式资源做受限验收。日常发版只更新应用代码与绑定，不修改 DNS、WAF、重定向、数据库表或访问口令。

## 请求如何流转

- 浏览器访问站点根路径。没有会话时，Cloudflare 将其重定向到 `/unlock`。只有验证页及其 JS、CSS 可匿名读取。Web Worker 校验 D1 中的会话摘要和 8 小时有效期，再返回工具资源。
- 浏览器通过同源接口管理 Mock。Web Worker 经 `MOCK` 服务绑定调用 Mock Worker，管理密钥只在服务端使用。外部调用走独立的 HTTPS 主机，必须提供对应地址的调用密钥。
- 两个 Worker 共用一个 D1。Web 使用 `SESSIONS`，Mock 使用 `DB`。Mock 负责用量、限流和历史记录，Durable Object 的闹钟负责回收。普通工具在浏览器计算，访问受限资源和检查会话仍产生平台用量。

## 需要哪些权限

| 谁在操作 | 在哪里授权 | 本项目的用途与范围 |
| --- | --- | --- |
| 仓库所有者 | GitHub → Settings → Applications → Installed GitHub Apps | 安装 Cloudflare Workers and Pages 并允许访问 `liu-YLY/testdock`。组织仓库请由组织所有者或 GitHub App 管理员处理 |
| 连接仓库的人 | GitHub → Settings → Applications → Authorized GitHub Apps | 用能访问该仓库的 GitHub 身份授权 Cloudflare。每位连接者单独授权一次 |
| 配置构建的人 | Cloudflare → Workers & Pages | 需要能编辑对应 Worker、设置构建和管理自己的构建令牌。只读权限无法完成连接 |
| 自动部署任务 | Cloudflare → Worker → Settings → Build → API token | 更新已有 Worker 需要 Workers 的 Editor 权限。若支持按 Worker 授权，只选 `testdock` 和 `testdock-mock`。旧式 `Workers Scripts Write` 覆盖所选账号内的所有 Worker |
| 日常提交者 | GitHub 仓库的写入或合并权限 | 只允许可信维护者把变更放入 `main`。提交者无需持有 Cloudflare 令牌 |

GitHub App 的安装决定能访问哪些仓库，个人授权决定当前连接者是谁。公开仓库也要给 App 授权。Cloudflare 通过该集成接收推送、读取代码和回写构建检查。本次 GitHub 安装页列出的权限包括只读元数据（metadata），以及读写仓库管理（administration）、检查（checks）、代码（code）、部署（deployments）和拉取请求（pull requests）。这些权限由 App 申请，安装时应核对实际清单并限制仓库范围。无需自行配置 GitHub PAT、Actions Secrets 或部署 Webhook。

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
| `TESTDOCK_MOCK_ORIGIN` | 必填 | 不填 | 例如 `https://mock.example.org`，不带路径或末尾斜杠。该来源会出现在浏览器中，不可包含凭据 |

构建变量与运行时的 **Variables and Secrets** 分开管理。缺少数据库 ID 时构建会失败，不自动创建数据库。

[配置生成脚本](../server/prepare-deploy.mjs) 读取 [Web 模板](../server/site/cloud.json) 或 [Mock 模板](../server/cloud.json)。Web 只上传 `preview/restricted`，保留生成的安全响应头与 Worker 优先路由。默认 `pnpm build` 用于本机，不能作为受限站的部署产物。生成的配置文件已被 Git 忽略。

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
- 核对两个 Worker 构建记录中的 Git 提交、生产部署和域名。使用无痕窗口访问首页应返回 302，随后验证页返回 200。匿名读取工具脚本或管理接口应被拒绝。登录后核对工具、状态、退出和会话撤销。按 [验收清单](../server/site/README.md#验收) 使用合成数据完成联调。
- 首页暂时打不开时可直接访问同一站点的 `/unlock`。若验证页也被拒绝，记录时间、状态码和 Cloudflare Ray ID 检查该主机的规则。若没有 HTTP 响应，先核对 DNS、TLS 和代理。不要把 Cookie、口令、完整请求头或调用地址贴进问题单。
- 构建失败先确认当前在线版本。异常部署先暂停两边自动构建，检查在途任务。若出现越权风险，先按主机封闭入口。回退受影响的 Worker 到兼容版本，复核绑定与边缘规则，保留 D1。再撤销有问题的 Git 变更，确认主分支修复后恢复构建并核对部署。不要回退到已作废的共享会话机制。

参考 Cloudflare 的 [GitHub App 安装与个人授权](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)、[Workers 角色与权限](https://developers.cloudflare.com/workers/authorization/workers/)、[Workers Builds 配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[分支控制](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) 和 [Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)。

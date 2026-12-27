# 从 GitHub 部署 TestDock

代码仓库可公开阅读，线上工具箱仍需登录。使用同一套正式资源做受限验收。日常发版只更新应用代码与绑定，不修改 DNS、WAF、重定向、数据库表或访问口令。

## 请求如何流转

- 浏览器访问站点根路径。没有会话时，Cloudflare 将其重定向到 `/unlock`。只有验证页及其 JS、CSS 可匿名读取。Web Worker 校验 D1 中的会话摘要和 8 小时有效期，再返回工具资源。
- 浏览器通过同源接口管理 Mock。Web Worker 经 `MOCK` 服务绑定调用 Mock Worker，管理密钥只在服务端使用。外部调用走独立的 HTTPS 主机，必须提供对应地址的调用密钥。
- 两个 Worker 共用一个 D1。Web 使用 `SESSIONS`，Mock 使用 `DB`。Mock 负责用量、限流和历史记录，Durable Object 的闹钟负责回收。普通工具在浏览器计算，访问受限资源和检查会话仍产生平台用量。

## 首次接入

1. 确认现有资源、域名和主机级阻断规则。新建实例时先按 [Mock 初始化](../server/README.md#云端联调) 和 [Web 门禁](../server/site/README.md) 建立数据库表、限流与运行时凭据。先准备 Mock，再绑定 Web。未完成验证前保持默认阻断。
2. 在两个现有 Worker 的「设置 → 构建」中分别连接同一 GitHub 仓库，根目录选 `/`，生产分支选 `main`。关闭其他分支的预览构建，禁用默认域名和版本预览。只给可信维护者主分支写权限。审查构建脚本和依赖变动后再合并。
3. 使用 Cloudflare 托管的构建令牌。不要把令牌放进 GitHub、前端或日志。两个项目的构建变量均设置 `TESTDOCK_D1_ID` 为同一个既有数据库的 UUID。Web 另设 `TESTDOCK_MOCK_ORIGIN`，例如 `https://mock.example.org`，不带路径或末尾斜杠。这个来源会出现在浏览器中，不可包含凭据。
4. 使用 Node.js 24 和 pnpm 10.33.0。在仓库根目录按下表设置命令。构建只生成当前任务所需的配置，缺少数据库标识时停止，不自动创建数据库。

| Worker | 构建命令 | 部署命令 |
| --- | --- | --- |
| `testdock` | `pnpm run build:web` | `npx --yes wrangler@4.173.1 deploy --config .wrangler-web.json` |
| `testdock-mock` | `pnpm run build:mock` | `npx --yes wrangler@4.173.1 deploy --config .wrangler-mock.json` |

[配置生成脚本](../server/prepare-deploy.mjs) 读取 [Web 模板](../server/site/cloud.json) 或 [Mock 模板](../server/cloud.json)。Web 只上传 `preview/restricted`，保留生成的安全响应头与 Worker 优先路由。默认 `pnpm build` 用于本机，不能作为受限站的部署产物。生成的配置文件已被 Git 忽略。

运行时主机名、登录和管理摘要由 Cloudflare 管理，`keep_vars` 保留模板未声明的变量。模板中的 `ALLOW_CREATE` 和 `MOCK_BUDGET` 会随代码部署。会话前缀、调用前缀和管理密钥只放 Worker Secrets。不得把运行时凭据复制到构建变量。域名、边缘规则和账号级邮件监控独立维护。

## 更新、验收和回退

每次推送到 `main` 都会触发两个独立构建，文档变动也会触发。两边可能先后完成，接口变更要兼容上一版。需要改表时先单独评审和执行兼容迁移，确认旧版本仍能运行。只看到一个构建成功时，检查另一个任务，避免把部分更新当作完成。

- 合并前运行 `pnpm typecheck`、`pnpm build`、`pnpm test` 和 `pnpm test:session`。本地预演可在表中部署命令末尾加 `--dry-run`，先使用测试变量执行对应构建。不要提交生成的配置、日志、截图或环境文件。
- 核对两个 Worker 构建记录中的 Git 提交、生产部署和域名。使用无痕窗口访问首页应返回 302，随后验证页返回 200。匿名读取工具脚本或管理接口应被拒绝。登录后核对工具、状态、退出和会话撤销。按 [验收清单](../server/site/README.md#验收) 使用合成数据完成联调。
- 首页暂时打不开时可直接访问同一站点的 `/unlock`。若验证页也被拒绝，记录时间、状态码和 Cloudflare Ray ID 检查该主机的规则。若没有 HTTP 响应，先核对 DNS、TLS 和代理。不要把 Cookie、口令、完整请求头或调用地址贴进问题单。
- 构建失败先确认当前在线版本。异常部署先暂停两边自动构建，检查在途任务。若出现越权风险，先按主机封闭入口。回退受影响的 Worker 到兼容版本，复核绑定与边缘规则，保留 D1。再撤销有问题的 Git 变更，确认主分支修复后恢复构建并核对部署。不要回退到已作废的共享会话机制。

参考 Cloudflare 的 [Workers Builds 配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[分支控制](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) 和 [Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)。

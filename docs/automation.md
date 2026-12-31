# 珞珈漫游 CI、预览与发布

正式版可从 [GitHub Releases](https://github.com/Lucyio02-dev/luojia-campus-source/releases) 下载。请先看 [版本与归档说明](versioning.md)。源码发布和生产站审批是两个独立步骤。CI 从 `package.json` 读取交付版本，核对干净构建和基准清单，再打包、测试并上传短期工件。

## 提交改动与预览

向源码仓库 `main` 提交 PR 后，[Campus CI](../.github/workflows/campus-ci.yml) 测试 GitHub 生成的合并版本。它按锁文件安装依赖，构建网站与单文件 HTML，运行交付校验和落英湖、星湖几何专项检查。浏览器冒烟测试分别在桌面模式下断网打开单文件，在触屏模拟下通过 `/luojia-campus/` 打开解压的网站。测试检查 WebGL 2、地点、路线面板及运行错误。完整交互回归在有 GPU 的本机按[开发说明](../DEVELOPMENT.md)运行 `npm test`。

测试通过后，从 PR 的 **Checks → Build and browser tests → Details** 打开运行页，在 **Summary** 下载预览。GitHub 要求下载者登录并有仓库访问权限。文件保留 14 天。

| 下载 | 使用方法 |
| --- | --- |
| `campus-offline-*` | 解压后双击带有完整版本号的 HTML。 |
| `campus-site-*` | 解压后找到 `site.zip`，再次解压。在站点目录运行 `python -m http.server 4288`，打开 [本地预览](http://localhost:4288/)。其中 `build.json` 记录 PR 源提交、实际测试提交和网站 ZIP 的 SHA-256。 |
| `campus-browser-results-*` | 查看桌面与触屏模拟的 JSON 结果。测试失败时也会上传已生成的报告。 |

## 上线

源码 `main` 更新后先跑同一套 CI。通过后，`Publish production site` 等待 `production` 环境审核。维护者在 GitHub Actions 运行页核对提交及测试结果，选择 **Review deployments** 进行审核。批准后，流程检查该次源码提交仍是 `main` 最新提交，再将审核对应的网站构建增量同步到 [静态仓库](https://github.com/Lucyio02-dev/luojia-campus) 的 `main`。源码 `main` 继续更新后，审核较新的运行。若需重试当前版本，选择 **Actions → Campus CI → Run workflow** 并指定 `main`。

静态仓库保有 `.nojekyll`、`tour/` 跳转页、现有报告、旧哈希资源和发布工作流。自动同步包含入口、运行资源、数据说明、来源说明与许可文件。历史 `reports/release-index.json` 对应其原始交付。查看本次运行的 **Summary** 和静态提交获取现行入口与对应版本。两站随后分别构建，源码运行会核对线上 HTML、入口 JS/CSS、许可文件、关键模型和旧导览跳转页的实际字节。

正式入口为 [Cloudflare Pages](https://luojia-campus.pages.dev/) 和 [GitHub Pages](https://lucyio02-dev.github.io/luojia-campus/)。如果源码工作流显示已推送但线上核对失败，从摘要打开静态提交，查看该提交的 Cloudflare 检查和静态仓库的 GitHub Pages 工作流。确认构建指向摘要中的静态提交后再核对线上版本。

### 一次性设置

1. 在源码仓库 **Settings → Environments → production** 将可部署分支限定为 `main`，指定维护者为必需审核人，并关闭管理员绕过审核。凭据仅存放在该环境。保持 fork PR 的 **Send write tokens** 和 **Send secrets** 关闭。 [GitHub 环境说明](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
2. 为静态仓库配置一把专用、允许写入的 SSH Deploy Key。在源码仓库 `production` 环境保存对应私钥，名称使用 `PAGES_DEPLOY_KEY`。 [GitHub Deploy Key 说明](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)
3. Cloudflare Pages 继续连接静态仓库且以 `main` 为生产分支，预设使用静态根目录。静态仓库的 GitHub Pages 来源使用 **GitHub Actions**，由它的 Pages 工作流发布静态根目录。 [Cloudflare Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/) · [GitHub Pages 发布来源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. 确认审核与分支限制生效后，在源码仓库 **Settings → Secrets and variables → Actions → Variables** 配置仓库变量 `PAGES_DEPLOY_ENABLED=true`。

## 按需在线预览

在 Cloudflare Pages 的预览分支规则里允许 `pr-*`，然后在源码仓库配置变量 `PAGES_ONLINE_PREVIEW_ENABLED=true`。在线预览分支位于公开的静态仓库，适用于可公开展示的内容。 [Cloudflare 分支部署设置](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)

有源码仓库写权限的维护者可以在 **Actions → Campus online preview** 上从 `main` 手动运行，填写已打开且非草稿的 PR 编号和成功的 Campus CI 运行号。维护者核对待审运行摘要中的 PR、合并测试提交和构建记录，再批准 `production` 环境。审批后若 PR 或其合并试算提交发生变化，选用当前版本重新跑 CI。审核通过的静态文件会同步到 `pr-<PR编号>-<合并提交前12位>`，通过校验的 Cloudflare 链接出现在运行摘要。预览分支按测试提交编号，可在验收结束后按需清理。 [Cloudflare 预览链接与部署保留](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

在线预览流程从 `main` 运行受信脚本，检查并读取指定的 PR 归档，只复制约定路径中的静态文件。预览 JavaScript 由访客浏览器执行，审核人需先确认内容适合公开浏览。普通 PR 测试只使用只读权限和独立的 GitHub 托管环境。

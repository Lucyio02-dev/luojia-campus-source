# 珞珈漫游 3.0 维护交接

更新于 2026-12-24，供 dsh 和后续维护者使用。校园版覆盖武汉大学文理学部和信息学部，支持 25 个地点、8 条路线、18 段自动导览、步行、俯瞰、地图、拍照、昼昏切换和离线打开。主要验收标准是地标能认出、通行合理、电脑和手机都能稳定使用标准画质。

[在线体验](https://luojia-campus.pages.dev/) · [备用站](https://lucyio02-dev.github.io/luojia-campus/) · [源码](https://github.com/Lucyio02-dev/luojia-campus-source) · [部署仓库](https://github.com/Lucyio02-dev/luojia-campus) · [自动化运行](https://github.com/Lucyio02-dev/luojia-campus-source/actions) · [完整技术记录](AI_HANDOFF.md)

## 第一次接手

在本机打开 `E:\AIGC\luojia-campus-v3`。同级 `luojia` 和 `luojia-campus` 是旧工程。换机克隆 `luojia-campus-source`，在克隆目录中执行以下命令。先读 [协作约定](AGENTS.md)，保留已有改动和未跟踪资料。

```powershell
node docs/handoff.mjs
git status --short --branch
git diff --stat
git diff --cached --stat
git ls-remote origin refs/heads/main
```

本机摘要不会拉取远端。仓库内旧版本号和旧交付包可能同为 3.0.0，核对源码提交、静态提交和实际加载的入口文件。新克隆没有 `shots/`、`dist/`、视频或根目录的 HTML 和 ZIP，均属正常。

- **源码基线**　[0c5a803](https://github.com/Lucyio02-dev/luojia-campus-source/commit/0c5a803) 补齐落英湖、岸线和碰撞、生成与检查脚本以及可编辑工程。[维护改动](https://github.com/Lucyio02-dev/luojia-campus-source/pull/1) 包括贡献流程、分项授权、自动测试与部署。站点和源码均为公开仓库。
- **站点基线**　[66c940f](https://github.com/Lucyio02-dev/luojia-campus/commit/66c940f) 移除了超限导览视频，[54accd5](https://github.com/Lucyio02-dev/luojia-campus/commit/54accd5) 使用 GitHub Pages Actions，应用画面未变。原入口 `assets/index-D8MXsX3e.js`，湖面文件 `survey/luoying.bin` 为 452,903 字节。当前版本以两仓的实时状态为准。
- **验证边界**　Windows 清洁复建的 81 个非 HTML 运行文件与上述站点逐字节相同。首页和 `REFERENCES.md` 仅换行有差异。落英湖由 Blender 5.1.1 重导后，二进制 SHA-256 仍为 `4b8df2e26d8656f0213652733325132608d016d40e49a61087eb870833557821`。新打包流程额外携带两份授权文件，离线 HTML 摘要随之变化。
- **首次协作验收**　[PR #1 的测试与预览包](https://github.com/Lucyio02-dev/luojia-campus-source/actions/runs/51515990644)已通过，合并提交为 `ce4bd2b`。实际下载的预览包经发布脚本筛选后，87 个文件与 Windows 独立构建逐字节一致。首次[在线预览](https://pr-1-b9a334e2daf6.luojia-campus.pages.dev/)由维护端手动将验过的文件发布至独立分支，静态提交为 `dcd5b03`，9 个在线文件核对通过。后续用已启用的在线预览工作流，审批前核对 PR 及运行号。首次预览未演练该工作流的人工审批步骤。
- **本机证据**　`E:\AIGC\work\luojia-dsh-20261224\` 下的 `final/shots/` 有 `rebuild.json`、`interface-offline.json` 和 `interface-site.json`。Chrome 159 在离线和网站模式下均完成桌面与触屏模拟回归。预览比对在 `pr1/diff.json`，上次交付备份在 `pre-handoff/`。换机时可从源码重建或从相应 GitHub 运行页取得尚未过期的预览。
- **本机保留**　`docs/PROJECT_STATUS_2026-12-15.md`、`docs/baselines/winter-2026-12-15/before.webp`、`docs/AI_HANDOFF_ONE_PHOTO.md` 是工作资料。冬景只完成了参考和春景对照。`E:\AIGC\work\luojia-one-photo` 是独立单图试验。不要把它们当作已上线的功能。导览 MP4 留在本机，旧 `/tour/` 跳转后要手动点「自动导览」。

## 本地运行与交付

建议使用 Node.js 24.15.0、npm 11.12.1、Python 3.12 和支持 WebGL 2 的 Chrome。普通构建不依赖 Blender 或 GIS 工具。已有未归档的交付物时，先备份同名 HTML、两个 ZIP 和校验清单，或使用独立副本。

```powershell
npm ci
npm run dev
```

打开[开发站](http://127.0.0.1:5288/?review=1&view=stadium)。仅开发站的 `review=1` 提供 `window.survey`。新终端在相同目录运行下列命令，逐步检查退出码。

```powershell
npm run build
npm test
npm run preview
```

未设 `TEST_URL` 时，`npm test` 打开刚构建的离线 HTML。预览服务使用 [4288](http://127.0.0.1:4288/)。需要验证网站时，在第三个终端运行以下命令。

```powershell
$env:TEST_URL = 'http://127.0.0.1:4288/'
try { npm test } finally { Remove-Item Env:\TEST_URL }
```

正式交付时运行下列检查。`scripts/package.py` 会将 `reports/` 中的 JSON 一并打包，先检查报告日期和公开范围。ZIP 中的源文件适用于复建，工作流和全部开发资料以 Git 为准。

```powershell
python -X utf8 scripts/package.py
python -X utf8 scripts/verify-release.py
python -X utf8 scripts/rebuild.py
```

检查 `DELIVERY-SHA256.txt` 和 `shots/rebuild.json`。新包应匹配 82 个运行文件、5 份构建文档和离线 HTML。复建使用 npm 本地缓存，缺包时对可信项目加 `--allow-network`。构建可能保留旧哈希文件，比对时使用新目录构建并从 Git 更新静态副本。运行 `python -X utf8 scripts/compare-deployment.py dist ../sites/luojia-campus` 检查缺件、内容差异、纯换行差异和额外文件。旧静态版缺少两份授权文件时可用 `--allow-unpublished-licenses` 做历史对照，新发布必须通过严格检查。

## 修改入口

| 需求 | 主要文件和检查 |
| --- | --- |
| 启动、装配和画质 | `index.html` → `src/main.js` → `src/site.js`。`quality.js` 管理标准和省内存模式，`optics.js` 处理画面。保持默认标准画质，测量可操作与高清就绪两个时间点。 |
| 地形与坐标 | [DATA.md](DATA.md)、`src/geo.js`、`terrain-data.js`、`terrain-decode.js`、`terrain-stream.js`。WGS 84 局部方位等距投影，原点 114.353°E、30.535°N，米制，X 东 Y 上 Z 南。校正过的台地和建筑高度含估计值，不能用作测绘精度证明。 |
| 地标与资源释放 | `src/campus/`、`landmark-builders.js`、`landmark-worker.js`、`models.js`、`stream.js`。同时看近景、远景剪影、加载失败回退、离开后回收和回访重建。 |
| 地点、道路与导览 | `src/views.js`、`trails.js`、`visitor.js`、`navigation.js`、`path.js`、`hud.js`、`map.js`。开发站运行 `npm run routes -- --all`、`node tests/trails.mjs`、`node tests/guide.mjs`。变更地点数还要更新缩略图及打包、测试的数量断言。 |
| 落英湖 | [万林旁北岸步行](https://luojia-campus.pages.dev/?view=museum&look=lake&walk=1)。`src/campus/luoying.js`、`src/luoying-sites.js`、`src/xinghu-level.js`。运行 `node scripts/luoying-check.mjs`，在开发站复测 `node tests/luoying.mjs` 和 `--touch`。 |
| 星湖 | [信息学部星湖](https://luojia-campus.pages.dev/?view=star)。`src/campus/xinghu-water.js`、`xinghu-park.js`。运行 `node scripts/xinghu-check.mjs` 和 `node scripts/xinghu-bank-check.mjs`。岸线保护与落英湖共用代码，两湖一起查。 |
| 美术和数据再生成 | `authoring/` 下四份 Blender 工程，`tools/` 和 `scripts/` 为生成与转换脚本，`public/` 是构建输入。按 [开发说明](DEVELOPMENT.md) 选择性再生成。`npm run prepare-assets`、`npm run thumbnails` 和部分回归会写受版本管理的文件。 |

落英湖重建只在独立副本执行。脚本会重置 Blender 场景，直接重写 `authoring/luoying.blend` 和 `public/survey/luoying.bin`。手工修改过的工程先另存。

```powershell
New-Item -ItemType Directory -Force -Path shots/luoying | Out-Null
node scripts/luoying-export.mjs shots/luoying/shore.json
blender --background --factory-startup --python-exit-code 1 --python tools/luoying.py -- shots/luoying/shore.json
node scripts/luoying-check.mjs
```

## 协作、发布和回滚

1. 从最新源码 `main` 新建分支，按 [贡献指南](CONTRIBUTING.md) 提交 PR。场景改动要有同机位前后截图，检查走近、侧看、离开与回访。[验收记录](ACCEPTANCE.md) 区分历史数据与本次实测。完整交互回归使用本机 `npm test`，CI 在软件渲染环境做 WebGL 冒烟检查。桌面触屏模拟不能替代真机。
2. 依照 [自动化手册](docs/automation.md) 下载 PR 的离线预览或网站包。普通 PR 不能使用发布密钥。按需在线预览须从可信主分支选定 PR 和成功运行号，核对内容再审批。预览分支也会公开。
3. 合并后检查 `Campus CI` 的构建结果和源码 SHA。只有仓库所有者批准 `production` 环境后，才向静态仓库推送本次构建。自动发布只更新允许的文件，保留 `.nojekyll`、`tour/`、旧哈希资源和历史报告。禁止将视频、离线 HTML、模型工程或 ZIP 放进站点。单文件上限 25 MiB。
4. 核对 Cloudflare 检查和[静态 Pages 工作流](https://github.com/Lucyio02-dev/luojia-campus/actions)，复测首页、湖面、触屏和旧链接。不要用历史 `reports/release-index.json` 判断最新部署。线上异常时先暂停批准后续发布，再核对两个仓库提交和运行日志。
5. 回滚首选在源码分支用 `git revert` 撤销问题提交，经 PR、测试与审核重新发布。若站点不可用且已获紧急回滚授权，先在干净的静态仓库撤销对应部署提交，保留后来无关改动，不强推。重新核对两站后同步修正源码，避免下一次部署带回错误。
6. 需要暂停自动发布时将源码仓库变量 `PAGES_DEPLOY_ENABLED` 设为 `false` 并取消已排队的发布任务。轮换时只替换静态仓库专用 Deploy Key 和源码 `production` 的 `PAGES_DEPLOY_KEY`，核验后撤销旧密钥。文档与日志不得包含密钥内容。交给新维护者不会自动转移 GitHub 审核权。

## 权利边界与后续优先级

[MIT](LICENSE) 适用于原创软件代码。可授权的原创模型与贴图使用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。数据库、学校标识、题字及第三方内容按[资产说明](ASSET_LICENSE.md)、[资料来源](REFERENCES.md)和[依赖许可](LICENSES.txt)分别核对。珞珈门南面题字的再利用许可尚待核实。加入新资产时保留来源、作者、适用条款与处理过程。

下一轮先用实体手机打开 `?view=stadium&mode=balanced&diagnose=1` 和落英湖北岸，导出诊断 JSON，运行 `node scripts/device-summary.mjs 文件名.json`。分别看首屏、高清就绪、内存、长时回访和发热。历史限速触屏测试未达到 3 秒目标，优化前先分清下载、解码和渲染用时。冬景与单图实验需另行确定范围。

每次交接记录日期、源码与静态提交、改动文件、运行命令、通过项、未验证项、证据路径和下一步。在 [AI_HANDOFF.md](AI_HANDOFF.md) 顶部补充断点，流程改变时同步更新本文。

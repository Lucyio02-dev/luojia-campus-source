# 资产许可与署名

珞珈漫游的原创代码采用 MIT。项目有权许可的原创模型和贴图采用 CC BY-NC-SA 4.0。第三方软件、数据、材质、题字和学校标识按各自的许可或权利说明处理。

## 原创代码、模型与贴图

| 内容 | 适用条款 |
| --- | --- |
| 原创应用代码、构建与测试脚本等软件实现 | MIT。复制或分发软件的全部或实质部分时须保留版权和许可声明。[项目 LICENSE](LICENSE) · [MIT 英文原文](https://opensource.org/license/mit) |
| 项目原创模型与贴图，包括 `authoring/` 中的原创部分、`public/survey/luoying.bin` 和 `xinghu.bin` 中的原创几何、`cherry.webp` 花枝与 `trees.webp` 树冠图集的原创贴图 | CC BY-NC-SA 4.0。可在非商业用途下共享和改编，注明来源、许可及改动。共享改编件时应使用相同许可或该许可认可的兼容条款。[许可摘要](https://creativecommons.org/licenses/by-nc-sa/4.0/) · [英文法律文本](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en) |

Blender 工程、场景构建器、模型数据与构建后的 HTML、脚本或 ZIP 可能同时包含代码、建模几何、贴图、真实地理数据和校方标识。可复用的原创软件实现适用 MIT。场景构建器中用于定义项目原创模型的造型数据和原创贴图适用 CC BY-NC-SA 4.0。采用外部来源的字形、数据和素材沿用下文列出的权利说明。打包和转码后的对应内容适用相同条款。

预览截图、地点缩略图等场景渲染图包含多类内容。模型和贴图许可覆盖其中可单独识别的对应原创资产，渲染图整体的再利用需核实其中各项权利。CC BY-NC-SA 4.0 的项目授权限于原创模型与贴图。项目的其他原创内容适用其单独标示的条款或由相应权利人保留。

### 原创资产署名示例

> 「珞珈漫游 · 樱花花枝图集」，© 2026 Lucyio02-dev。源文件来自[珞珈漫游](https://github.com/Lucyio02-dev/luojia-campus-source/blob/main/public/survey/cherry.webp)，按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 提供。本版本裁剪了透明边缘并调整了色温。

请将示例中的作品名、来源链接和改动换成所用资产的实际信息，保留原有署名和已注明的前序改动。混合引用时同时保留第三方条款规定的署名。

## 地图与空间数据

| 数据 | 仓库中的对应内容 | 许可和署名 |
| --- | --- | --- |
| OpenStreetMap 道路、建筑、水域等要素 | `research/gis/overpass.json`、`research/gis/*.osm` 和运行数据库中的 OSM 衍生内容 | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| GEDTM30 v1.2 裸地模型 | `research/gis/gedtm.npz`、经过裁切、重投影和局部地面调整的高程底座 | [Yufeng Ho 与 Tom Hengl](https://zenodo.org/records/15645631) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| CNBH-10m 建筑高度 | `research/gis/cnbh.npz`、按建筑轮廓采样后的高度估算 | [Wanben Wu](https://zenodo.org/records/7923866) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| High Resolution Canopy Height Maps | `research/gis/canopy.npz`、经采样、分簇及补植的树冠参考 | [Meta and World Resources Institute (WRI), 2024](https://registry.opendata.aws/dataforgood-fb-forests/) · Source imagery for CHM © 2016 Maxar. Accessed 12 December 2026. · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

从网页的「漫游指南 → 场景与资料来源 → 导出衍生数据」可取得 `atlas.bin`、`relief.bin`、`groves.bin` 和 `walking.bin`。保留原数据署名，标明自己所做的修改，并按 ODbL 提供公开使用的适用衍生数据库。文件字段、投影及处理步骤见 [DATA.md](DATA.md)。

## 材质、地标题字与学校标识

- `public/materials/` 中的天空全景、石面、沥青、树皮和草地来自 Poly Haven 与 ambientCG，采用 CC0。具体作品、作者及加工记录见 [REFERENCES.md](REFERENCES.md)。[Poly Haven 许可](https://polyhaven.com/license) · [ambientCG 许可](https://docs.ambientcg.com/license/)
- 珞珈门北面题字按东窗屿 2024 年 6 月 26 日拍摄的照片描摹、简化和立体化。复用该来源及其适用衍生部分时，请保留署名、许可链接和改动说明。[原照片](https://commons.wikimedia.org/wiki/File:Wuhan_University_Paifang_2024.jpg) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 珞珈门南面题字按公开正面照片描摹。该来源的再利用授权尚待核实。行政楼正门的校名字样取自校方发布的形象资料，轮廓保存在 `research/admin/inscription.json`。[大门照片来源](https://live.eol.cn/watch/7655303) · [武汉大学标识](https://www.whu.edu.cn/xxgk/wdbs.htm)
- 武汉大学的校名标准字、校徽、校标组合等学校标识应遵循校方要求并向实际权利人核实可用范围。网页左上角圆形图案是项目绘制的校门线图。场景中的校名与校训用于呈现校园原有设施，学校名称和地标也用于标注漫游地点。[武汉大学标识](https://www.whu.edu.cn/xxgk/wdbs.htm)
- 校园参考照片、视频、图纸和 Esri 影像用于外形与位置校核。按各原作者或提供方说明使用，原照片、视频及影像瓦片未随运行包分发。[REFERENCES.md](REFERENCES.md)

## 第三方程序

网页随附 Three.js（MIT）、Lucide（ISC，含来源于 Feather 的 MIT 部分）和 fflate（MIT）的版权与许可全文。网站包中的 [LICENSES.txt](LICENSES.txt) 和离线 HTML 均携带这些许可。Vite、Rollup 和 esbuild（MIT），以及 Sharp 和 Playwright Core（Apache 2.0）用于构建或测试。工具和传递依赖按各自 npm 包内的许可文件提供，以 `package-lock.json` 锁定的版本为准。

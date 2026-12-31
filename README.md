# 珞珈漫游 · 武汉大学三维校园

珞珈漫游是一个基于 Three.js 的校园漫游项目。从九一二操场出发，可以步行穿过樱花大道和樱顶，也可以俯瞰校园、沿路自动行进或拍照。文理学部与信息学部在同一坐标系中连续加载。

**[在线漫游](https://luojia-campus.pages.dev/)** · [手机横屏](https://luojia-campus.pages.dev/?landscape=1&mode=balanced) · [备用站点](https://lucyio02-dev.github.io/luojia-campus/) · [下载源码 ZIP](https://github.com/Lucyio02-dev/luojia-campus-source/archive/refs/heads/main.zip)

[![九一二操场上空的实际网页画面，远处可见行政楼与珞珈山](docs/screenshots/campus-overview.jpg)](https://luojia-campus.pages.dev/?mode=balanced)

## 从哪里开始

| 地点或路线 | 可以看到什么 |
| --- | --- |
| [樱花大道](https://luojia-campus.pages.dev/?view=sakura) · [樱顶](https://luojia-campus.pages.dev/?view=old) | 老斋舍、树穴和落瓣，沿志德门台阶可接着走到老图书馆 |
| [落英湖俯瞰](https://luojia-campus.pages.dev/?view=museum&look=lake) · [落英湖北岸步行](https://luojia-campus.pages.dev/?view=museum&look=lake&walk=1) | 从万林艺术博物馆旁看湖面，或沿北岸慢走 |
| [桂园操场](https://luojia-campus.pages.dev/?view=osmanthus) · [星湖](https://luojia-campus.pages.dev/?view=star) | 看宋卿体育馆和场边看台，或沿湖观察博望亭和折桥 |
| [从牌坊走到信图](https://luojia-campus.pages.dev/?trail=between) | 查看路线和高程，点「从起点出发」跨校区步行 |

<a href="https://luojia-campus.pages.dev/?view=sakura"><img src="docs/screenshots/cherry-avenue.jpg" width="48%" alt="网页中的樱花大道与老斋舍"></a>
<a href="https://luojia-campus.pages.dev/?view=museum&amp;look=lake"><img src="docs/screenshots/luoying-lake.jpg" width="48%" alt="从网页中俯瞰落英湖与万林艺术博物馆"></a>

以上为公开站点的实际运行截图。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。

### 漫游操作

| 操作 | 桌面端 | 手机 |
| --- | --- | --- |
| 行走和转头 | WASD 或方向键，拖动画面转头，Shift 加速 | 左下摇杆移动，拖动画面转头 |
| 切换俯瞰与步行 | G 切换，E 升高，Q 降低 | 点击「俯瞰」或「步行」，用升降按钮调整高度 |
| 打开地图 | M 打开，点击地点照片直达，点击脚印沿路前往 | 点击小地图，双指缩放，选地点或路线 |
| 自动导览和拍照 | 点底部「自动导览」，空格暂停或继续，Esc 退出，P 拍照 | 用底部按钮播放、暂停或退出，点击拍照按钮保存画面 |

自动导览包含 18 段运镜，约两分十二秒。手机竖屏时可点击右上角「横屏」，用「退出横屏」恢复跟随系统方向。桌面和手机默认使用标准画质。设备负载较高时，可在右上角画质菜单中选择「省内存」，也可使用 [省内存入口](https://luojia-campus.pages.dev/?mode=lite)。

<details>
<summary>查看全部八条路线</summary>

路线详情可滑动高程曲线，查看对应位置和模型高程。以下里程按场景中的水平投影取整。

| 路线 | 模型里程 | 沿途地点 |
| --- | ---: | --- |
| [穿过牌坊上樱顶](https://luojia-campus.pages.dev/?trail=blossoms) | 1,041 m | 珞珈门、自强大道、鲲鹏广场、志德门 |
| [从樱顶走到行政楼](https://luojia-campus.pages.dev/?trail=steps) | 462 m | 老图、樱花大道、九一二南看台折梯 |
| [沿环山北路爬坡](https://luojia-campus.pages.dev/?trail=grove) | 707 m | 学府路、上山弯道与林地 |
| [从珞瑜门到信图](https://luojia-campus.pages.dev/?trail=southern) | 491 m | 友谊广场、一教西拱门、信操 |
| [信操到星湖](https://luojia-campus.pages.dev/?trail=water) | 664 m | 老国重、折桥、博望亭 |
| [从牌坊走到信图](https://luojia-campus.pages.dev/?trail=between) | 913 m | 汉林西路口、求是大道、求是二路 |
| [绕九一二跑一圈](https://luojia-campus.pages.dev/?trail=lap912) | 400 m | 西直道、南看台、北弯道 |
| [绕信操跑一圈](https://luojia-campus.pages.dev/?trail=lapinfo) | 400 m | 主席台、信图、主教 |

</details>

校园模型和里程供虚拟参观使用。道路、高程、楼高和植被包含推估，实际出行与测绘请使用正式资料。范围、投影和精度依据见 [校园数据说明](DATA.md)。

## 下载与本地运行

在线版可以直接在支持 WebGL 2 的浏览器中打开。要修改项目或生成离线版，可[下载当前源码 ZIP](https://github.com/Lucyio02-dev/luojia-campus-source/archive/refs/heads/main.zip)并解压，也可克隆仓库。

```sh
git clone https://github.com/Lucyio02-dev/luojia-campus-source.git
cd luojia-campus-source
```

使用 Node.js 24 和 npm，在源码根目录安装依赖并启动开发环境。打开 [http://127.0.0.1:5288/](http://127.0.0.1:5288/)。

```sh
npm ci
npm run dev
```

### 下载或生成离线版和静态网站

[正式版本](https://github.com/Lucyio02-dev/luojia-campus-source/releases) 提供可直接打开的离线 HTML、网站包、可复建源码包和 SHA-256 清单。需要贡献代码、查看发布流程或还原完整开发环境时，请检出对应的 Git 标签。网页中的“校园版 3.0”是场景名称，实际交付版本以文件名和标签为准。

```sh
npm run build
```

- **离线版**　双击源码根目录生成的 `珞珈漫游·校园版3.2.0.html`，构建后的单文件可以断网打开。建议使用启用硬件加速的 Chrome 或 Edge。手机优先使用在线版。
- **网站版**　构建输出位于 `dist/`。运行 `npm run preview` 后打开 [http://127.0.0.1:4288/](http://127.0.0.1:4288/)。要生成带校验清单的网站 ZIP 和源码 ZIP，在构建成功后运行 `python -X utf8 scripts/package.py`。更多步骤见 [开发与构建](DEVELOPMENT.md)。

## 参与项目

- [报告问题或提出建议](https://github.com/Lucyio02-dev/luojia-campus-source/issues/new/choose)。反馈场景时，欢迎附上地点、入口链接、可复现操作和截图。
- [贡献指南](https://github.com/Lucyio02-dev/luojia-campus-source/blob/main/CONTRIBUTING.md) 说明分支、测试、预览和提交 PR 的流程。
- [开发与构建](DEVELOPMENT.md) 涵盖渲染模块、地形和模型再生成及性能测试。[验收记录](ACCEPTANCE.md) 记录浏览器、场景和设备的检查范围。

## 许可与署名

原创代码采用 [MIT](LICENSE)。原创模型和贴图采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，允许按署名、非商业、相同方式共享的条件复用。地图数据、第三方软件、外部素材、武汉大学标识和题字适用各自条款。混合文件的处理、例外和署名示例见 [资产许可与署名](ASSET_LICENSE.md)。

数据字段与来源见 [DATA.md](DATA.md)，实景建模依据和 CC0 材质来源见 [REFERENCES.md](REFERENCES.md)。随网页分发的第三方软件许可见 [LICENSES.txt](LICENSES.txt)。

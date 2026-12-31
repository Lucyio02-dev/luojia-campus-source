# 录制原生界面的全程自动导览

在源码仓库根目录操作。先安装锁文件中的依赖，并准备 Chrome 和 FFmpeg。两个脚本都优先读取环境变量 `FFMPEG` 指定的可执行文件，未设置时从 `PATH` 查找 `ffmpeg`。默认录制使用 NVIDIA NVENC。没有相应编码器时，可以在录制前明确选择 `--software` 使用 libx264。两种编码器的文件大小和压缩结果可能不同，脚本不会自动切换。

## 录制和复查

用一个终端启动开发站。录制依赖开发模式的 `window.survey` 接口，默认连接 `http://127.0.0.1:5288/`。需要改变地址时，设置不含凭据的 `DEV_URL`，指向同一源码版本的开发站根目录。

```sh
npm ci
npm run dev
```

在另一个终端依次运行以下两条命令。在有计算任务调度要求的环境中，将各命令分别交给本机调度器。

```sh
node scripts/record-native-tour.mjs
node scripts/check-native-tour.mjs
```

脚本只点击一次网页的「自动导览」，使用晴昼、标准画质和原有界面，逐帧推进导览时钟。录制全长 132 秒，共 18 章、3960 帧，输出 1920 × 1080、30 fps 的静音 H.264 视频。录制中断时先保留现场。当前实现要求连续录制，不支持从中间章节续录。

## 产物

输出目录为 `shots/native-tour/<版本>/`，版本取自 `package.json`。录制前脚本会独占创建该目录。同一版本重录之前，先把上一次的整个目录归档到独立位置，保留已有视频及检查结果。完成时，脚本在同一目录中以硬链接发布成片并移除草稿名，文件系统须支持硬链接。若发布失败，请先检查 `capture.mp4` 和 `record.json`。

| 文件 | 核对内容 |
| --- | --- |
| `珞珈漫游·全程自动导览-<版本>-1080p.mp4` | 保留原界面的全片 |
| `record.json`、`chapters.ffmeta`、`frame-*.jpg` | 录制状态、章节边界和录制时的抽帧 |
| `check.json`、`contact.jpg` | 成片 SHA-256、解码检查及每章中间帧的联系表 |

检查历史视频时，可直接指定文件。结果写入 `shots/native-tour/checks/<视频 SHA-256>/`，以当前源码中的导览时序为核对依据。同一文件复查会刷新对应的检查报告和联系表。

```sh
node scripts/check-native-tour.mjs "path/to/movie.mp4"
```

验收时核对 `record.json` 的 `complete` 和 `check.json` 的 `passed`。检查脚本逐帧解码，核对帧数、尺寸、时间戳、章节覆盖、音视频流和冻结区间。仍需人工查看联系表和成片，确认地标、原生界面、过渡和运动效果，排查烧录字幕或光标。将成片和证据一起归档，`shots/` 不会随 Git 提交。

## 樱花图集的原始投影

只有重新制作花簇贴图时才需此步骤。运行 `node scripts/cherry.mjs <目录>` 指向 Blender 生成的 `cherry.png` 所在目录。显式参数优先，未传参数时依次查找相对源码仓库的 `../experiments/blender-lab/out/bloom/` 和旧目录 `../luojia-blender-lab/out/bloom/`。执行会重新写入受版本管理的 `public/survey/cherry.webp`，请先保存已有修改。

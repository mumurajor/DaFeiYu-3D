# 大肥鱼 · DaFeiYu 3D

用 Three.js 构建的赛璐璐风格角色。模型从曲线、截面和网格生成，浏览器内完成蒙皮、动作、二次运动和表情绘制。非官方角色创作。

![大肥鱼多视角建模预览](docs/preview.png)

## 直接体验

- **交互版**：下载仓库并解压，直接用支持 WebGL 2 的桌面浏览器打开 [index.html](index.html)。它是自包含文件，可以单独离线使用，无需启动服务器。
- **模型文件**：下载 [character.glb.zip](model/character.glb.zip)，解压后将 `character.glb` 导入 Blender 或支持 glTF 2.0 的查看器。网页运行不依赖此文件。
- **视角对比**：[face-0.html](face-0.html) 是关闭面部视角修正的版本，便于与默认版本比较。

拖动旋转，滚轮缩放，右键平移。底部可切换待机、走路、跑步和跳舞。右侧有物理、表情、头部与手部特写，右上角可导出透明 PNG 或带动作的 GLB。

## 骨骼与表情

模型使用一套含 528 个关节的骨架，身体、手指、发束、服饰、鲸尾及尾鳍共用。打开动态物理面板，可显示骨骼和碰撞体，调整重力、刚度、阻尼、风力，观察转头、转身和动作切换时的跟随效果。

![动作示例](docs/motion-preview.png)

表情可组合眼型、视线、瞳孔、高光、眉形、嘴形、脸红、阴影、耳鳍和呆毛。可从自然、开心、惊讶、心动、得意、嫌弃六种预设开始调整。

![表情示例](docs/special-expressions.png)

**导出范围**：GLB 包含网格、材质、贴图、蒙皮，以及 `idle`、`walk`、`run`、`dance` 四段循环动画。导出时会按当前表情生成面部贴图，身体和二次运动按 30 fps 烘焙。实时表情控制、视角修正与交互物理依赖网页脚本，并非通用 GLB 查看器功能。要保留可编辑的实时效果，请使用源码。

## 从源码构建

使用 Node.js 22 和 npm。在项目根目录执行：

```sh
npm ci
npm run build
```

构建会从 `template.html` 和 `viewer.js` 生成两个独立 HTML 文件。修改源码后重新构建即可。

安装了桌面版 Chrome 时可运行 `npm test`。它使用 Playwright 检查多视角、桌面和移动尺寸、旋转、PNG 与 GLB 导出，并重新载入模型验证动作。生成的截图和未压缩 GLB 放在根目录，不替换 `model/` 中的归档。

## 文件索引

| 模块 | 文件 |
| --- | --- |
| 几何、着色和描边 | [geometry.js](geometry.js)、[skin-paint.js](skin-paint.js) |
| 头部、刘海、面部视角 | [head.js](head.js)、[fringe.js](fringe.js)、[portrait-view.js](portrait-view.js) |
| 躯干、手、服装与尾巴 | [body.js](body.js)、[hands.js](hands.js)、[hand-shape.js](hand-shape.js)、[skirt.js](skirt.js) |
| 骨骼、动作、发丝和衣物物理 | [body-motion.js](body-motion.js)、[hair-rig.js](hair-rig.js)、[outfit.js](outfit.js) |
| 表情、交互与导出 | [expressions.js](expressions.js)、[viewer.js](viewer.js)、[motion-clips.js](motion-clips.js) |
| 对照与测试 | [check.cjs](check.cjs)、各部位的 `*-check` 脚本、[建模资料](docs/README.md) |

本仓库只收录角色工程和建模资料，不含影片制作工程、配音、配乐或成片。第三方依赖的许可说明见 [notices](notices/)。

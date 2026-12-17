![Qwen Image Studio](docs/banner.png)

# Qwen Image Studio

**Qwen-Image-Edit-2511 的 TypeScript 全栈复刻：一个能日常使用的 AI 图片编辑工作台。**

[![License: MIT](https://img.shields.io/badge/License-MIT-7b6cff.svg)](LICENSE)
[![Vue 3](https://img.shields.io/badge/Vue-3-42b883.svg)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6.svg)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-%E2%89%A520-3ddc97.svg)](https://nodejs.org)
[![Express 5](https://img.shields.io/badge/Express-5-000000.svg)](https://expressjs.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-ff6ec7.svg)](#贡献)

项目起点是 AI Studio 星河社区上的模型页 [Qwen/Qwen-Image-Edit-2511](https://aistudio.baidu.com/modelsdetail/41894?ad-from=10000405)（Apache 2.0）——它只给了 diffusers 推理片段，没有可用的产品界面。于是把"能编辑图片的模型"补成"能编辑图片的工作台"：前端负责创作与对比，后端负责排队、推理与归档。

**一句话：上传参考图，说一句话，改你想改的地方。**

![功能总览](docs/overview.png)

## 功能特性

| 能力 | 说明 |
| --- | --- |
| 单图编辑 | 上传参考图 + 自然语言指令，主体保持不变，只改你描述的部分 |
| 多图合成 | 最多 3 张参考图，用于人物合影、多角度产品组合 |
| 输出控制 | 1:1 / 4:3 / 3:4 / 16:9 / 9:16，标准 / 高清，单次 1–4 张，随机种子可复现 |
| 任务队列 | 服务端排队（默认并发 1）、实时进度、取消、重试，刷新页面不丢任务 |
| 结果工作流 | 前后对比滑杆、原图查看、下载、一键"用作参考图"二次编辑 |
| 历史记录 | SQLite 归档，参数回填、重试、删除 |
| 前后端类型安全 | 全仓 TypeScript，`pnpm typecheck` 全绿 |

## 界面预览

| 空状态 | 生成中 |
| --- | --- |
| ![空状态](docs/screenshots/01-empty.png) | ![生成中](docs/screenshots/02-generating.png) |

| 前后对比 | 历史归档 |
| --- | --- |
| ![对比](docs/screenshots/03-compare.png) | ![历史](docs/screenshots/04-history.png) |

## 快速开始

```bash
cd qwen-image-studio
pnpm install            # Node >= 20，pnpm >= 9
cp .env.example .env    # 默认 PROVIDER=mock，无需任何凭证
pnpm dev                # 前端 http://localhost:5173，后端 http://localhost:8787
```

> 首次 `pnpm install` 若提示 `Ignored build scripts`，执行一次 `pnpm approve-builds --all`（`better-sqlite3` / `sharp` 需要本地编译）。仓库里的 `pnpm-workspace.yaml` 已声明 `allowBuilds`，新版 pnpm 会自动放行。

生产构建：

```bash
pnpm build              # 服务端 tsc + 前端 vite build
pnpm start              # 单进程在 http://localhost:8787 提供 API 与静态页面
```

示例素材在 `samples/`（`portrait.jpg` 人像、`sneaker.jpg` 产品图），可直接拖进工作台试。

## 接入 AI Studio 星河社区（真实模型）

Mock 模式只是为了在没有 GPU、没有凭证时也能把上传 → 排队 → 推理 → 归档整条链路跑通。接真实模型分三步：

1. **部署服务**：在 AI Studio 中把 `Qwen/Qwen-Image-Edit-2511` 部署为在线推理服务（模型页「快速开发 / 使用模型创建新项目」，或用 Notebook 起 `QwenImageEditPlusPipeline` 并包一层 HTTP），拿到服务地址。
2. **拿令牌**：AI Studio 个人中心 → 访问令牌，复制 Access Token。
3. **改 `.env`**：

```ini
PROVIDER=aistudio
AISTUDIO_TOKEN=你的访问令牌
AISTUDIO_BASE_URL=https://你的服务地址        # 不带末尾斜杠
AISTUDIO_PATH=/v1/images/edits               # 推理接口路径
AISTUDIO_PROTOCOL=openai-images              # 或 task
AISTUDIO_MODEL=Qwen/Qwen-Image-Edit-2511
```

重启后端即可，前端顶栏的 `Mock` 标记会消失。

适配层支持两种协议，按你部署的服务形态选：

- `openai-images`：`POST {BASE}{PATH}`，`multipart/form-data`，字段 `model / prompt / negative_prompt / image[] / n / size / response_format=b64_json`，一次同步返回图片。响应里 `data[].b64_json`、`data[].url`、`images[]` 等常见结构都能解析。
- `task`：`POST {BASE}{PATH}` 提交 JSON（图片以 data URL 传入）拿到 `task_id`，再 `GET {BASE}{POLL_PATH}/{task_id}` 轮询 `status / progress / images`。

如果你们的服务字段不一样，只需要改 `apps/server/src/providers/aistudio.ts` 里的请求体与 `extractImages()` 解析，队列、进度、归档都不用动。

## 架构

```
qwen-image-studio/
├── apps/
│   ├── server/                     # Node + TS 服务端
│   │   └── src/
│   │       ├── index.ts            # Express 入口、SSE、静态托管
│   │       ├── config.ts           # 环境变量
│   │       ├── db.ts               # SQLite 表结构与查询
│   │       ├── storage.ts          # 图片落盘 / 归一化 / 读取
│   │       ├── queue.ts            # 任务队列、进度、取消、重启恢复
│   │       ├── routes/             # uploads / tasks / assets
│   │       └── providers/          # mock.ts、aistudio.ts、统一接口
│   └── web/                        # Vue 3 工作台
│       └── src/
│           ├── components/         # TopBar / ParamPanel / CanvasStage / CompareSlider / SidePanel / Lightbox / ToastStack
│           ├── stores/studio.ts    # Pinia 状态机：参数、上传、任务、轮询、SSE
│           └── api.ts types.ts
├── samples/                        # 示例素材
├── docs/                           # banner.html / overview.html（截图源文件）与 screenshots/
├── data/                           # 运行时生成：studio.db + inputs/ + outputs/
└── .env.example
```

README 里的 Banner 与总览图由 `docs/banner.html`（1600×560）、`docs/overview.html`（1600×900）渲染截图，改文案直接改 HTML 再截图，不用打开设计软件。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查、队列并发 |
| GET | `/api/meta` | Provider 信息、限制、预设指令 |
| POST | `/api/uploads` | `multipart/form-data`，字段 `files`，最多 3 张，≤12MB/张 |
| POST | `/api/tasks` | 创建任务：`prompt / negativePrompt / inputAssetIds / aspectRatio / quality / count / seed` |
| GET | `/api/tasks?limit=` | 任务列表（含输入、输出资产） |
| GET | `/api/tasks/:id` | 单个任务 |
| POST | `/api/tasks/:id/cancel` | 取消排队 / 运行中的任务 |
| POST | `/api/tasks/:id/retry` | 以相同参数重新排队 |
| DELETE | `/api/tasks/:id` | 删除任务 |
| GET | `/api/events` | SSE 推送任务状态（前端另有 1.6s 轮询兜底） |
| GET | `/api/assets/:id` | 读取图片，`?download=1` 触发下载 |

## 设计取舍

- **队列放在服务端而不是前端**：GPU 推理并发有限，`QUEUE_CONCURRENCY` 控制同时跑几个任务，刷新页面、关掉浏览器任务也不会丢。
- **图片统一归一化为 sRGB PNG**：规避手机照片的 EXIF 旋转、CMYK、超大尺寸导致模型侧读取异常；输出再做一次调色板压缩（3.5MB → 约 0.7MB，肉眼无明显损失）。
- **进度是"诚实"的**：Mock 按阶段汇报，真实协议有 `progress` 就用真实值，没有就按状态给保守区间，不假装精确。
- **失败可恢复**：服务重启会把中断的 `running` 任务标记失败而不是永久卡住，历史里可直接重试。
- **模型可插拔**：Provider 接口只有 `edit()` 一个方法，换模型/换服务只改一个文件，前端零改动。

## 后续计划

- [ ] 登录与用量配额（当前无鉴权，仅适合本地 / 内网）
- [ ] 对象存储（S3 / OSS）替换本地 `data/`，支持多实例
- [ ] 批量任务（拖入多张图 + 同一指令矩阵式生成）
- [ ] 局部重绘（蒙版涂抹后交给模型）
- [ ] 结果评分与收藏，沉淀提示词库

## 已知限制

- 默认 Mock Provider 只是用 Sharp 做调色 / 合成，用来演示交互与链路，**不代表真实模型效果**。
- 真实推理质量、耗时取决于你在 AI Studio 上部署的机器规格。
- 单机 SQLite + 本地磁盘存储，适合单实例；水平扩容需要把存储和队列外置。
- 本项目为独立复刻实现，与阿里通义千问 / 百度飞桨无隶属关系；模型权重与名称遵循其原始许可证（Apache 2.0）。

## 贡献

Issue、PR、使用反馈都欢迎。提交前请跑：

```bash
pnpm typecheck && pnpm build
```

## License

[MIT](LICENSE) © 2026 ClawGeek

# FreeFrame

**可自托管、开源的媒体审阅平台 —— Frame.io 的协作替代方案。**

[简体中文](README.md) | [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker)](docker-compose.prod.yml)

> 本仓库是 [Techiebutler/freeframe](https://github.com/Techiebutler/freeframe) 的简体中文定制版 fork（[hlcc/freeframe-cn](https://github.com/hlcc/freeframe-cn)）：在保留原版全部能力的基础上，加入了源码级简体中文界面、通知默认仅应用内、查看器字段显示上传者与审核状态等改动。详见 [Fork 定制说明](docs/fork-customizations.md)；英文原版见 [README.en.md](README.en.md)。

FreeFrame 为制作公司和创意团队提供一个可自托管的平台，用于审阅视频、图片和音频素材，支持帧精确的评论、画面标注和审批流程。你的媒体始终留在自己的基础设施上。

![FreeFrame 审阅播放器 —— 帧精确的时间码评论、带访客回复的讨论串以及时间线标记](docs/images/review-player.png)

<p align="center"><em>帧精确的审阅：带时间码的评论讨论串、访客回复、已解决的区间和 SMPTE 时间码 —— 都运行在你自己的基础设施上。</em></p>

---

## 功能特性

**本 fork 的定制**

- **源码级简体中文界面** —— 未保存过选择时自动跟随系统 / 浏览器语言；可在「设置 → 账户 → 语言」中切换，之后登录页也沿用该选择
- **通知默认仅应用内** —— 新用户以及从未保存过通知偏好的用户默认不发送邮件；已有的显式偏好不受影响
- **查看器「字段」标签页** —— 显示当前版本的上传者，以及绑定到该版本的审核状态（已通过 / 需修改 / 已拒绝 / 待审核），随版本切换和最新结论实时更新

**上游原有功能**

- **视频审阅**：HLS 自适应码流，帧精确的时间码评论
- **将评论导出到 NLE**：DaVinci Resolve（marker EDL）、Final Cut Pro（FCPXML）、Premiere Pro（XML）或 CSV
- **图片与音频审阅**：支持画面标注与波形可视化
- **绘图标注**：使用画板工具在任意画面上绘制
- **讨论串评论**：支持 @提及、表情回应和附件
- **审批流程**：按审阅人追踪各自的审批状态
- **版本对比**：任意两个版本并排或通过划像滑块对比，各自保留独立的评论和标注
- **文件夹整理**：在项目内按文件夹组织素材
- **团队协作**：基于角色的权限（组织、团队、项目层级）
- **分享链接**：面向外部审阅者，支持密码保护与过期时间
- **访客评论**：通过分享链接评论，无需注册账号
- **截止日期追踪**：附带邮件提醒
- **实时更新**：通过 Server-Sent Events 推送
- **彻底白标**：自定义工作区名称、Logo、站点图标和强调色，覆盖整个应用、分享链接与邮件；可关闭「Powered by FreeFrame」徽标
- **自托管**：使用 Docker Compose 部署，可运行在任意服务器或云主机上

### 任意两个版本并排对比

把两条剪辑或修订版同时放到屏幕上，一眼看清改了什么。视频以帧精确同步播放，左右各带独立音轨，支持逐帧步进，以及为重新剪辑过的版本设置偏移微调；视频和图片都能并排或拖动划像对比。每个版本保留自己的评论串和标注，整个对比视图还可以通过 URL 分享。

![版本对比 —— 两个同步播放的视频版本并排显示，各自带有时间码评论串、独立音轨和帧偏移微调](docs/images/video-version-screen.png)

| 图片并排对比 | 划像滑块对比 |
|---|---|
| ![图片版本并排对比 —— 插画的 v1 和 v2，各自带有评论](docs/images/image-version-compare-sidebyside.png) | ![图片版本划像对比 —— 拖动分隔线，左侧显示 v1，右侧显示 v2](docs/images/image-version-compare-wipe.png) |

### 把评论直接带进剪辑

把一个版本的时间码评论导出为剪辑软件可导入的时间线标记 —— DaVinci Resolve（marker EDL）、Final Cut Pro（FCPXML）、Premiere Pro（XML）或 CSV —— 让审阅意见精准落在时间线的对应帧上。

导出流程、格式选择与帧率问题排查见 [将评论导出到 NLE](docs/comment-export.md)。

<p align="center">
  <img src="docs/images/comment-export.png" alt="导出评论菜单 —— DaVinci Resolve (EDL)、Final Cut Pro (FCPXML)、Premiere Pro (XML) 和 CSV" width="480">
</p>

### 与客户分享 —— 无需注册账号

发送一个链接，客户无需注册即可审阅和评论。每一条链接的控制权都在你手里：评论 / 下载权限、访问口令、过期时间、水印和外观。

| 客户视角（无需登录） | 你的分享链接设置 |
|---|---|
| ![公开分享链接 —— 客户无需账号即可浏览素材并评论](docs/images/share-client-view.png) | ![分享链接设置 —— 权限、口令、过期时间、水印](docs/images/share-link-settings.png) |

### 打造你自己的品牌，而不是我们的

设置一次工作区名称、Logo 和强调色，整个平台都会随之变化 —— 登录页、侧边栏、浏览器标签、分享链接，以及客户收到的邮件。关闭「Powered by FreeFrame」徽标（下方截图中仍处于开启状态），就再也看不出你的工作室用的是哪套软件。

![品牌化登录页 —— 工作室自己的 Logo、工作区名称和强调色贯穿始终](docs/images/branding-login.png)

实时预览会把应用、登录页和邮件与设置控件并排展示，保存之前就能看到改动的效果。

| 品牌化应用的实时预览 | 设置控件 |
|---|---|
| ![设置 → 实例 → 品牌设置 预览：忠实还原的应用外壳，套用工作室的 Logo、名称和强调色](docs/images/branding-preview.png) | ![设置 → 实例 → 品牌设置：工作区名称、强调色选择器、浅色和深色 Logo 槽位](docs/images/branding-settings.png) |

## 快速开始（开发环境）

**前置要求：** Docker 与 Docker Compose

```bash
git clone https://github.com/hlcc/freeframe-cn.git
cd freeframe-cn
cp .env.example .env
docker compose -f docker-compose.dev.yml up --build
```

打开 [http://localhost:3000](http://localhost:3000) 即可访问 FreeFrame。第一个注册的用户会成为超级管理员。

**开发环境运行的服务：**

| 服务 | 地址 |
|------|------|
| 前端 | http://localhost:3000 |
| API | http://localhost:8000 |
| API 文档 | http://localhost:8000/docs |
| 存储控制台（Silo） | http://localhost:9001 |

> 本地开发时，可在 `.env` 中设置 `STALE_UPLOAD_TIMEOUT_HOURS=0` 和 `SOFT_DELETE_RETENTION_DAYS=0`，关闭后台定时清理任务，避免演示数据被自动删除。

### 局域网上其他设备访问

默认情况下，开发环境只能从本机访问（`localhost`）。如果想从同一网络中的手机或另一台电脑打开 FreeFrame，请把几个 URL 指向本机的局域网 IP —— 用 `ipconfig getifaddr en0`（macOS）或 `hostname -I`（Linux）查看 —— 然后重建容器。

在 `.env` 中（把 `192.168.1.50` 替换成你的 IP）：

```env
NEXT_PUBLIC_API_URL=http://192.168.1.50:8000   # web → API（打包进浏览器 bundle）
FRONTEND_URL=http://192.168.1.50:3000           # 邀请 / 验证码邮件中的链接
CORS_ALLOW_ORIGINS=*                            # API 和存储允许局域网来源
S3_PUBLIC_ENDPOINT=http://192.168.1.50:9000     # 预签名的上传 / 下载 URL
```

```bash
docker compose -f docker-compose.dev.yml up -d --force-recreate
```

然后从局域网内任意设备访问 `http://192.168.1.50:3000`。服务端设置（`DATABASE_URL`、`S3_ENDPOINT` 等）仍使用 Docker 内部主机名，只有上面这些浏览器可见的 URL 需要改。

> `*` 通配符只是为了方便局域网测试，不要在生产环境使用。安全的配置方式见 [docs/deployment.md](docs/deployment.md)。

## 发布渠道

本仓库是以上游 v1.25.0 为基础的定制 fork，只维护 `main` 分支，没有上游那样的 `stable` / `latest` 分支，也没有预构建镜像。生产环境使用时请固定到某个 commit（`git checkout <commit>`），或自行打 tag。

上游 Techiebutler/freeframe 的发布渠道如下（详见 [README.en.md](README.en.md#release-channels)）：

| 引用 | 是什么 | 适用场景 |
|------|--------|----------|
| `stable` | 上游最近验证过的发布版 —— 有问题的版本不会被提升到这里 | **生产（安全默认）**：`git clone -b stable …`，之后 `git pull` 更新 |
| `latest` | 上游最新发布的版本（每次发布都会移动） | 想更快用上新功能、也能接受偶发回归 |
| `vX.Y.Z`（如 `v1.3.1`） | 不可变的固定发布标签 | 需要锁定精确版本：`git checkout v1.3.1` |
| `main` | 上游活跃开发分支，可能包含未发布或不稳定的改动 | 开发或为上游贡献代码 |

上游发布说明见 [Releases 页面](https://github.com/Techiebutler/freeframe/releases)。

## 生产部署

> 说明：下面的一键安装器与预构建镜像命令来自上游项目，安装的是上游 FreeFrame，**不包含本 fork 的定制改动**。要部署本仓库的中文版，请使用文末的「从源码构建」并克隆本仓库。

### 在全新服务器上安装（上游安装器）

这是最简单的方式；如果你从没自己搭过服务器，推荐用它。租一台服务器，运行一条命令，回答几个简短问题：网页地址（使用 HTTPS 时需要填一个接收证书通知的邮箱）、素材存放在哪里（服务器上或 S3 存储桶）、邮件服务器（SMTP）、管理员账号；如果服务器有 NVIDIA GPU，还会询问是否使用 GPU。安装器会安装 Docker、启动 FreeFrame、申请免费 HTTPS 证书、创建管理员账号并开启夜间备份。它还会告诉你视频是在 GPU 还是 CPU 上处理：只要 NVIDIA GPU 的驱动可用，确认一次即可启用（安装器会配置 NVIDIA 的容器工具包），详见 [在 GPU 上处理视频](docs/deployment.md#video-processing-on-a-gpu)。

建议租用：

- **Ubuntu 22.04、24.04 或 26.04，或 Debian 12 或 13**，amd64 或 arm64。
- **至少 2 核 CPU、4 GB 内存和 20 GB 磁盘**；团队更大或在服务器上保存素材时需要更多（见 [硬件要求表](docs/deployment.md#hardware-requirements)）。
- **80 和 443 端口**可从公网访问（在云厂商的防火墙里放行）。

登录服务器后运行：

```bash
sudo FREEFRAME_CHANNEL=stable bash -c "$(curl -fsSL https://raw.githubusercontent.com/Techiebutler/freeframe/stable/install.sh)"
```

安装器**仅适用于 Linux 服务器**：

- **支持：** Ubuntu 22.04、24.04 或 26.04，或 Debian 12 或 13，amd64 或 arm64。
- **不支持 macOS 或 Windows。** Mac 上请使用 Docker Desktop 按照[手动 Compose 部署](#或者手动部署)操作。Windows 上可在开启 systemd 的 WSL2 Ubuntu 中试用 FreeFrame，但不建议团队依赖它：Windows 重启后地址会变，电脑休眠时服务也会停止。
- **其他 Linux 发行版：** 请使用[手动 Compose 部署](#或者手动部署)。

该命令安装的是 `stable` —— 我们已为生产验证过的版本，服务器会持续跟随它：`sudo freeframe update` 会升级到提升到 stable 的下一个发布版。如果想在每个发布版发布后立即跟进，请把两处都改成 `latest`（`FREEFRAME_CHANNEL=latest` 和 `.../latest/install.sh`）。设置变量时，把它放在 `sudo` 之后：`sudo FREEFRAME_CHANNEL=stable FREEFRAME_DOMAIN=review.yourstudio.com bash -c "$(curl -fsSL https://raw.githubusercontent.com/Techiebutler/freeframe/stable/install.sh)"`。请使用这种 `bash -c` 形式，而不是 `curl ... | sudo bash`：在 Ubuntu 26.04（其 `sudo` 为 sudo-rs）上，通过管道传入的脚本无法读取你的回答（安装器会检测到并改为提示这条命令）。只有使用 `--yes` 的[无人值守安装](docs/deployment.md#unattended-installs-cloud-init-ansible)才适合用管道方式。

安装完成后，打开它打印出来的地址，用管理员账号登录，然后在管理区域邀请团队成员。如果没有配置邮件，登录验证码和邀请邮件都不会发出，也无法重置密码；邀请链接仍可从管理页面复制。

之后可用 `freeframe` 命令照看服务器：`sudo freeframe status`、`update`（会先备份）、`rollback`、`configure`、`backup`、`restore`、`logs`、`restart` 和 `uninstall`。夜间备份在 03:00 运行，保留最近 7 份，且与服务器同在本地，所以请偶尔复制到别处。内置存储中上传的媒体不包含在备份里。

安装器会拒绝已经由手动方式部署了 FreeFrame 的服务器，并保持原样不碰。DNS 设置、路由器后的办公室服务器、迁移到新服务器、无人值守安装（cloud-init、Ansible）以及故障排查，见 **[安装指南](docs/deployment.md#install-on-a-fresh-server)**。

#### 卸载 FreeFrame

`sudo freeframe uninstall` 会把 FreeFrame 从服务器上移除。它会先保存一份最终数据库备份，并把它连同之前所有备份和一份设置文件副本移到 `/root/freeframe-removed-<date>-<time>/`。然后删除 FreeFrame 的容器、夜间备份、`/opt/freeframe` 和 `freeframe` 命令。除非加上 `--delete-data`，你的数据仍保留在 Docker 卷中（数据库及存在服务器上的素材），Docker 本身也不会被动。先运行 `sudo freeframe uninstall --dry-run` 看看它会删除和保留什么。以后要重新安装或进行无人值守部署，见指南中的[移除 FreeFrame](docs/deployment.md#removing-freeframe)。

### 或者手动部署

生产环境有两种手动运行 FreeFrame 的方式，均受完整支持。它们与安装器使用同一个 `.env.prod` 设置文件，任选其一即可。

#### 运行已发布的镜像

无需克隆、无需构建：服务器上只需要 compose 文件和你的设置文件。从 v1.22.0（首个带有这些 compose 文件的发布版）起可用。

```bash
mkdir freeframe && cd freeframe
( set -e; for f in docker-compose.prod.yml docker-compose.images.yml .env.example; do
    curl -fsSLO "https://raw.githubusercontent.com/Techiebutler/freeframe/stable/$f" \
      || { echo "Could not download $f: check the ref." >&2; exit 1; }
  done ) && cp .env.example .env.prod
# 编辑 .env.prod：填写凭据、S3 和邮件配置
# 如需 SSL：再下载 docker-compose.https.yml，设置 DOMAIN 和 ACME_EMAIL，
# 并在下面的命令里加上 -f docker-compose.https.yml（见 docs/deployment.md）
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.images.yml up -d
```

`stable` 是我们验证过可用于生产的发布版。想在新版本发布后立即跟进，请改从 `latest` 下载。

`docker-compose.images.yml` 写明了它对应的发布版，所以从同一个 ref 重新下载这些文件，再 `docker compose pull`、`up -d`，就是更新方式。要固定版本，请在 `.env.prod` 中设置 `FREEFRAME_VERSION`。

#### 从源码构建（本 fork 推荐）

完整支持，且与上游一致：会在服务器上构建全部镜像。

```bash
git clone https://github.com/hlcc/freeframe-cn.git
cd freeframe-cn
cp .env.example .env.prod
# 编辑 .env.prod —— 填写凭据、S3 和邮件配置
# 如需 SSL：设置 DOMAIN 和 ACME_EMAIL，并在下面加上 -f docker-compose.https.yml
# （Traefik 随后会向 Let's Encrypt 申请证书；见 docs/deployment.md）
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

后续所有 `docker compose` 命令（`ps`、`logs`、`down`）都请带上同样的 `-f` 参数。

如需完整部署指南，包括 **SSL 配置**、**自带基础设施**（外部数据库、Redis、S3、SMTP）、扩缩容和故障排查，见：

**[生产部署指南](docs/deployment.md)**

## 架构

```
                    ┌──────────────┐
                    │   Traefik    │
                    │   :80/:443   │
                    └──────┬───────┘
                           │
               ┌───────────┴───────────┐
               ▼                       ▼
        ┌─────────────┐        ┌─────────────┐
        │   Next.js    │        │   FastAPI    │
        │   Frontend   │        │   Backend    │
        └─────────────┘        └──────┬───────┘
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                  ▼
             ┌───────────┐    ┌───────────┐     ┌───────────────┐
             │ PostgreSQL │    │   Redis    │     │  S3 Storage   │
             │            │    │           │     │ (AWS/R2/MinIO) │
             └───────────┘    └─────┬─────┘     └───────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
             ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
             │   Celery     │ │   Celery     │ │   Celery     │
             │  Transcoder  │ │   Email      │ │ Maintenance  │
             └─────────────┘ └─────────────┘ └─────────────┘
                                                     ▲
                                              ┌─────────────┐
                                              │ Celery Beat  │
                                              └─────────────┘
```

## 技术栈

| 组件 | 技术 |
|------|------|
| 前端 | Next.js 16、React 19、Tailwind CSS、Zustand |
| 后端 | FastAPI、SQLAlchemy、Pydantic |
| 数据库 | PostgreSQL 15 |
| 队列 | Celery + Redis |
| 转码 | FFmpeg（多码率 HLS） |
| 存储 | 任何 S3 兼容存储（AWS、R2、B2、Garage、Silo） |
| 反向代理 | Traefik（可选 Let's Encrypt SSL） |
| 认证 | JWT + 邮件验证码登录 |

## 文档

| 指南 | 说明 |
|------|------|
| [生产部署](docs/deployment.md) | SSL、自带基础设施、扩缩容、故障排查 |
| [架构](docs/architecture.md) | 系统设计、数据流、媒体管线、权限 |
| [将评论导出到 NLE](docs/comment-export.md) | 将审阅意见导出为 Resolve、Final Cut Pro、Premiere Pro 或 CSV 格式 |
| [贡献指南](docs/contributing.md) | 开发环境、测试、代码风格、PR 流程 |
| [环境变量](.env.example) | 带注释的完整配置参考 |
| [Fork 定制说明](docs/fork-customizations.md) | 本 fork 的改动落点、行为约定与升级注意事项 |

## 参与贡献

我们欢迎各种形式的贡献 —— **不只是代码**。用你的 NLE 测试发布版并反馈发现的问题、改进文档、提交详细的 bug 报告，以及根据真实制作经验提出工作流建议，都会推动 FreeFrame 前进。

- 阅读[贡献指南](docs/contributing.md)了解开发环境与约定
- 挑一个 [`good first issue`](https://github.com/Techiebutler/freeframe/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) 提交你的第一个 PR
- 在 [Discussions](https://github.com/Techiebutler/freeframe/discussions) 提问或提出想法

我们力求在 **48 小时内**回复新的 issue 和 PR。

## License

MIT License —— 详见 [LICENSE](LICENSE)。

---

## 联系与支持

<div align="center">

**由 [Techiebutler](https://techiebutler.com) 出品的项目**

有疑问？需要帮助？

**邮箱：** [support@techiebutler.com](mailto:support@techiebutler.com)

[![Instagram](https://img.shields.io/badge/Instagram-%23E4405F.svg?style=for-the-badge&logo=Instagram&logoColor=white)](https://www.instagram.com/techie_butler/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-%230077B5.svg?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/company/techiebutler/)

如果 FreeFrame 对你有帮助，欢迎给项目点个 Star！

</div>

---

**本中文版 fork 的改动说明：** [docs/fork-customizations.md](docs/fork-customizations.md) · 英文原版 README：[README.en.md](README.en.md)

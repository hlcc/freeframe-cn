# Fork 定制说明

本仓库在 FreeFrame v1.25.0 上游基础上加入五项定制。本文档记录改动落点、行为约定与升级步骤。

## 1. 简体中文界面（源码级 i18n）

![中文登录页（跟随系统语言自动显示）](images/fork-zh-login.png)

- **使用**：设置 → 账户 → 语言（`/settings/language`）切换。未保存过选择时，界面自动跟随系统/浏览器语言（`Accept-Language`，`zh-*` → 简体中文，其余英文）；在设置里选过语言后写 cookie（`ff-locale`，供服务端首屏使用）+ 当前浏览器 `localStorage`，之后登录 / 初始化 / 邀请页也按这个选择显示（不写入账户偏好）。
- **实现**：`apps/web/i18n/`（详见 [`apps/web/i18n/README.md`](../apps/web/i18n/README.md)）。
  **源码级 `t()`**：组件里 `const t = useT()`，文案写成 `t('Cancel')`；
  动态值用 `{{name}}`：`t('Delete "{{name}}"?', { name })`；中文集中在
  `apps/web/i18n/zh-CN.ts`。没有中文条目时回退英文 key。
  根布局 `app/layout.tsx` 读取 cookie / `Accept-Language` 得到 `initialLocale` 传给
  `I18nProvider` 并写入 `<html lang>`，因此首屏就是正确语言，没有英文闪现。
  之前尝试的运行时 DOM 翻译叠加层（MutationObserver、逐节点替换）已全部移除。
- **上游改动**：所有显示文案都改成了 `t(...)` / `tNow(...)`（覆盖 80+ 个前端文件；属预期，
  合并上游时文字行会有普通冲突），基础设施改动集中在：
  - `apps/web/app/layout.tsx`：服务端解析 initialLocale + `<I18nProvider>`；
  - `apps/web/lib/settings-nav.ts`：账号导航加 `Language`；
  - 新增：`apps/web/i18n/**`、`apps/web/app/(dashboard)/settings/language/page.tsx`；
  - `apps/web/next.config.js`：`devIndicators: false`，隐藏 Next.js 开发模式左下角的 N 指示器（仅开发环境，不影响生产）。
  - `lib/utils.ts` 的 `formatRelativeTime` / `formatTimeLeft` 增加可选 `t` 参数；
    `lib/*` 与 `stores/upload-store.ts` 的事件/异步错误文案改用 `tNow()`。
- **新增文案**：界面字符串包 `t('English')`，并在 `zh-CN.ts` 补 `'English': '中文'`。
  `i18n/__tests__/dictionary-keys.test.ts` 用 AST 扫描所有字面量 `t()` key，缺词条会失败。
- **不覆盖**：邮件模板、API 返回的英文错误详情（服务端文案）、`<title>`/metadata。
  日期大多通过 `intlLocale(locale)` 跟随界面语言；少数无参 `toLocaleDateString()` 仍跟随浏览器 locale。
- **多义词**：`t(key, vars, context)` 的第三参可按上下文覆盖中文（`zhCNContext`，如上传筛选
  按钮的 `Active` → `进行中`）。

## 2. 通知默认改为「仅应用内」

- **默认值**：`email_frequency = "never"`，六个通道
  （`general_comments` / `comment_replies` / `mentions` / `other_uploads` /
  `status_updates` / `assigned_to_you`）默认 `"in_app"`。
- **前端**：`apps/web/app/(dashboard)/settings/notifications/page.tsx` 的 `defaults` 与
  `<select>` 回退值。
- **后端**：新增 `apps/api/services/notification_preferences.py` 作为唯一策略来源。
  上游原本**从未读取**这些偏好——应用内通知与 @提及 / 审批邮件都是无条件发送的，所以仅改
  前端默认值不会改变实际行为，本次一并补齐了门控：
  - `routers/comments.py`：@提及（通知 + 邮件；`Mention` 关系行始终保留）、回复通知、
    新评论通知、分享链接访客评论中的 @提及；
  - `services/verdicts.py`：审批结论通知 + 给素材创建者的审批邮件；
  - `routers/assets.py`：分配通知；
  - `tasks/reminder_tasks.py`：到期提醒通知。
- **语义**：通道 `all_off` → 不建应用内通知、不发邮件；`in_app` → 只建应用内通知；
  `all_on` → 应用内通知 + 邮件（且 `email_frequency != "never"`）。缺失 / 未知 / 非法的值
  一律按安全的 `in_app` 默认处理。显式已保存的用户选择保持不变。
- **注意**：非 `never` 的 `15min` / `hourly` / `daily` 目前仍立即发送（上游没有聚合队列）；
  `send_comment_email` / `send_assignment_email` 上游没有调用点，本次也没有开始发送。
- **测试**：`apps/api/tests/test_notification_preferences.py`；少量既有邮件断言测试改为
  显式开启邮件（`test_share_links_trashed_content.py` 的种子用户）。

## 3. 查看器「字段」标签页：上传者与审核状态

- **前端**：新增 `apps/web/components/review/version-fields.tsx`，在
  `apps/web/app/(dashboard)/projects/[id]/assets/[assetId]/page.tsx` 的 `fieldsBody`
  中（Processing 行之后）挂载；桌面侧栏与移动端 sheet 共用 `fieldsBody`，两处都会显示。
- **上传者**：当前版本的 `created_by`（`AssetVersion.created_by`，随版本切换），用既有
  `GET /users?ids=<uuid>` 解析姓名；加载中显示 `…`，未知 / 已删除用户显示 `Unknown`。
- **审核状态**：绑定**当前版本**，读 `verdictsKey(assetId, versionId)`（与顶部审核控件
  同一个 SWR key，`approval_updated` SSE 会同步刷新）：
  `rejected` → 已拒绝；`changes_requested` → 需修改；`approved` → 已通过；无结论 → 待审核。
  取最严重的结论（拒绝 > 需修改 > 通过），与 `verdictTone()` 的判定一致。
- 复用现有 API，**没有新增表 / 迁移 / 路由**；未改项目页侧栏的 Fields 面板和分享页。

![查看器 Fields 标签（中文界面，v1 已通过；切到 v2 时上传者与审核状态随版本变化）](images/fork-zh-fields.png)

## 4. HDR 视频自动转 SDR（色调映射）

- **目标**：HDR10（PQ）/ HLG / Dolby Vision 视频上传后，转码时自动 tone-map 为 Rec.709 SDR，
  输出带 `color_primaries=bt709` / `color_trc=bt709` / `colorspace=bt709`，任何浏览器与 SDR
  设备都能正确显示颜色。
- **滤镜链**（CPU 与硬件后端同一条）：`format=p010 → zscale=t=linear:npl=100 →
  format=gbrpf32le → zscale=p=bt709 → tonemap=tonemap=mobius:desat=0 →
  zscale=t=bt709:m=bt709:r=tv → format=yuv420p10le`，再由各清晰度 `scale` 到
  `yuv420p`（默认 `h264_8`）。Dolby Vision profile 5 仍走 libplacebo 分支，
  缩略图使用同一条映射链。
- **默认开启**：`TRANSCODER_HDR=convert`（默认；`preserve` 保留 HDR 传输特性）。
  已补到 `.env.example`；该变量由 worker 读取。
- **本次补上的缺口**：
  - 原先只按 `color_transfer` 判断 HDR。某些导出会丢掉 transfer 标记（`-show_streams`
    里为空 / `unknown`）：这样的 10-bit HDR 会被当成 SDR 直接重编码，颜色发灰。
    现在对 `10-bit+ 且无/unknown transfer` 的流多探测一次首帧 HDR10 元数据
    （`Mastering display metadata` / `Content light level metadata`）→ 按 PQ（`smpte2084`）
    处理；没有元数据但带 BT.2020 信号（`color_space` 为 `bt2020nc` / `bt2020c` 或
    `color_primaries=bt2020`）→ 按 HLG（`arib-std-b67`）处理。推理出的源在 `zscale` 中显式
    写全输入/中间 tags（`pin=bt2020:tin=...:min=bt2020nc:p=bt2020:t=linear:m=bt2020nc:r=tv`），
    避免 zscale 报 "no path between colorspaces"。
  - 带正常 SDR transfer（如 `bt709`）的 BT.2020 宽色域视频仍不当作 HDR；8-bit 未标记源也
    不会被误判。首帧探测只发生在有歧义的深色深流上，已带 HDR 标记或普通 SDR 不受影响、
    不增加探测。
  - 自选缩略图（`packages/transcoder/thumbnail.py`）与自动缩略图都会做同样的识别与映射。
- **测试**：`apps/api/tests/test_hdr_tone_mapping.py`。
- **注意**：旧的上传不会自动重转；上传新版本（或重跑转码）后才会得到 SDR 版本。

## 5. 视频标注按时间区间显示（标注时长）

- **问题**：画笔标注被选中后一直显示到视频末尾；绘图过程中画布也整个视频期间可见。
- **行为**：
  - 标注的显示区间就是所属评论的 `timecode_start` → `timecode_end`。
  - **新建标注**：进入画笔模式时默认区间为 `[当前播放位置, +2 秒]`；评论输入框上方的
    「标注区间」可编辑起点 / 终点（秒），也可点「起点设为当前 / 终点设为当前」。
    终点必须晚于起点，否则发送按钮禁用并提示；校验失败不会退出绘图模式、不会丢掉已画的标注。
  - **显示**：普通查看器 / 分享页的 `AnnotationOverlay` 在播放头位于区间外时隐藏；绘图中的
    `AnnotationCanvas` 在区间外隐藏（`invisible pointer-events-none`，画布与草稿仍保留）。
    有区间的标注在开始播放时不再强制清除（由时间决定何时显示），无时间区间的标注
    （图片标注、没有 timecode 的旧数据）仍在播放开始时清除。对比模式按各自 pane-local 时间判定。
  - **旧数据**：`timecode_end` 为空的标注评论按默认 2 秒窗口（从 `timecode_start` 起算）显示；
    图片标注（没有 timecode）不受时间限制。
  - **时间轴**：带 `timecode_end` 的标注评论显示范围条，同时保留可点击的评论头像标记
    （点它仍会跳到起点并显示标注）。
- **文件**：`lib/annotation-time.ts`（范围解析 / 默认值 / 可见性判定）、`stores/review-store.ts`
  （`activeAnnotationRange` / `draftAnnotationRange`）、`comment-input.tsx`（区间编辑器 + 校验）、
  `comment-panel.tsx` / `progress-bar.tsx`（点击评论 / 标记时带上范围）、`annotation-overlay.tsx`、
  `video-player.tsx`、`hooks/use-video-player.ts`、`compare/compare-overlay.tsx`、
  `share/share-review-screen.tsx`、查看器 `page.tsx`（草稿画布在区间外隐藏）。
- **测试**：`lib/__tests__/annotation-time.test.ts`，以及
  `components/review/__tests__/comment-input.test.tsx`、`annotation-overlay-frame.test.tsx`、
  `comment-overrides.test.tsx`、`video-player-shuttle.test.tsx`、`hooks/__tests__/use-video-player-play-retry.test.tsx`、
  `compare/__tests__/compare-overlay.test.tsx`、`stores/__tests__/review-store.test.ts`。

## 升级步骤（合并上游时）

1. 合并上游 `main`。文字改动会与上游冲突（因为源码里包了 `t()`）：按上游新文案更新
   `t('...')` key，并在 `zh-CN.ts` 补/改中文；`i18n/` 目录内通常不冲突。
2. 跑后端（需要 Postgres + 迁移）与前端测试、类型检查、`next build`：
   - `python -m pytest apps/api/tests/ -q`
   - `cd apps/web && pnpm exec tsc --noEmit && pnpm test && pnpm build`
3. `dictionary-keys.test.ts` 失败会列出缺中文的词条；补到 `apps/web/i18n/zh-CN.ts`。
4. 确认通知默认值与 Fields 组件挂载仍在（上游若重构 `fieldsBody` / 通知页面，按本文档
   的落点重新挂接）；HDR 色调映射的检测/滤镜链在 `packages/transcoder/ffmpeg_transcoder.py`
   与 `thumbnail.py`，上游若改转码命令需对照本文章节 4。
5. 本次定制没有新增数据库迁移，无需额外数据迁移。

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

## 5. 视频标注按时间区间显示（多区间）

- **问题**：画笔标注被选中后一直显示到视频末尾；绘图过程中画布也整个视频期间可见。
  早期实现放在评论框上方的「起点 / 终点（秒）」数字编辑器不够直观，而且把默认起点的
  小数四舍五入向后进位，会把当前帧挤到自己的区间之外，导致草稿画布被
  `invisible pointer-events-none` 隐藏、无法在画面上标注。
- **数据模型**：一条标注可以有**多个**显示区间。区间列表保存在
  `annotations.ranges`（JSONB，`[{start, end}, ...]`），迁移 `c7a1e2f3d4b5` 新增该列；
  API 的 `AnnotationData` / `AnnotationResponse` 都带 `ranges`。评论自身的
  `timecode_start` / `timecode_end` 仍镜像整体跨度（最小 start / 最大 end），
  供列表排序、筛选、导出等旧逻辑使用。旧客户端只发 start/end 时，服务端自动补成
  单元素 `ranges`；更早的无 `ranges` 旧行由前端回退到评论的 timecode_start/end。
- **交互**：
  - **播放器进度条**：绘制 / 待提交标注期间，原来的单个播放头拖动点换成每个区间的
    **两个可拖动端点**——起点手柄在进度条上方、终点手柄在下方（相邻区间共用边界时
    两个手柄也不会互相遮挡，且一眼能分清起止）。手柄上**不显示时间码**；
    编辑区间期间播放控制条原有的悬浮帧预览 / 时间码提示也会隐藏（时间码只在评论区显示）；
    拖动任一柄会同步把播放头定位到该边缘预览画面，并实时更新评论区的时间码；方向键 ±0.1 秒，
    Shift + 方向键 ±1 秒；拖动会自动夹紧
    （起点不能越过终点，至少间隔 0.05 秒）。中间仍有一条细线表示当前播放头。
  - **输入区里的区间时间码（只显示，不用于选择）**：去掉输入框上方的独立「标注区间」
    选项块，区间时间码直接显示在评论输入框内、占位文字左侧（复用原播放头时间码徽标的位置），
    样式为 `00:00 - 00:05`（紧凑的 `分:秒`，与评论列表的范围显示一致；超过 1 小时带小时）。
    标注编辑期间它替换当前播放头时间码；**拖动播放器进度条上的起点 / 终点手柄时，输入区
    的区间时间码实时同步更新**（无需松开手柄）。区间只通过手柄选择，时间码文本本身不可点、
    不触发跳转；区间时间码不会显示在播放控制条/手柄上，编辑区间时进度条悬停的帧预览 /
    时间码提示也会隐藏。多区间时输入框内并排（可换行）显示多个只读时间码 pill；
    每个 pill 旁的小 `+`（`Add range`）在当前播放头新增一个 2 秒区间（若播放头已在某区间内，
    则接在其后）；多于一个区间时每个 pill 内带 `×` 可移除（至少保留一个）。
  - **对比模式**：`CompareScrubber` 同样显示每个区间的双端点手柄，位置按该侧 offset
    换算回共享时间轴，拖动写回 pane-local 时间；`CommentInput` 输入框内的区间时间码同样可用。
  - **显示**：播放头在任一区间内时显示解读层与草稿画布；落在区间间隙或区间外时隐藏。
    有区间的标注播放时不再被强制清除（由区间控制显隐），无时间区间的标注（图片、
    无 timecode 旧数据）仍在播放开始时清除。图片标注不受时间限制。
  - **时间轴 / 评论列表**：评论列表时间码徽标列出全部区间；时间轴为每个区间画一条
    范围条，同时保留可点击的评论头像标记；点击评论 / 标记会把整组区间一起带给显示层。
  - **旧数据**：`annotations.ranges` 为空时回退到评论的 `timecode_start` → `timecode_end`；
    只有起点没有终点的旧标注按默认 2 秒窗口（从 timecode_start 起算）显示。
  - **修改已保存的区间**：点击（选中）带标注的评论后，播放器进度条会重新显示该评论
    每个区间的两个手柄（起点在上、终点在下），评论输入框仍保持原样。仅评论作者或项目
    owner 可拖动（其他查看者不显示手柄）；拖动时该评论在评论区的范围时间码徽标与时间轴
    范围条实时更新，松手（或方向键调整）通过
    `PATCH /comments/{comment_id}/annotation-ranges` 保存 `annotations.ranges` 并同步
    评论的 `timecode_start/end` 镜像；保存失败会重新拉取并回滚显示、提示错误。
    对比模式同样支持（按各 pane 的 offset 换算），评论点击也会正确带上整组区间。
  - **删除清理**：删除当前正在显示/聚焦的评论（或删除其父评论，聚焦的是其回复）后，
    会清空 `focusedCommentId` 与 `activeAnnotation`；解读层、时间轴范围条和头像标记一起
    消失，不再残留「幽灵标记」。对比模式同时清空自身的 per-side 标注状态。
- **文件**：`lib/annotation-time.ts`（多区间解析 / 默认值 / 可见性判定 / 旧数据回退）、
  `stores/review-store.ts`（`activeAnnotationRanges`、带 owner 的
  `draftAnnotationRanges` 与手柄更新动作）、`comment-input.tsx`（输入框内只读时间码 pill、
  添加 / 删除 / 跳转、提交 ranges 与整体 timecode）、`progress-bar.tsx` 与
  `compare/compare-scrubber.tsx`（双端点手柄、多区间范围条）、`comment-panel.tsx`
  （多区间徽标与整组区间传递）、`annotation-overlay.tsx`、`video-player.tsx`、
  `hooks/use-video-player.ts`、`compare/compare-overlay.tsx`、
  `share/share-review-screen.tsx`、`hooks/use-comments.ts`、查看器 `page.tsx`。
  后端：`models/comment.py`、`schemas/comment.py`、`routers/comments.py`
  （含 `PATCH /comments/{comment_id}/annotation-ranges`、`AnnotationRangesUpdate`）、
  `alembic/versions/c7a1e2f3d4b5_annotation_ranges.py`。
- **测试**：`lib/__tests__/annotation-time.test.ts`（含 3.875 秒回归），
  `components/review/__tests__/comment-input.test.tsx`（输入框内时间码 / 多区间 / 手柄写回 store）、
  `progress-bar.test.tsx`（双端点拖动、夹紧、键盘、多区间范围条）、
  `compare/__tests__/compare-overlay.test.tsx`（对比模式手柄与多区间提交）、
  `annotation-overlay-frame.test.tsx`、`comment-overrides.test.tsx`（多区间徽标）、
  `video-player-shuttle.test.tsx`、`hooks/__tests__/use-video-player-play-retry.test.tsx`、
  `stores/__tests__/review-store.test.ts`、`hooks/__tests__/use-comments.test.ts`、
  `hooks/__tests__/use-comments-range-edit.test.tsx`（删除清理 / 区间更新调用）；后端
  `test_comment_input_bounds.py`（多区间 / 旧客户端回填 / 非法区间 / 访客 / 更新区间与校验）
  与 `test_comment_reply_integrity.py`（回复区间）。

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

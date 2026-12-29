# 界面语言（源码级 i18n，Fork 定制）

FreeFrame 上游没有 i18n 框架，界面文案全部是硬编码英文。本分支在保留英文为源语言的前提下
增加了**源码级**中文支持：组件里用 `t('English text')` 包裹用户可见文案，中文翻译集中在
`zh-CN.ts`。

> 之前尝试过「运行时 DOM 翻译叠加层」（MutationObserver + 全量 DOM 扫描），因为性能/内存开销
> 被废弃；现在没有任何 DOM 观察器或逐节点翻译状态，只在渲染时做一次字典查找。

## 使用

- **切换入口**：设置 → 账户 → 语言（`/settings/language`）。
- **默认**：服务端在根布局读取 `ff-locale` cookie，否则读 `Accept-Language`，否则英文。
  因此首屏渲染就是正确语言，没有英文闪现；客户端切换时同步写 cookie + localStorage，并
  更新 `<html lang>`，所有 `useT()` 消费者立即重渲染。
- 选择只保存在当前浏览器（cookie + localStorage），不写账户偏好、不影响其他用户。
- 登录 / 初始化 / 邀请页不放切换按钮：没有保存过选择时按系统/浏览器语言显示；在设置里选过语言后，之后（包括退出再登录）登录页也按这个选择显示。

## 开发约定

```tsx
import { useT } from '@/i18n'

function Example() {
  const t = useT()
  return <button title={t('Delete "{{name}}"?', { name })}>{t('Cancel')}</button>
}
```

- **key 就是英文源文案**（`'Cancel'`、`'Search projects'`）。中文在 `zh-CN.ts`；**没有中文条目
  时回退英文 key**，所以漏翻不会崩，但测试会提示补译。
- **插值**用 `{{name}}`：组件里 `t('Delete "{{name}}"?', { name: asset.name })`，字典里
  `'Delete "{{name}}"?': '删除“{{name}}”？'`。英文模式下也按同样规则插值。
- **单复数**：英文是可见语言，需保持原英文文法。习惯写法：
  `n === 1 ? t('1 item') : t('{{count}} items', { count: n })`，两个 key 都加中文。
- **多义词**：`t(key, vars, context)` 可选第三参，在 `zhCNContext` 里覆盖（例：
  `t('Active', undefined, 'uploads')` → `进行中`，其它位置的 `Active` → `活跃`）。
- **非组件 / 事件处理函数**（store、lib 异步 helper）用 `tNow(...)`（同样支持 `vars`、`context`）。
  它读取 `<html lang>`（服务端已写好，首屏也正确），在 Provider 卸载或没有 Provider 的
  单测环境回退英文，所以现有英文断言仍成立。**不要在渲染期依赖 `tNow`** 来显示需要随语言
  切换立即更新的文案 —— 渲染期用 `useT()`。
- **不要翻译**：CSS class、URL/path、API 字段/枚举比较值、对象 key、日志。只包用户可见文本
  与 `aria-label` / `title` / `placeholder` / `alt`。
- 动态枚举展示（如 `t(currentVersion.processing_status)`）依赖字典里有对应小写 key
  （`ready`、`processing` …）。

## 文件

| 文件 | 作用 |
|---|---|
| `zh-CN.ts` | 中文词典（英文 key → 中文）。动态文案也以带 `{{...}}` 的 key 存放 |
| `translate.ts` | `translate()` / `formatMessage()` / `tNow()` / `hasTranslation()` |
| `locale.ts` | 语言归一化、Accept-Language 解析、cookie/localStorage 持久化 |
| `I18nProvider.tsx` | Context + `useT()` / `useI18n()`；`initialLocale` 由根布局传入 |
| `index.ts` | 对外导出 |
| `__tests__/i18n.test.tsx` | 翻译、插值、语言切换、Provider 重渲染测试 |
| `__tests__/dictionary-keys.test.ts` | **覆盖率守卫**：AST 扫描所有 `t('...')` 字面量 key，缺中文条目即失败 |

## 给已有界面加中文 / 上游升级后

1. 找到组件里的英文字符串，改为 `t('...')`（组件顶部加 `const t = useT()` 并 import）。
   动态拼接改写成 `{{name}}` 占位；helper 函数可通过参数接收 `t`，事件处理可用 `tNow`。
2. 在 `zh-CN.ts` 的 `zhCN` 对象里补 `'English key': '中文'`。
3. 跑 `pnpm --filter web test`：`dictionary-keys.test.ts` 会列出所有漏翻的 key；
   `i18n.test.tsx` 覆盖引擎与切换。

**上游合并说明**：上游若修改了被 `t()` 包住的文案，那一行会产生普通的文本合并冲突（把
`t('旧英文')` 改成 `t('新英文')` 并补词条即可）；上游新增的界面文案保持英文，需要时再包
`t()`。字典本身独立在 `i18n/zh-CN.ts`，不会与上游冲突。旧的「运行时叠加层」不复存在，
因此也不需要再维护 `data-ff-no-translate` / `data-ff-translate-scope` 之类的标记。

## 不覆盖

- 邮件模板、API 返回的英文错误详情（服务端文案）、`<title>`/metadata。
  日期大多用 `intlLocale(locale)` 跟随界面语言；少数无参 `toLocaleDateString()` 仍跟随浏览器 locale。
- 评论正文、素材名等用户内容从不经过 `t()`。

## 其它 Fork 定制（非 i18n）

- 通知偏好默认「仅应用内」：`apps/api/services/notification_preferences.py` 等。
- 查看器 Fields 标签新增「上传者 / 审核状态」：`components/review/version-fields.tsx`。
- 总体说明与升级步骤见 [`docs/fork-customizations.md`](../../../docs/fork-customizations.md)。

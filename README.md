# Memochi

只给自己用的个人工作台：记账、日程、待办……装在 iPhone 主屏幕上的网页 App（PWA）。

## 在电脑上预览

```powershell
npm install
npm run dev
```

然后打开 http://localhost:5173 。想看手机的样子：在浏览器按 F12 → 切换到手机尺寸。

没有设置 Supabase 时是 **本机试用模式**：数据只存在这个浏览器里，不用登录。

## 接上 Supabase（云端存储 + 登录）

1. 在 Supabase 建项目，SQL Editor 里依次运行 `supabase/migrations/0001_init.sql` 和 `0002_grants.sql`。
2. 复制 `.env.example` 为 `.env.local`，填上 Project URL 和 anon key。
3. 重新 `npm run dev`，就会出现登录页。

## AI 随手记、提醒、每日汇率（Supabase Edge Functions）

需要 Supabase CLI（`npx supabase ...`）。在项目文件夹里：

```powershell
npx supabase login
npx supabase link --project-ref <你的 project ref>
npx web-push generate-vapid-keys
npx supabase secrets set ANTHROPIC_API_KEY=<你的 key> CRON_SECRET=<随便一串长字符> VAPID_PUBLIC_KEY=<公钥> VAPID_PRIVATE_KEY=<私钥> VAPID_SUBJECT=mailto:<你的邮箱>
npx supabase functions deploy ai-intake
npx supabase functions deploy send-reminders --no-verify-jwt
npx supabase functions deploy fx-daily --no-verify-jwt
npx supabase functions deploy post-recurring --no-verify-jwt
```

然后按 `supabase/migrations/0004_cron.sql` 开头的说明，在 Vault 存 `project_url` 和 `cron_secret`，再运行这个文件（每分钟发提醒、每天 00:05 拿汇率、00:10 记固定扣款）。
VAPID 公钥也放进 `.env.local` 的 `VITE_VAPID_PUBLIC_KEY`。Anthropic key 只放在 Supabase secrets，不放前端。

## 常用命令

| 命令 | 做什么 |
|---|---|
| `npm run dev` | 开发预览 |
| `npm test` | 跑全部测试 |
| `npm run build` | 打包成可以部署的版本（在 `dist/`） |

## 结构

- `supabase/functions/_shared/` 前端和服务器共用的规则（金额、汇率、日期、固定扣款、AI 分流、提醒时间、通知文字），测试在 `tests/`
- `src/lib/` 前端的计算规则（预算、余额、日历排列等），`src/lib/` 里同名文件会转到 `_shared`
- `src/data/` 数据层：本机试用（localStorage）和 Supabase 两种
- `src/pages/` 各个页面；`src/components/` 共用组件
- `src/styles/tokens.css` 浅色 / 深色两套颜色变量
- `supabase/migrations/` 数据库结构和权限（每张表只有本人能读写）
- `supabase/functions/` 服务器端：`ai-intake`（Claude Haiku 5.5 分析随手记）、`send-reminders`、`fx-daily`、`post-recurring`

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

1. 在 Supabase 建项目，SQL Editor 里依次运行 `supabase/migrations/` 里的 SQL。
2. 复制 `.env.example` 为 `.env.local`，填上 Project URL 和 anon key。
3. 重新 `npm run dev`，就会出现登录页。

## 常用命令

| 命令 | 做什么 |
|---|---|
| `npm run dev` | 开发预览 |
| `npm test` | 跑全部测试 |
| `npm run build` | 打包成可以部署的版本（在 `dist/`） |

## 结构

- `src/lib/` 计算规则（金额、汇率、预算、余额、固定扣款），都有测试在 `tests/`
- `src/data/` 数据层：本机试用（localStorage）和 Supabase 两种
- `src/pages/` 各个页面；`src/components/` 共用组件
- `src/styles/tokens.css` 浅色 / 深色两套颜色变量
- `supabase/migrations/` 数据库结构和权限（每张表只有本人能读写）

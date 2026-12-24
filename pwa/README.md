# Bangumi PWA

把本项目打包成可以「添加到主屏幕」的 Web App，在 iPhone 上代替 iOS 客户端使用。

上游源码按 iOS 平台打包，差异放在 `pwa/` 目录里，因此可以持续合并上游更新。`src/` 里只有少量对上游自身问题的修复，上游改到相同位置时会产生合并冲突。

> `webapp/` 是用网页技术重写的新版，与本目录的版本部署在同一个 Worker 里，地址为 `/next/`，见 [webapp/README.md](../webapp/README.md)。

## 首次部署

### 1. 准备 Cloudflare

1. 注册 [Cloudflare](https://dash.cloudflare.com/sign-up)，免费套餐即可。
2. 在控制台打开一次 Workers & Pages，按提示设置 `workers.dev` 子域名；页面上的 Account ID 稍后要用。
3. 在「My Profile → API Tokens」用模板 **Edit Cloudflare Workers** 创建令牌。

### 2. 配置 GitHub 仓库

1. Settings → Secrets and variables → Actions，添加两个 Repository secret：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
2. Settings → General → Features，勾选 **Issues**（同步失败时用来通知你）。
3. 把包含 `pwa/` 的分支合并到 `master`。GitHub 的定时任务只在默认分支上运行。
4. 打开 Actions 页，启用工作流，然后运行一次 **PWA**（Run workflow）。

其他工作流（IPA 打包、AltStore）是上游自己用的，不要启用：`Update AltStore source` 会往 `master` 提交，造成合并冲突。

### 3. 绑定域名

`workers.dev` 在中国大陆基本无法访问。在大陆使用时，把自己的域名托管到 Cloudflare，然后在控制台进入 `bangumi-pwa` → Settings → Domains & Routes → Add → Custom domain。

### 4. 设置访问口令（建议）

不设置时，任何知道网址的人都能通过你的 Worker 转发请求。在控制台进入 `bangumi-pwa` → Settings → Variables and Secrets，添加类型为 Secret 的 `ACCESS_PASSWORD`。之后首次打开需要输入一次口令。

### 5. 添加到主屏幕

用 iPhone 的 **Safari** 打开网址 → 分享 → 添加到主屏幕。之后从桌面图标打开，再登录账号。

Safari 与桌面图标的数据互相独立，所以要在桌面图标里登录。

## 自动更新

`.github/workflows/pwa.yml` 每 6 小时检查一次上游 `czy0729/Bangumi` 的 `master`：

1. 合并上游，有冲突则停止
2. 构建，运行单元测试
3. 在模拟 iPhone 里运行冒烟测试：启动、切换标签页、登录、收藏列表与菜单、条目页、键盘、弱网打开页面、重启保持登录、离线启动
4. 全部通过才部署到 Cloudflare，并把合并结果推送到 `master`

任何一步失败，线上保持旧版本，并开一个名为「PWA 自动同步失败」的 issue；恢复后自动关闭。

手机上的更新在后台下载，下次重新打开 App 时生效。

如果上游改动了 `.github/workflows/`，GitHub 默认令牌无权推送，此时仍会正常部署，只是 `master` 不会前进；在仓库页面点一次 **Sync fork** 即可。

## 可选变量

在 Cloudflare 控制台的 Variables and Secrets 中设置：

| 名称 | 说明 |
| --- | --- |
| `ACCESS_PASSWORD` | 访问口令，类型选 Secret |
| `EXTRA_HOSTS` | 额外允许转发的域名，英文逗号分隔，如自建 WebDAV。默认白名单见 `worker/hosts.js` |

## 数据与隐私

- 浏览器不允许网页带登录状态直接请求 bgm.tv，所以请求都经过你自己账号下的 Worker 转发。
- 登录 Cookie、token 和密码只保存在手机上。Worker 不保存这些信息，日志功能已关闭。
- 只转发白名单里的域名。内嵌网页运行在沙箱里，读不到 App 的数据。

## 与 iOS 客户端的差异

| 功能 | 说明 |
| --- | --- |
| 状态栏 | 由系统显示，页面内容不延伸到状态栏下方 |
| 震动反馈 | 借用网页开关控件的系统触感，据第三方资料适用于 iOS 18.0 至 26.4，26.5 起无效果；不区分强弱 |
| 条目预览图 | 豆瓣可能拦截经 Worker 的抓取，此时沿用云端已有的缓存；没有缓存的条目不显示预览 |
| 打开外部网页 | iOS 会拦截延迟打开的新窗口，此时弹出对话框，点「打开」继续 |
| 添加日历提醒 | 网页不能直接写入系统日历，改为生成日历文件，由系统弹出添加，或保存后在「文件」中打开 |
| 本地管理（SMB） | 网页无法访问局域网共享，页面可以打开但连接会失败 |
| Passkey 登录 | 通行密钥绑定 bgm.tv 域名，网页不可用，请用账号密码登录 |
| bilibili 同步 | 依赖读取内嵌网页的登录状态，不可用 |
| 保存图片、导出文件 | 改用系统分享面板 |
| 首页「游戏」标签 | 与 iOS 版一样默认关闭，在设置 → 进度 → 选项卡中开启，重启后生效。开启后每次启动会自动加载一次 |

## 已知风险

- bgm.tv 对部分页面（如按放送时间浏览的索引页）启用了 Cloudflare 人机验证，从 Worker 发出的请求可能被拦截而返回 403。本项目不绕过该验证。
- 公开仓库连续 60 天没有提交时，GitHub 会停用定时任务，需要在 Actions 页重新启用。
- iOS 可能清理长期不使用的网页数据，届时需要重新登录。

## 本地开发

先在仓库根目录安装依赖（`yarn install --ignore-scripts && npx patch-package`），然后在 `pwa/` 下：

```bash
npm run setup         # 安装依赖
npm run build         # 构建到 dist/
npm run preview       # 用 wrangler 在本地运行
npm run test:worker   # 单元测试
npm run test:smoke    # 冒烟测试，需要 playwright
npm run deploy        # 手动部署
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `shims/` | 原生 npm 包的网页替身，路径与包名一致 |
| `overrides/` | 覆盖同路径的上游文件，用 `@upstream/` 引用原文件 |
| `runtime/` | 浏览器端运行时：网络转发、安全区、键盘、对话框、元素测量等，其中替换 npm 包内部文件的几项登记在 `metro.config.js` 的 `internals` |
| `worker/` | Cloudflare Worker：转发、白名单、口令 |
| `public/` | 页面模板、图标、Service Worker |

上游新增了原生依赖导致构建失败时，在 `shims/` 下补一个同名替身；接口因「不在转发白名单内」返回 403 时，在 `worker/hosts.js` 补域名。

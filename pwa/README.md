# Bangumi PWA

`worker/` 与 `wrangler.toml` 是线上使用的 Cloudflare Worker，页面来自 [`webapp/`](../webapp/README.md)。

其余文件是已停用的旧版：把上游源码按 iOS 平台打包成网页，不再构建和部署。

## 首次部署

### 1. 准备 Cloudflare

1. 注册 [Cloudflare](https://dash.cloudflare.com/sign-up)，免费套餐即可。
2. 在控制台打开一次 Workers & Pages，按提示设置 `workers.dev` 子域名；页面上的 Account ID 稍后要用。
3. 在「My Profile → API Tokens」用模板 **Edit Cloudflare Workers** 创建令牌。

### 2. 配置 GitHub 仓库

1. Settings → Secrets and variables → Actions，添加两个 Repository secret：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
2. 打开 Actions 页，启用工作流，然后运行一次 **PWA**（Run workflow）。

其他工作流（IPA 打包、AltStore）是上游自己用的，不要启用：`Update AltStore source` 会往 `master` 提交，造成合并冲突。

### 3. 绑定域名

`workers.dev` 在中国大陆基本无法访问。在大陆使用时，把自己的域名托管到 Cloudflare，然后在控制台进入 `bangumi-pwa` → Settings → Domains & Routes → Add → Custom domain。

### 4. 设置访问口令（建议）

不设置时，任何知道网址的人都能通过你的 Worker 转发请求。在控制台进入 `bangumi-pwa` → Settings → Variables and Secrets，添加类型为 Secret 的 `ACCESS_PASSWORD`。之后首次打开需要输入一次口令。

### 5. 添加到主屏幕

用 iPhone 的 **Safari** 打开网址 → 分享 → 添加到主屏幕。之后从桌面图标打开，再登录账号。

Safari 与桌面图标的数据互相独立，所以要在桌面图标里登录。

## 可选变量

在 Cloudflare 控制台的 Variables and Secrets 中设置：

| 名称 | 说明 |
| --- | --- |
| `ACCESS_PASSWORD` | 访问口令，类型选 Secret |
| `EXTRA_HOSTS` | 额外允许转发的域名，英文逗号分隔，如自建 WebDAV。默认白名单见 `worker/hosts.js` |

## 数据与隐私

- 浏览器不允许网页带登录状态直接请求 bgm.tv，所以请求都经过你自己账号下的 Worker 转发。
- 登录 Cookie 和 token 只保存在手机上，密码不保存。Worker 不记录这些信息，日志功能已关闭。
- 只转发白名单里的域名。内嵌网页运行在沙箱里，读不到 App 的数据。

## 本地开发

先在 `webapp/` 下构建，然后在 `pwa/` 下：

```bash
npm install
npm run preview       # 用 wrangler 在本地运行
npm run test:worker   # 单元测试
npm run deploy        # 手动部署
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `worker/` | Cloudflare Worker：转发、白名单、口令 |
| `tests/` | Worker 的单元测试与本地服务器，后者也供 `webapp/` 的冒烟测试使用 |

以下属于旧版：

| 目录 | 内容 |
| --- | --- |
| `shims/` | 原生 npm 包的网页替身，路径与包名一致 |
| `overrides/` | 覆盖同路径的上游文件，用 `@upstream/` 引用原文件 |
| `runtime/` | 浏览器端运行时：网络转发、安全区、键盘、对话框、元素测量等，其中替换 npm 包内部文件的几项登记在 `metro.config.js` 的 `internals` |
| `public/` | 页面模板、图标、Service Worker |

接口因「不在转发白名单内」返回 403 时，在 `worker/hosts.js` 补域名。

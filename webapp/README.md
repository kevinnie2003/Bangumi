# Bangumi 网页版

参照原 App 的界面与功能重新编写的网页版，在 iPhone 上「添加到主屏幕」使用。

不使用原 App 的源码，因此更轻、更流畅，但**不会随原作者更新**，新功能需要自己添加。

功能与使用方法见[仓库首页](../README.MD)。

## 部署

推送到 `master` 且改动了 `webapp/` 或 `pwa/worker/` 时，`.github/workflows/pwa.yml` 自动构建、测试并部署到 Cloudflare Workers，构建或 Chromium 测试失败时线上保持原版本，WebKit 测试失败只提示。在其他分支上手动运行该工作流时只测试，不部署。

转发、白名单与访问口令由 `../pwa/worker/` 提供，首次部署与口令设置见 [pwa/README.md](../pwa/README.md)。

手机上的更新在后台下载，下次重新打开时生效。

首次打开时沿用旧版（`pwa/`）的登录与主题，见 `src/lib/legacy.ts`。

## 接口

| 接口 | 用途 | 请求方式 |
| --- | --- | --- |
| `api.bgm.tv/v0` | 收藏、章节的读写 | 手机直连，不占用 Worker 额度 |
| `next.bgm.tv/p1` | 其余内容的读取 | 经 Worker 转发 |
| `bgm.tv` 网页 | 登录、发帖、回复、贴贴、提醒、短信、小组、好友、Dollars | 经 Worker 转发 |
| B 站、Steam、Anitabi、小圣杯、机核 | 预览图、圣地巡礼、行情、资讯 | 经 Worker 转发 |
| MyMemory / 百度翻译 | 翻译，后者需要填写自己的账号 | 直连 / 经 Worker 转发 |

`api.bgm.tv` 2.5 秒没有响应时，收藏与章节的读取改用 `next.bgm.tv`；所在网络无法直连时改为经 Worker 转发。

放送时间与播放平台取自公开数据集 [bangumi-data](https://github.com/bangumi-data/bangumi-data)，没有收录的条目不显示，放送时间可以在进度页的菜单中自己填写。

没有公开接口的操作（发帖、短信、小组等）通过填写并提交 bgm.tv 的网页表单完成，站点改版时可能失效，解析集中在 `src/lib/community.ts`。

登录信息、屏蔽、备注、置顶与设置只保存在手机上，密码不保存。备份文件不含登录信息。

## 本地开发

```bash
npm install
npm run build
npm test                    # 需要先在 pwa/ 安装依赖与 playwright
npm run dev                 # 开发服务器，地址为 localhost:8090
node ../pwa/tests/server.mjs 8787   # 开发时另开一个终端，提供转发
```

## 目录

| 目录 | 内容 |
| --- | --- |
| `src/lib/` | 登录、接口、缓存、导航、设置 |
| `src/ui/` | 页面栈与转场、滚动、弹层、BBCode、列表项等公用组件 |
| `src/screens/` | 各个页面 |
| `tests/` | `smoke` 常用操作、`pages` 逐一打开页面与设置、`features` 筛选、布局与备份，`community` 发帖、短信与好友，`upstream` 模拟上游接口 |

发现页的入口登记在 `src/screens/menu.ts`，页面登记在 `src/app.tsx` 与 `src/lib/router.ts`，设置项在 `src/lib/settings.ts`。

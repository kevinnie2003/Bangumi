# Bangumi 网页版

在 iPhone 上「添加到主屏幕」使用的 [Bangumi 番组计划](https://bgm.tv) 第三方客户端。

界面与功能参照 [czy0729/Bangumi](https://github.com/czy0729/Bangumi) 的手机 App，用 Preact 重新编写。原 App 在 iOS 上没有稳定的安装方式，网页版不需要 App Store、侧载或签名。

个人项目，与 bgm.tv 和原作者无关。

![发现、条目、找条目、词云](./webapp/docs/preview.webp)

## 功能

| | |
| --- | --- |
| 进度 | 动画、书籍、三次元、游戏；标记章节、置顶、列表或网格、放送时间、加入日历 |
| 条目 | 收藏、评分、标签、章节、角色、制作人员、关联、吐槽、评论、讨论；播放跳转、预览图、圣地巡礼、翻译 |
| 发现 | 每日放送、找条目、排行榜、搜索、标签、目录、日志、资讯、猜你喜欢、关联系列 |
| 社区 | 超展开、发帖与回复、贴贴、时间胶囊、小组、短信、Dollars、屏蔽与备注 |
| 时光机 | 各类收藏、好友、时间线、日志、目录；照片墙、词云、导出收藏 |
| 其他 | 小圣杯行情、年鉴、维基记录、电波提醒、深色模式、离线打开 |

外观、启动页、底栏、各页面的布局与版块都可以在设置中调整。

### 与原 App 的区别

- 小圣杯只能看行情，买卖请到[小圣杯网站](https://tinygrail.com)。
- 编辑维基、修改个人资料会打开 bgm.tv 网页。
- 没有豆瓣与 B 站同步、本地文件夹管理、震动、长按菜单（改为点按「更多」）。
- 不随原 App 更新，新功能需要自己添加。

## 使用

浏览器不允许网页带登录状态直接请求 bgm.tv，需要一个转发服务，因此每个人要部署在自己的 Cloudflare 账号下，免费套餐即可：

1. Fork 本仓库，按[部署说明](./pwa/README.md)配置 Cloudflare 与 GitHub，并设置访问口令。
2. 用 iPhone 的 Safari 打开自己的网址 → 分享 → 添加到主屏幕。
3. 从桌面图标打开并登录。

登录信息只保存在手机上，密码不保存。

## 开发

```bash
cd webapp
npm install
npm run dev
```

开发时还需要在本地运行转发服务，见 [webapp/README.md](./webapp/README.md)。

推送到 `master` 后，GitHub Actions 自动构建、测试并部署，构建或 Chromium 测试失败时线上保持原版本，WebKit 测试失败只提示。

| 目录 | 内容 |
| --- | --- |
| [`webapp/`](./webapp) | 网页版 |
| [`pwa/`](./pwa) | Cloudflare Worker 与部署说明，以及已停用的旧版网页 |
| 其余 | 原 App 的源码（React Native），网页版不使用，保留作参考 |

原 App 的下载、介绍与开发文档见[上游仓库](https://github.com/czy0729/Bangumi)。

## 致谢

- [czy0729/Bangumi](https://github.com/czy0729/Bangumi)：原 App，界面与功能的来源
- [Bangumi API](https://github.com/bangumi/api)、[bangumi-data](https://github.com/bangumi-data/bangumi-data)：条目、收藏、放送时间与播放平台
- [Anitabi](https://anitabi.cn)：圣地巡礼；[MyMemory](https://mymemory.translated.net)：翻译；[机核](https://www.gcores.com)：资讯

条目、图片与帖子的版权归各自的权利人所有。

## 许可

[MIT](./LICENSE)，原 App 版权归 [czy0729](https://github.com/czy0729) 所有。

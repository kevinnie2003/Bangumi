/**
 * 允许转发的上游域名 (含其子域名)
 *
 * 上游新增数据源时在此补充; 个人自建服务 (如 WebDAV) 用环境变量 EXTRA_HOSTS 配置
 */
export const ALLOWED_HOSTS = [
  // Bangumi 主站
  'bgm.tv',
  'bangumi.tv',
  'chii.in',

  // 客户端作者的云服务
  '5t5.top',
  'ry.mk',
  'magmablock.top',
  'magma.ink',
  'bgm-workers.cc.cd',

  // 小圣杯
  'tinygrail.com',
  'tinygrail.mange.cn',
  'tinygrail.oss-cn-hangzhou.aliyuncs.com',

  // 静态资源与版本更新
  'jsdelivr.net',
  'unpkg.com',
  'github.com',
  'githubusercontent.com',
  'gitee.com',
  'nlark.com',
  'yuque.com',

  // 业界资讯 (上游地址加密存放于 src/constants/model/news.ts)
  'gcores.com',
  'yimoe.cc',
  'gamersky.com',

  // AI 推荐
  'bangrecs.net',

  // Webhook 默认地址
  'postman-echo.com',

  // 条目扩展数据
  'anitabi.cn',
  'anidb.net',
  'netaba.re',
  'bgmstat.us',
  'howlongtobeat.com',
  'vndb.org',
  'dlsite.jp',
  'dlsite.com',
  'getchu.com',
  'myanimelist.net',
  'themoviedb.org',
  'tmdb.org',
  'steampowered.com',
  'steamstatic.com',
  'douban.com',
  'doubanio.com',
  'bilibili.com',
  'hdslb.com',
  'youku.com',
  'baidu.com',
  'bobopic.com',
  'sinaimg.cn',
  'pixiv.re',

  // 图床
  'sda1.dev'
]

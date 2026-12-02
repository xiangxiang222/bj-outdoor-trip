# 同行者众 · 北京周边短途游

第一阶段可运行原型。口号 **在山野，遇见爱**。两条供给：

- **山野团**：覆盖北京周边 **1 / 2 / 3 / 5 日** 短途线路（预置 **30 条**）、线路图文详情、多日期排期、公司团 / 个人拼团、实名报名占座
- **同城局**：城市漫步 / 掼蛋 / 跑步 / 电影 / 社团招募，姓名+手机即可报名

另有会员与积分、学生认证与学生价、后台统计与成团后自动匹配导游。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/CODEMAP.md](docs/CODEMAP.md) | 目录、路由、服务、页面对照 |
| [docs/DESIGN.md](docs/DESIGN.md) | 完整设计：架构、领域模型、支付/会员/拼团、视觉规范 |
| [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | 管理后台操作说明 |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | H5 / 小程序使用说明 |
| [docs/LITTLE-WISHES.md](docs/LITTLE-WISHES.md) | 意思意思的好友分工、历史心愿、接口与平台规则依据 |
| [docs/MOBILE_LAYOUT.md](docs/MOBILE_LAYOUT.md) | 底栏、同城局、品牌顶栏 |
| [docs/API.md](docs/API.md) | REST 接口一览 |
| [docs/TESTING.md](docs/TESTING.md) | 单元测试、覆盖率、全功能走查 |
| [docs/REGISTER.md](docs/REGISTER.md) | 上线前：域名、备案、小程序、支付、短信要注册的官网 |
| [docs/DEPLOY.md](docs/DEPLOY.md) | 合并到 main 自动部署；Secret 怎么配 |

## 怎么跑起来

需要 Node.js 20.9+（建议近期 Node.js 20 或 22 LTS）。在项目根目录：

```bash
npm install
npm install --prefix server
npm install --prefix web
npm run seed
npm run dev
```

启动后：

| 入口 | 地址 |
| --- | --- |
| 用户端（小程序风格 H5） | http://127.0.0.1:3781/m |
| 管理后台 | http://127.0.0.1:3781/admin |
| 导游端 | http://127.0.0.1:3781/g |
| API | http://127.0.0.1:3780/api |

演示账号：

- 用户：`13800138000` / `123456`（已是会员）
- 公司开团：`13900139000` / `123456`（北京华创科技）
- 个人领队：`13700137000` / `123456`
- 后台：`admin` / `admin123`
- 导游端 `/g`：`13700001101` + 图片验证码（林晓峰）

登录可以选密码加图片验证码，或短信验证码。注册要先获取短信验证码。未配置腾讯云短信时，验证码固定是 `888888`，并不会真正发出。

## 线上

| 入口 | 地址 |
| --- | --- |
| 用户端 | https://togetherbetter.cn/m |
| 管理后台 | https://togetherbetter.cn/admin |
| 导游端 | https://togetherbetter.cn/g |

部署发生在 GitHub Actions 上：`main` 合入后先跑 **Unit tests**，通过再 **Deploy** 到 `ubuntu@140.143.171.77`。不需要本机 SSH。密钥是仓库 Secret `DEPLOY_SSH_KEY`，主机是 Variable `DEPLOY_HOST`。不要配成 Deploy keys，也不要用 `root`。**不要**在生产库执行 `npm run seed`。细节见 [docs/DEPLOY.md](docs/DEPLOY.md)。

## 30 条线路从哪来

线路整理自北京周边跟团/户外常见目的地（慕田峪、古北水镇、十渡、野三坡、雾灵山、乌兰布统、木兰围场、承德、北戴河、五台山等），每条包含：

- 封面图（本地 SVG 主题图；若联网成功还会下载实景照片到 `server/public/static/photos`）
- 相册、亮点、逐段行程、费用含/不含、装备与注意事项
- 人数阶梯价（10 / 20 / 30 / 50 人）和会员价
- 可选车型（10 人考斯特、15 座商务、30/38/50 座大巴）
- 集合点（东直门、西直门、国贸、丽泽）

首页按城市 / 玩法 / 折叠日历筛选**正在拼的山野团**；完整目录仍可打开 `/m/routes`。种子另有 5 场演示同城局（城市漫步、掼蛋、夜跑、电影、社团招募）。

## 品牌

产品采用「并肩」标志。紫红双折形用于小程序首页和网页顶栏，客服页使用「同行者众」横版组合。微信账号头像可下载 [1024px 方形 PNG](web/public/brand/avatar.png)，横版矢量原稿见 [品牌标志](web/public/brand/companion-logo.svg)。

## 第一阶段功能

**用户侧**

- 底栏：首页（山野）/ 活动（同城局）/ 行程 / 我的
- 微信登录（小程序 `wx.login`；H5 为演示授权）
- 手机号注册 / 登录：图片验证码 + 密码
- 线路列表与详情（图文、行程、阶梯价、车型）
- 一条线路多个出发日期；用户或公司可「发布排期」/「发团」（须后台审核）
- 同城局轻报名：姓名+手机，按账号去重；已报名隐藏报名按钮
- 意思意思：从周末野餐、下班聚餐、毕业留影开始，把要准备的事列成清单，分享给朋友分别认领、归还或标记完成。也支持请一位朋友安排一件小事。
- 个人拼团：报名占座，费用待出行前支付；公司团先上车后统一支付
- 最低成团人数、车型座位上限
- 取消报名（出发日前）；发起人解散拼团（必填理由，已付款按付款人原路退回）
- 分享到微信（小程序原生转发；H5 报名二维码 + 复制链接）
- 开通会员（演示立即生效）、会员价 95 折、学生价 9 折、积分规则
- 报名后查看本团画像（男女、年龄段、籍贯；仅山野团）
- 成团后按线路类型自动匹配导游；可点进导游个人页看简介与近期带团
- 满员候补、2+2 座位图、出行保险加购、目的地天气
- 山野团报名须紧急联系人、健康声明与户外风险确认；成团后显示铁定出发
- 装备清单、行前常见问题、折叠出发日历、即将出行进行程 Tab
- 报名成功后评价；完成活动后第二次抽奖与评选
- 注销账号（软删除，同一手机可再注册）
- 导游工作台 `/g`：行程、名单、签到、锁座调座

**管理后台**

- 线路增删改（下架）、上传封面/相册、发布排期、审核用户发团
- 每条线路人数与收入汇总
- 每次活动填写大巴/门票/住宿/餐食/导游等成本，自动算利润
- 公司团一键结算
- 解散单团或全部拼团
- 报名筛选与代取消
- 用户搜索、开通/取消会员、调整积分、审核学生/团体、注销
- 玩法标签
- 管理员账号（增删改、停用、重置密码；运营角色不可见）
- 报名明细、用户与会员列表、本团画像图表

## 微信小程序

原生小程序在 `miniprogram/`。用微信开发者工具打开该目录：

1. 默认请求线上 `https://togetherbetter.cn`。本地联调把 `miniprogram/config.js` 的 `USE_LOCAL_API` 改为 `true`
2. 连本机 IP 调试时，详情里关闭「校验合法域名、web-view、TLS」。正式版请求 `https://togetherbetter.cn`，并在小程序后台把该域名配进 request / uploadFile / downloadFile
3. 正式上线：开发者工具填真实 AppId `wx255ca387929c502a`（已写在 `miniprogram/project.config.json`）。服务器 `.env` 填 `WX_APPSECRET` 与商户 `WX_MCH_KEY`，并把 `WX_PAY_MOCK=0`。密钥不要提交进仓库。

H5 用户端与小程序打同一套 API。H5 有独立学生/团体认证页；小程序首页「学生认证」在已登录时跳到「我的」，独立页尚未做。

## 测试

安装依赖后在仓库根目录：

```bash
npm test
npm run test:coverage
npm run test:e2e
```

服务端使用临时 SQLite，不会覆盖 `server/data/app.sqlite`。打已启动服务（本机或线上）用 `npm run test:e2e:live`。说明见 [docs/TESTING.md](docs/TESTING.md)。

## 支付说明

默认 `WX_PAY_MOCK=1`，个人拼团报名**不调起支付**（`needPay: false`），出行前在团页自己付、代付或转发分摊。开通会员、团页付款在演示环境立即记成功。公司团由开团人或后台结算。

已写入小程序 AppID `wx255ca387929c502a`、商户号 `1750196084`。服务器配齐 `WX_APPSECRET`、商户平台 APIv2 密钥 `WX_MCH_KEY` 后设 `WX_PAY_MOCK=0`：小程序走微信 JSAPI（`wx.requestPayment`），支付结果以回调 `/api/pay/wechat/notify` 或小程序内 `POST /pay/confirm` 查单为准。H5 不能调起 JSAPI，会提示去小程序付款。

取消报名、解散拼团按各付款人原路退回。演示环境只记账；真收款另配商户 API 证书 `WX_MCH_CERT_PATH` / `WX_MCH_KEY_PATH`。

## 目录

```
bj-outdoor-trip/
  docs/            设计、代码地图、后台、用户、API、测试、部署
  server/          API + SQLite + 30 条线路种子 + 单元测试
  web/             Vue3 用户端 H5 + Element Plus 后台 + 导游端
  miniprogram/     微信原生小程序
  scripts/         部署与全功能走查
```

## 后续可做

真实短信网关、小程序学生认证独立页。

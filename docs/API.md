# 同行者众 · HTTP API

Base URL 本地为 `http://127.0.0.1:3780/api`，线上为 `https://togetherbetter.cn/api`。JSON 请求与响应。成功时 `ok: true`，失败时 HTTP 4xx 且 `ok: false`，`message` 为中文原因。

## 鉴权

| 类型 | Header | 签发 |
| --- | --- | --- |
| 用户 | `Authorization: Bearer <token>` | `/auth/login`、`/auth/login-sms`、`/auth/register`、`/auth/wechat`、`/auth/wechat-phone` |
| 管理员 | 同上 | `/admin/login` |
| 导游 | 同上 | `/guide/login` |
| 采集机器人 | `Authorization: Bearer <BOT_INGEST_TOKEN>` | 服务器环境变量，不走登录。未配置时采集接口返回 503 |

部分接口也接受 `?token=`。用户 token 不能访问 `/admin/*`（除登录）。已注销账号的 token 返回 401「账号已注销」。用户/导游 JWT 默认 30 天，后台 7 天。

`optionalUser`：有合法用户 token 则解析 `userId`，否则当游客。

## 协议与普通账号确认

`GET /legal` 无需登录，返回 `{ ok: true, data: { version, updatedAt, effectiveAt, status, notice, operator, documents } }`。`status` 为 `draft` 或 `published`；七份文件及清单通过 `documents[].id` 标识，正文为结构化章节。响应 `Cache-Control: no-store`，不使用线路 AI 自动翻译，客户端应保持权威正文。

当状态为 `published` 时，`POST /auth/sms`（普通用户用途）、`/auth/register`、`/auth/login`、`/auth/login-sms`、`/auth/wechat-phone` 和 `/auth/wechat` 需增加 `legalConsent: { accepted: true, version: 当前精确版本 }`。缺少确认返回 400、`code=legal_consent_required`；版本变化返回 409、`legal_version_changed`，须重新取正文、清除勾选并重读。已归档版本的正文被更改会返回 409、`legal_version_conflict`，须运营发布新版本。校验先于验证码消费、短信发送和微信请求。

成功认证才保存用户、版本、普通确认范围、首次成功渠道及服务端时间，并归档正文与 SHA-256；重复确认幂等。草稿、失败认证和短信发送不生成接受记录。已有登录态的微信账号绑定分支及独立导游短信流程有明确的业务豁免，不用于新建普通用户账号绕过确认。此机制不代表已取得敏感、第三方、公开披露或跨境单独同意。公开配置和发布条件见 [LEGAL_RELEASE.md](./LEGAL_RELEASE.md)。

## 公开

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/legal` | 七份权威协议与清单、公开运营信息、审阅/正式状态及版本；无需登录，不缓存，不自动翻译 |
| GET | `/meta` | 品牌名、口号 `slogan`（在山野，遇见爱）、演示短信码、会员年费/95折/赠团文案、`studentDiscountRate`（0.9）、积分规则、保险方案、补给、可选天数、退改说明（含按距出发日比例的 `refundPolicy` / `cancelPolicy`）、风险告知、常见问题、官方账号、公共规则、推荐领队文案、`routeBounty`（用户线路申请首次成团奖励，默认 300 元）、`tripBounty`（个人发团成团奖励，默认 200 元）、`subscribeTemplates.merge`（并团小程序通知模板）、`wechatPayMock` `wechatPayLive` `wechatAppId` |
| GET | `/home` | 首页：全部上架景点轮播（`brand.slides`，含 `routeId`/`title`/`url`）、按城市分组的景点轮播、玩法标签、节日、月份、天数缩略图。同城局线路不进轮播。Query：`month=YYYY-MM` 返回该月日历（不含 activity） |
| GET | `/live/pulse` | 首页/线路/团顶部动态条。Query：`scope=home\|route\|schedule`、`routeId`、`scheduleId`。可选用户 token 与 `X-Visitor-Id`。返回 `{ items, watchingNow, watchingText }`。`items[].text` 已拼好，姓名脱敏、不含手机号。同城局报名不进首页。匿名浏览只计入 `watchingNow` |
| POST | `/live/view` | 记录一次浏览。body：`scope` `routeId` `scheduleId`。同一访客对同一目标 10 分钟内不重复写入。可选用户 token |
| GET | `/play-tags` | 想怎么玩标签（名称、颜色、配图） |
| GET | `/users/:id` | 用户公开主页：昵称、头像、相册、拟出行/已参与/关注的线路。不含手机号 |
| GET | `/weather` | 目的地天气（含 `hourly` 分时气温/降水）。Query：`region` `date`。生产默认走 Open-Meteo 实时预报；本地开发默认 mock。`WEATHER_LIVE=1` 强制实时，`WEATHER_LIVE=0` 强制模拟 |
| GET | `/campuses` | 北京高校/学院/专业名录。Query：`kind=school\|college\|major`、`q`、`school`、`college`、`page`、`pageSize`（默认 20，最大 50）。`school`/`college` 可逗号或顿号多选。查学院须带 `school`（多校为这些学校学院的并集）；查专业须带 `college`（可再带 `school` 限定该校该院）。返回 `{ list:[{name}], total, page, pageSize, custom }`。`custom` 仅在搜不到时给出，便于名单外自填。无需登录 |
| GET | `/buses` | 车型 |
| GET | `/guides` | 在岗导游公开资料（不含手机号） |
| GET | `/guides/recruit` | 推荐领队文案与奖励（200 元），登录后带推荐码 |
| GET | `/guides/:id` | 导游详情、带团次数、近期行程。停用或不存在返回 404 |
| GET | `/routes` | 上架线路。排除只被同城局引用的线路。Query：`days`（`multi` 表示 4 日及以上）`category` `tag` `city` `difficulty` `q` |
| GET | `/schedules` | Query：`routeId` `organizerType`（`official\|individual\|company\|campus`） `city` `tag` `offerType` `month` `date` `channel=activity\|trip`（不含已解散、待审核）。含满员（`remain=0`），前端列表保留供候补。不含 `virtualEnrolled`。加密团带 `private` `privateLabel`，不含口令。排期带 `kind` `kindLabel`（官方/个人/公司/高校，同城局为活动）。首页传 `channel=trip`，活动 Tab 传 `channel=activity` |
| GET | `/routes/:id` | 详情、阶梯价、车型、排期、是否已收藏；含 `packingList`（由装备字段拆条）、`videos`（B 站等可嵌播放器）、`refundPolicy`（`source`=`default\|global\|route`，档位、摘要、条目）。未过审的用户申请对路人 404，申请人本人可见 `reviewStatus` `contactPhone` `bountyHint` |
| GET | `/routes/:id/reviews` | 该线路评价列表。`{ list, count, avg }`，姓名脱敏 |
| GET | `/schedules/:id` | 排期 + 脱敏名单 + 领队1/2、`photographer`、`myEnrollment`、`channel`、本团群二维码、候选团选项、`eligibility`（师生/校友限制、`targets` 为学校-学院-专业组合、`schools`/`colleges`/`majors` 为派生名单、`scope`）、`oversub`（报超会抽）、`refundPolicy`（含按该团出发日计算的 `current.percent` / `hint`）、加密团 `private` `privateLabel` `joinCodeRequired`。`joinCode` 只给发起人、已报名、后台、本团导游。同城局名单不含年龄段展示字段的使用由前端控制。对外的 `enrolled`、余座和名单不含虚拟报名；后台另给 `virtualEnrolled` |
| GET | `/schedules/:id/seats` | 座位图。占用位带公开头像/性别/年龄段；锁定座位 `locked` |
| POST | `/schedules/:id/seats/pick` | 已报名用户改座 |
| POST | `/schedules/:id/leaders/apply` | 报名领队（最多两位）。须已通过领队申请，否则 403 `need_leader_apply` / `leader_pending` |
| POST | `/schedules/:id/photographers/apply` | 报名本团摄影师（一位）。已报名则改身份并免个人团费；未报名返回 403 `need_photo_enroll`，前端跳到报名页并带 `joinMode=photographer` |
| POST | `/enrollments/:id/fallbacks` | 设置候选团与替代团 |
| GET | `/schedules/:id/demographics` | 本团画像 |
| GET | `/schedules/:id/reviews` | 该团评价列表。`{ list, count, avg }` |
| GET | `/schedules/:id/poster` | 可选用户。分享 URL、二维码、小程序 path、详情海报 SVG（封面内嵌 data URL，H5 用 `<img>` 才能显示）。登录后 URL/二维码带 `ref` 推荐码，好友报名返点 5% |
| GET | `/share/:token` | 302 到 `/m/schedule/:id?token=`，可附带 `ref` `joinCode` |
| GET | `/coupons/:code` | 公开券详情、剩余、报价预览。登录后带 `claimedByMe`、`myCoupon.expiresAt`。`universal` 通用券无指定团。可选用户 token |
| POST | `/coupons/:code/claim` | 用户。领取（已领则幂等返回）。每人每活动 1 张，库存按领取扣 |

## 登录与资料

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/auth/captcha` | 否 | 图片验证码。返回 `{ token, image }`（data URL），5 分钟有效、一次性 |
| GET | `/auth/captcha-image/:token` | 否 | 同一验证码的 PNG 二进制（进程内存，重启失效） |
| POST | `/auth/sms` | 否 | body：`phone` `scene`（`login` 或 `register`）。60 秒内同一手机同一场景只能发一次。配齐腾讯云密钥、短信应用、签名和模板才真正发送，响应不含验证码；未配置时 `data.demoCode` 为 `888888` |
| POST | `/auth/register` | 否 | `phone` `password`(≥6) `nickname`，再加 `smsCode`（场景 `register`）或图片验证码 `captchaToken` `captcha` |
| POST | `/auth/login` | 否 | `phone` `password` `captchaToken` `captcha` |
| POST | `/auth/login-sms` | 否 | `phone` `code`；无用户则创建。短信登录使用 |
| POST | `/auth/wechat` | 否（登录后可选） | `code` `nickname` `avatar`。未登录则按 openid 登录或建号；已登录则绑定当前账号的 openid，返回 `bound: true`。`user.wechatBound` 表示是否已绑微信 |
| POST | `/auth/wechat-phone` | 否 | 小程序手机号授权登录。`loginCode` 为 `wx.login`，`phoneCode` 为 `getPhoneNumber` 返回的 code。已配置 AppSecret 时向微信换手机号；演示环境用 `phone`。按手机号登录或建号，并绑定 openid |
| GET | `/me` | 用户 | 当前用户（证件掩码；含 `walletBalance` `walletPinSet` `realNamed`、学生/团体/领队状态、`isAlumni`/`campusKind`/`isLeader`、`college` `major` `studentNo` `studentCardUrl`） |
| GET | `/me/wallet` | 用户 | 钱包：余额、账单、`withdrawChannel=wechat`、`withdrawRule`（无最低门槛、不限次数、全天可提、实时到账最迟 24 小时；微信转账单笔上限 2000 元可立即分笔）、是否已设支付密码、实名、是否绑微信、待支付/待出发数量。不返回银行卡 |
| POST | `/me/wallet/topup` | 用户 | `{ amount }` 整数 1～5000 元。走微信支付；演示立即入账；真实支付返回 JSAPI。可带 `code` |
| POST | `/me/wallet/withdraw` | 用户 | `{ amount, pin }`。提现走新版商家转账。当前余额全部可提，不设最低金额；须为整数元且不超过余额。微信转账单笔上限 2000 元。不限制每日次数。须已实名、已设 6 位支付密码、已微信登录。演示立即扣余额。正式环境创建转账单，返回 `needConfirm` 与 `packageInfo`，用户在微信确认收款后再扣余额 |
| POST | `/me/wallet/withdraw/confirm` | 用户 | `{ outBillNo }`。查询转账单，状态为 SUCCESS 时扣余额 |
| POST | `/me/wallet/cards` | 用户 | 已关闭，400「已改为提现到微信零钱」 |
| DELETE | `/me/wallet/cards/:id` | 用户 | 已关闭，同上 |
| POST | `/me/wallet/pin` | 用户 | `{ pin, oldPin }`。6 位数字。已设置时须带原密码 |
| POST | `/me/wallet/pin/reset` | 用户 | `{ idCard, pin }`。身份证须与实名一致 |
| GET | `/me/signin` | 用户 | 每日签到：今天是否已签、连续天数、今日积分、往后 7 天的积分 |
| POST | `/me/signin` | 用户 | 签今天。一天一次，连续天数决定积分（2、2、5、5、8、8、20，之后循环）。重复签到不再加积分 |
| GET | `/me/trips` | 用户 | 即将出行：已报名且团未解散、出发日 ≥ 昨天的 `joined`/`waitlist`/`applied` |
| GET | `/me/coupons` | 用户 | 我领取的券（含未用/已用/候补占用）。含 `expiresAt` `claimedAt` `validHours` `universal` |
| GET | `/me/referral` | 用户 | 推荐码、专属二维码、5% 按人结算明细。Query：`scheduleId`。访问时会把已成团报名的 pending 结算进钱包 |
| POST | `/me/photos` | 用户 | `{ url }` 写入个人相册 |
| DELETE | `/me/photos/:id` | 用户 | 删除自己的相册照片 |
| PUT | `/me` | 用户 | `nickname` `gender` `birthday` `idCard` `companyName` `avatar`。正式环境不能靠这里把证件标成已实名 |
| POST | `/me/realname` | 用户 | `{ realName, idCard }`。身份证二要素，走阿里云实人认证。未配置 `ALIYUN_ACCESS_KEY_ID` / `ALIYUN_ACCESS_KEY_SECRET` 时正式环境返回「实名核验尚未开通」。演示环境不调阿里云 |
| POST | `/me/student` | 用户 | `{ school, college, major, studentCardUrl }`，学校/学院/专业均可空；若填写须 ≥2 字。在读师生须 `studentNo`，可选 `campusKind=student\|alumni`。`studentCardUrl` 为 `/upload` 返回的地址。写入 pending，待后台审核。学号与证件只出现在 `/me` 与后台 |
| POST | `/me/group` | 用户 | `{ name, kind }` 团体认证，pending |
| POST | `/me/leader` | 用户 | `{ name, years, intro }` 个人领队申请，pending。已通过则 400 |
| GET | `/routes/apps` | 用户 | 我提交的线路申请、`bounty`、客服 `contacts` |
| POST | `/routes/apply` | 用户 | 申请收录线路（不是发团）。`title` `region` `contactPhone` `contactWechat` 必填，可选 `subtitle` `days` `minGroupSize` `originPrice` `cover` `description`。写入 `review_status=pending`，后台通过并首次成团后奖励 300 元入账钱包（`route_bounty`）。返回文案含客服微信 |
| POST | `/bot/videos` | 采集密钥 | `multipart/form-data`，字段 `file` 为一个 mp4，不超过 32MB。返回 `{ url }`，是本站 `/static/uploads/botv-….mp4`。不是 mp4 返回 400 |
| POST | `/bot/routes` | 采集密钥 | 机器采集入库。新建时 `title` `region` 必填。可选 `days`（1/2/3/5）、`subtitle` `category` `difficulty` `description` `highlights` `itinerary` `feeInclude` `feeExclude` `equipment` `notices` `meetupPoints` `suggestedPrice` `sourceUrl` `sourceKey` `photoSources` `videos`。`videos` 只收一条本站 `/static/` 的 mp4 地址，先调 `/bot/videos`。写入 `source=bot`、`review_status=pending`、`status=off`，不建排期、不进目录、不发奖励。`photoSources` 里的图片会下载到本站，放进封面和相册。没上报图片则封面为空，服务端不搜图。同一 `sourceKey` 重复提交会更新待审稿。更新时没带到的字段保留原文，只补视频时传 `sourceKey` 和 `videos` 即可；字段传了才覆盖，空字符串或空数组会清空。已驳回的会重新待审；已通过的不覆盖。未配置 `BOT_INGEST_TOKEN` 返回 503 |
| GET | `/bot/routes` | 采集密钥 | 机器稿列表。Query：`review=pending\|approved\|rejected`。驳回意见在 `reviewNote`。返回里带 `description` `itinerary` `notices` 和 `videos`，机器人按 `sourceKey` 改完再 `POST` 同一键 |
| GET | `/bot/routes/:id` | 采集密钥 | 回看机器稿。`:id` 可以是线路 id，或 `sourceKey`。返回 `reviewStatus` `status` `reviewNote` `reviewedAt`，以及介绍、行程、注意事项和视频 |
| POST | `/feedback` | 用户 | `{ kind, content, images? }`。`kind`：体验 `suggest` `enroll` `perf` `other`（旧客户端 `bug`），投诉 `trip` `guide` `refund` `safety`。内容 4～200 字，图片最多 3 张。写入后给后台一条待办 |
| GET | `/lottery` | 可选用户 | 抽奖状态与圆盘奖品（不含权重）。Query：`scheduleId`。返回 `drawMode` `canPre` `canPost` `canClaim`。有本团配置则用本团奖池。不带 `scheduleId` 时另给 `trips[]`（已抽或已报名的本团抽奖）和平台默认转盘 |
| POST | `/lottery/draw` | 用户 | `{ phase: pre\|post, scheduleId }`。服务端先出结果再让圆盘转到 `sectorIndex`，返回 `rate` `prizeInfo` `deferred` `claimHint`。指定中奖不会返回给用户。本团奖池中奖先记账，跟团结束后领取。平台默认行后抽：交费（或已占座）且行程结束即可，不必签到或点完成活动 |
| POST | `/lottery/claim` | 用户 | `{ scheduleId }`。须已交费或已占座，且行程结束日（或出发日）不晚于今天。文案：「跟团结束后才能领奖」 |
| GET | `/schedules/:id/after` | 可选用户 | 行程结束后的评价与评选状态。`canComplete` 恒为 false |
| POST | `/schedules/:id/complete` | 用户 | 拒绝。出行人不能各自结束行程 |
| POST | `/guide/schedules/:id/complete` | 导游 | 行程结束日（或出发日）当天及之后，把本团一次结束，已报名的人同时记完成 |
| POST | `/admin/schedules/:id/complete` | 管理员（现场） | 同上，没有导游时由管理员点 |
| GET | `/schedules/:id/contest` | 可选用户 | 评选帖列表 |
| POST | `/schedules/:id/contest` | 用户 | 提交评选 |
| POST | `/contest/:id/vote` | 用户 | 投票 |
| DELETE | `/me` | 用户 | 注销：清空手机/密码/openid/证件，取消未完成报名；同一手机可再注册 |

注册、密码登录会消耗图片验证码；错误或过期返回「验证码错误或已过期」。查询用户时忽略 `deleted_at` 非空记录。

## 开团、报名、支付

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/schedules` | 用户 | 基于已有线路开团。`organizerType` 为 `individual` / `company` / `campus`。公司须 `companyName`，高校须学校名（`companyName` 或 `campusName`）。可带 `offerType` `playTagIds` `studentOnly` `alumniOk` `oversub` `campusTargets`（`[{school,college,major}]`，三项绑定；学院/专业可空）或旧字段 `schools` `colleges`、`campusScope`（`open\|certified\|college\|school\|colleges\|schools`）`campusSchool` `campusCollege` `lotteryMode`（`off\|pre\|enroll\|both`）、`privateJoin` `joinCode`（加密团口令，4～16 字；勾选加密且口令为空则自动生成 6 位）。`campusScope=schools` 用 `campusTargets`，不要把多校学院名并成一份名单 |
| POST | `/trips` | 用户 | 发团（类似后台编辑线路）。可带 `channel=activity\|trip`、`activityKind`（掼蛋/跑步/电影/招募）、`studentOnly` `alumniOk` `oversub` `campusTargets` `schools` `colleges` `campusScope` `comboRule` `lotteryMode`、`videos`/`videoUrls`（B 站等视频链接）、`privateJoin` `joinCode`。用户端不能发官方团（`organizerType=official` 会当成个人）。个人山野团提交后待审，成团奖励入钱包（`trip_bounty` 200 元）。审核通过才上首页或活动 Tab |
| POST | `/upload` | 用户 | 发团封面、学生证。字段 `file` |
| POST | `/schedules/:id/dissolve` | 用户 | 仅发起人。body：`reason`（必填，≤200 字）。同城局未开场可取消；审核中或驳回的未发布活动可撤回。详情返回 `canDissolve`；活动已真实开始或结束后禁止取消。取消后已收款按原付款人全额退回 |
| PUT | `/schedules/:id/limit` | 用户 | 仅发起人，只扩不缩。`addTargets`（`[{school,college,major}]`）`addSchools` `addColleges` `openAllColleges`。多校时 `addColleges` 必须带 `school`，两校同名学院不能混。不能把「不限学校」收成指定高校，也不能把「本校各学院」收成指定学院 |
| POST | `/enroll` | 用户 | 见下方报名 body。报超会抽且名单未确认时写入 `applied`（不占座）；确认后中签 `joined`、未中 `waitlist`。候补/`applied` 券为 `held` |
| POST | `/pay/mock-success` | 用户 | 演示支付成功。`scene=member` 开通会员；否则按 `tradeNo`/`enrollmentId`。`WX_PAY_MOCK=0` 时返回 403 |
| POST | `/pay/for-enrollment` | 用户 | 自己付、他人代付或众筹分摊。`enrollmentId` 或付款分享 `token`；可选 `amount`（整数元，默认付清余额）、`channel=wallet` 用余额（不足则 400）。演示立即成功。真实微信支付返回 `{ needPay, wechatPay, tradeNo }`，需小程序 `wx.requestPayment`。公司挂账不可用。余额支付退款退回钱包 |
| GET | `/pay/share/:token` | 可选 | 付款分享：待付余额、已付款名单。`helpers` 是报名者以外的付款人（昵称、实付金额、备注）。登录后 `isOwner`/`self` 更准 |
| POST | `/pay/confirm` | 用户 | `{ tradeNo }`。向微信查单，成功则入账（报名已付或开通会员） |
| POST | `/pay/wechat/notify` | 否 | 微信支付 XML 回调，验签后入账。返回微信 XML |
| POST | `/pay/company-settle` | 用户 | 仅该团 `organizer_id` 可调；成功后模拟分账 |
| GET | `/orders` | 用户 | 我的报名；每条带 `canCancel` `canPay` `payShareToken` `paidAmount` `remainAmount` `canReview` `reviewed`、`channel`、`refundPercent` `refundHint` `refundAmount`、`deductPercent` `deductAmount`（临近出发不能全额退时的扣除比例和金额）、`helpers`（代付或分摊的付款人） |
| GET | `/orders/:id` | 用户 | 单条报名，字段与列表相同。不是自己的报名返回 404 |
| POST | `/orders/:id/cancel` | 用户 | 取消自己的报名（山野团开团前按比例退；同城局活动开始前可取消，包括活动当天尚未开场时） |
| POST | `/member/buy` | 用户 | 演示环境立即开通/续费会员（年费 99）。真实支付返回 JSAPI 参数，开通发生在回调或 `/pay/confirm`。可带 `code` |
| GET | `/points` | 用户 | 积分余额与流水 |
| POST | `/favorites/:routeId` | 用户 | 收藏 |
| DELETE | `/favorites/:routeId` | 用户 | 取消收藏 |
| GET | `/favorites` | 用户 | 收藏列表 |
| POST | `/reviews` | 用户 | 须已报名成功（非候补）。每人每团一条。`scheduleId` `rating`(1–5) `content`(≤500) |

## 导游端

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/guide/login` | `phone` `captchaToken` `captcha`。演示：`13700001101` |
| GET | `/guide/me` | 当前导游 |
| GET | `/guide/schedules` | 已分配行程 |
| GET | `/guide/schedules/:id` | 名单含手机、座位、紧急联系人、籍贯、年龄段、关联用户、本轮 `sessionChecked`；正式开团前手机与紧急电话打码，`phonesVisible=false`；另含 `startedAt`、`checkin`（签到点、进行中的轮次、历史） |
| GET | `/guide/schedules/:id/travelers/:enrollmentId` | 本团游客详情：报名资料 + 公开主页（相册/行程）。身份证掩码。开团前手机打码。仅已分配导游 |
| POST | `/guide/schedules/:id/start` | 正式开团。已开过则 `already: true` |
| POST | `/guide/schedules/:id/checkins` | 发起一轮签到。body：`stopKey`（`depart` 或 `stop-0`…）或自定义 `title`。同一时间只能有一轮未确认 |
| POST | `/guide/schedules/:id/checkins/:sessionId/confirm` | 确认本轮签到，之后才能再发起 |
| POST | `/guide/schedules/:id/checkin` | body：`enrollmentId`；可选 `marked: false` 撤销本轮；有进行中的轮次则记入该轮，否则只写 `checkin_at` |
| PUT | `/guide/schedules/:id/trip` | 车牌、本团咨询群 |
| POST | `/guide/schedules/:id/seats/lock` | `seatNo`+`locked` 或 `lockedSeats` 数组 |
| POST | `/guide/schedules/:id/seats/assign` | `enrollmentId` `seatNo`，空位调座或两人互换 |

H5 入口 `/g`。出行名单点姓名进入游客详情；正式开团前手机与紧急联系人打码，开团后为 `tel:` 链接，手机可直接拨打。车辆与咨询群保存后只读，点「修改」再改。可点「正式开团」；出发前上车和每个行程休息点可发起签到，核对后点「确认本轮签到」。

### 报名 body

```json
{
  "scheduleId": 1,
  "travelerName": "林北野",
  "travelerPhone": "13800138000",
  "idCard": "110101199205121219",
  "travelerType": "adult",
  "seatNo": "1A",
  "insuranceCode": "outdoor",
  "emergencyName": "紧急联系人",
  "emergencyPhone": "13700000002",
  "waiverAccepted": true,
  "healthOk": true,
  "joinMode": "chain",
  "joinCode": "长城口令"
}
```

**山野团**：身份证须 18 位且校验码正确。紧急联系人手机须 11 位且不能与出行人相同。`waiverAccepted`、`healthOk` 须为真。同团同一证件不可重复（已取消的不计）。

**同城局**（`schedules.channel=activity`）：不校验身份证、紧急联系人与弃权书；同一用户对同一局未取消的报名不可重复（400「你已报名本局」）。候补文案为「本局已满」。免费成功文案「已报名，到场即可」。同城局不走报超会抽。

已解散返回 400。满员时报名成功但 `waitlisted: true`、`status=waitlist`，不占座位；有人取消后按报名顺序（抽签团按 `draw_rank`）自动递补。报超会抽且名单未确认时 `status=applied`，不占座。当前实现报名时 `points_used=0`，不读取抵现开关。可选 `referrerCode` `couponCode` `autoAlt` `fallbackScheduleIds` `joinCode`（加密团必填，忽略大小写；也可走 query `code`/`joinCode`）。发起人报名可免填。`joinMode` 可为 `assistant` / `photographer`（免个人团费，保险另计；摄影师每团一位）。`couponCode` 为活动码或已领实例码；未领则先领取。会员价与券取更低；候补/`applied` `held`，占座成功才 `used`。

排期详情含 `waitlistCount`、`remain`、`guaranteed`、`meetupMapUrl`、`channel`、`oversub`、`photographer`、`refundPolicy`、加密团 `private` / `joinCodeRequired`；名单项含 `waitlisted`、`applied`、`seatNo`。报名可传 `seatNo`（如 `1A`），不传则自动分配空位；报超待确认时不选座。取消报名成功时若递补了候补，返回 `promoted.enrollmentId`，已付款（含众筹分摊）按档位返回 `refundPercent` `refundAmount`，`refunds` 为各付款人原路退回金额。前端有 `myEnrollment` 时不再展示报名按钮。`myEnrollment.helpers` 是报名者以外的付款人，含昵称、实付金额和备注。

报名成功示例：

```json
{
  "ok": true,
  "data": {
    "enrollmentId": 12,
    "payStatus": "unpaid",
    "needPay": false,
    "message": "已报名占座，费用待出行前支付",
    "quote": {}
  }
}
```

### 解散 / 取消

解散成功返回 `cancelled`（取消人数）、`refunded`（退款人数）、`smsCount`、`refunds`（各付款人原路退回）。已付款或已有分摊的报名改为 `pay_status=refunded`。

取消报名：山野团在正式开团前、出发日当天及之前可取消。未成团（真实人数未到成团线，且状态不是已成团/满员/已结束）按实付全额退回；已成团后按线路退费档位（默认 10 天前 100%、3 天前 80%、不足 3 天 50%）按各付款人原路退回。金额按整数元向下取整，比例大于 0 时至少退 1 元；余额支付退回余额。出发日已过仍未成团时，系统自动解散并全额退回。正式开团后或已过出发日返回「正式开团后不可取消」或「已过出发日，不可取消」。同城局在活动开始前可取消（包括活动当天），已付费用按原付款人全额原路退回；活动开始或结束后不可自行取消。解散或后台代取消仍按全额、按付款人原路退回。同一证件取消后可再报。

## 管理端（均需管理员 token，登录除外）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/admin/login` | `username` `password`。成功返回 token 与账号资料。停用账号不可登录 |
| GET | `/admin/me` | 当前后台账号（无密码） |
| PUT | `/admin/me/password` | `oldPassword` `newPassword` |
| GET | `/admin/staff` | 后台账号列表。仅 `role=admin` |
| POST | `/admin/staff` | 新增。`username` `name` `password` `role`=`admin`/`operator`/`leader`/`photographer` |
| PUT | `/admin/staff/:id` | 改姓名/角色/状态/`password`。不能停用自己，至少留一名管理员 |
| DELETE | `/admin/staff/:id` | 删除。不能删自己，至少留一名管理员 |
| GET | `/admin/dashboard` | KPI、按线路、按天数 |
| POST | `/admin/upload` | `multipart/form-data` 字段 `file`，返回 `{ url }` |
| POST | `/admin/videos` | 运营。`multipart/form-data` 字段 `file`，一个 mp4，不超过 32MB。返回 `{ url }`，是本站 `/static/uploads/adminv-….mp4` |
| GET | `/admin/play-tags` | 全部玩法标签 |
| POST | `/admin/play-tags` | 新增。`name` `color` `cover` |
| PUT | `/admin/play-tags/:id` | 更新 |
| DELETE | `/admin/play-tags/:id` | 下架 |
| GET | `/admin/refund-rules` | 全局退费档位。返回 `tiers` `summary` `lines` `items` `defaults` |
| PUT | `/admin/refund-rules` | 保存全局档位。`tiers:[{minDays,percent}]`，须含 `minDays=0` 一档；`reset:true` 恢复默认 10/3/0 天 |
| GET | `/admin/routes` | 含下架；待审申请排在前面。Query：`review=pending\|approved\|rejected`。含 `reviewStatus` `submittedBy` `contactPhone` `contactWechat` `bountyStatus`。`priceTiers` 为 camelCase，`buses` 为车型 id 数组，`refundPolicy` 为生效中的退费规则 |
| POST | `/admin/routes/draft` | 起草。body：`title`（必填）`region` `days` `category` `notes`。返回文案字段 + `cover` `gallery` + `source`=`llm`/`template` + `photoSource`=`library`/`search`/空。无密钥用模板；图片先用已有景点库，再搜百度 / 360 |
| POST | `/admin/routes` | 创建。可选 `priceTiers` `buses`、`refundUseGlobal`（默认 true）、`refundTiers`、`videos`（一条本站 mp4 地址，先调 `/admin/videos`） |
| PUT | `/admin/routes/:id` | 更新；提交 `priceTiers`/`buses` 会整表替换；`videos` 为视频链接数组（省略则保留原值）；`refundUseGlobal`/`refundTiers` 省略则保留原退费设置。用户申请和机器稿待审时不能靠这个接口改成上架 |
| POST | `/admin/routes/:id/review` | 审用户申请收录，以及 `source=bot` 的机器稿。`action`/`status`=`approve\|reject`，可选 `note`。机器稿驳回必须写 `note`，机器人从 `GET /bot/routes?review=rejected` 读取后再上报。通过后上架；驳回后下架。机器稿没有成团奖励。官方线路返回 400 |
| POST | `/admin/routes/:id/publish` | 上架已下架线路。待审（用户申请或机器稿）和已驳回不能靠这个接口上架 |
| DELETE | `/admin/routes/:id` | 下架 |
| POST | `/admin/schedules` | 后台发布排期。`organizerType=official` 为官方团（用户端显示官方图标，`organizer_id=0`）。可选 `virtualCount` 发布后从虚拟用户池抽人占座；`lotteryMode` 非 off 时挂上默认 4 奖转盘。`organizerType=campus` 且 `offerType=free` 时默认打开报超会抽、仅师生，并用学校名作为限定高校。可带 `campusTargets`（学校-学院-专业组合，学院/专业可空）、旧字段 `schools` `colleges`、`privateJoin` `joinCode` |
| POST | `/admin/schedules/official-sync` | 立刻补齐近 10 日官方团，并把出发日前一天、同集合点未成团的团并入官方团（人多则扩座） |
| POST | `/admin/schedules/:id/review` | 用户发团审核。`status=approved|rejected` |
| GET | `/admin/schedules` | 列表用摘要（不含线路图文、热度快照），含成本、收入、利润、导游、`startedAt`、`heatMode`。收入是真实用户实付扣除已退，虚拟报名不计入。后台可见加密团口令 |
| GET | `/admin/schedules/:id` | 单团完整详情，含热度快照 |
| POST | `/admin/schedules/:id/start` | 现场权限。正式开团 |
| GET | `/admin/schedules/:id/checkin` | 现场权限。开团状态、签到点、本轮名单 |
| POST | `/admin/schedules/:id/checkins` | 现场权限。发起一轮签到，body 同导游端 |
| POST | `/admin/schedules/:id/checkins/:sessionId/confirm` | 现场权限。确认本轮 |
| POST | `/admin/schedules/:id/checkin` | 现场权限。勾人/撤销，body 同导游端 |
| POST | `/admin/schedules/dissolve-all` | 解散全部进行中的团。body：`reason` |
| POST | `/admin/schedules/:id/dissolve` | 解散单团。body：`reason` |
| PUT | `/admin/schedules/:id/limit` | 报名限制。`studentOnly`、`alumniOk`、`oversub`、`campusTargets`（`[{school,college,major}]`，命中任一条即可报）。也可仍传 `schools`/`colleges`（无 `campusTargets` 时按笛卡尔积兼容旧数据）。填组合或允许校友则自动仅师生。学院必须挂在学校下，专业必须挂在学院下 |
| GET | `/admin/lotteries` | 后台抽奖列表：各团是否配置、时机、标题、`drawCount` |
| GET | `/admin/schedules/:id/lottery` | 本团抽奖配置、奖品（含 `rate` `remain` `winCount`）、指定名单、中奖记录。`draws[]` 含 `enrolled` `enrollLabel` `claimed` `isMember` `prizeKind` |
| PUT | `/admin/schedules/:id/lottery` | 保存本团抽奖。`enabled` `drawMode`（`pre\|enroll\|both`）`title` `spinSeconds` `prizes[]`（2～8 个，含权重/库存/等级） |
| POST | `/admin/schedules/:id/lottery/assigns` | 指定中奖。`userId` 或 `phone` + `prizeId` |
| DELETE | `/admin/schedules/:id/lottery/assigns/:assignId` | 取消未抽的指定 |
| POST | `/admin/schedules/:id/draw` | 确认出行名单（运营）。报名未超座位则全部确认；超过则抽签。重复确认 400，`force=true` 可重抽 |
| PUT | `/admin/schedules/:id/cost` | `transport` `ticket` `hotel` `meal` `guide` `other` |
| PUT | `/admin/schedules/:id/trip` | `plateNo` `busPhoto` `consultGroup` |
| POST | `/admin/schedules/:id/seats/lock` | 锁定空座位 |
| POST | `/admin/schedules/:id/seats/assign` | 为报名调换座位 |
| POST | `/admin/schedules/:id/settle` | 公司团挂账结算，并模拟分账 |
| GET | `/admin/schedules/:id/splits` | 分账明细 |
| POST | `/admin/schedules/:id/split` | 对已支付金额发起分账（已有记录则复用） |
| GET | `/admin/coupons` | Query：`scheduleId`。券列表；带 `scheduleId` 时含该团券与通用券 |
| GET | `/admin/coupons/targets` | Query：`idleMonths` `minTrips` `campaignId`。预览符合定向条件的人数 |
| GET | `/admin/coupons/people` | Query：`q` 昵称/手机/学校、`ids`、`page`（默认 1）、`pageSize`/`limit`（默认 20，最大 50）、`members=1` 只看有效会员、`campus=1` 只看已认证师生/校友、`school` 高校名单（学校名包含匹配）、`all=1` 一次返回该校最多 500 人。返回 `{ list, total, page, pageSize, schools }`，`schools` 为已认证人数按校汇总，供指定/发放选人 |
| POST | `/admin/coupons` | 发行。`scheduleId` 或 `universal=true`（全部个人拼团）；`kind=percent|amount|free` `audience=public|member|directed`；折扣填 `fold`（8=8折）且必填 `capAmount`；立减填 `value`；免费无需金额；`total`；可选 `guaranteedUserIds`（公开/会员/定向均可指定，发行后立刻入账并预留库存）、`school`+`allCampus=true`（发给该校全部已认证师生/校友）、`validHours`（领取后有效小时，0 不限）、`idleMonths`（近 N 个月未参加）、`minTrips`（出行至少 N 次）、`stackMember` `stackStudent`、`grantByRule`（发行后按条件发放，人多过库存则随机） |
| GET | `/admin/coupons/:id` | 台账 `holders`（含 `expiresAt`）+ 短链/落地页/二维码 `share` |
| PUT | `/admin/coupons/:id` | `status=on|paused|off`，可改名称、发行量（不得小于已领）、限时与定向/叠加字段 |
| POST | `/admin/coupons/:id/grant` | 定向发放。`phones`/`phonesText`/`userIds`/`allMembers`，或 `school`+`allCampus` 发给该校已认证师生/校友，或 `byRule` 按发行条件发放（人多随机）。可选 `sms`（默认 true）。一人一码，写入 `sms_logs` 场景 `coupon`，每手机每天最多 1 条 |
| GET | `/admin/enrollments` | Query：`scheduleId` `q` `payStatus` `status` |
| POST | `/admin/enrollments/:id/cancel` | 后台取消报名（已付款按付款人原路退回） |
| GET | `/admin/feedbacks` | 运营。意见反馈列表。Query：`channel=experience\|complaint` |
| GET | `/admin/notices` | 运营。后台待办消息。`{ list, unread }`。校园/团体/领队认证、用户发团（含同城局）和意见反馈都会写入 |
| POST | `/admin/notices/read-all` | 运营。全部标已读 |
| POST | `/admin/notices/:id/read` | 运营。单条标已读 |
| GET | `/admin/users` | Query：`q`、`pending=campus\|group\|any`。不含已注销、不含证件；带 `isMember` `isVirtual` `isStudent` `isAlumni` `campusKind` `school` `studentStatus` `groupStatus`。待审排在前面 |
| GET | `/admin/virtual-users/pool` | 虚拟用户池 `{ total, idle, busy }` |
| POST | `/admin/virtual-users/pool` | `{ count }` 预生成虚拟用户（一次最多 200，池上限 2000） |
| POST | `/admin/virtual-users` | `{ scheduleId, count, heatMode, lock }`。只改 `heatMode=auto|off` 可开关自动热度；带 `count` 则把虚拟报名人数设为该值（从池里抽人，可增可减）。手改人数默认 `lock`，暂停自动 |
| POST | `/admin/schedules/:id/virtual-users` | 同上，按路径指定行程 |
| POST | `/admin/routes/:id/reviews` | 用虚拟用户给线路写评价。`count` `rating` `content`，可选 `scheduleId` |
| POST | `/admin/schedules/:id/reviews` | 同上，挂在指定排期 |
| POST | `/admin/users/:id/verify` | `{ kind: student\|group\|leader, action: approve\|reject }`。校友通过后 `is_student=0`；领队通过后 `role=leader`（公司账号保持 `company`） |
| POST | `/admin/users/:id/member` | `action=grant` 开通/续费，`revoke` 取消会员 |
| POST | `/admin/users/:id/points` | `delta` 非零整数、`reason` |
| POST | `/admin/users/:id/close` | 注销该用户 |
| GET | `/admin/schedules/:id/demographics` | 本团画像 |

后台角色权限（`staff.js`）：超级管理员全部；运营无 `staff`（不能管账号）；领队 `field`+`roster`+`photo`；摄影 `roster`+`photo`。

## 静态资源

- `GET /static/...` 对应 `server/public/static`（含 `/static/brand/logo.jpg`）
- `GET /c/:code` 优惠券短链，302 到 `/m/coupon/:code`（不走 `/api`）
- H5 favicon：`/brand/companion-mark.svg`（Vite `web/public`）
- 线路封面可能是 `/static/photos/*.jpg`、`/static/routes/Rxx.svg` 或后台上传的 `/static/uploads/*`

const fs = require("fs");
const path = require("path");
const express = require("express");
const bcrypt = require("bcryptjs");
const { nanoid } = require("nanoid");
const dayjs = require("dayjs");
const multer = require("multer");
const { getDb, toRoute } = require("./db");
const config = require("./config");
const { signUser, signAdmin, signGuide, authUser, optionalUser, authAdmin, authGuide, authBot } = require("./middleware/auth");
const { parseIdCard, maskIdCard, lifeStageFromPerson } = require("./services/idcard");
const { buildDemographics, maskPhone } = require("./services/biz");
const { code2session, payLive, clientIp, loginLive, getUserPhoneNumber } = require("./services/wechat");
const { assertTextSafe, assertTexts, assertImageFile } = require("./services/content-security");
const { verifyIdentity } = require("./services/id-verify");
const { issueSmsCode, smsLive } = require("./services/sms");
const legal = require("./services/legal");
const { consentGate, smsConsentGate } = require("./services/legal-consent");
const { buildSchedulePoster } = require("./services/share-poster");
const { discoverySearch } = require("./services/discovery");
const { createPosterLineup, lineupSchedules } = require("./services/poster-lineup");
const { dissolveSchedule, dissolveAllSchedules, canOrganizerDissolve } = require("./services/dissolve");
const { enrollUser, cancelEnrollment, photographerOf, applyPhotographer } = require("./services/enroll");
const { resolveJoinCode, joinLockView } = require("./services/joinCode");
const { scheduleSeats, setLockedSeats, toggleLockedSeat, assignSeat, pickMySeat } = require("./services/seats");
const { forecast } = require("./services/weather");
const { listSplits, createSplitsForSchedule } = require("./services/split");
const { listReviews, createReview, reviewedScheduleIds, createVirtualReviews } = require("./services/reviews");
const { waiverText, faqs, meetupMap, contacts, officialAccounts, commonRules, leaderRecruitCopy } = require("./services/policy");
const {
  refundPolicyView,
  withRefundCommonRules,
  applyRouteRefundRules,
  saveGlobalRefundRules,
  DEFAULT_TIERS,
  cloneTiers,
  cancelQuote,
} = require("./services/refund");
const {
  buildHome,
  cityOf,
  parseIdList,
  listPlayTags,
  mapPlayTag,
  tagsForIds,
  monthDays,
  randomTagColor,
} = require("./services/home");
const { offerMeta, liveMemberPrice, liveStudentPrice, flagOn } = require("./services/offer");
const { publicUserProfile, updateScheduleTrip, chainItem, galleryOfSchedule } = require("./services/trip");
const { KINDS: activityKinds, activityCoverPath, activityCoverBlob } = require("./services/activity-cover");
const { activityGroupInput, canViewActivityGroup, uploadedGroupQrImage } = require("./services/activity-group");
const { assertEnrollmentOpen } = require("./services/enroll");
const { thumbPublicPath } = require("./services/thumbs");
const { payEnrollment, buyWalletTopup, payCompanySchedule, confirmTrade, orderByTradeNo, applyWechatSession, applyEnrollmentCharge } = require("./services/payment");
const { payShareView, collectedMapForSchedule, payProgress, ensurePayShareToken, contributorsOf, scheduleRevenue, revenueBreakdown } = require("./services/pay-ledger");
const { refundMembership } = require("./services/member");
const { memberState, setMemberLevel } = require("./services/tiers");
const { addPhoto, removePhoto, ensureReferralCode, resolveLiveUser, adoptOrganizer } = require("./services/profile");
const { leadersOf, applyLeader, settleLeaderRewards, recruitPayload } = require("./services/leaders");
const { referralCard, settleEnrollReferrals } = require("./services/referral");
const { optionsForSchedule, setFallbacks, listFallbacks } = require("./services/fallback");
const { generateVirtualUsers, setVirtualUsersForSchedule, growVirtualPool, virtualPoolStats } = require("./services/virtual");
const { listPulse, recordView, parseVisitorId } = require("./services/pulse");
const { deleteAccount } = require("./services/account");
const { snapshot: walletSnapshot, addCard, removeCard, setPin, resetPin, withdraw, confirmWithdraw } = require("./services/wallet");
const { signIn, state: signinState } = require("./services/signin");
const { drawPre, drawPost, claimPrizes, lotteryState, lotteryPublic } = require("./services/lottery");
const { getAdminLottery, listAdminLotteries, saveAdminLottery, addAssign, removeAssign, attachLotteryOnCreate } = require("./services/lottery-admin");
const { completeSchedule, afterTripState } = require("./services/aftertrip");
const { startTrip, canStartTrip, openCheckin, markCheckin, unmarkCheckin, confirmCheckin, tripRunOf } = require("./services/trip-run");
const { listPosts, submitPost, votePost } = require("./services/contest");
const { assertCanOpenCombo, comboView, parseComboRule } = require("./services/combo");
const { eligibilityView, applyEnrollLimit, expandEnrollLimit, resolveEnrollLimit } = require("./services/eligibility");
const { genderRatioPublic, saveGenderRatio } = require("./services/gender-ratio");
const { queryCampuses } = require("./services/campuses");
const { oversubView, isOversubPending, drawOversub } = require("./services/oversub");
const { parseVideoInput, videoViews } = require("./services/video");
const { createVideoSession, videoSessionStatus, writeVideoPart, finishVideoSession, PART_SIZE } = require("./services/video-parts");
const { storyOf, normalizeStory, normalizeItinerary } = require("./services/story");
const { draftRoute } = require("./services/route-draft");
const routePreferences = require("./services/route-preferences");
const { buildRouteTemplate, parseRouteTemplate } = require("./services/route-template");
const {
  listNotices: listUserNotices,
  listNoticePage,
  unreadCount,
  markNoticeRead,
  markAllNoticesRead,
  recentViews,
  listCompanions,
  saveCompanion,
  removeCompanion,
  isFollowing,
  followUser,
  unfollowUser,
  listFollows,
  refundByEnrollment,
  noticeFollowers,
  pushUserNotice,
} = require("./services/mine-desk");
const { scheduleRouteI18n } = require("./services/route-i18n");
const { submitApply, listMine: listRouteApps, reviewApply, adminFields, bountyYuan, applicationView, reviewOf, isListed } = require("./services/route-apply");
const { ingestRoute, botRoute, listBotRoutes } = require("./services/route-bot");
const { noticeCampus, noticeGroup, noticeLeader, noticeTrip, listNotices, markRead, markAllRead, resolveNotices } = require("./services/notices");
const campusCertification = require("./services/campus-certification");
const { submitFeedback, listFeedbacks } = require("./services/feedback");
const { createCaptcha, codesMatch } = require("./services/captcha");
const {
  createCampaign,
  updateCampaign,
  claimCampaign,
  grantCoupons,
  publicGet,
  publicSummaryForSchedule,
  listMine,
  listAdmin,
  adminDetail,
  sharePayload,
  loadCampaign,
  previewRuleTargets,
  searchPeople,
} = require("./services/coupons");
const {
  publicStaff,
  getStaff,
  listStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  changeOwnPassword,
  requireCap,
} = require("./services/staff");
const {
  isMember,
  isStudent,
  isAlumni,
  isLeader,
  normalizeOrganizerType,
  hostOrgName,
  enrolledCount,
  realEnrolledCount,
  virtualEnrolledCount,
  waitlistCount,
  loadRouteBundle,
  resolveStoredMedia,
  quoteForSchedule,
  maybeMatchGuide,
  syncFormation,
  alignOpenSchedulesMinGroup,
  addPoints,
  attachAssetHost,
} = require("./services/helpers");
const {
  markPersonalBounty,
  runOfficialJobs,
  tripKindOf,
  personalBountyYuan,
} = require("./services/official-trip");

const router = express.Router();
router.use(require("./wishes-api"));

router.get("/legal", (_req, res) => {
  res.set("Cache-Control", "no-store");
  // Serve the authoritative text verbatim. The global response-localization
  // middleware must not replace legal prose using AI route translations.
  res.type("application/json").send(JSON.stringify({ ok: true, data: legal.legalBundle() }));
});
router.post("/discovery/search", optionalUser, async (req, res) => {
  try {
    res.json({ ok: true, data: await discoverySearch(req.body, req) });
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ ok: false, message: status < 500 ? error.message : "暂时无法查找团期，请稍后重试" });
  }
});
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

function resolveOrganizer(body, user, forceIndividual, allowOfficial) {
  const type = forceIndividual
    ? "individual"
    : normalizeOrganizerType(body && body.organizerType, { allowOfficial });
  if (type === "official") return { type, name: "同行者众" };
  const name = forceIndividual ? "" : hostOrgName(type, body, user);
  if (type === "company" && !name) {
    const err = new Error("公司开团请填写公司名称");
    err.status = 400;
    throw err;
  }
  if (type === "campus" && !name) {
    const err = new Error("高校开团请填写学校");
    err.status = 400;
    throw err;
  }
  return { type, name };
}

function acceptedAvatar(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const pathOnly = s.replace(/^https?:\/\/[^/]+/i, "");
  if (/^\/static\/avatars\/[a-z0-9-]+\.svg$/.test(pathOnly)) return pathOnly;
  if (/^\/static\/uploads\/[\w.-]+\.(jpe?g|png|webp|gif)$/i.test(pathOnly)) return pathOnly;
  if (/^https:\/\/(thirdwx\.qlogo\.cn|wx\.qlogo\.cn)\//i.test(s)) return s.slice(0, 300);
  return null;
}

function defaultAvatars(req) {
  const dirs = [
    path.join(config.publicDir, "static", "avatars"),
    path.join(__dirname, "..", "public", "static", "avatars"),
  ];
  const names = new Set();
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (/^[a-z0-9-]+\.svg$/.test(name)) names.add(name);
    }
  }
  return [...names].sort().map((name) => ({
    id: name.replace(/\.svg$/, ""),
    url: attachAssetHost(req, `/static/avatars/${name}`),
  }));
}

function uploadsDir() {
  const dir = path.join(config.publicDir, "static", "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const uploadDocx = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const ok = ext === ".docx" || file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    cb(ok ? null : new Error("请上传 .docx 模板"), ok);
  },
});

function videoUploader(prefix) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadsDir()),
      filename: (_req, _file, cb) => cb(null, `${prefix}-${nanoid(10)}.mp4`),
    }),
    limits: { fileSize: 32 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      const ok = ext === ".mp4" || ext === ".m4v" || ext === ".mov" || /^video\/(mp4|quicktime)$/i.test(file.mimetype || "");
      cb(ok ? null : new Error("请上传 mp4 视频"), ok);
    },
  });
}

const uploadBotVideo = videoUploader("botv");
const uploadAdminVideo = videoUploader("adminv");

function videoFileOk(filePath) {
  const fh = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(12);
    const n = fs.readSync(fh, buf, 0, 12, 0);
    return n >= 12 && buf.toString("ascii", 4, 8) === "ftyp";
  } finally {
    fs.closeSync(fh);
  }
}

function sendVideoUpload(uploader, req, res) {
  uploader.single("file")(req, res, (err) => {
    if (err) {
      const tooBig = err.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({ ok: false, message: tooBig ? "视频请小于 32MB" : err.message || "上传失败" });
    }
    if (!req.file) return res.status(400).json({ ok: false, message: "请上传 mp4 视频" });
    if (!videoFileOk(req.file.path)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ ok: false, message: "请上传 mp4 视频" });
    }
    res.json({ ok: true, data: { url: `/static/uploads/${req.file.filename}` } });
  });
}

const uploadImage = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir()),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      cb(null, `${Date.now()}-${nanoid(8)}${IMAGE_EXTS.has(ext) ? ext : ".jpg"}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const ok = IMAGE_EXTS.has(ext) || /^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype || "");
    cb(ok ? null : new Error("只支持 jpg / png / webp / gif"), ok);
  },
});

function db() {
  return getDb();
}

function userPublic(u, req) {
  if (!u) return null;
  return {
    id: u.id,
    phone: u.phone,
    nickname: u.nickname,
    avatar: attachAssetHost(req, u.avatar) || "",
    gender: u.gender,
    birthday: u.birthday,
    hometown: u.hometown,
    isMember: isMember(u),
    membership: memberState(u),
    memberExpireAt: u.member_expire_at,
    memberGiftLeft: Number(u.member_gift_left || 0),
    points: u.points,
    companyName: u.company_name,
    role: u.role,
    isStudent: isStudent(u),
    isAlumni: isAlumni(u),
    studentStatus: u.student_status || "",
    studentRevision: Number(u.student_revision || 0),
    campusKind: u.campus_kind === "alumni" ? "alumni" : u.campus_kind === "student" || u.is_student || ["pending","approved","rejected","withdrawn"].includes(u.student_status) ? "student" : "",
    school: u.school || "",
    college: u.college || "",
    major: u.major || "",
    studentNo: u.student_no || "",
    studentCardUrl: attachAssetHost(req, u.student_card_url) || "",
    groupStatus: u.group_status || "",
    groupName: u.group_name || "",
    groupKind: u.group_kind || "",
    isLeader: isLeader(u),
    leaderStatus: u.leader_status || "",
    leaderName: u.leader_name || "",
    leaderYears: Number(u.leader_years || 0),
    leaderIntro: u.leader_intro || "",
    referralCode: ensureReferralCode(u.id),
    idCardMasked: maskIdCard(u.id_card),
    realName: u.real_name || "",
    wechatBound: Boolean(u.wechat_openid),
    walletBalance: Number(u.wallet_balance || 0),
    walletPinSet: Boolean(u.wallet_pin_hash),
    realNamed: Boolean(u.id_verified),
  };
}

function jsonError(res, e) {
  res.status(e.status || 500).json({ ok: false, message: e.message, ...(e.code ? { code:e.code } : {}), ...(e.extra || {}) });
}

function openidOf(userId) {
  const row = db().prepare("SELECT wechat_openid FROM users WHERE id=?").get(userId);
  return (row && row.wechat_openid) || "";
}

function mapRoute(row, req, extra) {
  const r = toRoute(row, extra);
  r.selfGuided = String(row.source_key || "").startsWith("field-guide:");
  r.cover = attachAssetHost(req, resolveStoredMedia(r.cover, { code: r.code }));
  const seen = new Set();
  const gallery = (r.gallery || [])
    .map((g) => resolveStoredMedia(g, { code: r.code }))
    .filter((g) => {
      if (!g || seen.has(g)) return false;
      seen.add(g);
      return true;
    });
  r.story = storyOf({ story: r.story, description: r.description, gallery }).map((block) =>
    block.type === "image"
      ? { ...block, url: attachAssetHost(req, resolveStoredMedia(block.url, { code: r.code })) || block.url }
      : block
  );
  r.gallery = gallery.map((g) => attachAssetHost(req, g));
  r.videos = videoViews(r.videos).map((v) => {
    const local = (u) => (String(u || "").startsWith("/static/") ? attachAssetHost(req, u) : u);
    return { ...v, url: local(v.url), embedUrl: local(v.embedUrl) };
  });
  r.itinerary = (r.itinerary || []).map((it) => ({
    ...it,
    photo: it.photo ? attachAssetHost(req, resolveStoredMedia(it.photo, { code: r.code })) || "" : "",
  }));
  r.refundPolicy = r.selfGuided ? null : refundPolicyView(row);
  return r;
}

function saveRouteVideos(id, body) {
  if (!body || (body.videos == null && body.videoUrls == null && body.videoUrl == null && body.videoLinks == null)) {
    return;
  }
  const videos = parseVideoInput(body.videos ?? body.videoUrls ?? body.videoUrl ?? body.videoLinks);
  db().prepare("UPDATE routes SET videos_json=? WHERE id=?").run(JSON.stringify(videos), id);
}

function mapRouteSummary(row, req, extra) {
  const r = mapRoute(row, req, extra);
  return {
    id: r.id,
    code: r.code,
    selfGuided: r.selfGuided,
    title: r.title,
    subtitle: r.subtitle,
    days: r.days,
    distanceKm: r.distanceKm,
    difficulty: r.difficulty,
    category: r.category,
    region: r.region,
    season: r.season,
    tags: r.tags,
    cover: r.cover,
    minGroupSize: r.minGroupSize,
    fromPrice: extra.fromPrice,
    memberFromPrice: extra.memberFromPrice,
    studentFromPrice: extra.studentFromPrice,
    priceTiers: extra.priceTiers,
    upcoming: extra.upcoming,
    playTags: extra.playTags || [],
  };
}

function mapBus(bus, sch, req) {
  if (!bus) return null;
  const photos = [];
  if (bus.photo) photos.push(attachAssetHost(req, bus.photo));
  if (sch?.bus_photo) photos.push(attachAssetHost(req, sch.bus_photo));
  return {
    id: bus.id,
    name: bus.name,
    seats: bus.seats,
    description: bus.description,
    photo: photos[0] || "",
    photos,
    plateNo: (sch && sch.plate_no) || "",
  };
}

function briefRouteView(route, brief) {
  if (!route || !brief) return route;
  return {
    id: route.id,
    code: route.code,
    title: route.title,
    subtitle: route.subtitle,
    days: route.days,
    difficulty: route.difficulty,
    category: route.category,
    region: route.region,
    tags: route.tags || [],
    cover: route.cover,
    equipment: route.equipment,
    packingList: route.packingList || [],
  };
}

function compactRoute(row) {
  if (!row) return { id: 0, title: "", code: "", region: "", category: "", tags: [] };
  const r = toRoute(row);
  return { id: r.id, title: r.title, code: r.code, region: r.region, category: r.category, tags: r.tags || [] };
}

function feedRoute(row, req) {
  if (!row) return { id: 0, title: "", cover: "" };
  let tags = [];
  try {
    tags = JSON.parse(row.tags_json || "[]");
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    subtitle: row.subtitle,
    region: row.region,
    category: row.category,
    difficulty: row.difficulty || "",
    distanceKm: Number(row.distance_km) || 0,
    days: Number(row.days) || 1,
    tags,
    cover: attachAssetHost(req, resolveStoredMedia(row.cover, { code: row.code })),
  };
}

function scheduleView(sch, req, opts = {}) {
  const compact = Boolean(opts.compact);
  const card = Boolean(opts.card);
  const briefRoute = Boolean(opts.briefRoute);
  const feed = Boolean(opts.feed);
  const light = compact || card || feed;
  const route = db().prepare("SELECT * FROM routes WHERE id=?").get(sch.route_id);
  const bus = db().prepare("SELECT * FROM bus_types WHERE id=?").get(sch.bus_type_id);
  const guideRow = sch.guide_id ? db().prepare("SELECT * FROM guides WHERE id=?").get(sch.guide_id) : null;
  const guide = publicGuideCard(guideRow, req);
  const live = enrolledCount(sch.id);
  const realLive = realEnrolledCount(sch.id);
  const virtualLive = virtualEnrolledCount(sch.id);
  const shown = live;
  const enrolled = sch.status === "cancelled" ? enrolledCount(sch.id, true) : shown;
  const people = Math.max(shown || enrolled, 1);
  const quote = light && !card && !feed ? null : quoteForSchedule(sch, realLive || sch.min_group_size, null);
  const offer = offerMeta(sch.offer_type);
  const cost =
    (sch.cost_transport || 0) +
    (sch.cost_ticket || 0) +
    (sch.cost_hotel || 0) +
    (sch.cost_meal || 0) +
    (sch.cost_guide || 0) +
    (sch.cost_other || 0);
    const revenue = scheduleRevenue(sch.id);
  const fullRoute = light && !briefRoute ? null : mapRoute(route, req);
  if ((sch.channel || "trip") === "activity" && fullRoute && !String(fullRoute.cover || "").trim()) {
    const fallback = attachAssetHost(req, activityCoverPath(activityCoverBlob(route, sch)));
    fullRoute.cover = fallback;
    if (!Array.isArray(fullRoute.gallery) || !fullRoute.gallery.length) fullRoute.gallery = [fallback];
  }
  const mappedRoute = feed
    ? feedRoute(route, req)
    : light && !briefRoute
      ? compactRoute(route)
      : briefRouteView(fullRoute, briefRoute);
  if (!light && sch.channel === "activity" && mappedRoute && fullRoute) {
    mappedRoute.description = fullRoute.description || "";
  }
  const meetup = meetupMap(sch.meetup_point);
  let lockedCount = 0;
  try {
    const locked = JSON.parse(sch.locked_seats || "[]");
    lockedCount = Array.isArray(locked) ? locked.length : 0;
  } catch {
    lockedCount = 0;
  }
  const leaders = light ? [] : leadersOf(sch.id, req);
  const viewer = req.userId ? db().prepare("SELECT * FROM users WHERE id=?").get(req.userId) : null;
  const organizer = adoptOrganizer(sch);
  const kind = tripKindOf(sch.organizer_type, sch.channel === "activity" ? "activity" : "trip");
  const official = sch.organizer_type === "official";
  if ((sch.channel || "trip") === "activity" && mappedRoute && !String(mappedRoute.cover || "").trim()) {
    mappedRoute.cover = attachAssetHost(req, activityCoverPath(activityCoverBlob(route, sch)));
  }
  const gallery = feed
    ? (mappedRoute && mappedRoute.cover ? [mappedRoute.cover] : [])
    : light
      ? []
      : galleryOfSchedule(fullRoute || mappedRoute, req);
  return {
    id: sch.id,
    routeId: sch.route_id,
    route: mappedRoute,
    gallery,
    coverThumb: thumbPublicPath(gallery[0] || (mappedRoute && mappedRoute.cover) || "", 360),
    startDate: sch.start_date,
    endDate: sch.end_date,
    organizerType: official ? "official" : sch.organizer_type,
    organizerId: official ? 0 : organizer ? organizer.id : sch.organizer_id,
    organizerName: official ? sch.organizer_name || "同行者众" : organizer?.nickname || sch.organizer_name,
    kind: kind.key,
    kindLabel: kind.label,
    companyName: sch.company_name,
    bus: light
      ? bus
        ? { id: bus.id, name: bus.name, seats: bus.seats, plateNo: sch.plate_no || "" }
        : null
      : mapBus(bus, sch, req),
    minGroupSize: sch.min_group_size,
    maxSeats: sch.max_seats,
    meetupPoint: sch.meetup_point,
    meetupTime: sch.meetup_time,
    meetupMapUrl: light ? "" : meetup.url,
    meetupLat: meetup.lat,
    meetupLng: meetup.lng,
    meetupPrecise: meetup.precise,
    status: sch.status,
    startedAt: sch.started_at || "",
    startedBy: sch.started_by || "",
    canStartTrip: canStartTrip(sch),
    completedAt: sch.completed_at || "",
    canCloseTrip:
      sch.status !== "cancelled" &&
      !sch.completed_at &&
      !dayjs(sch.end_date || sch.start_date).isAfter(dayjs(), "day"),
    cancelReason: sch.cancel_reason || "",
    cancelledAt: sch.cancelled_at || "",
    cancelledBy: sch.cancelled_by || "",
    canDissolve: !!(req.userId && Number(req.userId) === Number(sch.organizer_id) && canOrganizerDissolve(sch)),
    shareToken: sch.share_token,
    notes: sch.notes,
    consultGroup: sch.channel === "activity" ? "" : sch.consult_group || "",
    enrolled,
    waitlistCount: waitlistCount(sch.id),
    remain: Math.max(0, sch.max_seats - shown - lockedCount),
    quote: quote || { originPrice: 0, price: 0, offerType: offer.key, offerLabel: offer.label, offerColor: offer.color },
    people,
    guide,
    leaders,
    photographer: light ? null : photographerOf(sch.id, req),
    ...(opts.photoSlot
      ? { photoOpen: (sch.channel || "trip") !== "activity" && !photographerOf(sch.id, req) }
      : {}),
    leaderRecruitCopy: light ? "" : leaderRecruitCopy,
    ...(req.adminId
      ? {
          realEnrolled: realLive,
          virtualEnrolled: virtualLive,
          heatMode: sch.heat_mode || "auto",
          heatLocked: Boolean(Number(sch.heat_locked)),
          ...(light ? {} : { heat: require("./services/virtual-heat").snapshotOf(sch) }),
        }
      : {}),
    canEnrollDirect: isOversubPending(sch) || Math.max(0, sch.max_seats - live - lockedCount) > 0 || virtualLive > 0,
    cost,
    costBreakdown: {
      transport: sch.cost_transport,
      ticket: sch.cost_ticket,
      hotel: sch.cost_hotel,
      meal: sch.cost_meal,
      guide: sch.cost_guide,
      other: sch.cost_other,
    },
    revenue,
    profit: revenue - cost,
    guaranteed: sch.status !== "cancelled" && realLive >= Number(sch.min_group_size),
    city: sch.city || cityOf(mappedRoute?.region),
    channel: sch.channel === "activity" ? "activity" : "trip",
    memberPriceOn: flagOn(sch.member_price_on),
    studentPriceOn: flagOn(sch.student_price_on),
    offerType: (quote && quote.offerType) || sch.offer_type || "full",
    offerLabel: (quote && quote.offerLabel) || offer.label,
    offerColor: (quote && quote.offerColor) || offer.color,
    playTags: light && !feed ? [] : resolvePlayTags(sch, mappedRoute, req),
    reviewStatus: sch.review_status || "approved",
    combo: light ? null : comboView(sch, viewer),
    eligibility: light && !feed ? null : eligibilityView(sch, viewer),
    ...(light ? {} : { genderRatio: genderRatioPublic(sch) }),
    oversub: light && !feed ? null : oversubView(sch),
    refundPolicy: light ? null : refundPolicyView(route, sch),
    ...joinLockView(sch, req),
    ...(light ? {} : lotteryPublic(sch.id)),
    bountyAmount: Number(sch.bounty_amount || 0),
    bountyStatus: sch.bounty_status || "",
    mergedInto: Number(sch.merged_into || 0) || 0,
  };
}

function resolvePlayTags(sch, route, req) {
  let ids = parseIdList(sch.play_tags_json);
  if (!ids.length && route) {
    const names = new Set([route.category, ...((route.tags || []).map(String))]);
    ids = listPlayTags().filter((t) => names.has(t.name)).map((t) => t.id);
  }
  return tagsForIds(ids, req);
}

function applyScheduleExtras(id, body, route, user) {
  const offerType = offerMeta(body.offerType || body.offer_type).key;
  const offerPrice = body.offerPrice == null || body.offerPrice === "" ? null : Number(body.offerPrice);
  const reviewStatus = body.reviewStatus || body.review_status || "approved";
  const playTagIds = Array.isArray(body.playTagIds) ? body.playTagIds : parseIdList(body.play_tags_json);
  const city = body.city || cityOf(route?.region);
  const channel = body.channel === "activity" ? "activity" : "trip";
  const memberOn = flagOn(body.memberPriceOn ?? body.member_price_on) ? 1 : 0;
  const studentOn = flagOn(body.studentPriceOn ?? body.student_price_on) ? 1 : 0;
  const comboRule = JSON.stringify(parseComboRule(body.comboRule || body.combo_rule || {}));
  const limit = resolveEnrollLimit(body, user);
  const joinCode = resolveJoinCode(body);
  let heatMode = String(body.heatMode || body.heat_mode || "").trim();
  if (heatMode !== "off" && heatMode !== "auto") {
    if (joinCode || channel === "activity") {
      heatMode = "off";
    } else {
      const prev = db().prepare("SELECT heat_mode FROM schedules WHERE id=?").get(id);
      heatMode = String(prev?.heat_mode || "auto") === "off" ? "off" : "auto";
    }
  }
  db()
    .prepare(
      "UPDATE schedules SET offer_type=?, offer_price=?, review_status=?, play_tags_json=?, city=?, channel=?, member_price_on=?, student_price_on=?, combo_rule_json=?, student_only=?, schools_json=?, colleges_json=?, campus_targets_json=?, alumni_ok=?, oversub=?, join_code=?, heat_mode=? WHERE id=?"
    )
    .run(
      offerType,
      offerPrice,
      reviewStatus,
      JSON.stringify(playTagIds),
      city,
      channel,
      memberOn,
      studentOn,
      comboRule,
      limit.studentOnly ? 1 : 0,
      JSON.stringify(limit.schools || []),
      JSON.stringify(limit.colleges || []),
      JSON.stringify(limit.targets || []),
      limit.alumniOk ? 1 : 0,
      limit.oversub ? 1 : 0,
      joinCode,
      heatMode,
      id
    );
  const organizerType = body.organizerType || body.organizer_type || db().prepare("SELECT organizer_type FROM schedules WHERE id=?").get(id)?.organizer_type;
  saveGenderRatio(id, body, limit.targets, organizerType);
}

router.get("/meta", (req, res) => {
  const refundPolicy = refundPolicyView();
  res.json({
    ok: true,
    data: {
      name: "同行者众",
      slogan: "在山野，遇见爱",
      studentDiscountRate: config.student.discountRate,
      smsDemoCode: smsLive() || process.env.NODE_ENV === "production" ? "" : config.demoSmsCode,
      smsLive: smsLive(),
      wechatPayMock: config.wechat.mock,
      wechatPayLive: payLive(),
      wechatAppId: config.wechat.appId,
      memberAnnualFee: config.member.annualFee,
      memberDiscountRate: config.member.discountRate,
      memberGiftMaxPrice: config.member.giftMaxPrice,
      memberCopy: "报名报价按账号计算。",
      points: config.points,
      insurance: config.insurance.plans,
      supplies: config.supplies.items,
      days: [1, 2, 3, 5],
      cancelPolicy: {
        title: refundPolicy.title,
        summary: refundPolicy.summary,
        items: refundPolicy.items,
        lines: refundPolicy.lines,
      },
      refundPolicy,
      waiverText,
      faqs,
      contacts,
      officialAccounts,
      commonRules: withRefundCommonRules(commonRules, refundPolicy),
      leaderRecruitCopy,
      referralRate: config.referral.enrollRate,
      leaderReward: config.referral.leaderReward,
      routeBounty: config.routeApply.bounty,
      tripBounty: config.personalTrip.bounty,
      subscribeTemplates: {
        merge: config.wechat.subscribeMerge || "",
      },
      offers: Object.values(require("./services/offer").OFFER_TYPES),
    },
  });
});

function visitorOf(req) {
  return parseVisitorId(
    req.get("x-visitor-id") || req.query.visitorId || (req.body && req.body.visitorId),
    `${req.ip || ""}|${req.get("user-agent") || ""}`
  );
}

router.get("/live/pulse", optionalUser, (req, res) => {
  const scope = String(req.query.scope || "home");
  const routeId = Number(req.query.routeId) || 0;
  const scheduleId = Number(req.query.scheduleId) || 0;
  res.json({
    ok: true,
    data: listPulse({
      scope: scope === "route" || scope === "schedule" ? scope : "home",
      routeId: routeId || undefined,
      scheduleId: scheduleId || undefined,
      excludeUserId: req.userId || undefined,
      excludeVisitorId: visitorOf(req),
    }),
  });
});

router.post("/live/view", optionalUser, (req, res) => {
  try {
    const b = req.body || {};
    const data = recordView({
      visitorId: visitorOf(req),
      userId: req.userId || undefined,
      routeId: b.routeId || req.query.routeId,
      scheduleId: b.scheduleId || req.query.scheduleId,
      scope: b.scope || req.query.scope,
    });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/home", (req, res) => {
  const data = buildHome(req);
  if (req.query.month) {
    const dates = db()
      .prepare(
        `SELECT s.start_date FROM schedules s JOIN routes r ON r.id=s.route_id
         WHERE IFNULL(s.review_status,'approved')='approved' AND s.status!='cancelled' AND IFNULL(s.channel,'trip')!='activity'
         AND IFNULL(r.status,'on')='on' AND IFNULL(r.review_status,'approved')='approved'`
      )
      .all()
      .map((r) => r.start_date);
    data.monthDays = monthDays(String(req.query.month), dates);
  }
  res.json({ ok: true, data });
});

router.get("/play-tags", (req, res) => {
  res.json({ ok: true, data: listPlayTags().map((t) => mapPlayTag(t, req)) });
});

router.get("/route-preferences", (req, res) => {
  try {
    res.json({ ok: true, data: routePreferences.publicPreferences(db(), req.query) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/auth/sms", smsConsentGate, async (req, res) => {
  try {
    const { phone, scene } = req.body || {};
    const use = scene || "login";
    if (!["login", "register", "guide"].includes(use)) return res.status(400).json({ ok: false, message: "验证码用途不正确" });
    if (!smsLive() && process.env.NODE_ENV === "production") return res.status(503).json({ ok: false, message: "短信验证码服务暂不可用" });
    if (use === "guide") {
      const body = req.body || {};
      if (!consumeCaptcha(body.captchaToken, body.captcha)) return res.status(400).json({ ok: false, message: "图片验证码错误或已过期" });
      const guide = db().prepare("SELECT id FROM guides WHERE phone=? AND status!='off'").get(phone);
      if (!guide) return res.status(400).json({ ok: false, message: "未找到导游账号" });
    }
    const data = await issueSmsCode(phone, use);
    res.json({
      ok: true,
      message: data.demoCode ? "演示环境验证码为 888888" : "验证码已发送",
      data,
    });
  } catch (e) {
    jsonError(res, e);
  }
});

function consumeSms(phone, code, scene) {
  if (process.env.NODE_ENV === "production" && !smsLive()) return false;
  const row = db()
    .prepare("SELECT * FROM sms_codes WHERE phone=? AND scene=? AND expire_at>=datetime('now','localtime') ORDER BY id DESC LIMIT 1")
    .get(phone, scene);
  if (!row || row.used || Number(row.attempts || 0) >= 5) return false;
  if (String(row.code) !== String(code || "")) {
    db().prepare("UPDATE sms_codes SET attempts=attempts+1, used=CASE WHEN attempts+1>=5 THEN 1 ELSE used END WHERE id=?").run(row.id);
    return false;
  }
  db().prepare("UPDATE sms_codes SET used=1 WHERE id=?").run(row.id);
  return true;
}

const captchaPngs = new Map();

function consumeCaptcha(token, input) {
  const row = db()
    .prepare("SELECT * FROM captchas WHERE token=? AND used=0 AND expire_at>=datetime('now','localtime')")
    .get(token);
  if (!row) return false;
  db().prepare("UPDATE captchas SET used=1 WHERE id=?").run(row.id);
  captchaPngs.delete(token);
  return codesMatch(row.code, input);
}

router.get("/auth/captcha", (_req, res) => {
  const { code, image, png } = createCaptcha();
  const token = nanoid(16);
  const expire = dayjs().add(5, "minute").format("YYYY-MM-DD HH:mm:ss");
  db().prepare("DELETE FROM captchas WHERE used=1 OR expire_at < datetime('now','localtime')").run();
  db().prepare("INSERT INTO captchas (token,code,expire_at) VALUES (?,?,?)").run(token, code, expire);
  captchaPngs.set(token, png);
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, data: { token, image } });
});

router.get("/auth/captcha-image/:token", (req, res) => {
  const png = captchaPngs.get(req.params.token);
  if (!png) return res.status(404).json({ ok: false, message: "验证码已失效" });
  res.set("Content-Type", "image/png");
  res.set("Cache-Control", "no-store");
  res.send(png);
});

router.post("/auth/register", consentGate("register"), (req, res) => {
  const { phone, password, nickname, captchaToken, captcha } = req.body || {};
  if (!/^1\d{10}$/.test(phone || "")) return res.status(400).json({ ok: false, message: "手机号不正确" });
  if (!password || password.length < 6) return res.status(400).json({ ok: false, message: "密码至少 6 位" });
  const exists = db().prepare("SELECT id FROM users WHERE phone=? AND deleted_at IS NULL").get(phone);
  if (exists) return res.status(400).json({ ok: false, message: "手机号已注册" });
  const smsCode = String((req.body || {}).smsCode || "").trim();
  if (smsCode) {
    if (!consumeSms(phone, smsCode, "register")) return res.status(400).json({ ok: false, message: "验证码错误或已过期" });
  } else if (!consumeCaptcha(captchaToken, captcha)) {
    return res.status(400).json({ ok: false, message: "验证码错误或已过期" });
  }
  const info = db()
    .prepare("INSERT INTO users (phone,password_hash,nickname) VALUES (?,?,?)")
    .run(phone, bcrypt.hashSync(password, 10), nickname || `同行者众${phone.slice(-4)}`);
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(info.lastInsertRowid);
  res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req) } });
});

router.post("/auth/login", consentGate("password"), (req, res) => {
  const { phone, password, captchaToken, captcha } = req.body || {};
  if (!consumeCaptcha(captchaToken, captcha)) return res.status(400).json({ ok: false, message: "验证码错误或已过期" });
  const user = db().prepare("SELECT * FROM users WHERE phone=? AND deleted_at IS NULL").get(phone);
  if (!user || !user.password_hash || !bcrypt.compareSync(password || "", user.password_hash)) {
    return res.status(400).json({ ok: false, message: "手机号或密码错误" });
  }
  if (Number(user.is_virtual)) return res.status(400).json({ ok: false, message: "虚拟账号不能登录" });
  res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req) } });
});

router.post("/auth/login-sms", consentGate("sms"), (req, res) => {
  const { phone, code } = req.body || {};
  if (!consumeSms(phone, code, "login")) return res.status(400).json({ ok: false, message: "验证码错误或已过期" });
  let user = db().prepare("SELECT * FROM users WHERE phone=? AND deleted_at IS NULL").get(phone);
  if (!user) {
    const info = db().prepare("INSERT INTO users (phone,nickname) VALUES (?,?)").run(phone, `同行者众${phone.slice(-4)}`);
    user = db().prepare("SELECT * FROM users WHERE id=?").get(info.lastInsertRowid);
  }
  if (Number(user.is_virtual)) return res.status(400).json({ ok: false, message: "虚拟账号不能登录" });
  res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req) } });
});

function chinaMobile(raw) {
  const phone = String(raw || "").replace(/\D/g, "");
  return /^1\d{10}$/.test(phone) ? phone : "";
}

router.post("/auth/wechat-phone", consentGate("wechat_phone"), async (req, res) => {
  try {
    if (process.env.NODE_ENV === "production" && !loginLive()) {
      return res.status(503).json({ ok: false, message: "微信登录服务暂不可用" });
    }
    const body = req.body || {};
    const sess = await code2session(body.loginCode || `demo_${Date.now()}`);
    if (sess.errcode) return res.status(400).json({ ok: false, message: sess.errmsg || "微信登录失败" });
    if (!sess.openid) return res.status(400).json({ ok: false, message: "微信登录失败" });
    const phone = loginLive() ? await getUserPhoneNumber(body.phoneCode) : chinaMobile(body.phone || body.phoneCode);
    if (!phone) return res.status(400).json({ ok: false, message: "未授权手机号" });
    const database = db();
    const byPhone = database.prepare("SELECT * FROM users WHERE phone=? AND deleted_at IS NULL").get(phone);
    const byOpenid = database.prepare("SELECT * FROM users WHERE wechat_openid=? AND deleted_at IS NULL").get(sess.openid);
    if ((byPhone && Number(byPhone.is_virtual)) || (byOpenid && Number(byOpenid.is_virtual))) {
      return res.status(400).json({ ok: false, message: "虚拟账号不能登录" });
    }
    let user = byPhone || byOpenid;
    if (byPhone && byOpenid && Number(byPhone.id) !== Number(byOpenid.id)) {
      user = byPhone;
    } else if (!user) {
      const info = database
        .prepare("INSERT INTO users (phone,nickname,wechat_openid,wechat_unionid) VALUES (?,?,?,?)")
        .run(phone, `同行者众${phone.slice(-4)}`, sess.openid, sess.unionid || "");
      user = database.prepare("SELECT * FROM users WHERE id=?").get(info.lastInsertRowid);
    } else {
      if (!user.phone) {
        database.prepare("UPDATE users SET phone=? WHERE id=?").run(phone, user.id);
      }
      const openidOwner = byOpenid && Number(byOpenid.id) === Number(user.id);
      if (!user.wechat_openid || openidOwner) {
        database.prepare("UPDATE users SET wechat_openid=?, wechat_unionid=? WHERE id=?").run(
          sess.openid,
          sess.unionid || user.wechat_unionid || "",
          user.id
        );
      }
      user = database.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    }
    res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req) } });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/auth/wechat", optionalUser, consentGate("wechat", { allowBinding: true }), async (req, res) => {
  try {
    if (process.env.NODE_ENV === "production" && !loginLive()) {
      return res.status(503).json({ ok: false, message: "微信登录服务暂不可用" });
    }
    const { code, nickname, avatar } = req.body || {};
    const sess = await code2session(code || `demo_${Date.now()}`);
    if (sess.errcode) return res.status(400).json({ ok: false, message: sess.errmsg || "微信登录失败" });
    if (!sess.openid) return res.status(400).json({ ok: false, message: "微信登录失败" });
    if (req.userId) {
      const bound = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
      if (bound && Number(bound.is_virtual)) return res.status(400).json({ ok: false, message: "虚拟账号不能登录" });
      applyWechatSession(req.userId, sess);
      const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
      return res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req), bound: true } });
    }
    let user = db().prepare("SELECT * FROM users WHERE wechat_openid=? AND deleted_at IS NULL").get(sess.openid);
    if (!user) {
      await assertTextSafe(sess.openid, nickname, 1);
      const info = db()
        .prepare("INSERT INTO users (nickname,avatar,wechat_openid,wechat_unionid) VALUES (?,?,?,?)")
        .run(nickname || "微信用户", avatar || "", sess.openid, sess.unionid || "");
      user = db().prepare("SELECT * FROM users WHERE id=?").get(info.lastInsertRowid);
    }
    if (Number(user.is_virtual)) return res.status(400).json({ ok: false, message: "虚拟账号不能登录" });
    res.json({ ok: true, data: { token: signUser(user), user: userPublic(user, req) } });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/me", authUser, (req, res) => {
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  res.json({ ok: true, data: userPublic(user, req) });
});

router.get("/me/signin", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: signinState(req.userId) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/signin", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: signIn(req.userId) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/me/wallet", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: walletSnapshot(req.userId) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/topup", authUser, async (req, res) => {
  try {
    const body = req.body || {};
    const data = await buyWalletTopup(req.userId, {
      amount: body.amount,
      code: body.code,
      clientIp: clientIp(req),
    });
    res.json({
      ok: true,
      data: {
        ...data,
        user: userPublic(data.user, req),
      },
    });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/withdraw", authUser, async (req, res) => {
  try {
    const data = await withdraw(req.userId, req.body || {});
    const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    res.json({ ok: true, data: { ...data, user: userPublic(user, req) } });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/withdraw/confirm", authUser, async (req, res) => {
  try {
    const data = await confirmWithdraw(req.userId, req.body || {});
    const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    res.json({ ok: true, data: { ...data, user: userPublic(user, req) } });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/cards", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: addCard(req.userId, req.body || {}) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/me/wallet/cards/:id", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: removeCard(req.userId, req.params.id) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/pin", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: setPin(req.userId, req.body || {}) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/me/wallet/pin/reset", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: resetPin(req.userId, req.body || {}) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/me/coupons", authUser, (req, res) => {
  res.json({ ok: true, data: listMine(req.userId) });
});

router.get("/me/notices", authUser, (req, res) => {
  try {
    res.json({ ok: true, ...listNoticePage(req.userId, req.query) });
  } catch (err) { jsonError(res, err); }
});

router.post("/me/notices/read-all", authUser, (req, res) => {
  try {
    listNoticePage(req.userId, req.body || {});
    markAllNoticesRead(req.userId);
    res.json({ ok: true, ...listNoticePage(req.userId, req.body || {}) });
  } catch (err) { jsonError(res, err); }
});

router.post("/me/notices/:id/read", authUser, (req, res) => {
  try {
    listNoticePage(req.userId, req.body || {});
    markNoticeRead(req.userId, req.params.id);
    res.json({ ok: true, ...listNoticePage(req.userId, req.body || {}) });
  } catch (err) { jsonError(res, err); }
});

router.get("/me/views", authUser, (req, res) => {
  res.json({ ok: true, data: recentViews(req.userId, req) });
});

router.get("/me/companions", authUser, (req, res) => {
  res.json({ ok: true, data: listCompanions(req.userId) });
});

router.post("/me/companions", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: saveCompanion(req.userId, req.body || {}) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/me/companions/:id", authUser, (req, res) => {
  res.json({ ok: true, data: removeCompanion(req.userId, req.params.id) });
});

router.get("/me/follows", authUser, (req, res) => {
  res.json({ ok: true, data: listFollows(req.userId, req) });
});

router.post("/me/follows/:id", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: followUser(req.userId, req.params.id) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/me/follows/:id", authUser, (req, res) => {
  res.json({ ok: true, data: unfollowUser(req.userId, req.params.id) });
});

router.get("/coupons/:code", optionalUser, (req, res) => {
  try {
    const user = req.userId ? db().prepare("SELECT * FROM users WHERE id=?").get(req.userId) : null;
    res.json({ ok: true, data: publicGet(req.params.code, user, req) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/coupons/:code/claim", authUser, (req, res) => {
  try {
    const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    const claimed = claimCampaign(req.userId, req.params.code);
    res.json({
      ok: true,
      data: publicGet(claimed.campaign.code, user, req),
      message: claimed.already ? "已领取过该券" : "领取成功",
    });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/me/trips", authUser, (req, res) => {
  const rows = db()
    .prepare(
      `SELECT e.id, e.status, e.seat_no, e.insurance_code, e.pay_status, e.pay_amount, e.schedule_id,
              s.start_date, s.end_date, s.meetup_point, s.meetup_time, s.status AS schedule_status,
              s.route_id, r.title, r.cover, r.region, r.equipment, r.days
       FROM enrollments e
       JOIN schedules s ON s.id=e.schedule_id
       JOIN routes r ON r.id=s.route_id
       WHERE e.user_id=? AND e.status IN ('joined','waitlist','applied') AND s.status!='cancelled'
         AND s.start_date>=date('now','localtime')
       ORDER BY s.start_date, e.id`
    )
    .all(req.userId)
    .map((row) => ({
      id: row.id,
      scheduleId: row.schedule_id,
      routeId: row.route_id,
      title: row.title,
      cover: attachAssetHost(req, row.cover),
      region: row.region,
      days: row.days,
      startDate: row.start_date,
      endDate: row.end_date,
      meetupPoint: row.meetup_point,
      meetupTime: row.meetup_time,
      meetupMapUrl: meetupMap(row.meetup_point).url,
      status: row.status,
      seatNo: row.seat_no,
      insurance: row.insurance_code,
      payStatus: row.pay_status,
      payAmount: row.pay_amount,
      packingList: String(row.equipment || "")
        .split(/[、，,;；/\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2),
    }));
  res.json({ ok: true, data: rows });
});

router.delete("/me", authUser, async (req, res) => {
  try {
    await deleteAccount(req.userId);
    res.json({ ok: true, data: { deleted: true } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/me/referral", authUser, async (req, res) => {
  try {
    settleEnrollReferrals();
    settleLeaderRewards();
    const data = await referralCard(req.userId, req, { scheduleId: req.query.scheduleId });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/me/photos", authUser, (req, res) => {
  try {
    const data = addPhoto(req.userId, (req.body || {}).url);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.delete("/me/photos/:id", authUser, (req, res) => {
  try {
    const data = removePhoto(req.userId, req.params.id);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/avatars/defaults", (req, res) => {
  res.json({ ok: true, data: defaultAvatars(req) });
});

router.put("/me", authUser, async (req, res) => {
  const { nickname, gender, birthday, idCard, companyName, avatar } = req.body || {};
  try {
    await assertTextSafe(openidOf(req.userId), nickname, 1);
  } catch (e) {
    return jsonError(res, e);
  }
  let nextAvatar;
  if (avatar !== undefined) {
    nextAvatar = acceptedAvatar(avatar);
    if (nextAvatar == null) return res.status(400).json({ ok: false, message: "头像地址无效" });
  }
  if (idCard && loginLive()) {
    return res.status(400).json({ ok: false, message: "请通过实名核验提交身份证" });
  }
  const parsed = idCard ? parseIdCard(idCard) : {};
  if (idCard && parsed.valid === false) {
    return res.status(400).json({ ok: false, message: parsed.error || "身份证号无效" });
  }
  db().prepare(
    `UPDATE users SET nickname=COALESCE(?,nickname), gender=COALESCE(?,gender), birthday=COALESCE(?,birthday),
     id_card=COALESCE(?,id_card), hometown=COALESCE(?,hometown), company_name=COALESCE(?,company_name), avatar=COALESCE(?,avatar),
     id_verified=CASE WHEN ? THEN 1 ELSE id_verified END WHERE id=?`
  ).run(
    nickname,
    parsed.gender || gender,
    birthday || parsed.birthday,
    parsed.idCard || idCard,
    parsed.hometown,
    companyName,
    nextAvatar,
    idCard ? 1 : 0,
    req.userId
  );
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  res.json({ ok: true, data: userPublic(user, req) });
});

router.post("/me/realname", authUser, async (req, res) => {
  try {
    const realName = String((req.body || {}).realName || (req.body || {}).real_name || "").trim();
    const code = String((req.body || {}).code || "").trim();
    if (!realName) return res.status(400).json({ ok: false, message: "请填写真实姓名" });
    const parsed = parseIdCard((req.body || {}).idCard || (req.body || {}).id_card);
    if (parsed.valid === false) return res.status(400).json({ ok: false, message: parsed.error || "身份证号无效" });
    await verifyIdentity({ realName, idCard: parsed.idCard, code });
    db().prepare(
      `UPDATE users SET real_name=?, id_card=?, gender=?, birthday=?, hometown=?, id_verified=1 WHERE id=?`
    ).run(realName, parsed.idCard, parsed.gender, parsed.birthday, parsed.hometown, req.userId);
    const next = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    res.json({ ok: true, data: userPublic(next, req) });
  } catch (e) {
    jsonError(res, e);
  }
});

function parseStudentCardUrl(raw) {
  const url = String(raw || "").trim();
  if (!url) return "";
  if (url.includes("..") || url.includes("\\")) return "";
  if (url.startsWith("/static/uploads/")) return url.slice(0, 300);
  if (/^https?:\/\//i.test(url)) return url.slice(0, 300);
  return "";
}

function optionalCampusName(raw, label) {
  const value = String(raw || "").trim().slice(0, 40);
  if (value && value.length < 2) {
    const err = new Error(`请选择或填写${label}`);
    err.status = 400;
    throw err;
  }
  return value;
}

router.get("/me/student/manage", authUser, (req, res) => {
  res.json({ ok:true, data:campusCertification.management(db().prepare("SELECT * FROM users WHERE id=?").get(req.userId)) });
});

for (const action of ["withdraw", "revoke"]) {
  router.post(`/me/student/${action}`, authUser, (req, res) => {
    try {
      db().transaction(() => {
        const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
        campusCertification.assertRevision(user, (req.body || {}).revision);
        const allowed = action === "withdraw" ? user.student_status === "pending" : isStudent(user) || isAlumni(user);
        if (!allowed) throw campusCertification.conflict();
        campusCertification.beforeIdentityChange(user);
        const history = campusCertification.historyFor(user, action);
        if (action === "withdraw") {
          db().prepare("UPDATE users SET student_status='withdrawn', is_student=0, student_revision=student_revision+1, student_history_json=? WHERE id=?").run(history, user.id);
        } else {
          db().prepare("UPDATE users SET student_status='revoked', is_student=0, campus_kind='', student_no='', student_card_url='', student_revision=student_revision+1, student_history_json=? WHERE id=?").run(history, user.id);
        }
        resolveNotices("campus", "user", user.id, 0);
      }).immediate();
      res.json({ ok:true, data:userPublic(db().prepare("SELECT * FROM users WHERE id=?").get(req.userId), req), message:action === "withdraw" ? "已撤回认证申请" : "已解除校园认证" });
    } catch (error) { jsonError(res, error); }
  });
}

router.post("/me/student", authUser, (req, res) => {
  try {
    const body = req.body || {};
    const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    campusCertification.assertRevision(user, body.revision, { optionalInitial:true });
    if (user.student_status === "pending") throw campusCertification.conflict("申请正在审核，请先撤回后再修改资料");
    const school = optionalCampusName(body.school, "学校全称");
    const college = optionalCampusName(body.college, "学院");
    const major = optionalCampusName(body.major, "专业");
    const studentNo = String(body.studentNo || body.student_no || "").trim().slice(0, 32);
    const studentCardUrl = parseStudentCardUrl(body.studentCardUrl || body.student_card_url);
    const rawKind = String(body.campusKind || body.campus_kind || "student").toLowerCase();
    const campusKind = rawKind === "alumni" ? "alumni" : "student";
    if (campusKind === "student" && studentNo.length < 4) return res.status(400).json({ ok:false, message:"请填写学号" });
    if (!studentCardUrl) return res.status(400).json({ ok:false, message:"请上传学生证照片" });
    const proofPath = (value) => { try { return new URL(value, "https://local.invalid").pathname; } catch { return value; } };
    if (campusKind === "alumni" && isStudent(user) && proofPath(studentCardUrl) === proofPath(user.student_card_url)) return res.status(400).json({ ok:false, message:"转为校友请上传毕业证或校友证照片" });
    db().transaction(() => {
      const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
      campusCertification.assertRevision(user, body.revision, { optionalInitial:true });
      if (user.student_status === "pending") throw campusCertification.conflict("申请正在审核，请先撤回后再修改资料");
      campusCertification.beforeIdentityChange(user);
      db().prepare("UPDATE users SET school=?, college=?, major=?, student_no=?, student_card_url=?, campus_kind=?, student_status='pending', is_student=0, student_revision=student_revision+1, student_history_json=? WHERE id=?")
        .run(school, college, major, campusKind === "alumni" ? "" : studentNo, studentCardUrl, campusKind, campusCertification.historyFor(user, isStudent(user) || isAlumni(user) ? "change" : "submit"), user.id);
      noticeCampus(db().prepare("SELECT * FROM users WHERE id=?").get(user.id));
    }).immediate();
    const next = db().prepare("SELECT * FROM users WHERE id=?").get(user.id);
    res.json({ ok:true, data:userPublic(next, req), message:campusKind === "alumni" ? "已提交校友认证，待后台审核" : "已提交学生认证，待后台审核" });
  } catch (error) { jsonError(res, error); }
});

router.post("/me/group", authUser, async (req, res) => {
  const name = String((req.body || {}).name || (req.body || {}).groupName || "").trim();
  const kind = String((req.body || {}).kind || (req.body || {}).groupKind || "组织").trim();
  if (!name) return res.status(400).json({ ok: false, message: "请填写团体名称" });
  try {
    await assertTexts(openidOf(req.userId), 1, [name, kind]);
  } catch (e) {
    return jsonError(res, e);
  }
  db().prepare("UPDATE users SET group_name=?, group_kind=?, group_status='pending' WHERE id=?").run(name, kind, req.userId);
  const next = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  noticeGroup(next);
  res.json({ ok: true, data: userPublic(next, req), message: "已提交团体认证，待后台审核" });
});

router.post("/me/leader", authUser, async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || body.leaderName || "").trim();
  const intro = String(body.intro || body.leaderIntro || "").trim();
  const years = Number(body.years ?? body.leaderYears);
  if (name.length < 2 || name.length > 20) return res.status(400).json({ ok: false, message: "请填写 2～20 字真实姓名" });
  if (!Number.isFinite(years) || years < 0 || years > 40) return res.status(400).json({ ok: false, message: "请填写 0～40 的带队年限" });
  if (intro.length < 8 || intro.length > 300) return res.status(400).json({ ok: false, message: "请用 8～300 字介绍带队经历" });
  try {
    await assertTexts(openidOf(req.userId), 1, [name, intro]);
  } catch (e) {
    return jsonError(res, e);
  }
  const current = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  if (!current || current.deleted_at) return res.status(401).json({ ok: false, message: "请先登录" });
  if (isLeader(current)) return res.status(400).json({ ok: false, message: "你已是领队，无需重复申请" });
  db()
    .prepare("UPDATE users SET leader_name=?, leader_years=?, leader_intro=?, leader_status='pending' WHERE id=?")
    .run(name, Math.round(years), intro, req.userId);
  const next = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  noticeLeader(next);
  res.json({ ok: true, data: userPublic(next, req), message: "已提交领队申请，待后台审核" });
});

router.post("/feedback", authUser, async (req, res) => {
  try {
    await assertTextSafe(openidOf(req.userId), (req.body || {}).content, 2);
    const data = submitFeedback(req.userId, req.body || {});
    res.json({ ok: true, data, message: "已收到，谢谢反馈" });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/lottery", optionalUser, (req, res) => {
  res.json({ ok: true, data: lotteryState(req.userId, Number(req.query.scheduleId || 0)) });
});

router.post("/lottery/draw", authUser, (req, res) => {
  try {
    const phase = (req.body || {}).phase === "post" ? "post" : "pre";
    const scheduleId = Number((req.body || {}).scheduleId || req.query.scheduleId || 0);
    const data = phase === "post" ? drawPost(req.userId, scheduleId) : drawPre(req.userId, scheduleId);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/lottery/claim", authUser, (req, res) => {
  try {
    const scheduleId = Number((req.body || {}).scheduleId || req.query.scheduleId || 0);
    const data = claimPrizes(req.userId, scheduleId);
    res.json({ ok: true, data, message: data.message });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/schedules/:id/after", optionalUser, (req, res) => {
  try {
    res.json({ ok: true, data: afterTripState(req.userId, req.params.id) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/schedules/:id/complete", authUser, (_req, res) => {
  res.status(403).json({ ok: false, message: "行程结束后由导游或管理员统一结束，不用每人各点一次" });
});

router.get("/schedules/:id/contest", optionalUser, (req, res) => {
  res.json({ ok: true, data: listPosts(Number(req.params.id), req.userId) });
});

router.post("/schedules/:id/contest", authUser, (req, res) => {
  try {
    const data = submitPost(req.userId, req.params.id, req.body || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/contest/:id/vote", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: votePost(req.userId, req.params.id) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/weather", async (req, res) => {
  try {
    const data = await forecast({ region: req.query.region || req.query.place, date: req.query.date });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, message: e.message || "天气暂不可用" });
  }
});

router.get("/users/:id", optionalUser, (req, res) => {
  const user = resolveLiveUser(req.params.id);
  const data = publicUserProfile(user, req);
  if (!data) return res.status(404).json({ ok: false, message: "用户不存在" });
  data.followed = isFollowing(req.userId, user.id);
  res.json({ ok: true, data });
});

router.get("/campuses", (req, res) => {
  try {
    const data = queryCampuses(req.query || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/buses", (req, res) => {
  const data = db()
    .prepare("SELECT * FROM bus_types ORDER BY sort_order")
    .all()
    .map((b) => ({ ...b, photo: attachAssetHost(req, b.photo) || "" }));
  res.json({ ok: true, data });
});

function publicGuideCard(g, req) {
  if (!g) return null;
  return {
    id: g.id,
    name: g.name,
    gender: g.gender || "",
    years: Number(g.years) || 0,
    languages: g.languages || "",
    specialties: g.specialties || "",
    rating: Number(g.rating) || 0,
    bio: g.bio || "",
    avatar: attachAssetHost(req, g.avatar) || "",
  };
}

function guideProfile(g, req) {
  const card = publicGuideCard(g, req);
  const tripCount = db().prepare("SELECT COUNT(*) AS n FROM schedules WHERE guide_id=? AND status!='cancelled'").get(g.id).n;
  const upcoming = db()
    .prepare(
      `SELECT s.id, s.start_date, s.end_date, s.status, r.title, r.cover, r.region
       FROM schedules s JOIN routes r ON r.id=s.route_id
       WHERE s.guide_id=? AND s.status!='cancelled' AND s.start_date>=date('now','localtime')
       ORDER BY s.start_date LIMIT 8`
    )
    .all(g.id)
    .map((row) => ({
      id: row.id,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
      title: row.title,
      region: row.region,
      cover: attachAssetHost(req, row.cover),
    }));
  return { ...card, tripCount, upcoming };
}

router.get("/guides", (req, res) => {
  const rows = db()
    .prepare("SELECT * FROM guides WHERE status!='off' ORDER BY rating DESC, id")
    .all()
    .map((g) => publicGuideCard(g, req));
  res.json({ ok: true, data: rows });
});

router.get("/guides/recruit", optionalUser, (req, res) => {
  settleLeaderRewards();
  res.json({ ok: true, data: recruitPayload(req.userId) });
});

router.get("/guides/:id", (req, res) => {
  const g = db().prepare("SELECT * FROM guides WHERE id=?").get(req.params.id);
  if (!g || g.status === "off") return res.status(404).json({ ok: false, message: "导游不存在" });
  res.json({ ok: true, data: guideProfile(g, req) });
});

router.get("/routes", (req, res) => {
  try {
    const { where, args } = routePreferences.catalogWhere(db(), req.query);
    const rows = db().prepare(`SELECT r.* FROM routes r WHERE ${where} ORDER BY r.days, r.id`).all(...args);
    const data = rows.map((row) => {
      const tiers = db().prepare("SELECT * FROM route_price_tiers WHERE route_id=? ORDER BY min_people").all(row.id);
      const schedules = db().prepare("SELECT id,start_date,status FROM schedules WHERE route_id=? AND start_date>=date('now','localtime') AND status!='cancelled' AND IFNULL(review_status,'approved')='approved' ORDER BY start_date LIMIT 3").all(row.id);
      const mapped = mapRoute(row, req);
      const names = new Set([mapped.category, ...(mapped.tags || [])]);
      const playTags = listPlayTags().filter((t) => names.has(t.name)).map((t) => mapPlayTag(t, req));
      return mapRouteSummary(row, req, {
        fromPrice: tiers[0]?.price,
        memberFromPrice: tiers.length ? liveMemberPrice(tiers[0].price) : undefined,
        studentFromPrice: tiers.length ? liveStudentPrice(tiers[0].price) : undefined,
        priceTiers: tiers.map((t) => ({ minPeople: t.min_people, price: t.price, memberPrice: liveMemberPrice(t.price), studentPrice: liveStudentPrice(t.price) })),
        upcoming: schedules,
        playTags,
      });
    });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/routes/apps", authUser, (req, res) => {
  res.json({
    ok: true,
    data: {
      list: listRouteApps(req.userId),
      bounty: bountyYuan(),
      contacts,
    },
  });
});

router.get("/routes/:id", optionalUser, (req, res) => {
  const row = db().prepare("SELECT * FROM routes WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, message: "线路不存在" });
  const activityOnly = db().prepare(`SELECT 1 FROM schedules s WHERE s.route_id=? AND s.channel='activity'
    AND NOT EXISTS (SELECT 1 FROM schedules t WHERE t.route_id=s.route_id AND IFNULL(t.channel,'trip')='trip') LIMIT 1`).get(row.id);
  if (activityOnly) {
    return res.status(404).json({ ok: false, message: "同城活动请查看本场活动详情" });
  }
  const mine = req.userId && Number(row.submitted_by || 0) === Number(req.userId);
  if (!isListed(row) && !mine) return res.status(404).json({ ok: false, message: "线路不存在" });
  const bundle = loadRouteBundle(row.id);
  const schedules = db()
    .prepare("SELECT * FROM schedules WHERE route_id=? AND IFNULL(channel,'trip')='trip' AND status IN ('recruiting','confirmed') AND IFNULL(review_status,'approved')='approved' ORDER BY start_date,meetup_time")
    .all(row.id)
    .filter((s) => { try { assertEnrollmentOpen(s); return true; } catch { return false; } })
    .map((s) => scheduleView(s, req, { card: true }));
  let favored = false;
  if (req.userId) {
    favored = !!db().prepare("SELECT 1 FROM favorites WHERE user_id=? AND route_id=?").get(req.userId, row.id);
  }
  const mapped = mapRoute(row, req);
  const names = new Set([mapped.category, ...(mapped.tags || [])]);
  const playTags = listPlayTags().filter((t) => names.has(t.name)).map((t) => mapPlayTag(t, req));
  res.json({
    ok: true,
    data: Object.assign(mapped, {
      priceTiers: bundle.tiers.map((t) => ({ minPeople: t.min_people, maxPeople: t.max_people, price: t.price, memberPrice: liveMemberPrice(t.price), studentPrice: liveStudentPrice(t.price) })),
      buses: bundle.buses,
      schedules,
      favored,
      playTags,
      ...(mine ? applicationView(row) : {}),
    }),
  });
});

router.get("/schedules", (req, res) => {
  const { routeId, organizerType, city, tag, offerType, month, date, channel } = req.query;
  let sql = `SELECT * FROM schedules WHERE start_date>=date('now','localtime') AND status!='cancelled' AND IFNULL(review_status,'approved')='approved'
    AND (
      IFNULL(channel,'trip')='activity'
      OR route_id IN (SELECT id FROM routes WHERE IFNULL(status,'on')='on' AND IFNULL(review_status,'approved')='approved')
    )`;
  const args = [];
  if (routeId) {
    sql += " AND route_id=?";
    args.push(routeId);
  }
  if (organizerType) {
    sql += " AND organizer_type=?";
    args.push(organizerType);
  }
  if (offerType) {
    sql += " AND IFNULL(offer_type,'full')=?";
    args.push(offerType);
  }
  if (date) {
    sql += " AND start_date=?";
    args.push(date);
  }
  if (month) {
    sql += " AND start_date LIKE ?";
    args.push(`${month}%`);
  }
  if (channel === "activity" || channel === "trip") {
    sql += " AND IFNULL(channel,'trip')=?";
    args.push(channel);
  }
  sql += " ORDER BY start_date";
  const photoSlot = String(req.query.photoOpen || "") === "1";
  let rows = db().prepare(sql).all(...args).map((s) => scheduleView(s, req, { feed: true, photoSlot }));
  if (photoSlot) rows = rows.filter((s) => s.photoOpen);
  if (city) rows = rows.filter((s) => s.city === city);
  if (tag) rows = rows.filter((s) => (s.playTags || []).some((t) => t.name === tag || String(t.id) === String(tag)));
  res.json({ ok: true, data: rows });
});

router.post("/poster-lineups", async (req, res) => {
  try {
    const data = await createPosterLineup((req.body || {}).ids, req);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message || "海报码生成失败" });
  }
});

router.get("/poster-lineups/:code", (req, res) => {
  const found = lineupSchedules(req.params.code);
  if (!found) return res.status(404).json({ ok: false, message: "找不到这批团" });
  res.json({
    ok: true,
    data: {
      code: found.code,
      trips: found.rows.map((sch) => scheduleView(sch, req, { feed: true })),
    },
  });
});

router.get("/schedules/:id", optionalUser, async (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  const includeCancelled = sch.status === "cancelled";
  const chainSelect =
    "SELECT e.id,e.user_id,e.traveler_name,e.gender,e.pay_status,e.pay_amount,e.traveler_type,e.status,e.seat_no,e.created_at,e.birthday,e.id_card,u.avatar,IFNULL(u.is_virtual,0) AS is_virtual";
  const chainSql = includeCancelled
    ? `${chainSelect} FROM enrollments e LEFT JOIN users u ON u.id=e.user_id WHERE e.schedule_id=? ORDER BY CASE e.status WHEN 'joined' THEN 0 WHEN 'applied' THEN 1 WHEN 'waitlist' THEN 2 ELSE 3 END, e.id`
    : `${chainSelect} FROM enrollments e LEFT JOIN users u ON u.id=e.user_id WHERE e.schedule_id=? AND e.status!='cancelled' ORDER BY CASE e.status WHEN 'joined' THEN 0 WHEN 'applied' THEN 1 WHEN 'waitlist' THEN 2 ELSE 3 END, e.id`;
  const paidMap = collectedMapForSchedule(sch.id);
  const chain = db()
    .prepare(chainSql)
    .all(sch.id)
    .map((e, i) => {
      const item = chainItem(e, i, req, { paidAmount: paidMap[e.id] || 0, payAmount: e.pay_amount });
      if (Number(e.is_virtual)) item.canPay = false;
      if (item.canPay) item.payShareToken = ensurePayShareToken(e.id);
      return item;
    });
  let myEnrollment = null;
  if (req.userId) {
    const mine = db()
      .prepare(
        "SELECT * FROM enrollments WHERE schedule_id=? AND user_id=? AND status IN ('joined','waitlist','applied') ORDER BY id DESC LIMIT 1"
      )
      .get(sch.id, req.userId);
    if (mine) {
      const progress = payProgress(mine);
      const payers = contributorsOf(mine.id, mine.user_id);
      myEnrollment = {
        id: mine.id,
        status: mine.status,
        seatNo: mine.seat_no || "",
        autoAlt: !!mine.auto_alt,
        fallbacks: listFallbacks(mine.id),
        payStatus: mine.pay_status,
        payAmount: progress.payAmount,
        paidAmount: progress.paidAmount,
        remainAmount: progress.remainAmount,
        payShareToken: mine.pay_status === "unpaid" ? ensurePayShareToken(mine.id) : mine.pay_share_token || "",
        contributors: payers,
        helpers: payers.filter((row) => row.helper),
      };
    }
  }
  res.json({
    ok: true,
    data: {
      ...scheduleView(sch, req, { briefRoute: true }),
      chain,
      isOrganizer: !!(req.userId && sch.organizer_id && Number(req.userId) === Number(sch.organizer_id)),
      consultGroup: sch.channel === "activity"
        ? (canViewActivityGroup(sch, req.userId, myEnrollment) ? sch.consult_group || "" : "")
        : sch.consult_group || "",
      consultGroupQr: sch.channel === "activity"
        ? (canViewActivityGroup(sch, req.userId, myEnrollment) ? attachAssetHost(req, uploadedGroupQrImage(sch.consult_group_qr_image)) : "")
        : attachAssetHost(req, uploadedGroupQrImage(sch.consult_group_qr_image)),
      myEnrollment,
      fallbackOptions: optionsForSchedule(sch.id),
      coupon: publicSummaryForSchedule(sch.id, req),
    },
  });
});

router.get("/share/:token", (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE share_token=?").get(req.params.token);
  if (!sch) return res.status(404).json({ ok: false, message: "分享已失效" });
  const q = new URLSearchParams();
  q.set("token", sch.share_token);
  if (req.query.ref) q.set("ref", String(req.query.ref));
  if (req.query.joinCode || req.query.code) q.set("joinCode", String(req.query.joinCode || req.query.code));
  res.redirect(`/m/schedule/${sch.id}?${q.toString()}`);
});

router.get("/schedules/:id/seats", optionalUser, (req, res) => {
  const data = scheduleSeats(req.params.id, { includeVirtual: true });
  if (!data) return res.status(404).json({ ok: false, message: "排期不存在" });
  data.seats = data.seats.map((seat) => ({
    ...seat,
    mine: !!(req.userId && seat.userId && Number(seat.userId) === Number(req.userId)),
    occupant: seat.occupant
      ? { ...seat.occupant, avatar: attachAssetHost(req, seat.occupant.avatar) || "" }
      : null,
  }));
  res.json({ ok: true, data });
});

router.post("/schedules/:id/seats/pick", authUser, (req, res) => {
  try {
    const data = pickMySeat(req.params.id, req.userId, (req.body || {}).seatNo);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/schedules/:id/leaders/apply", authUser, (req, res) => {
  try {
    const data = applyLeader(req.params.id, req.userId, { leadRef: (req.body || {}).leadRef || req.query.leadRef });
    res.json({ ok: true, data, message: `已报名领队${data.slot}` });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message, code: e.code || undefined });
  }
});

router.post("/schedules/:id/photographers/apply", authUser, (req, res) => {
  try {
    const data = applyPhotographer(req.params.id, req.userId);
    res.json({ ok: true, data, message: "已报名摄影师，免个人团费" });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message, code: e.code || undefined });
  }
});

router.get("/guides/recruit", optionalUser, (req, res) => {
  settleLeaderRewards();
  res.json({ ok: true, data: recruitPayload(req.userId) });
});

router.post("/enrollments/:id/fallbacks", authUser, (req, res) => {
  try {
    const body = req.body || {};
    const data = setFallbacks(req.params.id, req.userId, {
      scheduleIds: body.scheduleIds || body.fallbackScheduleIds,
      autoAlt: body.autoAlt,
    });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/schedules/:id/poster", optionalUser, async (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  try {
    const data = await buildSchedulePoster(sch, req, { userId: req.userId });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/schedules", authUser, async (req, res) => {
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  try {
    await assertTextSafe(user && user.wechat_openid, (req.body || {}).notes, 4);
  } catch (e) {
    return jsonError(res, e);
  }
  if (offerMeta((req.body || {}).offerType || (req.body || {}).offer_type).key === "combo") {
    try {
      assertCanOpenCombo(user);
    } catch (e) {
      return res.status(e.status || 400).json({ ok: false, message: e.message });
    }
  }
  const { routeId, startDate, busTypeId, minGroupSize, meetupPoint, meetupTime, notes } = req.body || {};
  const route = db().prepare("SELECT * FROM routes WHERE id=?").get(routeId);
  if (!route) return res.status(400).json({ ok: false, message: "线路不存在" });
  if ((route.status || "on") !== "on" || reviewOf(route) !== "approved") {
    return res.status(400).json({ ok: false, message: "线路尚未通过审核，暂不能发排期" });
  }
  const bus = db().prepare("SELECT * FROM bus_types WHERE id=?").get(busTypeId);
  if (!bus) return res.status(400).json({ ok: false, message: "请选择车型" });
  if (!startDate) return res.status(400).json({ ok: false, message: "请选择出发日期" });
  let organizer;
  try {
    organizer = resolveOrganizer(req.body, user, false);
  } catch (e) {
    return res.status(e.status || 400).json({ ok: false, message: e.message });
  }
  const end = dayjs(startDate).add(route.days - 1, "day").format("YYYY-MM-DD");
  const info = db()
    .prepare(
      `INSERT INTO schedules (route_id,start_date,end_date,organizer_type,organizer_id,organizer_name,company_name,bus_type_id,min_group_size,max_seats,meetup_point,meetup_time,status,share_token,notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      route.id,
      startDate,
      end,
      organizer.type,
      user.id,
      user.nickname,
      organizer.name,
      bus.id,
      minGroupSize || route.min_group_size,
      bus.seats,
      meetupPoint || (JSON.parse(route.meetup_json || "[]")[0] || {}).name,
      meetupTime || "07:30",
      "recruiting",
      nanoid(10),
      notes || ""
    );
  try {
    applyScheduleExtras(info.lastInsertRowid, { ...(req.body || {}), reviewStatus: "approved" }, route, user);
  } catch (e) {
    db().prepare("DELETE FROM schedules WHERE id=?").run(info.lastInsertRowid);
    return jsonError(res, e);
  }
  attachLotteryOnCreate(info.lastInsertRowid, req.body || {});
  markPersonalBounty(info.lastInsertRowid);
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(info.lastInsertRowid);
  res.json({ ok: true, data: scheduleView(sch, req) });
});

function dissolveHandler(actor) {
  return async (req, res) => {
    try {
      if (actor !== "admin") await assertTextSafe(openidOf(req.userId), (req.body || {}).reason, 2);
      const data = await dissolveSchedule(req.params.id, {
        reason: (req.body || {}).reason,
        actor,
        actorId: actor === "admin" ? req.adminId : req.userId,
      });
      res.json({ ok: true, data });
    } catch (e) {
      res.status(e.status || 500).json({ ok: false, message: e.message });
    }
  };
}

router.post("/schedules/:id/dissolve", authUser, dissolveHandler("organizer"));

router.put("/schedules/:id/limit", authUser, (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  if (!sch.organizer_id || Number(sch.organizer_id) !== Number(req.userId)) {
    return res.status(403).json({ ok: false, message: "仅发起人可开放报名范围" });
  }
  if (sch.status === "cancelled") return res.status(400).json({ ok: false, message: "本团已解散" });
  try {
    expandEnrollLimit(sch, req.body || {});
    res.json({ ok: true, data: scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id), req) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/upload", authUser, (req, res) => {
  uploadImage.single("file")(req, res, async (err) => {
    if (err) return res.status(400).json({ ok: false, message: err.message || "上传失败" });
    if (!req.file) return res.status(400).json({ ok: false, message: "请选择图片" });
    try {
      await assertImageFile(req.file.path);
    } catch (e) {
      fs.unlink(req.file.path, () => {});
      return jsonError(res, e);
    }
    res.json({ ok: true, data: { url: `/static/uploads/${req.file.filename}` } });
  });
});

router.post("/bot/videos", authBot, (req, res) => {
  sendVideoUpload(uploadBotVideo, req, res);
});

const videoPartBody = express.raw({ type: "*/*", limit: PART_SIZE });

router.post("/bot/videos/sessions", authBot, (req, res) => {
  try {
    res.json({ ok: true, data: createVideoSession(req.body && req.body.size) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/bot/videos/sessions/:id", authBot, (req, res) => {
  try {
    res.json({ ok: true, data: videoSessionStatus(req.params.id) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/bot/videos/sessions/:id/parts/:index", authBot, (req, res) => {
  videoPartBody(req, res, (err) => {
    if (err) {
      const tooBig = err.status === 413 || err.type === "entity.too.large";
      return res.status(400).json({ ok: false, message: tooBig ? "这一段太大" : "上传失败" });
    }
    try {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      res.json({ ok: true, data: writeVideoPart(req.params.id, req.params.index, body) });
    } catch (e) {
      jsonError(res, e);
    }
  });
});

router.post("/bot/videos/sessions/:id/finish", authBot, (req, res) => {
  try {
    res.json({ ok: true, data: finishVideoSession(req.params.id) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/bot/routes", authBot, async (req, res) => {
  try {
    res.json({ ok: true, data: await ingestRoute(req.body || {}) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/bot/routes", authBot, (req, res) => {
  try {
    res.json({ ok: true, data: listBotRoutes(req.query.review) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/bot/routes/:id", authBot, (req, res) => {
  try {
    res.json({ ok: true, data: botRoute(req.params.id) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/routes/apply", authUser, async (req, res) => {
  try {
    const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
    const body = req.body || {};
    await assertTexts(user && user.wechat_openid, 3, [body.title, body.subtitle, body.description, body.region, body.city]);
    const data = submitApply(user, body);
    res.json({
      ok: true,
      data: {
        ...data,
        bounty: bountyYuan(),
        contacts,
        message: `已提交审核。通过后会出现在线路目录。可先加客服微信 ${contacts.officialWechat}。`,
      },
    });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/trips", authUser, async (req, res) => {
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(req.userId);
  const b = req.body || {};
  try {
    await assertTexts(user && user.wechat_openid, 4, [b.title, b.subtitle, b.description, b.notes, b.notices, b.consultGroup]);
  } catch (e) {
    return jsonError(res, e);
  }
  if (offerMeta(b.offerType || b.offer_type).key === "combo") {
    try {
      assertCanOpenCombo(user);
    } catch (e) {
      return res.status(e.status || 400).json({ ok: false, message: e.message });
    }
  }
  const title = String(b.title || "").trim();
  if (!title) return res.status(400).json({ ok: false, message: "请填写线路标题" });
  if (!b.startDate) return res.status(400).json({ ok: false, message: "请选择出发日期" });
  const isActivity = b.channel === "activity";
  let activityGroup;
  try { activityGroup = isActivity ? activityGroupInput(b) : null; }
  catch (e) { return jsonError(res, e); }
  let bus = b.busTypeId ? db().prepare("SELECT * FROM bus_types WHERE id=?").get(b.busTypeId) : null;
  if (!bus && isActivity) {
    bus = db().prepare("SELECT * FROM bus_types ORDER BY seats ASC, id LIMIT 1").get();
  }
  if (!bus) return res.status(400).json({ ok: false, message: "请选择车型" });
  const days = isActivity ? 1 : String(b.days) === "multi" ? 5 : Number(b.days) || 1;
  const city = b.city || (isActivity ? "朝阳" : "北京");
  const playTagIds = Array.isArray(b.playTagIds) ? b.playTagIds.map(Number).filter((n) => n > 0) : [];
  const tagNames = tagsForIds(playTagIds, req).map((t) => t.name);
  const originPrice = Number(b.originPrice || b.price || 0);
  if (originPrice < 0) return res.status(400).json({ ok: false, message: "价格不正确" });
  const memberPrice = liveMemberPrice(originPrice);
  let organizer;
  try {
    organizer = resolveOrganizer(b, user, isActivity);
  } catch (e) {
    return res.status(e.status || 400).json({ ok: false, message: e.message });
  }
  const kinds = activityKinds.map((kind) => kind.key);
  const activityKind = kinds.includes(String(b.activityKind || "").trim())
    ? String(b.activityKind).trim()
    : kinds.find((k) => title.includes(k)) || "";
  const category = isActivity ? activityKind || b.category || "同城" : tagNames[0] || b.category || "山水";
  const cover = b.cover || (isActivity ? activityCoverPath(activityKind || [title, category].join(" ")) : "");
  const routeInfo = db()
    .prepare(
      `INSERT INTO routes (code,title,subtitle,days,distance_km,difficulty,category,region,season,tags_json,cover,gallery_json,min_group_size,description,highlights_json,itinerary_json,fee_include,fee_exclude,equipment,notices,meetup_json,status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      `U${Date.now()}`,
      title,
      b.subtitle || "",
      days,
      Number(b.distanceKm) || 0,
      b.difficulty || "休闲",
      category,
      city,
      b.season || "四季",
      JSON.stringify(isActivity ? (activityKind ? [activityKind] : tagNames) : tagNames),
      cover,
      JSON.stringify(cover ? [cover] : []),
      Number(b.minGroupSize) || (isActivity ? 4 : 10),
      b.description || "",
      JSON.stringify((b.highlights || []).slice(0, 6)),
      JSON.stringify(b.itinerary || []),
      b.feeInclude || "",
      b.feeExclude || "",
      b.equipment || "",
      b.notices || "",
      JSON.stringify(b.meetupPoint ? [{ id: "custom", name: b.meetupPoint }] : []),
      "pending"
    );
  const routeId = Number(routeInfo.lastInsertRowid);
  scheduleRouteI18n(routeId);
  saveRouteVideos(routeId, { videos: b.videos ?? b.videoUrls ?? b.videoUrl ?? b.videoLinks ?? [] });
  db()
    .prepare("INSERT INTO route_price_tiers (route_id,min_people,max_people,price,member_price) VALUES (?,?,?,?,?)")
    .run(routeId, 10, null, originPrice || 0, memberPrice || 0);
  db().prepare("INSERT INTO route_buses (route_id, bus_type_id) VALUES (?,?)").run(routeId, bus.id);
  const route = db().prepare("SELECT * FROM routes WHERE id=?").get(routeId);
  const end = dayjs(b.startDate).add(days - 1, "day").format("YYYY-MM-DD");
  const minGroup = Number(b.minGroupSize) || (isActivity ? 4 : 10);
  const maxSeats = isActivity
    ? Math.max(minGroup, Number(b.maxSeats || b.max_seats || 12) || 12)
    : bus.seats;
  const schInfo = db()
    .prepare(
      `INSERT INTO schedules (route_id,start_date,end_date,organizer_type,organizer_id,organizer_name,company_name,bus_type_id,min_group_size,max_seats,meetup_point,meetup_time,status,share_token,notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      routeId,
      b.startDate,
      end,
      organizer.type,
      user.id,
      user.nickname,
      organizer.name,
      bus.id,
      minGroup,
      maxSeats,
      b.meetupPoint || "",
      b.meetupTime || (isActivity ? "19:30" : "07:30"),
      "recruiting",
      nanoid(10),
      b.notes || ""
    );
  try {
    applyScheduleExtras(
      schInfo.lastInsertRowid,
      {
        ...b,
        offerType: b.offerType || (isActivity && originPrice === 0 ? "free" : b.offerType),
        offerPrice: (b.offerType || (isActivity && originPrice === 0 ? "free" : "")) === "free" ? 0 : b.offerPrice,
        playTagIds,
        city,
        channel: b.channel,
        memberPriceOn: b.memberPriceOn,
        studentPriceOn: b.studentPriceOn,
        reviewStatus: "pending",
      },
      route,
      user
    );
  } catch (e) {
    db().prepare("DELETE FROM schedules WHERE id=?").run(schInfo.lastInsertRowid);
    return jsonError(res, e);
  }
  attachLotteryOnCreate(schInfo.lastInsertRowid, b);
  if (activityGroup) {
    db().prepare("UPDATE schedules SET consult_group=?,consult_group_qr_image=? WHERE id=?")
      .run(activityGroup.consultGroup, activityGroup.consultGroupQrImage, schInfo.lastInsertRowid);
  }
  markPersonalBounty(schInfo.lastInsertRowid);
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(schInfo.lastInsertRowid);
  noticeTrip(sch, user, title);
  res.json({
    ok: true,
    data: {
      ...scheduleView(sch, req),
      message: isActivity ? "已提交，待管理员审核后才会出现在活动页" : "已提交，待管理员审核后才会出现在首页",
    },
  });
});

router.post("/enroll", authUser, (req, res) => {
  try {
    const {
      scheduleId,
      travelerName,
      travelerPhone,
      idCard,
      travelerType,
      seatNo,
      insuranceCode,
      emergencyName,
      emergencyPhone,
      waiverAccepted,
      healthOk,
      referrerCode,
      autoAlt,
      fallbackScheduleIds,
      couponCode,
      joinMode,
      supplies,
      comboWant,
      wantGender,
      wantSchool,
      comboNote,
      joinCode,
    } = req.body || {};
    const data = enrollUser({
      userId: req.userId,
      scheduleId,
      travelerName,
      travelerPhone,
      idCard,
      travelerType,
      seatNo,
      insuranceCode,
      emergencyName,
      emergencyPhone,
      waiverAccepted,
      healthOk,
      referrerCode: referrerCode || req.query.ref,
      autoAlt,
      fallbackScheduleIds,
      couponCode: couponCode || req.query.coupon,
      joinMode,
      supplies,
      comboWant: comboWant || { wantGender, wantSchool, note: comboNote },
      joinCode: joinCode || req.query.joinCode || req.query.code,
    });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/pay/share/:token", optionalUser, (req, res) => {
  try {
    const data = payShareView(req.params.token, { userId: req.userId, req });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/pay/for-enrollment", authUser, async (req, res) => {
  try {
    const body = req.body || {};
    const enrollmentId = Number(body.enrollmentId || 0);
    const data = await payEnrollment(enrollmentId, req.userId, {
      token: body.token,
      amount: body.amount,
      code: body.code,
      channel: body.channel,
      clientIp: clientIp(req),
    });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/pay/order/:tradeNo", authUser, (req, res) => {
  try {
    res.json({ ok: true, data: orderByTradeNo(req.params.tradeNo, req.userId) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/pay/confirm", authUser, async (req, res) => {
  try {
    const tradeNo = String((req.body || {}).tradeNo || "");
    const data = await confirmTrade(tradeNo, req.userId);
    res.json({
      ok: true,
      data: {
        ...data,
        user: userPublic(data.user, req),
      },
    });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/pay/mock-success", authUser, (req, res) => {
  if (process.env.NODE_ENV === "production") return res.status(403).json({ ok: false, message: "生产环境不支持模拟支付" });
  if (payLive()) return res.status(403).json({ ok: false, message: "已接入真实支付，不能再模拟付款" });
  const { tradeNo, enrollmentId, scene } = req.body || {};
  if (scene === "member") {
    return res.status(400).json({ ok: false, message: "会员暂不在小程序内销售" });
  }
  const pay = db().prepare("SELECT * FROM payments WHERE trade_no=? OR enrollment_id=?").get(tradeNo || "", enrollmentId || 0);
  if (!pay) return res.status(400).json({ ok: false, message: "支付单不存在" });
  const en = db().prepare("SELECT * FROM enrollments WHERE id=?").get(pay.enrollment_id);
  if (!en) return res.status(400).json({ ok: false, message: "报名不存在" });
  const data = applyEnrollmentCharge(en, pay.user_id, pay.amount, { paymentId: pay.id, tradeNo: pay.trade_no, remark: pay.remark });
  res.json({ ok: true, data });
});

router.post("/pay/company-settle", authUser, async (req, res) => {
  try {
    const body = req.body || {};
    const data = await payCompanySchedule(req.userId, body.scheduleId, { code: body.code, clientIp: clientIp(req) });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

function mapUserOrder(e, req, reviewed, refunds) {
  const quote = cancelQuote(e, {
    status: e.schedule_status,
    startDate: e.start_date,
    startedAt: e.started_at,
    completedAt: e.schedule_completed_at || e.completed_at,
    meetupTime: e.meetup_time,
    channel: e.channel,
    refundRulesJson: e.refund_rules_json,
    minGroupSize: e.min_group_size,
    realEnrolled: e.real_enrolled,
  });
  const progress = payProgress(e);
  const { refund_rules_json, wish_token, ...rest } = e;
  return {
    wishToken: wish_token || null,
    canLinkWish: false,
    ...rest,
    cover: attachAssetHost(req, e.cover || (e.channel === "activity" ? activityCoverPath(activityCoverBlob(e)) : "")),
    category: e.category || "",
    activityKind: e.channel === "activity" ? e.category || "同城" : "",
    idCard: maskIdCard(e.id_card),
    canCancel: quote.canCancel,
    refundPercent: quote.percent,
    refundHint: quote.hint,
    refundAmount: quote.amount || 0,
    deductPercent: quote.deductPercent || 0,
    deductAmount: quote.deductAmount || 0,
    payAmount: progress.payAmount,
    paidAmount: progress.paidAmount,
    remainAmount: progress.remainAmount,
    canPay: e.status === "joined" && e.schedule_status !== "cancelled" && e.pay_status === "unpaid" && progress.remainAmount > 0,
    payShareToken: e.pay_status === "unpaid" ? ensurePayShareToken(e.id) : e.pay_share_token || "",
    helpers: contributorsOf(e.id, e.user_id).filter((row) => row.helper),
    reviewed: reviewed.has(e.schedule_id),
    canReview: e.status === "joined" && !reviewed.has(e.schedule_id),
    refundProgress: refunds.get(e.id) || null,
    completed: !!e.completed_at,
    canComplete: false,
    organizerType: e.organizer_type,
    minGroupSize: Number(e.min_group_size || 0),
    joinedCount: Number(e.real_enrolled || 0),
    shortfall: Math.max(0, Number(e.min_group_size || 0) - Number(e.real_enrolled || 0)),
    guaranteed:
      e.schedule_status !== "cancelled" &&
      Number(e.min_group_size || 0) > 0 &&
      Number(e.real_enrolled || 0) >= Number(e.min_group_size || 0),
    kind: tripKindOf(e.organizer_type, e.channel).key,
    kindLabel: tripKindOf(e.organizer_type, e.channel).label,
  };
}

function loadUserOrders(userId, req, onlyId) {
  const reviewed = reviewedScheduleIds(userId);
  const refunds = refundByEnrollment(userId);
  const where = onlyId ? "e.user_id=? AND e.id=?" : "e.user_id=?";
  const params = onlyId ? [userId, onlyId] : [userId];
  return db()
    .prepare(
      `SELECT e.*, s.start_date, s.end_date, s.organizer_type, s.status AS schedule_status, s.route_id,
              s.meetup_point, s.meetup_time, s.city, s.started_at, s.completed_at AS schedule_completed_at, IFNULL(s.channel,'trip') AS channel,
              s.min_group_size,
              (SELECT token FROM wishes w WHERE w.enrollment_id=e.id AND w.owner_id=e.user_id) AS wish_token,
              (SELECT COUNT(*) FROM enrollments e2
               LEFT JOIN users u ON u.id=e2.user_id
               WHERE e2.schedule_id=s.id AND e2.status='joined' AND IFNULL(u.is_virtual,0)=0) AS real_enrolled,
              r.title, r.cover, r.days, r.category, r.refund_rules_json
       FROM enrollments e JOIN schedules s ON s.id=e.schedule_id JOIN routes r ON r.id=s.route_id
       WHERE ${where} ORDER BY e.id DESC`
    )
    .all(...params)
    .map((e) => mapUserOrder(e, req, reviewed, refunds));
}

router.get("/orders", authUser, (req, res) => {
  res.json({ ok: true, data: loadUserOrders(req.userId, req) });
});

router.get("/orders/:id", authUser, (req, res) => {
  const row = loadUserOrders(req.userId, req, Number(req.params.id))[0];
  if (!row) return res.status(404).json({ ok: false, message: "订单不存在" });
  res.json({ ok: true, data: row });
});

router.post("/orders/:id/cancel", authUser, async (req, res) => {
  try {
    const data = await cancelEnrollment(Number(req.params.id), req.userId);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/schedules/:id/demographics", optionalUser, (req, res) => {
  const list = db().prepare("SELECT * FROM enrollments WHERE schedule_id=? AND status='joined'").all(req.params.id);
  res.json({ ok: true, data: buildDemographics(list) });
});

router.post("/member/buy", authUser, (req, res) => {
  res.status(400).json({ ok: false, message: "会员暂不在小程序内销售" });
});

router.get("/points", authUser, (req, res) => {
  const list = db().prepare("SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 50").all(req.userId);
  const user = db().prepare("SELECT points FROM users WHERE id=?").get(req.userId);
  res.json({ ok: true, data: { points: user.points, list } });
});

router.post("/favorites/:routeId", authUser, (req, res) => {
  db().prepare("INSERT OR IGNORE INTO favorites (user_id,route_id) VALUES (?,?)").run(req.userId, req.params.routeId);
  res.json({ ok: true });
});

router.delete("/favorites/:routeId", authUser, (req, res) => {
  db().prepare("DELETE FROM favorites WHERE user_id=? AND route_id=?").run(req.userId, req.params.routeId);
  res.json({ ok: true });
});

router.get("/favorites", authUser, (req, res) => {
  const rows = db()
    .prepare(
      `SELECT r.* FROM favorites f JOIN routes r ON r.id=f.route_id
       WHERE f.user_id=? AND IFNULL(r.status,'on')='on' AND IFNULL(r.review_status,'approved')='approved'`
    )
    .all(req.userId)
    .map((r) => mapRoute(r, req));
  res.json({ ok: true, data: rows });
});

router.get("/routes/:id/reviews", (req, res) => {
  const row = db().prepare("SELECT id FROM routes WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, message: "线路不存在" });
  res.json({ ok: true, data: listReviews({ routeId: row.id }) });
});

router.get("/schedules/:id/reviews", (req, res) => {
  const sch = db().prepare("SELECT id FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  res.json({ ok: true, data: listReviews({ scheduleId: sch.id }) });
});

router.post("/reviews", authUser, async (req, res) => {
  try {
    await assertTextSafe(openidOf(req.userId), (req.body || {}).content, 2);
    const data = createReview(req.userId, req.body || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

function publicGuide(g, req) {
  if (!g) return null;
  return { ...publicGuideCard(g, req), phone: g.phone, status: g.status };
}

router.post("/guide/login", (req, res) => {
  const { phone, code } = req.body || {};
  if (!/^1\d{10}$/.test(String(phone || ""))) return res.status(400).json({ ok: false, message: "手机号不正确" });
  const guide = db().prepare("SELECT * FROM guides WHERE phone=?").get(phone);
  if (!guide || guide.status === "off") return res.status(400).json({ ok: false, message: "未找到导游账号" });
  if (!consumeSms(phone, code, "guide")) return res.status(400).json({ ok: false, message: "验证码错误或已过期" });
  res.json({ ok: true, data: { token: signGuide(guide), ...publicGuide(guide, req) } });
});

router.get("/guide/me", authGuide, (req, res) => {
  res.json({ ok: true, data: publicGuide(req.guide, req) });
});

router.get("/guide/schedules", authGuide, (req, res) => {
  const rows = db()
    .prepare("SELECT * FROM schedules WHERE guide_id=? ORDER BY start_date")
    .all(req.guideId)
    .map((s) => scheduleView(s, req));
  res.json({ ok: true, data: rows });
});

router.get("/guide/schedules/:id", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  res.json({ ok: true, data: checkinPayload(sch, req) });
});

router.get("/guide/schedules/:id/travelers/:enrollmentId", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  const en = db()
    .prepare("SELECT * FROM enrollments WHERE id=? AND schedule_id=? AND status='joined'")
    .get(req.params.enrollmentId, sch.id);
  if (!en) return res.status(404).json({ ok: false, message: "名单中没有该游客" });
  const user = en.user_id ? db().prepare("SELECT * FROM users WHERE id=? AND deleted_at IS NULL").get(en.user_id) : null;
  const routeRow = db().prepare("SELECT title FROM routes WHERE id=?").get(sch.route_id);
  const run = tripRunOf(sch.id);
  res.json({
    ok: true,
    data: {
      ...guideRosterItem(en, req, run),
      profile: publicUserProfile(user, req),
      schedule: { id: sch.id, title: routeRow?.title || "", startDate: sch.start_date },
      openSession: run.openSession ? { id: run.openSession.id, title: run.openSession.title } : null,
    },
  });
});

router.post("/guide/schedules/:id/complete", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  try {
    const data = completeSchedule(sch.id, { role: "guide", id: req.guideId });
    const next = db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id);
    res.json({ ok: true, data: { ...checkinPayload(next, req), ...data } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/start", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  try {
    const data = startTrip(sch.id, { role: "guide", id: req.guideId });
    res.json({ ok: true, data: { ...checkinPayload(db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id), req), ...data } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/checkins", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  try {
    const session = openCheckin(sch.id, req.body || {}, { role: "guide", id: req.guideId });
    res.json({ ok: true, data: { ...checkinPayload(sch, req), session } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/checkins/:sessionId/confirm", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  try {
    const session = confirmCheckin(sch.id, req.params.sessionId, { role: "guide", id: req.guideId });
    res.json({ ok: true, data: { ...checkinPayload(sch, req), session } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/checkin", authGuide, (req, res) => {
  const sch = ensureGuideSchedule(req, res);
  if (!sch) return;
  try {
    const b = req.body || {};
    const actor = { role: "guide", id: req.guideId };
    if (b.marked === false) {
      unmarkCheckin(sch.id, b.enrollmentId, actor, b.sessionId);
      return res.json({ ok: true, data: checkinPayload(sch, req) });
    }
    const data = markCheckin(sch.id, b.enrollmentId, actor, b.sessionId);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

function ensureGuideSchedule(req, res) {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=? AND guide_id=?").get(req.params.id, req.guideId);
  if (!sch) {
    res.status(404).json({ ok: false, message: "未分配该团" });
    return null;
  }
  return sch;
}

function checkinPayload(sch, req, { revealPhones } = {}) {
  const run = tripRunOf(sch.id);
  const roster = db()
    .prepare("SELECT * FROM enrollments WHERE schedule_id=? AND status='joined' ORDER BY id")
    .all(sch.id)
    .map((e) => guideRosterItem(e, req, run, { revealPhones }));
  return { ...scheduleView(sch, req), roster, checkin: run };
}

function guideRosterItem(e, req, run, { revealPhones } = {}) {
  const user = e.user_id ? db().prepare("SELECT * FROM users WHERE id=?").get(e.user_id) : null;
  const alive = user && !user.deleted_at;
  const stage = lifeStageFromPerson({ idCard: e.id_card, birthday: e.birthday || user?.birthday });
  const open = run && run.openSession;
  const sessionChecked = !!(open && Array.isArray(open.markedIds) && open.markedIds.includes(Number(e.id)));
  const started = !!(run && run.startedAt);
  const showPhone = revealPhones || started;
  return {
    id: e.id,
    userId: e.user_id || null,
    name: e.traveler_name,
    nickname: alive ? user.nickname || "" : "",
    avatar: alive ? attachAssetHost(req, user.avatar) || "" : "",
    phone: showPhone ? e.traveler_phone : maskPhone(e.traveler_phone),
    emergencyName: e.emergency_name,
    emergencyPhone: showPhone ? e.emergency_phone : maskPhone(e.emergency_phone),
    phonesVisible: showPhone,
    gender: e.gender || (alive ? user.gender : "") || "",
    hometown: e.hometown || (alive ? user.hometown : "") || "",
    lifeStage: stage.label || "",
    seatNo: e.seat_no,
    payStatus: e.pay_status,
    insurance: e.insurance_code,
    checkinAt: e.checkin_at,
    sessionChecked,
    idCard: maskIdCard(e.id_card),
  };
}

router.put("/guide/schedules/:id/trip", authGuide, (req, res) => {
  if (!ensureGuideSchedule(req, res)) return;
  try {
    const sch = updateScheduleTrip(req.params.id, req.body || {});
    res.json({ ok: true, data: scheduleView(sch, req) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/seats/lock", authGuide, (req, res) => {
  if (!ensureGuideSchedule(req, res)) return;
  try {
    const b = req.body || {};
    const lockedSeats = Array.isArray(b.lockedSeats)
      ? setLockedSeats(req.params.id, b.lockedSeats)
      : toggleLockedSeat(req.params.id, b.seatNo, b.locked !== false);
    res.json({ ok: true, data: { lockedSeats, seats: scheduleSeats(req.params.id, { includeVirtual: true }) } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/guide/schedules/:id/seats/assign", authGuide, (req, res) => {
  if (!ensureGuideSchedule(req, res)) return;
  try {
    const b = req.body || {};
    const data = assignSeat(req.params.id, Number(b.enrollmentId), b.seatNo);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

function managedUser(id) {
  const user = db().prepare("SELECT * FROM users WHERE id=?").get(id);
  if (!user || user.deleted_at) return null;
  return user;
}

function adminUserView(user) {
  return {
    id: user.id,
    phone: user.phone,
    nickname: user.nickname,
    gender: user.gender,
    is_member: user.is_member,
    isMember: isMember(user),
    membership: memberState(user),
    isStudent: isStudent(user),
    isAlumni: isAlumni(user),
    studentStatus: user.student_status || "",
    studentRevision: Number(user.student_revision || 0),
    campusKind: user.campus_kind === "alumni" ? "alumni" : user.campus_kind === "student" || user.is_student || ["pending","approved","rejected","withdrawn"].includes(user.student_status) ? "student" : "",
    school: user.school || "",
    college: user.college || "",
    major: user.major || "",
    studentNo: user.student_no || "",
    studentCardUrl: user.student_card_url || "",
    groupStatus: user.group_status || "",
    groupName: user.group_name || "",
    isLeader: isLeader(user),
    leaderStatus: user.leader_status || "",
    leaderName: user.leader_name || "",
    leaderYears: Number(user.leader_years || 0),
    leaderIntro: user.leader_intro || "",
    role: user.role || "user",
    member_expire_at: user.member_expire_at,
    points: user.points,
    company_name: user.company_name,
    created_at: user.created_at,
  };
}

router.post("/admin/login", (req, res) => {
  const { username, password } = req.body || {};
  const admin = db().prepare("SELECT * FROM admin_users WHERE username=?").get(username);
  if (!admin || !bcrypt.compareSync(password || "", admin.password_hash)) {
    return res.status(400).json({ ok: false, message: "账号或密码错误" });
  }
  if ((admin.status || "on") === "off") {
    return res.status(400).json({ ok: false, message: "账号已停用" });
  }
  res.json({ ok: true, data: { token: signAdmin(admin), ...publicStaff(admin) } });
});

router.get("/admin/me", authAdmin, (req, res) => {
  res.json({ ok: true, data: publicStaff(getStaff(req.adminId)) });
});

router.put("/admin/me/password", authAdmin, (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    res.json({ ok: true, data: changeOwnPassword(req.adminId, oldPassword, newPassword) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/staff", authAdmin, requireCap("staff"), (req, res) => {
  res.json({ ok: true, data: listStaff() });
});

router.post("/admin/staff", authAdmin, requireCap("staff"), (req, res) => {
  try {
    res.json({ ok: true, data: createStaff(req.body || {}) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.put("/admin/staff/:id", authAdmin, requireCap("staff"), (req, res) => {
  try {
    res.json({ ok: true, data: updateStaff(Number(req.params.id), req.body || {}, req.adminId) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.delete("/admin/staff/:id", authAdmin, requireCap("staff"), (req, res) => {
  try {
    res.json({ ok: true, data: deleteStaff(Number(req.params.id), req.adminId) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/dashboard", authAdmin, requireCap("ops"), (req, res) => {
  const routeCount = db().prepare("SELECT COUNT(*) c FROM routes").get().c;
  const userCount = db().prepare("SELECT COUNT(*) c FROM users WHERE deleted_at IS NULL").get().c;
  const enrollCount = db().prepare("SELECT COUNT(*) c FROM enrollments WHERE status!='cancelled'").get().c;
  const money = revenueBreakdown();
  const revenue = money.total;
  const routeMoney = new Map(money.byRoute.map((row) => [Number(row.id), Number(row.revenue || 0)]));
  const dayMoney = new Map(money.byDay.map((row) => [Number(row.days), Number(row.revenue || 0)]));
  const pending = db().prepare("SELECT IFNULL(SUM(1),0) s FROM enrollments WHERE pay_status='company_pending' AND status='joined'").get().s;
  const byRoute = db()
    .prepare(
      `SELECT r.id, r.title, r.days, COUNT(e.id) AS people
       FROM routes r
       LEFT JOIN schedules s ON s.route_id=r.id
       LEFT JOIN enrollments e ON e.schedule_id=s.id AND e.status!='cancelled'
       GROUP BY r.id ORDER BY people DESC`
    )
    .all()
    .map((row) => ({ ...row, revenue: routeMoney.get(Number(row.id)) || 0 }));
  const byDay = db()
    .prepare(
      `SELECT r.days, COUNT(e.id) people
       FROM routes r LEFT JOIN schedules s ON s.route_id=r.id
       LEFT JOIN enrollments e ON e.schedule_id=s.id AND e.status!='cancelled'
       GROUP BY r.days ORDER BY r.days`
    )
    .all()
    .map((row) => ({ ...row, revenue: dayMoney.get(Number(row.days)) || 0 }));
  res.json({ ok: true, data: { routeCount, userCount, enrollCount, revenue, pending, byRoute, byDay } });
});

router.post("/admin/videos", authAdmin, requireCap("ops"), (req, res) => {
  sendVideoUpload(uploadAdminVideo, req, res);
});

router.post("/admin/upload", authAdmin, requireCap("photo"), (req, res) => {
  uploadImage.single("file")(req, res, (err) => {
    if (err) {
      const message = err.code === "LIMIT_FILE_SIZE" ? "图片不能超过 5MB" : err.message || "上传失败";
      return res.status(400).json({ ok: false, message });
    }
    if (!req.file) return res.status(400).json({ ok: false, message: "请选择图片" });
    res.json({ ok: true, data: { url: `/static/uploads/${req.file.filename}` } });
  });
});

router.get("/admin/route-preferences", authAdmin, requireCap("roster"), (req, res) => {
  try {
    res.json({ ok: true, data: routePreferences.adminPreferences(db()) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/admin/route-preferences", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: routePreferences.savePreference(db(), req.body) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.put("/admin/route-preferences/:key", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: routePreferences.savePreference(db(), req.body, req.params.key) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/admin/route-preferences/:key", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: routePreferences.disablePreference(db(), req.params.key) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/admin/play-tags", authAdmin, requireCap("roster"), (req, res) => {
  res.json({ ok: true, data: db().prepare("SELECT * FROM play_tags ORDER BY sort_order, id").all().map((t) => mapPlayTag(t, req)) });
});

router.post("/admin/play-tags", authAdmin, requireCap("ops"), (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim();
  if (!name) return res.status(400).json({ ok: false, message: "请填写标签名" });
  const info = db()
    .prepare("INSERT INTO play_tags (name, color, cover, sort_order, status) VALUES (?,?,?,?,?)")
    .run(name, b.color || randomTagColor(), b.cover || "", Number(b.sortOrder) || 99, "on");
  res.json({ ok: true, data: mapPlayTag(db().prepare("SELECT * FROM play_tags WHERE id=?").get(info.lastInsertRowid), req) });
});

router.put("/admin/play-tags/:id", authAdmin, requireCap("ops"), (req, res) => {
  const row = db().prepare("SELECT * FROM play_tags WHERE id=?").get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, message: "标签不存在" });
  const b = req.body || {};
  db()
    .prepare("UPDATE play_tags SET name=?, color=?, cover=?, sort_order=?, status=? WHERE id=?")
    .run(b.name || row.name, b.color || row.color, b.cover == null ? row.cover : b.cover, b.sortOrder == null ? row.sort_order : b.sortOrder, b.status || row.status, row.id);
  res.json({ ok: true, data: mapPlayTag(db().prepare("SELECT * FROM play_tags WHERE id=?").get(row.id), req) });
});

router.get("/admin/refund-rules", authAdmin, requireCap("ops"), (req, res) => {
  const policy = refundPolicyView();
  res.json({
    ok: true,
    data: {
      ...policy,
      defaults: cloneTiers(DEFAULT_TIERS),
    },
  });
});

router.put("/admin/refund-rules", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const b = req.body || {};
    saveGlobalRefundRules(b.reset ? DEFAULT_TIERS : b.tiers);
    const policy = refundPolicyView();
    res.json({
      ok: true,
      data: {
        ...policy,
        defaults: cloneTiers(DEFAULT_TIERS),
      },
    });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/admin/play-tags/:id", authAdmin, requireCap("ops"), (req, res) => {
  db().prepare("UPDATE play_tags SET status='off' WHERE id=?").run(req.params.id);
  res.json({ ok: true });
});

router.post("/admin/routes/draft", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    const data = await draftRoute(req.body || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 400).json({ ok: false, message: e.message || "起草失败" });
  }
});

router.get("/admin/routes/template", authAdmin, requireCap("ops"), (_req, res) => {
  const buf = buildRouteTemplate();
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="route-template.docx"; filename*=UTF-8''${encodeURIComponent("线路发布模板.docx")}`
  );
  res.send(buf);
});

router.post("/admin/routes/import", authAdmin, requireCap("ops"), (req, res) => {
  uploadDocx.single("file")(req, res, (err) => {
    if (err) {
      const message = err.code === "LIMIT_FILE_SIZE" ? "模板不能超过 40MB" : err.message || "上传失败";
      return res.status(400).json({ ok: false, message });
    }
    if (!req.file) return res.status(400).json({ ok: false, message: "请上传 .docx 模板" });
    try {
      const data = parseRouteTemplate(req.file.buffer, { destDir: uploadsDir() });
      res.json({ ok: true, data });
    } catch (e) {
      res.status(400).json({ ok: false, message: e.message || "模板无法识别" });
    }
  });
});

router.get("/admin/routes", authAdmin, requireCap("roster"), (req, res) => {
  const review = String(req.query.review || "").trim();
  const rows = db()
    .prepare(
      `SELECT r.*, u.nickname AS applicant_name FROM routes r
       LEFT JOIN users u ON u.id=r.submitted_by
       ORDER BY CASE WHEN IFNULL(r.review_status,'approved')='pending' THEN 0 ELSE 1 END, r.id DESC`
    )
    .all()
    .map((r) => {
      const bundle = loadRouteBundle(r.id) || { tiers: [], buses: [] };
      return mapRoute(r, req, {
        priceTiers: (bundle.tiers || []).map((t) => ({
          minPeople: t.min_people,
          maxPeople: t.max_people,
          price: t.price,
          memberPrice: t.member_price,
        })),
        buses: (bundle.buses || []).map((b) => b.id),
        ...adminFields(r),
      });
    })
    .filter((r) => !review || r.reviewStatus === review);
  res.json({ ok: true, data: rows });
});

router.post("/admin/routes", authAdmin, requireCap("ops"), (req, res) => {
  const b = req.body || {};
  const info = db()
    .prepare(
      `INSERT INTO routes (code,title,subtitle,days,distance_km,difficulty,category,region,season,tags_json,cover,gallery_json,min_group_size,description,story_json,highlights_json,itinerary_json,fee_include,fee_exclude,equipment,notices,meetup_json,status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      b.code || `R${Date.now()}`,
      b.title,
      b.subtitle || "",
      b.days || 1,
      b.distanceKm || 0,
      b.difficulty || "休闲",
      b.category || "山水",
      b.region || "北京周边",
      b.season || "四季",
      JSON.stringify(b.tags || []),
      b.cover || "",
      JSON.stringify(b.gallery || []),
      b.minGroupSize || 10,
      b.description || "",
      JSON.stringify(normalizeStory(b.story)),
      JSON.stringify((b.highlights || []).slice(0, 6)),
      JSON.stringify(normalizeItinerary(b.itinerary)),
      b.feeInclude || "",
      b.feeExclude || "",
      b.equipment || "",
      b.notices || "",
      JSON.stringify(b.meetupPoints || []),
      b.status || "on"
    );
  const id = Number(info.lastInsertRowid);
  scheduleRouteI18n(id);
  saveRouteVideos(id, b);
  (b.priceTiers || []).forEach((t) => {
    db().prepare("INSERT INTO route_price_tiers (route_id,min_people,max_people,price,member_price) VALUES (?,?,?,?,?)").run(id, t.minPeople, t.maxPeople || null, t.price, t.memberPrice || t.price);
  });
  (b.buses || []).forEach((busId) => db().prepare("INSERT INTO route_buses (route_id,bus_type_id) VALUES (?,?)").run(id, busId));
  try {
    applyRouteRefundRules(id, b, { updating: false });
  } catch (e) {
    return jsonError(res, e);
  }
  res.json({ ok: true, data: { id } });
});

router.put("/admin/routes/:id", authAdmin, requireCap("ops"), (req, res) => {
  const b = req.body || {};
  const id = req.params.id;
  const cur = db().prepare("SELECT * FROM routes WHERE id=?").get(id);
  if (!cur) return res.status(404).json({ ok: false, message: "线路不存在" });
  const keepPending = reviewOf(cur) === "pending" && (Number(cur.submitted_by || 0) || cur.source === "bot");
  const status = keepPending ? "off" : b.status || cur.status;
  db().prepare(
    `UPDATE routes SET title=?, subtitle=?, days=?, distance_km=?, difficulty=?, category=?, region=?, season=?, tags_json=?, cover=?, gallery_json=?, min_group_size=?, description=?, story_json=?, highlights_json=?, itinerary_json=?, fee_include=?, fee_exclude=?, equipment=?, notices=?, meetup_json=?, status=? WHERE id=?`
  ).run(
    b.title,
    b.subtitle,
    b.days,
    b.distanceKm,
    b.difficulty,
    b.category,
    b.region,
    b.season,
    JSON.stringify(b.tags || []),
    b.cover,
    JSON.stringify(b.gallery || []),
    b.minGroupSize,
    b.description,
    JSON.stringify(normalizeStory(b.story)),
    JSON.stringify((b.highlights || []).slice(0, 6)),
    JSON.stringify(normalizeItinerary(b.itinerary)),
    b.feeInclude,
    b.feeExclude,
    b.equipment,
    b.notices,
    JSON.stringify(b.meetupPoints || []),
    status,
    id
  );
  scheduleRouteI18n(id);
  saveRouteVideos(id, b);
  alignOpenSchedulesMinGroup(id, b.minGroupSize);
  if (b.priceTiers) {
    db().prepare("DELETE FROM route_price_tiers WHERE route_id=?").run(id);
    b.priceTiers.forEach((t) => {
      db().prepare("INSERT INTO route_price_tiers (route_id,min_people,max_people,price,member_price) VALUES (?,?,?,?,?)").run(id, t.minPeople, t.maxPeople || null, t.price, t.memberPrice || t.price);
    });
  }
  if (b.buses) {
    db().prepare("DELETE FROM route_buses WHERE route_id=?").run(id);
    b.buses.forEach((busId) => db().prepare("INSERT INTO route_buses (route_id,bus_type_id) VALUES (?,?)").run(id, busId));
  }
  try {
    applyRouteRefundRules(id, b, { updating: true });
  } catch (e) {
    return jsonError(res, e);
  }
  res.json({ ok: true });
});

router.post("/admin/routes/:id/review", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const b = req.body || {};
    const data = reviewApply(req.params.id, {
      action: b.action || b.status,
      note: b.note || b.reason,
      adminId: req.adminId,
    });
    res.json({ ok: true, data });
  } catch (e) {
    jsonError(res, e);
  }
});

router.delete("/admin/routes/:id", authAdmin, requireCap("ops"), (req, res) => {
  db().prepare("UPDATE routes SET status='off' WHERE id=?").run(req.params.id);
  res.json({ ok: true });
});

router.post("/admin/routes/:id/publish", authAdmin, requireCap("ops"), (req, res) => {
  const cur = db().prepare("SELECT * FROM routes WHERE id=?").get(req.params.id);
  if (!cur) return res.status(404).json({ ok: false, message: "线路不存在" });
  const review = reviewOf(cur);
  if (review === "pending") {
    return res.status(400).json({ ok: false, message: "待审线路请用通过上架" });
  }
  if (review === "rejected") {
    return res.status(400).json({ ok: false, message: "已驳回的申请不能直接上架，请重新通过" });
  }
  db().prepare("UPDATE routes SET status='on' WHERE id=?").run(cur.id);
  res.json({ ok: true });
});

router.post("/admin/schedules", authAdmin, requireCap("ops"), (req, res) => {
  const admin = db().prepare("SELECT * FROM admin_users WHERE id=?").get(req.adminId);
  const { routeId, startDate, busTypeId, minGroupSize, meetupPoint, meetupTime, notes } = req.body || {};
  const route = db().prepare("SELECT * FROM routes WHERE id=?").get(routeId);
  if (!route) return res.status(400).json({ ok: false, message: "线路不存在" });
  if ((route.status || "on") !== "on" || reviewOf(route) !== "approved") {
    return res.status(400).json({ ok: false, message: "线路尚未通过审核，暂不能发排期" });
  }
  if (!startDate) return res.status(400).json({ ok: false, message: "请选择出发日期" });
  const bus = db().prepare("SELECT * FROM bus_types WHERE id=?").get(busTypeId);
  if (!bus) return res.status(400).json({ ok: false, message: "请选择车型" });
  let organizer;
  try {
    organizer = resolveOrganizer(req.body, {}, false, true);
  } catch (e) {
    return res.status(e.status || 400).json({ ok: false, message: e.message });
  }
  const end = dayjs(startDate).add(route.days - 1, "day").format("YYYY-MM-DD");
  const info = db()
    .prepare(
      `INSERT INTO schedules (route_id,start_date,end_date,organizer_type,organizer_id,organizer_name,company_name,bus_type_id,min_group_size,max_seats,meetup_point,meetup_time,status,share_token,notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      route.id,
      startDate,
      end,
      organizer.type,
      0,
      organizer.type === "official" ? "同行者众" : admin.name,
      organizer.name,
      bus.id,
      minGroupSize || route.min_group_size,
      bus.seats,
      meetupPoint || "",
      meetupTime || "07:30",
      "recruiting",
      nanoid(10),
      notes || ""
    );
  try {
    applyScheduleExtras(info.lastInsertRowid, { ...(req.body || {}), reviewStatus: "approved" }, route);
  } catch (e) {
    db().prepare("DELETE FROM schedules WHERE id=?").run(info.lastInsertRowid);
    return jsonError(res, e);
  }
  attachLotteryOnCreate(info.lastInsertRowid, req.body || {});
  const createdId = info.lastInsertRowid;
  const virtualRaw = (req.body || {}).virtualCount;
  let virtual = null;
  if (virtualRaw != null && virtualRaw !== "" && Number(virtualRaw) > 0) {
    try {
      virtual = setVirtualUsersForSchedule(createdId, virtualRaw, { lock: true });
    } catch (e) {
      const view = scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(createdId), req);
      return res.status(e.status || 400).json({
        ok: false,
        message: `拼团已发布，但虚拟报名未写入：${e.message}`,
        data: view,
      });
    }
  }
  const view = scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(createdId), req);
  res.json({
    ok: true,
    data: view,
    message: virtual ? `已发布，并设置 ${virtual.count} 名虚拟报名` : undefined,
  });
});

router.get("/admin/schedules", authAdmin, requireCap("roster"), (req, res) => {
  try {
    const rows = db()
      .prepare("SELECT * FROM schedules ORDER BY start_date DESC")
      .all()
      .map((s) => scheduleView(s, req, { compact: true }));
    res.json({ ok: true, data: rows });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/admin/schedules/:id", authAdmin, requireCap("roster"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    res.json({ ok: true, data: scheduleView(sch, req) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/admin/schedules/official-sync", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    const data = await runOfficialJobs();
    res.json({
      ok: true,
      data,
      message: `已补齐 ${data.created.count} 个官方团，并入 ${data.merged.sources.length} 个未成团，解散 ${data.dissolved.count} 个过期未成团`,
    });
  } catch (e) {
    jsonError(res, e);
  }
});

router.post("/admin/schedules/dissolve-all", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    const data = await dissolveAllSchedules({
      reason: (req.body || {}).reason,
      actorId: req.adminId,
    });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/review", authAdmin, requireCap("ops"), (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  const status = (req.body || {}).status === "rejected" ? "rejected" : "approved";
  db().prepare("UPDATE schedules SET review_status=? WHERE id=?").run(status, sch.id);
  resolveNotices("trip", "schedule", sch.id, req.adminId);
  if (status === "approved") {
    db().prepare("UPDATE routes SET status='on' WHERE id=? AND status='pending'").run(sch.route_id);
    const route = db().prepare("SELECT title FROM routes WHERE id=?").get(sch.route_id);
    const title = route?.title || "新团";
    if (sch.organizer_id) {
      noticeFollowers(sch.organizer_id, {
        kind: "follow",
        title: "关注的人发团了",
        body: `「${title}」${sch.start_date} 出发`,
        href: `/m/schedule/${sch.id}`,
        refType: "schedule",
        refId: sch.id,
      });
      pushUserNotice({
        userId: sch.organizer_id,
        kind: "trip_review",
        title: "发团已通过",
        body: `「${title}」已通过审核`,
        href: `/m/schedule/${sch.id}`,
        refType: "schedule",
        refId: sch.id,
      });
    }
  }
  res.json({ ok: true, data: scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id), req) });
});

router.post("/admin/schedules/:id/dissolve", authAdmin, requireCap("ops"), dissolveHandler("admin"));

router.put("/admin/schedules/:id/limit", authAdmin, requireCap("ops"), (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(404).json({ ok: false, message: "排期不存在" });
  try {
    const body = req.body || {};
    const limit = applyEnrollLimit(sch.id, body);
    saveGenderRatio(sch.id, body, limit.targets, sch.organizer_type);
    const min = Math.round(Number(body.minGroupSize));
    if (Number.isFinite(min) && min >= 1) {
      db().prepare("UPDATE schedules SET min_group_size=? WHERE id=?").run(Math.min(80, min), sch.id);
      syncFormation(sch.id);
    }
    res.json({ ok: true, data: scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id), req) });
  } catch (e) {
    jsonError(res, e);
  }
});

router.get("/admin/lotteries", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: listAdminLotteries() });
});

router.get("/admin/schedules/:id/lottery", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: getAdminLottery(req.params.id) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.put("/admin/schedules/:id/lottery", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: saveAdminLottery(req.params.id, req.body || {}), message: "本团抽奖已保存" });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/lottery/assigns", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: addAssign(req.params.id, req.body || {}, req.adminId), message: "已指定中奖人" });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.delete("/admin/schedules/:id/lottery/assigns/:assignId", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: removeAssign(req.params.id, req.params.assignId), message: "已取消指定" });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/draw", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const data = drawOversub(req.params.id, { force: !!(req.body || {}).force });
    res.json({
      ok: true,
      data,
      message: data.needsVerificationCount
        ? `已确认 ${data.winnerCount} 人出行，${data.needsVerificationCount} 人需重新核验校园身份，未分配席位`
        : data.over
          ? `报名超过座位，已抽出 ${data.winnerCount} 人出行`
          : `报名未超过座位，已全部确认 ${data.winnerCount} 人`,
    });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.put("/admin/schedules/:id/cost", authAdmin, requireCap("ops"), (req, res) => {
  const b = req.body || {};
  db().prepare(
    "UPDATE schedules SET cost_transport=?, cost_ticket=?, cost_hotel=?, cost_meal=?, cost_guide=?, cost_other=? WHERE id=?"
  ).run(b.transport || 0, b.ticket || 0, b.hotel || 0, b.meal || 0, b.guide || 0, b.other || 0, req.params.id);
  res.json({ ok: true, data: scheduleView(db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id), req) });
});

router.put("/admin/schedules/:id/trip", authAdmin, requireCap("field"), (req, res) => {
  try {
    const exists = db().prepare("SELECT id FROM schedules WHERE id=?").get(req.params.id);
    if (!exists) return res.status(404).json({ ok: false, message: "排期不存在" });
    const sch = updateScheduleTrip(req.params.id, req.body || {});
    res.json({ ok: true, data: scheduleView(sch, req) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/seats/lock", authAdmin, requireCap("field"), (req, res) => {
  try {
    const exists = db().prepare("SELECT id FROM schedules WHERE id=?").get(req.params.id);
    if (!exists) return res.status(404).json({ ok: false, message: "排期不存在" });
    const b = req.body || {};
    const lockedSeats = Array.isArray(b.lockedSeats)
      ? setLockedSeats(req.params.id, b.lockedSeats)
      : toggleLockedSeat(req.params.id, b.seatNo, b.locked !== false);
    res.json({ ok: true, data: { lockedSeats, seats: scheduleSeats(req.params.id, { includeVirtual: true }) } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/seats/assign", authAdmin, requireCap("field"), (req, res) => {
  try {
    const exists = db().prepare("SELECT id FROM schedules WHERE id=?").get(req.params.id);
    if (!exists) return res.status(404).json({ ok: false, message: "排期不存在" });
    const b = req.body || {};
    const data = assignSeat(req.params.id, Number(b.enrollmentId), b.seatNo);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

function loadAdminSchedule(req, res) {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) {
    res.status(404).json({ ok: false, message: "排期不存在" });
    return null;
  }
  return sch;
}

router.get("/admin/schedules/:id/checkin", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    res.json({ ok: true, data: checkinPayload(sch, req, { revealPhones: true }) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/complete", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    const data = completeSchedule(sch.id, { role: "admin", id: req.adminId });
    const next = db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id);
    res.json({ ok: true, data: { ...checkinPayload(next, req, { revealPhones: true }), ...data } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/start", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    const data = startTrip(sch.id, { role: "admin", id: req.adminId });
    const next = db().prepare("SELECT * FROM schedules WHERE id=?").get(sch.id);
    res.json({ ok: true, data: { ...checkinPayload(next, req, { revealPhones: true }), ...data } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/checkins", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    const session = openCheckin(sch.id, req.body || {}, { role: "admin", id: req.adminId });
    res.json({ ok: true, data: { ...checkinPayload(sch, req, { revealPhones: true }), session } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/checkins/:sessionId/confirm", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    const session = confirmCheckin(sch.id, req.params.sessionId, { role: "admin", id: req.adminId });
    res.json({ ok: true, data: { ...checkinPayload(sch, req, { revealPhones: true }), session } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/checkin", authAdmin, requireCap("field"), (req, res) => {
  const sch = loadAdminSchedule(req, res);
  if (!sch) return;
  try {
    const b = req.body || {};
    const actor = { role: "admin", id: req.adminId };
    if (b.marked === false) {
      unmarkCheckin(sch.id, b.enrollmentId, actor, b.sessionId);
      return res.json({ ok: true, data: checkinPayload(sch, req, { revealPhones: true }) });
    }
    const data = markCheckin(sch.id, b.enrollmentId, actor, b.sessionId);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/settle", authAdmin, requireCap("ops"), (req, res) => {
  const sch = db().prepare("SELECT * FROM schedules WHERE id=?").get(req.params.id);
  if (!sch) return res.status(400).json({ ok: false, message: "排期不存在" });
  if (sch.status === "cancelled") return res.status(400).json({ ok: false, message: "该拼团已解散" });
  const pending = db().prepare("SELECT * FROM enrollments WHERE schedule_id=? AND pay_status='company_pending' AND status='joined'").all(sch.id);
  try { pending.forEach((en) => campusCertification.assertCampusEnrollment(en, sch)); } catch (error) { return jsonError(res, error); }
  const quote = quoteForSchedule(sch, Math.max(realEnrolledCount(sch.id), 1), null);
  for (const en of pending) {
    const amount = quote.originPrice + Number(en.insurance_fee || 0) + Number(en.supplies_fee || 0);
    db().prepare("UPDATE enrollments SET pay_status='paid', pay_amount=?, pay_channel='wechat_company' WHERE id=?").run(amount, en.id);
  }
  maybeMatchGuide(sch.id);
  let splits = null;
  try {
    splits = createSplitsForSchedule(sch.id, { remark: "后台结算后分账" });
  } catch (e) {
    if (e.status !== 400) throw e;
  }
  res.json({ ok: true, data: { count: pending.length, price: quote.originPrice, splits: splits?.splits || [] } });
});

router.get("/admin/schedules/:id/splits", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: listSplits(req.params.id) });
});

router.post("/admin/schedules/:id/split", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const data = createSplitsForSchedule(req.params.id, { remark: "后台发起分账" });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/coupons", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: listAdmin(req.query.scheduleId || req.query.schedule_id) });
});

router.get("/admin/coupons/targets", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: previewRuleTargets(req.query || {}) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/coupons/people", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: searchPeople(req.query || {}) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/coupons", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const body = req.body || {};
    const created = createCampaign(body);
    const guaranteedIds = created.allowUserIds || [];
    let campaign = created;
    let guaranteedGranted = 0;
    if (guaranteedIds.length) {
      const granted = grantCoupons(
        created.id,
        {
          userIds: guaranteedIds,
          sms: body.sms === true || body.sms === 1 || body.sms === "1",
        },
        req
      );
      campaign = granted.campaign;
      guaranteedGranted = granted.granted;
    }
    if (body.allCampus || body.all_campus) {
      const grant = grantCoupons(
        created.id,
        {
          school: body.school,
          allCampus: true,
          sms: body.sms === true || body.sms === 1 || body.sms === "1",
        },
        req
      );
      campaign = grant.campaign;
      guaranteedGranted += grant.granted;
    }
    if (body.grantByRule || body.grant_by_rule) {
      const grant = grantCoupons(created.id, { byRule: true, sms: body.sms }, req);
      return res.json({
        ok: true,
        data: {
          ...grant.campaign,
          granted: grant.granted + guaranteedGranted,
          matched: grant.matched,
          randomized: grant.randomized,
        },
        message: grant.randomized
          ? `符合 ${grant.matched} 人，已随机发放 ${grant.granted} 张`
          : guaranteedGranted
            ? `已发行，指定 ${guaranteedGranted} 人已入账，并按条件发放 ${grant.granted} 张`
            : `已按条件发放 ${grant.granted} 张`,
      });
    }
    if (guaranteedGranted) {
      return res.json({
        ok: true,
        data: { ...campaign, granted: guaranteedGranted },
        message: `已发行，指定 ${guaranteedGranted} 人已入账`,
      });
    }
    res.json({ ok: true, data: campaign });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/coupons/:id", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    const data = adminDetail(req.params.id, req);
    data.share = await sharePayload(loadCampaign(req.params.id), req);
    delete data.req;
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.put("/admin/coupons/:id", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const data = updateCampaign(req.params.id, req.body || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/coupons/:id/grant", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const data = grantCoupons(req.params.id, req.body || {}, req);
    res.json({ ok: true, data, message: `已发放 ${data.granted} 张` });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/enrollments", authAdmin, requireCap("roster"), (req, res) => {
  const { scheduleId, payStatus, status, q } = req.query;
  let sql = `SELECT e.*, s.start_date, r.title FROM enrollments e JOIN schedules s ON s.id=e.schedule_id JOIN routes r ON r.id=s.route_id WHERE 1=1`;
  const args = [];
  if (scheduleId) {
    sql += " AND e.schedule_id=?";
    args.push(scheduleId);
  }
  if (payStatus) {
    sql += " AND e.pay_status=?";
    args.push(payStatus);
  }
  if (status) {
    sql += " AND e.status=?";
    args.push(status);
  }
  if (q) {
    sql += " AND (e.traveler_name LIKE ? OR e.traveler_phone LIKE ? OR r.title LIKE ?)";
    const like = `%${String(q).trim()}%`;
    args.push(like, like, like);
  }
  sql += " ORDER BY e.id DESC";
  const rows = db().prepare(sql).all(...args).map((e) => ({ ...e, id_card: maskIdCard(e.id_card) }));
  res.json({ ok: true, data: rows });
});

router.post("/admin/enrollments/:id/cancel", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    const data = await cancelEnrollment(Number(req.params.id), 0, { admin: true, force: true });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/feedbacks", authAdmin, requireCap("ops"), (req, res) => {
  const channel = String(req.query.channel || "").trim();
  res.json({ ok: true, data: listFeedbacks(channel) });
});

router.get("/admin/notices", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: listNotices() });
});

router.post("/admin/notices/read-all", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: markAllRead(req.adminId) });
});

router.post("/admin/notices/:id/read", authAdmin, requireCap("ops"), (req, res) => {
  try {
    res.json({ ok: true, data: markRead(Number(req.params.id), req.adminId) });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/users", authAdmin, requireCap("ops"), (req, res) => {
  const q = String(req.query.q || "").trim();
  const pending = String(req.query.pending || "").trim();
  let sql =
    "SELECT id,phone,nickname,gender,is_member,member_expire_at,member_level,points,company_name,created_at,IFNULL(is_virtual,0) AS is_virtual,student_status,student_revision,school,college,major,student_no,student_card_url,campus_kind,group_status,group_name,role,leader_status,leader_name,leader_years,leader_intro FROM users WHERE deleted_at IS NULL";
  const args = [];
  if (q) {
    sql += " AND (IFNULL(phone,'') LIKE ? OR IFNULL(nickname,'') LIKE ? OR IFNULL(company_name,'') LIKE ? OR IFNULL(school,'') LIKE ? OR IFNULL(college,'') LIKE ? OR IFNULL(major,'') LIKE ? OR IFNULL(group_name,'') LIKE ? OR IFNULL(leader_name,'') LIKE ?)";
    const like = `%${q}%`;
    args.push(like, like, like, like, like, like, like, like);
  }
  if (pending === "campus") sql += " AND student_status='pending'";
  else if (pending === "group") sql += " AND group_status='pending'";
  else if (pending === "leader") sql += " AND leader_status='pending'";
  else if (pending === "any") sql += " AND (student_status='pending' OR group_status='pending' OR leader_status='pending')";
  sql +=
    " ORDER BY CASE WHEN student_status='pending' THEN 0 WHEN group_status='pending' THEN 1 WHEN leader_status='pending' THEN 2 ELSE 3 END, id DESC";
  const rows = db()
    .prepare(sql)
    .all(...args)
    .map((u) => ({
      ...u,
      isMember: isMember(u),
      membership: memberState(u),
      isStudent: isStudent(u),
      isAlumni: isAlumni(u),
      isLeader: isLeader(u),
      studentStatus: u.student_status || "",
      studentRevision: Number(u.student_revision || 0),
      campusKind: u.campus_kind === "alumni" ? "alumni" : u.campus_kind === "student" || u.is_student || ["pending","approved","rejected","withdrawn"].includes(u.student_status) ? "student" : "",
      school: u.school || "",
      college: u.college || "",
      major: u.major || "",
      studentNo: u.student_no || "",
      studentCardUrl: attachAssetHost(req, u.student_card_url) || "",
      groupStatus: u.group_status || "",
      groupName: u.group_name || "",
      leaderStatus: u.leader_status || "",
      leaderName: u.leader_name || "",
      leaderYears: Number(u.leader_years || 0),
      leaderIntro: u.leader_intro || "",
      isVirtual: !!u.is_virtual,
    }));
  res.json({ ok: true, data: rows });
});

function virtualUsersHandler(req, res) {
  try {
    const body = req.body || {};
    const scheduleId = req.params.id || body.scheduleId || body.schedule_id;
    const data = generateVirtualUsers({
      scheduleId,
      count: body.count,
      heatMode: body.heatMode || body.heat_mode,
      lock: body.lock == null ? body.count != null && body.heatMode !== "auto" : Boolean(body.lock),
    });
    const extra = data.capped ? `（座位上限 ${data.maxVirtual}，已按可报名人数截取）` : "";
    const heatOnly = body.count == null || body.count === "";
    const message = heatOnly
      ? (data.heat && data.heat.mode === "off" ? "已关闭自动热度" : "已打开自动热度")
      : `已将本团虚拟报名设为 ${data.count} 人${extra}`;
    res.json({ ok: true, data, message });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
}

router.get("/admin/virtual-users/pool", authAdmin, requireCap("ops"), (req, res) => {
  res.json({ ok: true, data: virtualPoolStats() });
});

router.post("/admin/virtual-users/pool", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const data = growVirtualPool((req.body || {}).count);
    res.json({ ok: true, data, message: `已生成 ${data.created} 名虚拟用户，池中共 ${data.total} 人、空闲 ${data.idle} 人` });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/virtual-users", authAdmin, requireCap("ops"), virtualUsersHandler);
router.post("/admin/schedules/:id/virtual-users", authAdmin, requireCap("ops"), virtualUsersHandler);

router.post("/admin/routes/:id/reviews", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const b = req.body || {};
    const data = createVirtualReviews({
      routeId: req.params.id,
      scheduleId: b.scheduleId || b.schedule_id,
      count: b.count,
      rating: b.rating,
      content: b.content,
    });
    res.json({ ok: true, data, message: `已用虚拟用户写下 ${data.count} 条评价，页面会标明虚拟用户` });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/schedules/:id/reviews", authAdmin, requireCap("ops"), (req, res) => {
  try {
    const b = req.body || {};
    const data = createVirtualReviews({
      scheduleId: req.params.id,
      count: b.count,
      rating: b.rating,
      content: b.content,
    });
    res.json({ ok: true, data, message: `已用虚拟用户写下 ${data.count} 条评价，页面会标明虚拟用户` });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.post("/admin/users/:id/verify", authAdmin, requireCap("ops"), (req, res) => {
  const user = managedUser(req.params.id);
  if (!user) return res.status(404).json({ ok: false, message: "用户不存在" });
  const kind = (req.body || {}).kind;
  const action = (req.body || {}).action || "approve";
  if (kind === "student") {
    try {
      if (!["approve", "reject"].includes(action)) return res.status(400).json({ ok:false, message:"请选择通过或驳回" });
      const next = db().transaction(() => {
        const user = managedUser(req.params.id);
        if (!user) throw campusCertification.conflict();
        campusCertification.assertRevision(user, (req.body || {}).revision);
        if (user.student_status !== "pending") throw campusCertification.conflict("该认证申请已处理或已撤回，请刷新审核列表");
        db().prepare("UPDATE users SET student_status=?, is_student=?, student_revision=student_revision+1, student_history_json=? WHERE id=?")
          .run(action === "approve" ? "approved" : "rejected", action === "approve" && user.campus_kind !== "alumni" ? 1 : 0, campusCertification.historyFor(user, action), user.id);
        resolveNotices("campus", "user", user.id, req.adminId);
        pushUserNotice({
          userId:user.id, kind:"verify", title:action === "approve" ? "校园认证已通过" : "校园认证未通过",
          body:action === "approve" ? "可以在「我的」里看到新的资格。" : "如需补充材料，可再次提交。",
          href:"/m/student", refType:"verify", refId:user.id,
        });
        return db().prepare("SELECT * FROM users WHERE id=?").get(user.id);
      }).immediate();
      return res.json({ ok:true, data:adminUserView(next) });
    } catch (error) { return jsonError(res, error); }
  } else if (kind === "group") {
    if (action === "approve") db().prepare("UPDATE users SET group_status='approved' WHERE id=?").run(user.id);
    else db().prepare("UPDATE users SET group_status='rejected' WHERE id=?").run(user.id);
  } else if (kind === "leader") {
    if (action === "approve") {
      const role = user.role === "company" ? "company" : "leader";
      db().prepare("UPDATE users SET leader_status='approved', role=? WHERE id=?").run(role, user.id);
    } else {
      const role = user.role === "leader" ? "user" : user.role;
      db().prepare("UPDATE users SET leader_status='rejected', role=? WHERE id=?").run(role, user.id);
    }
  } else {
    return res.status(400).json({ ok: false, message: "请选择学生、团体或领队认证" });
  }
  resolveNotices(kind === "student" ? "campus" : kind === "group" ? "group" : "leader", "user", user.id, req.adminId);
  const label = kind === "student" ? "校园认证" : kind === "group" ? "团体认证" : "领队申请";
  pushUserNotice({
    userId: user.id,
    kind: "verify",
    title: action === "approve" ? `${label}已通过` : `${label}未通过`,
    body: action === "approve" ? "可以在「我的」里看到新的资格。" : "如需补充材料，可再次提交。",
    href: kind === "leader" ? "/m/leader" : kind === "group" ? "/m/group" : "/m/student",
    refType: "verify",
    refId: user.id,
  });
  const next = db().prepare("SELECT * FROM users WHERE id=?").get(user.id);
  res.json({ ok: true, data: adminUserView(next) });
});

router.post("/admin/users/:id/member", authAdmin, requireCap("ops"), (req, res) => {
  const user = managedUser(req.params.id);
  if (!user) return res.status(404).json({ ok: false, message: "用户不存在" });
  const action = (req.body || {}).action || "grant";
  const level = (req.body || {}).level;
  if (level != null && level !== "") {
    try {
      setMemberLevel(user.id, level);
    } catch (e) {
      return jsonError(res, e);
    }
  } else if (action === "revoke") {
    setMemberLevel(user.id, 1);
    db().prepare("UPDATE users SET is_member=0, member_expire_at=NULL WHERE id=?").run(user.id);
  } else if (action === "refund") {
    return refundMembership(user.id)
      .then((next) => res.json({ ok: true, data: adminUserView(next) }))
      .catch((e) => jsonError(res, e));
  } else if (action === "grant") {
    setMemberLevel(user.id, 2);
    db().prepare("UPDATE users SET is_member=1 WHERE id=?").run(user.id);
  } else {
    return res.status(400).json({ ok: false, message: "操作无效" });
  }
  const next = db().prepare("SELECT * FROM users WHERE id=?").get(user.id);
  res.json({ ok: true, data: adminUserView(next) });
});

router.post("/admin/users/:id/points", authAdmin, requireCap("ops"), (req, res) => {
  const user = managedUser(req.params.id);
  if (!user) return res.status(404).json({ ok: false, message: "用户不存在" });
  const delta = Number((req.body || {}).delta);
  const reason = String((req.body || {}).reason || "").trim();
  if (!Number.isInteger(delta) || delta === 0) {
    return res.status(400).json({ ok: false, message: "请填写非零整数积分" });
  }
  if (!reason) return res.status(400).json({ ok: false, message: "请填写调整原因" });
  if ((user.points || 0) + delta < 0) return res.status(400).json({ ok: false, message: "积分不足" });
  addPoints(user.id, delta, reason, "admin", req.adminId);
  const next = db().prepare("SELECT * FROM users WHERE id=?").get(user.id);
  res.json({ ok: true, data: adminUserView(next) });
});

router.post("/admin/users/:id/close", authAdmin, requireCap("ops"), async (req, res) => {
  try {
    await deleteAccount(Number(req.params.id));
    res.json({ ok: true, data: { deleted: true } });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, message: e.message });
  }
});

router.get("/admin/schedules/:id/demographics", authAdmin, requireCap("roster"), (req, res) => {
  const list = db().prepare("SELECT * FROM enrollments WHERE schedule_id=? AND status='joined'").all(req.params.id);
  res.json({ ok: true, data: buildDemographics(list) });
});

module.exports = router;

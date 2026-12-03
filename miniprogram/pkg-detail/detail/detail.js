const { request } = require("../../utils/request");
const { withLocalMedia, detailUrl, shareCover } = require("../../utils/media");
const { resolvePreviewUrls } = require("../../utils/preview");
const { starText } = require("../../utils/labels");

function composeLocalStory(r) {
  if (Array.isArray(r.story) && r.story.length) return r.story;
  const paras = String(r.description || "")
    .split(/\n\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const photos = (r.gallery || [])
    .map((g) => (typeof g === "string" ? g : (g && (g.src || g.origin || g.thumb)) || ""))
    .filter(Boolean)
    .slice(0, 3);
  const blocks = [];
  paras.forEach((body, i) => {
    blocks.push({ type: "text", body });
    if (photos[i]) blocks.push({ type: "image", url: photos[i] });
  });
  return blocks;
}

function photoUrl(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  return item.src || item.origin || item.url || item.thumb || "";
}

function storyGroupsOf(blocks) {
  const groups = [];
  (blocks || []).forEach((block) => {
    if (block && block.type === "image" && block.url) {
      const last = groups[groups.length - 1];
      if (last && last.type === "images") last.items.push(block);
      else groups.push({ type: "images", items: [block] });
      return;
    }
    if (block && block.type === "text" && String(block.body || "").trim()) {
      const endOfTitle = block.body.indexOf("\n");
      if (block.role === "stop" && endOfTitle > 0) {
        groups.push({ type: "text", title: block.body.slice(0, endOfTitle), body: block.body.slice(endOfTitle + 1) });
      } else {
        groups.push({ type: "text", body: block.body });
      }
    }
  });
  return groups;
}

function shapeRoute(raw) {
  const r = withLocalMedia(raw || {}) || {};
  const story = [];
  let images = 0;
  const saved = Array.isArray(r.story) && r.story.length ? r.story : composeLocalStory(r);
  saved.forEach((block) => {
    if (block && block.type === "image") {
      if (images >= 6 || !block.url) return;
      images += 1;
    }
    story.push(block);
  });
  const used = {};
  if (r.selfGuided) {
    if (r.cover) used[r.cover] = true;
    (r.itinerary || []).forEach((item) => { if (item.photo) used[item.photo] = true; });
  }
  story.forEach((block) => {
    if (block.type === "image" && block.url) used[block.url] = true;
  });
  const extraPhotos = [];
  (r.gallery || []).forEach((item) => {
    const url = photoUrl(item);
    if (!url || used[url]) return;
    used[url] = true;
    extraPhotos.push(typeof item === "string" ? { thumb: url } : item);
  });
  const next = (r.schedules && r.schedules[0]) || null;
  const app = getApp();
  const base = app && app.globalData && app.globalData.baseUrl;
  r.videos = (r.videos || []).map((item) => {
    if (!item || typeof item !== "object") return item;
    const fix = (u) => {
      const s = String(u || "");
      if (!s || /^https?:\/\//i.test(s)) return s;
      if (s.charAt(0) === "/") return String(base || "").replace(/\/$/, "") + s;
      return s;
    };
    return Object.assign({}, item, { url: fix(item.url), embedUrl: fix(item.embedUrl || item.url) });
  });
  r.story = story;
  r.storyGroups = storyGroupsOf(story);
  r.extraPhotos = extraPhotos;
  r.nextTrip = next;
  const stats = [];
  if (r.days) stats.push({ label: "天数", value: String(r.days) + "日" });
  if (r.difficulty) stats.push({ label: "难度", value: r.difficulty });
  if (Number(r.distanceKm) > 0) stats.push({ label: "里程", value: String(r.distanceKm) + " 公里" });
  if (r.season) stats.push({ label: "季节", value: r.season });
  r.stats = stats;
  const jumps = [];
  if (story.length || r.description || (r.videos || []).length) jumps.push({ id: "sec-intro", label: "介绍" });
  if ((r.itinerary || []).length) jumps.push({ id: "sec-itin", label: "行程" });
  if (r.feeInclude || r.feeExclude || r.notices) jumps.push({ id: "sec-fee", label: "费用" });
  if (extraPhotos.length) jumps.push({ id: "sec-photos", label: "相册" });
  if (r.title && (!r.selfGuided || next)) jumps.push({ id: "sec-go", label: "排期" });
  r.jumps = jumps.length > 1 ? jumps : [];
  return r;
}

Page({
  data: { r: {}, id: "", err: "", reviews: { list: [], count: 0, avg: 0 }, reviewsReady: false, faqs: [] },
  onLoad(q) {
    this.setData({ id: q.id, r: {}, err: "" });
    wx.showShareMenu({ withShareTicket: true, menus: ["shareAppMessage", "shareTimeline"] });
    this.load();
  },
  async load() {
    try {
      const res = await request("/routes/" + this.data.id);
      const r = shapeRoute(res.data || {});
      this.setData({
        r,
        err: "",
      });
      this.loadReviews();
      if (!r.selfGuided) this.loadFaqs();
    } catch (err) {
      this.setData({ r: {}, err: (err && err.message) || "线路不存在" });
    }
  },
  async loadFaqs() {
    try {
      const res = await request("/meta");
      this.setData({ faqs: ((res && res.data) || {}).faqs || [] });
    } catch (err) {
      this.setData({ faqs: [] });
    }
  },
  async loadReviews() {
    try {
      const res = await request("/routes/" + this.data.id + "/reviews");
      const data = res.data || {};
      const list = (data.list || []).map((row) => Object.assign({}, row, { stars: starText(row.rating) }));
      this.setData({ reviews: { list, count: data.count || 0, avg: data.avg || 0 }, reviewsReady: true });
    } catch (err) {
      this.setData({ reviews: { list: [], count: 0, avg: 0 }, reviewsReady: true });
    }
  },
  jump(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.pageScrollTo({ selector: "#" + id, duration: 220 });
  },
  goSch(e) {
    wx.navigateTo({ url: "/pages/schedule/schedule?id=" + e.currentTarget.dataset.id });
  },
  goGuide(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: "/pages/guide/guide?id=" + id });
  },
  goGuides() {
    wx.navigateTo({ url: "/pages/guides/guides" });
  },
  goHome() {
    wx.switchTab({ url: "/pages/index/index" });
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else this.goHome();
  },
  goLogin() {
    wx.navigateTo({
      url: "/pages/login/login?redirect=" + encodeURIComponent(detailUrl(this.data.id)),
    });
  },
  async fav() {
    const app = getApp();
    if (!app.globalData.token) {
      this.goLogin();
      return;
    }
    try {
      if (this.data.r.favored) await request("/favorites/" + this.data.id, "DELETE");
      else await request("/favorites/" + this.data.id, "POST");
      const favored = !this.data.r.favored;
      this.setData({ "r.favored": favored });
      wx.showToast({ title: favored ? "已收藏" : "已取消收藏", icon: "none" });
    } catch (e) {
      if (/登录/.test(e.message || "")) {
        this.goLogin();
        return;
      }
      wx.showToast({ title: e.message, icon: "none" });
    }
  },
  onVideoMeta(e) {
    const width = Number(e.detail.width) || 0;
    const height = Number(e.detail.height) || 0;
    const index = Number(e.currentTarget.dataset.i);
    const videos = (this.data.r && this.data.r.videos) || [];
    if (!width || !height || !videos[index]) return;
    wx.createSelectorQuery()
      .in(this)
      .selectAll(".intro-video")
      .boundingClientRect((rects) => {
        const rect = rects && rects[index];
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const px = rect && rect.width ? rect.width : win.windowWidth;
        const vh = Math.max(1, Math.round((height / width) * px * (750 / win.windowWidth)));
        if (videos[index].vh === vh) return;
        this.setData({ ["r.videos[" + index + "].vh"]: vh });
      })
      .exec();
  },
  previewStory(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ urls: [url], current: url });
  },
  copyVideo(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.setClipboardData({
      data: url,
      success: () => wx.showToast({ title: "链接已复制", icon: "none" }),
    });
  },
  playBilibili(e) {
    const appId = e.currentTarget.dataset.appid;
    const path = e.currentTarget.dataset.path;
    const url = e.currentTarget.dataset.url;
    if (!appId || !path) {
      this.copyVideo(e);
      return;
    }
    wx.navigateToMiniProgram({
      appId,
      path,
      fail: (err) => {
        if (/cancel/i.test(String((err && err.errMsg) || ""))) return;
        if (!url) return;
        wx.setClipboardData({
          data: url,
          success: () => wx.showToast({ title: "链接已复制", icon: "none" }),
        });
      },
    });
  },
  previewExtra(e) {
    const index = Number(e.currentTarget.dataset.index) || 0;
    const gallery = this.data.r.extraPhotos || [];
    if (!gallery.length) return;
    this.previewUrls(gallery, index);
  },
  preview(e) {
    const gallery = this.data.r.gallery || [];
    if (gallery.length) {
      this.previewUrls(gallery, Number(e.currentTarget.dataset.index) || 0);
      return;
    }
    const cover = this.data.r.cover;
    if (cover) wx.previewImage({ urls: [cover], current: cover });
  },
  previewUrls(gallery, index) {
    wx.showLoading({ title: "加载原图", mask: true });
    resolvePreviewUrls(gallery)
      .then((urls) => {
        wx.hideLoading();
        const current = urls[index] || urls[0];
        wx.previewImage({ urls, current });
      })
      .catch(() => {
        wx.hideLoading();
        wx.showToast({ title: "原图加载失败", icon: "none" });
      });
  },
  goApply() {
    const app = getApp();
    const url = "/pages/route-apply/route-apply";
    if (!app.globalData.token) {
      wx.navigateTo({ url: "/pages/login/login?redirect=" + encodeURIComponent(url) });
      return;
    }
    wx.navigateTo({ url });
  },
  open() {
    wx.navigateTo({ url: "/pages/publish/publish?routeId=" + this.data.id });
  },
  onShareAppMessage() {
    const r = this.data.r || {};
    return {
      title: "同行者众 · " + (r.title || "一起出发"),
      path: detailUrl(this.data.id),
      imageUrl: shareCover(r.cover),
    };
  },
  onShareTimeline() {
    return { title: (this.data.r && this.data.r.title) || "同行者众", query: "id=" + this.data.id };
  },
});

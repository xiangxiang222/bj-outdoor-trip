const { request } = require("../../utils/request");
const { translate } = require("../../utils/locale");
const { isDark } = require("../../utils/appearance");
const app = getApp();
const PAGE = "/pages/wishes/wishes";
const CATEGORIES = [
  { key:"drink",label:"一杯好喝的",title:"请你喝杯喜欢的" },
  { key:"meal",label:"一起吃饭",title:"好好吃一顿饭" },
  { key:"outing",label:"去看风景",title:"去看看想看的风景" },
  { key:"show",label:"看场演出",title:"一起看场演出" },
  { key:"transport",label:"一张车票",title:"送你一程好心情" },
  { key:"trip",label:"一起出发",title:"让心意陪你出发" },
  { key:"other",label:"自定义心愿",title:"一份小小的心意" },
];
const TEMPLATES = [
  { key:"picnic", kind:"outing", label:"周末野餐", tasks:["选地点", "准备餐食", "拍照记录"] },
  { key:"dinner", kind:"meal", label:"下班聚餐", tasks:["定餐厅", "约时间", "统计人数"] },
  { key:"graduation", kind:"other", label:"毕业留影", tasks:["找拍照地点", "准备道具", "整理照片"] },
  { key:"custom", kind:"other", label:"自定心愿", tasks:["", ""] },
];
function draftFor(template, lang) {
  return {
    templateKey:template.key, kind:template.kind, title:template.key === "custom" ? "" : translate(template.label, lang),
    taskDrafts:template.tasks.map((title, index) => ({ key:index + 1, title:translate(title, lang) })),
  };
}
function newKey(prefix) { return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 10); }
function amount(value) { const n = Number(value); return Number.isFinite(n) ? String(Math.max(0, Math.round(n * 100) / 100)) : "0"; }
function dateLabel(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text.replace(/-/g, ".");
  const date = new Date(text);
  if (!text || Number.isNaN(date.getTime())) return "";
  const shanghai = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const month = String(shanghai.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shanghai.getUTCDate()).padStart(2, "0");
  return shanghai.getUTCFullYear() + "." + month + "." + day;
}
function decorate(wish) {
  const data = { ...wish };
  data.legacy = data.paymentMode === "enrollment" || !!data.order;
  if (data.legacy) Object.assign(data, {canClaim:false,canRelease:false,canComplete:false,canBless:false,canClose:false});
  data.dateLabel = dateLabel(data.createdAt);
  if (data.paymentMode === "team") {
    data.tasks = Array.isArray(data.tasks) ? data.tasks : [];
    data.doneCount = data.tasks.filter((task) => task.status === "completed").length;
    data.stateLabel = data.status === "completed" ? "全部完成" : "张罗中";
  } else if (data.legacy) {
    data.stateLabel = data.order ? "旅行心意" : "历史行程";
    if (data.order) {
      if (data.order.payStatus === "refunded") data.stateLabel = "已退款";
      else if (data.order.cancelled) data.stateLabel = "报名已取消";
      else if (data.order.payStatus === "paid") data.stateLabel = "团费已付清";
    }
  } else if (data.status === "completed" || data.claimStatus === "completed") data.stateLabel = "已安排";
  else data.stateLabel = data.claimStatus === "claimed" ? "有人安排啦" : "等待认领";
  if (data.status === "closed") data.stateLabel = "已关闭";
  data.blessings = (Array.isArray(data.blessings) ? data.blessings : []).map((row) => ({ ...row,dateLabel:dateLabel(row.createdAt) }));
  data.alreadyBlessed = !!data.hasBlessed || data.blessings.some((row) => row.self);
  if (data.order) {
    const total = Math.max(0,Number(data.order.payAmount) || 0);
    const paid = Math.max(0,Number(data.order.paidAmount) || 0);
    data.order = { ...data.order,total:amount(total),paid:amount(paid),remaining:amount(data.order.remainAmount),dateLabel:dateLabel(data.order.startDate) };
  }
  return data;
}
function uncertain(error) { return !error.status || error.status >= 500 || error.networkError; }

Page({
  data: {
    view:"hub",token:"",kind:"drink",categories:CATEGORIES,dark:false,loggedIn:false,
    ready:false,refreshing:false,error:"",tab:"created",items:[],hasMore:false,listError:"",loadingMore:false,
    title:CATEGORIES[0].title,recipientName:"",note:"",errors:{},team:false,templates:TEMPLATES,templateKey:"custom",taskDrafts:[],legacyEntry:false,
    wish:null,busy:false,actionError:"",feedback:"",blessing:"",createUncertain:false,blessUncertain:false,
  },
  onLoad(query = {}) {
    this._unloaded = false;
    this._seq = 0;
    this._drafts = {};
    this._epoch = 0;
    this._accountToken = app.globalData.token || "";
    this._kindTouchedTitle = false;
    const kind = CATEGORIES.some((row) => row.key === query.kind) ? query.kind : "drink";
    const token = String(query.token || "");
    const team = query.mode === "team";
    const template = TEMPLATES.find((row) => row.key === query.template) || TEMPLATES.find((row) => row.key === "custom");
    this.setData({
      view:token ? "detail" : query.view === "new" ? "new" : "hub", token, kind, team, loggedIn:!!this._accountToken,
      title:CATEGORIES.find((row) => row.key === kind).title, legacyEntry:kind === "trip" && !!query.enrollmentId,
      ...(team ? draftFor(template, this.data.lang) : {}),
    });
  },
  onShow() {
    this.setData({ dark:isDark() });
    const token = app.globalData.token || "";
    if (this._accountToken !== token) {
      this._accountToken = token;
      this._seq++;
      this._drafts = {};
      this._epoch++;
      this._mutation = null;
      this._createIntent = null;
      this._blessIntent = null;
      this._cursor = "";
      this._kindTouchedTitle = false;
      const template = TEMPLATES.find((row) => row.key === this.data.templateKey);
      this.setData({
        loggedIn:!!token, items:[], hasMore:false, loadingMore:false, wish:null, ready:false, refreshing:false, busy:false,
        title:CATEGORIES.find((row) => row.key === this.data.kind).title, ...(this.data.team ? draftFor(template, this.data.lang) : {}),
        recipientName:"", note:"", blessing:"", createUncertain:false, blessUncertain:false, error:"", listError:"", actionError:"", feedback:"", errors:{},
      });
    }
    if (this.data.busy) return;
    return this.refresh();
  },
  onUnload() { this._unloaded = true; this._seq++; this._mutation = null; },
  async onPullDownRefresh() { try { await this.refresh(); } finally { wx.stopPullDownRefresh(); } },
  context() { return { account:app.globalData.token || "",share:this.data.token,view:this.data.view,epoch:this._epoch }; },
  live(context) { return !this._unloaded && context.epoch === this._epoch && context.account === (app.globalData.token || "") && context.share === this.data.token && context.view === this.data.view; },
  currentUrl() {
    if (this.data.token) return PAGE + "?token=" + encodeURIComponent(this.data.token);
    if (this.data.view !== "new") return PAGE;
    return PAGE + "?view=new&kind=" + this.data.kind + (this.data.team ? "&mode=team&template=" + this.data.templateKey : "");
  },
  login() { wx.navigateTo({ url:"/pages/login/login?redirect=" + encodeURIComponent(this.currentUrl()) }); },
  requireLogin() { if (app.globalData.token) return true; this.login(); return false; },
  refresh() {
    if (this.data.busy) return Promise.resolve();
    if (this.data.view === "detail") return this.loadWish();
    if (this.data.view === "hub") return this.loadHub();
    this.setData({ ready:true });
    return Promise.resolve();
  },
  async loadHub() {
    if (this.data.refreshing) return;
    const context = this.context();
    const seq = ++this._seq;
    this.setData({ refreshing:true, loadingMore:false, listError:"" });
    try {
      const result = context.account ? await request("/me/wishes?tab=" + this.data.tab) : null;
      if (!this.live(context) || seq !== this._seq) return;
      const data = result && result.data || {};
      this._cursor = data.nextCursor || "";
      this.setData({ items:(data.items || []).map(decorate), hasMore:!!data.hasMore });
    } catch (error) {
      if (this.live(context) && seq === this._seq) this.setData({ listError:error.message || "心愿记录加载失败，请重试" });
    } finally {
      if (this.live(context) && seq === this._seq) this.setData({ ready:true, refreshing:false });
    }
  },
  async loadMore() {
    if (!this.data.hasMore || !this._cursor || this.data.loadingMore || this.data.refreshing) return;
    const context = this.context();
    const seq = this._seq;
    this.setData({ loadingMore:true,listError:"" });
    try {
      const result = await request("/me/wishes?tab=" + this.data.tab + "&cursor=" + encodeURIComponent(this._cursor));
      if (!this.live(context) || seq !== this._seq) return;
      const data = result.data || {};
      const existing = new Set(this.data.items.map((row) => row.token));
      this._cursor = data.nextCursor || "";
      this.setData({ items:this.data.items.concat((data.items || []).filter((row) => !existing.has(row.token)).map(decorate)),hasMore:!!data.hasMore });
    } catch (error) { if (this.live(context) && seq === this._seq) this.setData({ listError:error.message || "心愿记录加载失败，请重试" }); }
    finally { if (this.live(context) && seq === this._seq) this.setData({ loadingMore:false }); }
  },
  setTab(event) {
    const tab = event.currentTarget.dataset.tab === "joined" ? "joined" : "created";
    if (this.data.tab === tab || this.data.refreshing) return;
    this._cursor = "";
    this.setData({ tab,items:[],hasMore:false,loadingMore:false });
    return this.loadHub();
  },
  goNew(event) {
    const data = event && event.currentTarget.dataset || {};
    const template = TEMPLATES.find((row) => row.key === data.template);
    const kind = template ? template.kind : (CATEGORIES.find((row) => row.key === data.kind) || CATEGORIES[0]).key;
    const url = PAGE + "?view=new&kind=" + kind + (template ? "&mode=team&template=" + template.key : "");
    wx.navigateTo({ url:app.globalData.token ? url : "/pages/login/login?redirect=" + encodeURIComponent(url) });
  },
  goWish(event) { const token = event.currentTarget.dataset.token; if (token) wx.navigateTo({ url:PAGE + "?token=" + encodeURIComponent(token) }); },
  goHub() { wx.navigateTo({ url:PAGE }); },
  selectKind(event) {
    if (this.data.busy || this.data.createUncertain) return;
    const kind = event.currentTarget.dataset.kind;
    const category = this.data.categories.find((row) => row.key === kind);
    if (!category || this.data.team) return;
    this.setData({ kind,...(!this._kindTouchedTitle ? { title:category.title } : {}),errors:{},actionError:"" });
  },
  onField(event) {
    if (this.data.busy || this.data.createUncertain) return;
    const field = event.currentTarget.dataset.field;
    if (!["title","recipientName","note"].includes(field)) return;
    if (field === "title") this._kindTouchedTitle = true;
    this.setData({ [field]:event.detail.value,errors:{ ...this.data.errors,[field]:"" },actionError:"" });
  },
  selectTemplate(event) {
    if (!this.data.team || this.data.busy || this.data.createUncertain) return;
    const next = TEMPLATES.find((row) => row.key === event.currentTarget.dataset.key);
    if (!next || next.key === this.data.templateKey) return;
    this._drafts[this.data.templateKey] = { title:this.data.title, taskDrafts:this.data.taskDrafts };
    this.setData({ ...draftFor(next, this.data.lang), ...this._drafts[next.key], errors:{}, actionError:"" });
  },
  editTasks(event) {
    if (!this.data.team || this.data.busy || this.data.createUncertain) return;
    const { action, key } = event.currentTarget.dataset;
    let rows = this.data.taskDrafts;
    if (action === "add" && rows.length < 5) {
      rows = rows.concat({key:Math.max(...rows.map((row) => row.key), 0) + 1, title:""});
    } else if (action === "remove" && rows.length > 2) {
      rows = rows.filter((row) => row.key !== Number(key));
    } else if (action === "edit") {
      rows = rows.map((row) => row.key === Number(key) ? {...row, title:event.detail.value} : row);
    } else return;
    this.setData({ taskDrafts:rows, errors:{...this.data.errors,tasks:""}, actionError:"" });
  },
  async submitWish() {
    if (this.data.view !== "new" || this.data.busy || !this.requireLogin()) return;
    let intent = this._createIntent;
    if (!this.data.createUncertain || !intent) {
      const title = this.data.title.trim();
      const recipientName = this.data.recipientName.trim();
      const note = this.data.note.trim();
      const errors = {};
      if (!title || title.length > 40) errors.title = "写下一个心愿，最多40字";
      if (recipientName.length > 20) errors.recipientName = "收礼人的称呼最多20字";
      if (note.length > 240) errors.note = "想说的话最多240字";
      const tasks = this.data.team ? this.data.taskDrafts.map((row) => row.title.trim()) : null;
      if (tasks && (tasks.length < 2 || tasks.length > 5 || tasks.some((name) => !name || Array.from(name).length > 24))) {
        errors.tasks = "请填写 2 至 5 个事项，每项最多 24 字";
      } else if (tasks && new Set(tasks).size !== tasks.length) {
        errors.tasks = "每个事项需要不同的名字";
      }
      this.setData({ errors });
      if (Object.keys(errors).length) return;
      const payload = { kind:this.data.kind,title,recipientName,note,...(tasks ? { tasks } : {}) };
      intent = { ...payload,idempotencyKey:newKey("wish") };
      this._createIntent = intent;
    }
    const operation = this.context();
    this._mutation = operation;
    this.setData({ busy:true,actionError:"" });
    try {
      const result = await request("/wishes","POST",intent);
      if (!this.live(operation) || this._mutation !== operation) return;
      this._createIntent = null;
      this._mutation = null;
      this.setData({ view:"detail", token:result.data.token, wish:decorate(result.data), ready:true, busy:false, createUncertain:false });
      // If native navigation fails, the created detail is already on screen.
      wx.redirectTo({ url:PAGE + "?token=" + encodeURIComponent(result.data.token) });
    } catch (error) {
      if (!this.live(operation) || this._mutation !== operation) return;
      const pending = uncertain(error);
      if (!pending) this._createIntent = null;
      this.setData({ createUncertain:pending,actionError:pending ? "上次提交结果尚未确认，请重试；同一心愿不会重复创建" : error.message || "心愿创建失败，请重试" });
    } finally { if (this.live(operation) && this._mutation === operation) { this._mutation = null; this.setData({ busy:false }); } }
  },
  async loadWish() {
    if (this.data.refreshing) return;
    const context = this.context();
    const seq = ++this._seq;
    this.setData({ refreshing:true,error:"" });
    try {
      const result = await request("/wishes/" + encodeURIComponent(this.data.token));
      if (!this.live(context) || seq !== this._seq) return;
      const wish = decorate(result.data);
      if (wish.alreadyBlessed) this._blessIntent = null;
      this.setData({ wish,ready:true,...(wish.alreadyBlessed ? { blessUncertain:false,blessing:"" } : {}) });
    } catch (error) { if (this.live(context) && seq === this._seq) this.setData({ error:error.message || "心愿暂时无法打开，请重试",ready:true }); }
    finally { if (this.live(context) && seq === this._seq) this.setData({ refreshing:false }); }
  },
  async mutate(path,method,feedback) {
    if (this.data.busy || this.data.refreshing || !this.data.wish || !this.requireLogin()) return;
    const operation = this.context();
    this._mutation = operation;
    this.setData({ busy:true,actionError:"",feedback:"" });
    try {
      const result = await request("/wishes/" + encodeURIComponent(this.data.token) + path,method,{ revision:this.data.wish.revision });
      if (!this.live(operation) || this._mutation !== operation) return;
      this.setData({ wish:decorate(result.data),feedback });
    } catch (error) {
      if (!this.live(operation) || this._mutation !== operation) return;
      await this.loadWish();
      if (!this.live(operation) || this._mutation !== operation) return;
      this.setData({ actionError:error.status === 409 && !this.data.error ? "心愿有了新进展，已更新，请确认后再操作" : error.message || "操作未完成，请重试" });
    } finally { if (this.live(operation) && this._mutation === operation) { this._mutation = null; this.setData({ busy:false }); } }
  },
  taskAction(event) {
    if (this.data.busy || this.data.refreshing || !this.data.wish || this.data.wish.status !== "open") return;
    const { id, action } = event.currentTarget.dataset;
    const task = (this.data.wish.tasks || []).find((row) => String(row.id) === String(id));
    const permissions = { claim:"canClaim", release:"canRelease", complete:"canComplete" };
    if (!task || !Object.prototype.hasOwnProperty.call(permissions, action) || !this.requireLogin() || !task[permissions[action]]) return;
    const path = "/tasks/" + encodeURIComponent(task.id) + "/" + action;
    if (action === "claim") return this.mutate(path, "POST", "这项交给你啦");
    if (action === "release") return this.confirmAction("归还这个事项？", task.title, () => this.mutate(path, "POST", "事项已归还"));
    this.confirmAction("标记为已完成？", task.title, () => this.mutate(path, "POST", "事项已完成"));
  },
  claimWish() { if (!this.requireLogin()) return; if (this.data.wish && this.data.wish.canClaim) return this.mutate("/claim","POST","你已认领，和对方约好如何安排吧"); },
  confirmAction(title,content,action) {
    if (this.data.busy || this.data.refreshing || !this.data.wish) return;
    const context = this.context();
    const revision = this.data.wish.revision;
    wx.showModal({ title,content,confirmText:"确认",success:(result) => { if (result.confirm && this.live(context) && this.data.wish && revision === this.data.wish.revision) action(); } });
  },
  releaseClaim() { if (this.data.wish && this.data.wish.canRelease) this.confirmAction("归还这份心愿？","归还后，其他朋友可以认领安排。",() => this.mutate("/claim","DELETE","心愿已归还，可由其他朋友认领")); },
  completeWish() { if (this.data.wish && this.data.wish.canComplete) this.confirmAction("已经安排好了吗？","确认你已与对方约定并安排好这份心意。此操作不会下单或付款。",() => this.mutate("/complete","POST","这份心意，已经安排好啦")); },
  closeWish() { if (this.data.wish && this.data.wish.canClose) this.confirmAction("关闭这份心愿？","关闭后不能再认领或送祝福，已有记录会保留。",() => this.mutate("/close","POST","心愿已关闭，已有记录已保留")); },
  onBlessing(event) { if (!this.data.busy && !this.data.blessUncertain) this.setData({ blessing:event.detail.value,actionError:"" }); },
  async sendBlessing() {
    if (this.data.busy || this.data.refreshing || !this.requireLogin() || !this.data.wish || !this.data.wish.canBless) return;
    let intent = this._blessIntent;
    if (!this.data.blessUncertain || !intent) {
      const message = this.data.blessing.trim();
      if (!message || message.length > 80) { this.setData({ actionError:"写一句祝福，最多80字" }); return; }
      intent = { message,idempotencyKey:newKey("bless") };
      this._blessIntent = intent;
    }
    const operation = this.context();
    this._mutation = operation;
    this.setData({ busy:true,actionError:"",feedback:"" });
    try {
      const result = await request("/wishes/" + encodeURIComponent(this.data.token) + "/bless","POST",intent);
      if (!this.live(operation) || this._mutation !== operation) return;
      this._blessIntent = null;
      this.setData({ wish:decorate(result.data),blessing:"",blessUncertain:false,feedback:"祝福已送达，心意已留下" });
    } catch (error) {
      if (!this.live(operation) || this._mutation !== operation) return;
      const pending = uncertain(error);
      if (!pending) this._blessIntent = null;
      this.setData({ blessUncertain:pending,actionError:pending ? "祝福提交结果尚未确认，重试不会重复发送" : error.message || "祝福未送达，请重试" });
      if (error.status === 409) await this.loadWish();
    } finally { if (this.live(operation) && this._mutation === operation) { this._mutation = null; this.setData({ busy:false }); } }
  },
  onShareAppMessage() {
    const wish = this.data.wish;
    return wish ? { title:wish.title,path:PAGE + "?token=" + encodeURIComponent(wish.token) } : { title:"意思意思，一起张罗",path:PAGE };
  },
});

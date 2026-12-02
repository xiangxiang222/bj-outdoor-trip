const crypto = require('crypto');
const { getDb } = require('../db');
const { payProgress } = require('./pay-ledger');
const { assertTexts } = require('./content-security');
const { pushUserNotice } = require('./mine-desk');

const CATEGORIES = [
  { key:'drink', label:'一杯心意', title:'请你喝杯喜欢的', description:'一杯奶茶或咖啡，留一点相聚的时间。' },
  { key:'meal', label:'好好吃饭', title:'找个时间，一起吃饭', description:'选一家喜欢的店，约一顿好好吃的饭。' },
  { key:'outing', label:'一起去玩', title:'把想去的地方，变成约定', description:'看展、逛景点，把日常过得有趣一点。' },
  { key:'show', label:'一起看场', title:'喜欢的现场，一起去', description:'电影或演出，邀请朋友认领安排。' },
  { key:'transport', label:'送你一程', title:'下一站，有人惦记', description:'一张车票的心意，由朋友自行安排。' },
  { key:'trip', label:'旅行心意', title:'这一程，我们一起', description:'找路线、做攻略，和朋友分头准备一趟旅行。' },
  { key:'other', label:'小小心愿', title:'小心愿，也值得被记住', description:'把想做的事写下来，等一个愿意同行的人。' },
];
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
function text(value, name, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string') fail(400, `${name}格式不正确`);
  const s = value.trim();
  if ((required && !s) || Array.from(s).length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)) fail(400, `请填写${name}（最多${max}字）`);
  return s;
}
function requestKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{12,80}$/.test(value)) fail(400, '请求标识无效，请刷新后重试');
  return value;
}
function taskTitles(value) {
  if (!Array.isArray(value) || value.length < 2 || value.length > 5) fail(400, '请填写 2 至 5 件分工事项');
  const titles = value.map(title => text(title, '事项名称', 24, true));
  if (new Set(titles).size !== titles.length) fail(400, '分工事项不能重复');
  return titles;
}
function user(id) { return getDb().prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(id || 0); }
function named(id) { const u = user(id); return u ? (u.nickname || '同行好友') : '已注销用户'; }
function rowFor(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) fail(404, '心愿不存在或已失效');
  const w = getDb().prepare('SELECT w.* FROM wishes w JOIN users u ON u.id=w.owner_id WHERE w.token=? AND u.deleted_at IS NULL').get(token);
  if (!w) fail(404, '心愿不存在或已失效');
  return w;
}
function orderInfo(id) {
  const db = getDb();
  const en = db.prepare('SELECT * FROM enrollments WHERE id=?').get(id);
  const schedule = en && db.prepare('SELECT * FROM schedules WHERE id=?').get(en.schedule_id);
  const route = schedule && db.prepare('SELECT title FROM routes WHERE id=?').get(schedule.route_id);
  if (!en || !schedule) return null;
  const title = route?.title || schedule.organizer_name || '同行行程';
  const progress = payProgress(en);
  const cancelled = schedule.status === 'cancelled' || en.status === 'cancelled';
  return { title,startDate:schedule.start_date,payAmount:progress.payAmount,paidAmount:progress.paidAmount,
    remainAmount:progress.remainAmount,payStatus:en.pay_status,enrollmentStatus:en.status,cancelled,canPay:false };
}
function view(w, viewerId) {
  const db = getDb();
  const isOwner = Number(viewerId || 0) === w.owner_id;
  const isClaimant = Number(viewerId || 0) === w.claimed_by;
  const open = w.status === 'open' && !w.enrollment_id;
  const order = w.enrollment_id ? orderInfo(w.enrollment_id) : null;
  const tasks = db.prepare(`SELECT t.*,u.nickname,u.deleted_at FROM wish_tasks t
    LEFT JOIN users u ON u.id=t.claimed_by WHERE t.wish_id=? ORDER BY t.id`).all(w.id).map(t => {
    const isClaimant = !!viewerId && viewerId === t.claimed_by;
    const status = t.completed_at ? 'completed' : t.claimed_by ? 'claimed' : 'open';
    const canFinish = open && status === 'claimed' && isClaimant;
    const claimedByName = t.deleted_at ? '已注销用户' : t.claimed_by ? (t.nickname || '同行好友') : '';
    return { id:t.id, title:t.title, status, claimedByName, isClaimant,
      canClaim:!!viewerId && open && status === 'open', canRelease:canFinish, canComplete:canFinish };
  });
  const blessings = db.prepare('SELECT * FROM wish_blessings WHERE wish_id=? ORDER BY id DESC LIMIT 100').all(w.id).map(b => ({
    id:b.id,nickname:named(b.user_id),self:Number(viewerId || 0) === b.user_id,message:b.message,createdAt:b.created_at,
  }));
  const hasBlessed = !!viewerId && !!db.prepare('SELECT 1 FROM wish_blessings WHERE wish_id=? AND user_id=?').get(w.id,viewerId);
  return { token:w.token,kind:w.kind,title:w.title,recipientName:w.recipient_name,note:w.note,ownerName:named(w.owner_id),
    isOwner,isClaimant,claimedByName:w.claimed_by ? named(w.claimed_by) : '',
    claimStatus:w.claimed_by ? (w.completed_at ? 'completed' : 'claimed') : null,
    status:w.status,revision:w.revision,createdAt:w.created_at,completedAt:w.completed_at,
    paymentMode:w.enrollment_id ? 'enrollment' : tasks.length ? 'team' : 'claim',order,blessings,tasks,
    canClaim:!!viewerId && open && !w.enrollment_id && !tasks.length && !isOwner && !w.claimed_by,
    canRelease:!!viewerId && open && isClaimant,canComplete:!!viewerId && open && isClaimant,
    canClose:!!viewerId && isOwner && !w.enrollment_id && (tasks.length ? open : w.status !== 'closed'),canPay:false,
    canBless:!!viewerId && open && !hasBlessed,hasBlessed,
  };
}
function notify(w, recipient, action, task) {
  if (!user(recipient)) return;
  const copy = {
    claim:['心愿被认领了','有朋友愿意为你安排这份小美好，去看看吧。'],
    release:['心愿等待新的认领','朋友归还了这份认领，你可以重新邀请朋友安排。'],
    complete:['朋友已安排好','认领人已标记安排完成，记得和朋友确认具体安排。'],
    close:['心愿已关闭','发起人关闭了心愿，请与对方沟通已约定的安排。'],
    bless:['收到一份祝福','有朋友为你的心愿留下了一份心意。'],
    task_claim:['朋友接下了分工',`有朋友认领了「${task?.title}」。`],
    task_release:['一件事项等待认领',`朋友归还了「${task?.title}」，现在可以重新认领。`],
    task_complete:['一件事项办好了',`朋友已将「${task?.title}」标记为完成。`],
  }[action];
  pushUserNotice({userId:recipient,kind:'wish_'+action,title:copy[0],body:copy[1],href:'/m/wishes/'+w.token,
    refType:task ? 'wish_task' : 'wish',refId:task ? task.id : w.id});
}
function participate(w, id) {
  if (id !== w.owner_id) getDb().prepare('INSERT OR IGNORE INTO wish_participants(wish_id,user_id,created_at) VALUES(?,?,?)').run(w.id,id,new Date().toISOString());
}
async function create(ownerId, body = {}) {
  if (!body || Array.isArray(body) || typeof body !== 'object') fail(400, '请填写心愿内容');
  if (Object.keys(body).some(k => !['idempotencyKey','kind','title','recipientName','note','enrollmentId','tasks'].includes(k))) fail(400,'心愿不支持自定义收款或资金目标');
  const key = requestKey(body.idempotencyKey);
  if (!CATEGORIES.some(k => k.key === body.kind)) fail(400,'请选择心愿类型');
  const input = { kind:body.kind,title:text(body.title,'心愿标题',40,true),recipientName:text(body.recipientName,'心意对象',20),note:text(body.note,'心愿说明',240),enrollmentId:null };
  if (body.enrollmentId != null && body.enrollmentId !== '') {
    if (typeof body.enrollmentId !== 'number' || !Number.isSafeInteger(body.enrollmentId) || body.enrollmentId <= 0 || input.kind !== 'trip') fail(400,'请选择有效的本人行程订单');
    input.enrollmentId = body.enrollmentId;
  }
  if (body.tasks !== undefined) {
    if (input.enrollmentId) fail(400, '分工事项不能关联付款订单');
    input.tasks = taskTitles(body.tasks);
  }
  const canonical = JSON.stringify(input);
  await assertTexts(user(ownerId)?.wechat_openid, 2, [input.title,input.recipientName,input.note,...(input.tasks || [])]);
  return getDb().transaction(() => {
    const db = getDb();
    const old = db.prepare('SELECT * FROM wishes WHERE owner_id=? AND request_key=?').get(ownerId,key);
    if (old) { if (old.request_json !== canonical) fail(409,'这次提交内容已改变，请重新发起'); return view(old,ownerId); }
    if (!user(ownerId) || user(ownerId).is_virtual) fail(403,'当前账号不可发起心愿');
    if (db.prepare("SELECT COUNT(*) n FROM wishes WHERE owner_id=? AND created_at>=?").get(ownerId,new Date(Date.now()-86400000).toISOString()).n >= 20) fail(429,'今天发起的心愿较多，请明天再试');
    if (input.enrollmentId) fail(400, '新心愿不支持关联付款订单');
    const token = crypto.randomBytes(24).toString('base64url');
    const result = db.prepare('INSERT INTO wishes(token,owner_id,request_key,request_json,kind,title,recipient_name,note,enrollment_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(token,ownerId,key,canonical,input.kind,input.title,input.recipientName,input.note,input.enrollmentId,new Date().toISOString());
    if (input.tasks) {
      const insert = db.prepare('INSERT INTO wish_tasks(wish_id,title) VALUES(?,?)');
      for (const title of input.tasks) insert.run(result.lastInsertRowid,title);
    }
    return view(db.prepare('SELECT * FROM wishes WHERE id=?').get(result.lastInsertRowid),ownerId);
  }).immediate();
}
function list(viewerId, query = {}) {
  const limit = Math.min(50,Math.max(1,Number.parseInt(query.limit,10) || 30));
  let cursor = Number.MAX_SAFE_INTEGER;
  if (query.cursor != null && query.cursor !== '') {
    if (!/^\d+$/.test(String(query.cursor)) || !Number.isSafeInteger(Number(query.cursor)) || Number(query.cursor) <= 0) fail(400,'分页标识无效');
    cursor = Number(query.cursor);
  }
  if (query.tab && !['created','joined'].includes(query.tab)) fail(400,'心意簿分类无效');
  const joined = query.tab === 'joined';
  const condition = joined ? `w.owner_id!=@uid AND (EXISTS(SELECT 1 FROM wish_participants x WHERE x.wish_id=w.id AND x.user_id=@uid)
    OR EXISTS(SELECT 1 FROM payments p WHERE p.enrollment_id=w.enrollment_id AND p.user_id=@uid AND IFNULL(p.refund_of,0)=0 AND p.status IN ('success','refunded') AND IFNULL(p.scene,'')!='member'))` : 'w.owner_id=@uid';
  const rows = getDb().prepare(`SELECT w.* FROM wishes w JOIN users u ON u.id=w.owner_id AND u.deleted_at IS NULL WHERE w.id<@cursor AND ${condition} ORDER BY w.id DESC LIMIT @limit`).all({uid:viewerId,cursor,limit:limit+1});
  const items = rows.slice(0,limit);
  return { items:items.map(w=>view(w,viewerId)),hasMore:rows.length>limit,nextCursor:rows.length>limit ? String(items[items.length-1].id) : null };
}
function checkRevision(w, viewerId, revision) {
  if (!user(viewerId)) fail(401,'账号已注销');
  if (w.enrollment_id) fail(409, '历史订单心愿仅供查看');
  if (!Number.isSafeInteger(revision) || revision !== w.revision) fail(409,'心愿状态已变化，请刷新后再试');
}
function mutate(token, viewerId, action, revision) {
  return getDb().transaction(() => {
    const w = rowFor(token);
    checkRevision(w,viewerId,revision);
    const team = !!getDb().prepare('SELECT 1 FROM wish_tasks WHERE wish_id=?').get(w.id);
    if (action === 'close') {
      if (w.owner_id !== viewerId) fail(403,'只有发起人可以关闭心愿');
      if (w.status === 'closed' || (team && w.status !== 'open')) fail(409,'心愿已结束');
      getDb().prepare("UPDATE wishes SET status='closed',revision=revision+1 WHERE id=?").run(w.id);
    } else {
      if (team) fail(409,'请选择一件分工事项进行操作');
      if (w.status !== 'open') fail(409,'心愿已结束');
      if (action === 'claim') {
        if (viewerId === w.owner_id) fail(403,'不能认领自己发起的心愿');
        if (w.claimed_by) fail(409,'这份心意已被朋友认领');
        getDb().prepare('UPDATE wishes SET claimed_by=?,claimed_at=?,revision=revision+1 WHERE id=?').run(viewerId,new Date().toISOString(),w.id);
        participate(w,viewerId);
      } else {
        if (w.claimed_by !== viewerId) fail(403,'只有认领人可以操作');
        if (action === 'release') getDb().prepare('UPDATE wishes SET claimed_by=NULL,claimed_at=NULL,revision=revision+1 WHERE id=?').run(w.id);
        else if (action === 'complete') getDb().prepare("UPDATE wishes SET status='completed',completed_at=?,revision=revision+1 WHERE id=?").run(new Date().toISOString(),w.id);
        else fail(400,'操作无效');
      }
    }
    if (action === 'close') {
      if (w.claimed_by) notify(w,w.claimed_by,'close');
      const helpers = getDb().prepare('SELECT DISTINCT claimed_by FROM wish_tasks WHERE wish_id=? AND claimed_by!=?').all(w.id,viewerId);
      for (const helper of helpers) notify(w,helper.claimed_by,'close');
    } else notify(w,w.owner_id,action);
    return view(rowFor(token),viewerId);
  }).immediate();
}
function mutateTask(token, viewerId, taskId, action, body) {
  if (!['claim','release','complete'].includes(action)) fail(400,'操作无效');
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => k !== 'revision')) fail(400,'分工操作仅支持提交心愿版本');
  const db = getDb();
  return db.transaction(() => {
    const w = rowFor(token);
    checkRevision(w,viewerId,body.revision);
    if (w.status !== 'open') fail(409,'心愿已结束');
    const task = db.prepare('SELECT * FROM wish_tasks WHERE wish_id=? AND id=?').get(w.id,taskId);
    if (!task) fail(404,'分工事项不存在');
    if (task.completed_at) fail(409,'这件事项已完成');
    const now = new Date().toISOString();
    if (action === 'claim') {
      if (task.claimed_by) fail(409,'这件事项已被认领');
      db.prepare('UPDATE wish_tasks SET claimed_by=? WHERE id=?').run(viewerId,task.id);
      participate(w,viewerId);
    } else {
      if (task.claimed_by !== viewerId) fail(403,'只有这件事项的认领人可以操作');
      if (action === 'release') db.prepare('UPDATE wish_tasks SET claimed_by=NULL WHERE id=?').run(task.id);
      else db.prepare('UPDATE wish_tasks SET completed_at=? WHERE id=?').run(now,task.id);
    }
    const finished = action === 'complete' && !db.prepare('SELECT 1 FROM wish_tasks WHERE wish_id=? AND completed_at IS NULL').get(w.id);
    db.prepare('UPDATE wishes SET status=?,completed_at=?,revision=revision+1 WHERE id=?')
      .run(finished ? 'completed' : 'open',finished ? now : null,w.id);
    if (viewerId !== w.owner_id) notify(w,w.owner_id,'task_'+action,task);
    return view(rowFor(token),viewerId);
  }).immediate();
}
async function bless(token, viewerId, body = {}) {
  const key = requestKey(body.idempotencyKey);
  const message = text(body.message,'祝福',80,true);
  await assertTexts(user(viewerId)?.wechat_openid, 2, [message]);
  return getDb().transaction(() => {
    const w = rowFor(token), db = getDb();
    if (!user(viewerId)) fail(401,'账号已注销');
    if (w.enrollment_id) fail(409, '历史订单心愿仅供查看');
    const old = db.prepare('SELECT * FROM wish_blessings WHERE wish_id=? AND user_id=?').get(w.id,viewerId);
    if (old) {
      if (old.request_key !== key || old.message !== message) fail(409,'你已经送过祝福了');
      return view(w,viewerId);
    }
    if (w.status !== 'open') fail(409,'心愿已结束，不能继续留言');
    db.prepare('INSERT INTO wish_blessings(wish_id,user_id,request_key,message,created_at) VALUES(?,?,?,?,?)').run(w.id,viewerId,key,message,new Date().toISOString());
    participate(w,viewerId);
    if (viewerId !== w.owner_id) notify(w,w.owner_id,'bless');
    return view(w,viewerId);
  })();
}
function payment(token) {
  const w = rowFor(token);
  if (w.enrollment_id) fail(409, '历史订单心愿仅供查看');
  fail(400,'这份心愿无需付款');
}
module.exports = { CATEGORIES,create,list,detail:(token,uid)=>view(rowFor(token),uid),mutate,mutateTask,bless,payment };

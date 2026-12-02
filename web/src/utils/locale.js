import en from "./locale-en.json" with { type: "json" };
import tw from "./locale-tw.json" with { type: "json" };

const charMap = Object.create(null);
for (let i = 0; i < tw.chars.length; i += 2) charMap[tw.chars[i]] = tw.chars[i + 1];

const phrases = tw.phrases;
const mixedKeys = Object.keys(en)
  .filter((key) => key.length >= 4 && /[^\u4e00-\u9fff]/.test(key))
  .sort((a, b) => b.length - a.length);

function embedKeys(s) {
  let out = s;
  for (const key of mixedKeys) {
    if (out.includes(key)) out = out.split(key).join(en[key]);
  }
  return out;
}

export function translate(text, lang) {
  if (text == null) return "";
  const s = String(text);
  if (!lang || lang === "zh") return s;
  if (!/[\u4e00-\u9fff]/.test(s)) return s;
  if (lang === "tw") return toTw(s);
  return toEn(s);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function wholeCount(s) {
  const core = s.trim();
  const date = core.match(/^(\d{1,2})月(\d{1,2})日 (周[一二三四五六日])( \d{2}:\d{2})?$/);
  if (date && MONTHS[Number(date[1]) - 1]) return s.replace(core, `${MONTHS[Number(date[1]) - 1]} ${date[2]}, ${en[date[3]]}${date[4] || ""}`);
  const remaining = core.match(/^余\s*(\d+)\s*位$/);
  if (remaining) return s.replace(core, `${remaining[1]} ${remaining[1] === "1" ? "spot" : "spots"} left`);
  const forming = core.match(/^还差\s*(\d+)\s*人成局$/);
  if (forming) return s.replace(core, `${forming[1]} more to form a group`);
  let m = core.match(/^还缺\s*(\d+)\s*人$/);
  if (m) return s.replace(core, `${m[1]} seats left`);
  m = core.match(/^(\d+)\s*团$/);
  if (m) return s.replace(core, `${m[1]} trips`);
  m = core.match(/^(\d+)\s*人$/);
  if (m) return s.replace(core, `${m[1]} people`);
  m = core.match(/^(\d+)\s*日$/);
  if (m) return s.replace(core, `${m[1]}-day`);
  m = core.match(/^(\d+)\s*月$/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return s.replace(core, MONTHS[n - 1]);
  }
  m = core.match(/^(\d+)\s*分钟前$/);
  if (m) return s.replace(core, `${m[1]} min ago`);
  m = core.match(/^(\d+)\s*小时前$/);
  if (m) return s.replace(core, `${m[1]} hr ago`);
  m = core.match(/^(\d+)\s*天前$/);
  if (m) return s.replace(core, `${m[1]} days ago`);
  m = core.match(/^(\d+)\s*张明天到期$/);
  if (m) return s.replace(core, `${m[1]} expire tomorrow`);
  m = core.match(/^(\d+)\s*张即将到期$/);
  if (m) return s.replace(core, `${m[1]} expiring soon`);
  m = core.match(/^(\d+)\s*条未读$/);
  if (m) return s.replace(core, `${m[1]} unread`);
  return null;
}

function phrasePatterns(s) {
  return s
    .replace(/还缺\s*(\d+)\s*人/g, "$1 seats left")
    .replace(/余\s*(\d+)\s*座/g, "$1 seats left")
    .replace(/余\s*(\d+)\s*人/g, "$1 people left")
    .replace(/(\d+)\s*人已上车/g, "$1 aboard")
    .replace(/(\d+)\s*人已报名/g, "$1 signed up");
}

function toEn(s) {
  const core = s.trim();
  if (Object.prototype.hasOwnProperty.call(en, core)) return s.split(core).join(en[core]);
  const counted = wholeCount(s);
  if (counted != null) return counted;
  const patterned = phrasePatterns(embedKeys(s));
  return patterned.replace(/[\u4e00-\u9fff]+/g, (run, offset, whole) => {
    if (!Object.prototype.hasOwnProperty.call(en, run)) return run;
    if (run.length === 1 && (patterned.match(/[\u4e00-\u9fff]/g) || []).length > 1) return run;
    const prev = offset > 0 ? whole.charAt(offset - 1) : "";
    const word = en[run];
    if (/[0-9]/.test(prev) && word.charAt(0) !== " " && !/^[-·/]/.test(word)) return " " + word;
    return word;
  });
}

function toTw(s) {
  let out = s;
  for (const pair of phrases) {
    if (out.includes(pair[0])) out = out.split(pair[0]).join(pair[1]);
  }
  let next = "";
  for (const ch of out) next += charMap[ch] || ch;
  return next;
}

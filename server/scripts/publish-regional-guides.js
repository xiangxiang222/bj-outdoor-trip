// Run from the deployed checkout. Without --publish, only the dossier and covers are read.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const config = require("../src/config");

const dossier = path.resolve(__dirname, "../../route-drafts/2026-12-beijing-region");
const slugs = [
  "tongzhou-grand-canal-and-city-library",
  "haidian-national-botanical-garden",
  "chengde-palace-and-lakes",
  "baoding-yamen-lotus-garden",
  "tianjin-wudadao-haihe-architecture",
];
const categories = { 人文: "文化", 自然: "山水", 文化: "文化", 城市漫步: "文化" };

function textBlock(body) {
  return { type: "text", body };
}

function requireText(value, label, max = Infinity) {
  assert(typeof value === "string" && value.trim() && value.length <= max, `无效的${label}`);
}

function requireUrl(value) {
  assert.equal(new URL(value).protocol, "https:", `无效的资料网址 ${value}`);
}

function prepareGuide(guide) {
  for (const key of ["transport", "admission", "booking", "season", "safety"]) requireText(guide[key], key);
  requireText(guide.title, "标题", 40);
  requireText(guide.subtitle, "副标题", 40);
  requireText(guide.region, "地区", 60);
  assert.equal(guide.days, 1);
  assert(Object.hasOwn(categories, guide.category));
  assert(guide.stops.length && guide.stops.length <= 6);
  assert(guide.itinerary.length && guide.itinerary.length <= 16);
  assert(guide.tags.length < 8);

  const stopTexts = guide.stops.map((stop) => {
    for (const key of ["name", "location", "visit", "access"]) requireText(stop[key], key);
    return [stop.name, stop.location, stop.visit, stop.access].join("\n");
  });
  const itinerary = guide.itinerary.map(({ period, detail }) => {
    requireText(period, "行程时段", 40);
    requireText(detail, "行程内容", 500);
    return { title: period, detail };
  });
  const tags = ["自助游览", ...guide.tags];
  for (const tag of tags) requireText(tag, "标签", 12);
  const description = [guide.subtitle, ...stopTexts, guide.transport].join("\n\n");
  const notices = [guide.booking, guide.season, guide.safety].join("\n\n");
  requireText(description, "介绍", 4000);
  requireText(notices, "提示", 1000);
  requireText(guide.admission, "费用", 1000);
  const { image } = guide;
  const name = `${guide.slug}.jpg`;
  assert.equal(image.path, `photos/${name}`);
  const cover = `/static/photos/${name}`;
  const original = fs.readFileSync(path.join(dossier, image.path));
  assert.equal(original.readUInt16BE(0), 0xffd8);
  assert(original.equals(fs.readFileSync(path.join(config.publicDir, cover))), `封面与原稿不符 ${name}`);
  for (const key of ["title", "author", "license", "changes"]) requireText(image[key], key);
  requireUrl(image.sourceUrl);
  requireUrl(image.licenseUrl);
  assert(guide.sources.length > 0);
  const references = guide.sources.map(({ title, url, asOf }) => {
    requireText(title, "资料来源");
    requireUrl(url);
    assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/);
    return `${title}（核对日期 ${asOf}）\n${url}`;
  });

  const story = [
    textBlock(guide.stops.map((stop) => stop.name).join(" → ")),
    ...stopTexts.map(textBlock),
    textBlock(`交通\n${guide.transport}`),
    textBlock(`官方资料\n${references.join("\n\n")}`),
    textBlock(`封面摄影\n${image.title} · ${image.author}\n${image.sourceUrl}\n${image.license}\n${image.licenseUrl}\n${image.changes}`),
  ];
  return {
    body: {
      title: guide.title, subtitle: guide.subtitle, region: guide.region, days: guide.days,
      category: categories[guide.category], season: "四季（开放安排见出行提示）", tags, cover,
      description, highlights: guide.stops.map((stop) => stop.name), itinerary, notices,
      feeInclude: "自主游览，门票与交通按个人行程另行安排。",
      feeExclude: guide.admission,
      sourceKey: `field-guide:${guide.slug}`, sourceUrl: guide.sources[0].url,
    },
    story,
  };
}

function readGuides() {
  const all = ["beijing", "hebei", "tianjin"].flatMap((region) =>
    JSON.parse(fs.readFileSync(path.join(dossier, `${region}.json`), "utf8"))
  );
  assert.deepEqual(all.map((guide) => guide.slug).sort(), [...slugs].sort(), "本批仅发布已审核的五条线路");
  assert.equal(new Set(all.map((guide) => guide.title)).size, slugs.length, "标题重复");
  return all.map(prepareGuide);
}

async function publish(guides) {
  // The running service handles translation after commit. Keep this CLI's isolated
  // database connection free of background work during the publication transaction.
  process.env.ROUTE_I18N_AUTO = "0";
  const { getDb } = require("../src/db");
  const { ingestRoute } = require("../src/services/route-bot");
  const { reviewApply } = require("../src/services/route-apply");
  const db = getDb();
  const lookup = db.prepare("SELECT * FROM routes WHERE title=? OR source_key=?");
  const setStory = db.prepare(`UPDATE routes SET story_json=?, gallery_json=?, auto_official_trips=0,
    min_group_size=NULL, distance_km=NULL WHERE id=? AND source_key=? AND review_status='pending'`);
  const results = [];

  // ingestRoute is async. Hold the write lock on this dedicated CLI connection so
  // competing publications and the schedule daemon see only fully approved guides.
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const { body, story } of guides) {
      const existing = lookup.all(body.title, body.sourceKey);
      if (existing.length) {
        const [row] = existing;
        assert(existing.length === 1 && row.title === body.title && row.source === "bot" &&
          row.source_key === body.sourceKey && row.source_url === body.sourceUrl,
          `标题或来源键已被其他线路占用：${body.title}`);
        assert(row.review_status === "approved" && row.status === "on" && row.auto_official_trips === 0,
          `已有线路状态已改变，请在后台核对：${body.title}`);
        results.push({ id: row.id, title: row.title, result: "已上线" });
        continue;
      }
      const draft = await ingestRoute(body);
      const updated = setStory.run(JSON.stringify(story), JSON.stringify([body.cover]), draft.id, body.sourceKey);
      assert.equal(updated.changes, 1, "待审核线路状态异常");
      reviewApply(draft.id, { action: "approve", note: "已核对官方资料及封面授权，作为自助游览线路发布。" });
      results.push({ id: draft.id, title: body.title, result: "本次上线" });
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  assert(!args.length || (args.length === 1 && args[0] === "--publish"), "用法：node server/scripts/publish-regional-guides.js [--publish]");
  const guides = readGuides();
  const results = args.length ? await publish(guides) : guides.map(({ body }) => ({ title: body.title, result: "资料校验通过" }));
  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

// Run from the deployed checkout. With no flags, validate the dossier and images.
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

function textBlock(body, role) {
  return role ? { type: "text", body, role } : { type: "text", body };
}

function requireText(value, label, max = Infinity) {
  assert(typeof value === "string" && value.trim() && value.length <= max, `无效的${label}`);
}

function requireUrl(value) {
  assert.equal(new URL(value).protocol, "https:", `无效的资料网址 ${value}`);
}

function preparePhoto(guide, image) {
  const name = path.basename(image.path);
  assert.equal(image.path, `photos/${name}`);
  assert.match(name, /^[a-z0-9-]+\.jpg$/);
  assert(name === `${guide.slug}.jpg` || name.startsWith(`${guide.slug}-`), `图片名与线路不符 ${name}`);
  const url = `/static/photos/${name}`;
  const original = fs.readFileSync(path.join(dossier, image.path));
  assert(original.length > 1000 && original.readUInt16BE(0) === 0xffd8, `无效的 JPEG 图片 ${name}`);
  assert(original.equals(fs.readFileSync(path.join(config.publicDir, url))), `网站图片与原稿不符 ${name}`);
  for (const key of ["title", "author", "license", "changes"]) requireText(image[key], key);
  requireUrl(image.sourceUrl);
  requireUrl(image.licenseUrl);
  return { ...image, name, url };
}

function prepareGuide(guide) {
  for (const key of ["transport", "admission", "booking", "season", "safety"]) requireText(guide[key], key);
  requireText(guide.title, "标题", 40);
  requireText(guide.subtitle, "副标题", 40);
  requireText(guide.region, "地区", 60);
  assert.equal(guide.days, 1);
  assert(Object.hasOwn(categories, guide.category));
  assert(guide.stops.length && guide.stops.length <= 6);
  assert(guide.itinerary.length >= 7 && guide.itinerary.length <= 16);
  assert(guide.tags.length < 8);
  assert(guide.overview.length >= 2 && guide.overview.length <= 3);
  for (const paragraph of guide.overview) requireText(paragraph, "线路概览", 300);
  assert(guide.highlights.length >= 4 && guide.highlights.length <= 6);
  for (const item of guide.highlights) requireText(item, "线路亮点", 80);
  requireText(guide.alternative, "备选走法", 500);
  if (guide.prepare) requireText(guide.prepare, "行前准备", 350);

  assert.equal(guide.image.path, `photos/${guide.slug}.jpg`);
  const cover = preparePhoto(guide, guide.image);
  const photos = guide.photos.map((image) => {
    requireText(image.caption, "实景配图说明", 120);
    return preparePhoto(guide, image);
  });
  assert(photos.length >= 6 && photos.length <= 14);
  const byName = new Map([cover, ...photos].map((photo) => [photo.name, photo]));
  assert.equal(byName.size, photos.length + 1, "存在重复配图");
  const photoOf = (name) => {
    assert(byName.has(name), `无效的配图引用 ${name}`);
    return byName.get(name);
  };

  const storyPhotos = new Set();
  const stopTexts = guide.stops.map((stop) => {
    for (const key of ["name", "location", "visit", "access"]) requireText(stop[key], key);
    assert((stop.photos || []).length <= 2, `游览点配图过多 ${stop.name}`);
    const pictures = (stop.photos || []).map((name) => {
      assert(name !== cover.name && !storyPhotos.has(name), `正文重复配图 ${name}`);
      storyPhotos.add(name);
      const { url, caption } = photoOf(name);
      return { type: "image", url, caption };
    });
    const text = [stop.name, stop.location, stop.visit, stop.access].join("\n");
    return { text, pictures };
  });
  assert(storyPhotos.size >= 4 && storyPhotos.size <= 6, "正文需有 4–6 张独立的游览点配图");
  const itinerary = guide.itinerary.map(({ period, title, detail, photo }) => {
    requireText(period, "行程时段", 20);
    requireText(title, "行程地点", 40);
    requireText(detail, "行程内容", 500);
    return { time: period, title, detail, photo: photo ? photoOf(photo).url : "" };
  });
  assert(new Set(itinerary.map((item) => item.photo).filter(Boolean)).size >= 3, "行程需有至少 3 张定位配图");
  const tags = ["自助游览", ...guide.tags];
  for (const tag of tags) requireText(tag, "标签", 12);
  const description = [
    ...guide.overview, ...stopTexts.map(({ text }) => text), guide.transport, guide.alternative,
  ].join("\n\n");
  const notices = [guide.booking, guide.season, guide.safety].join("\n\n");
  requireText(description, "介绍", 4000);
  requireText(notices, "提示", 1000);
  requireText(guide.admission, "费用", 1000);
  assert(guide.sources.length > 0);
  const references = guide.sources.map(({ title, url, asOf }) => {
    requireText(title, "资料来源");
    requireUrl(url);
    assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/);
    return `${title}（核对日期 ${asOf}）\n${url}`;
  });
  const credits = [cover, ...photos].map((image) => [
    `${image.title} · ${image.author}`, image.sourceUrl, image.license, image.licenseUrl, image.changes,
    ...(image.caption ? [image.caption] : []),
  ].join("\n"));

  const story = [
    ...guide.overview.map((paragraph) => textBlock(paragraph)),
    textBlock(guide.stops.map((stop) => stop.name).join(" → ")),
    ...stopTexts.flatMap(({ text, pictures }) => [textBlock(text, "stop"), ...pictures]),
    textBlock(`交通\n${guide.transport}`),
    textBlock(`备选走法\n${guide.alternative}`),
    ...(guide.prepare ? [textBlock(`出发前准备\n${guide.prepare}`)] : []),
    textBlock(`官方资料\n${references.join("\n\n")}`, "references"),
    textBlock(`实景照片署名与许可\n${credits.join("\n\n")}`, "references"),
  ];
  return {
    body: {
      title: guide.title, subtitle: guide.subtitle, region: guide.region, days: guide.days,
      category: categories[guide.category], season: "四季（开放安排见出行提示）", tags, cover: cover.url,
      description, highlights: guide.highlights, itinerary, notices,
      feeInclude: "自主游览，门票与交通按个人行程另行安排。",
      feeExclude: guide.admission,
      sourceKey: `field-guide:${guide.slug}`, sourceUrl: guide.sources[0].url,
    },
    gallery: [cover, ...photos].map(({ url }) => url),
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

async function publish(guides, refresh) {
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
  const updateGuide = db.prepare(`UPDATE routes SET subtitle=@subtitle, tags_json=@tags_json,
    description=@description, story_json=@story_json, highlights_json=@highlights_json,
    itinerary_json=@itinerary_json, fee_include=@feeInclude, fee_exclude=@feeExclude, notices=@notices,
    cover=@cover, gallery_json=@gallery_json, source_url=@sourceUrl WHERE id=@id AND source_key=@sourceKey`);
  const tripData = db.prepare(`SELECT EXISTS(SELECT 1 FROM schedules WHERE route_id=@id)
    OR EXISTS(SELECT 1 FROM route_price_tiers WHERE route_id=@id)
    OR EXISTS(SELECT 1 FROM route_buses WHERE route_id=@id) AS present`);
  const results = [];

  // ingestRoute is async. Hold the write lock on this dedicated CLI connection so
  // competing publications and the schedule daemon see only fully approved guides.
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const { body, story, gallery } of guides) {
      const existing = lookup.all(body.title, body.sourceKey);
      if (existing.length) {
        const [row] = existing;
        assert(existing.length === 1 && row.title === body.title && row.source === "bot" &&
          row.source_key === body.sourceKey,
          `标题或来源键已被其他线路占用：${body.title}`);
        assert(row.review_status === "approved" && row.status === "on" && row.auto_official_trips === 0,
          `已有线路状态已改变，请在后台核对：${body.title}`);
        if (refresh) {
          assert(!tripData.get({ id: row.id }).present && JSON.parse(row.meetup_json || "[]").length === 0,
            `已有团期或报价，请在后台核对：${body.title}`);
          const updated = updateGuide.run({
            ...body, id: row.id, tags_json: JSON.stringify(body.tags), story_json: JSON.stringify(story),
            highlights_json: JSON.stringify(body.highlights), itinerary_json: JSON.stringify(body.itinerary),
            gallery_json: JSON.stringify(gallery),
          });
          assert.equal(updated.changes, 1, `未能更新线路 ${body.title}`);
        }
        results.push({ id: row.id, title: body.title, result: refresh ? "原线路已更新" : "已上线" });
        continue;
      }
      assert(!refresh, `没有可更新的正式线路：${body.title}`);
      const draft = await ingestRoute(body);
      const updated = setStory.run(JSON.stringify(story), JSON.stringify(gallery), draft.id, body.sourceKey);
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
  assert(!args.length || (args.length === 1 && ["--publish", "--refresh"].includes(args[0])),
    "用法：node server/scripts/publish-regional-guides.js [--publish|--refresh]");
  const guides = readGuides();
  const results = args.length ? await publish(guides, args[0] === "--refresh")
    : guides.map(({ body, gallery }) => ({ title: body.title, photos: gallery.length, steps: body.itinerary.length, result: "资料校验通过" }));
  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

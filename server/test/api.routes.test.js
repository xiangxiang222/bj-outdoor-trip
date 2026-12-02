const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { harness, loginUser, auth } = require("./http");

describe("routes and schedules API", () => {
  let agent;
  let seed;

  beforeEach(() => {
    ({ agent, seed } = harness());
  });

  it("lists buses and guides", async () => {
    const buses = await agent.get("/api/buses").expect(200);
    assert.ok(buses.body.data.some((b) => b.id === "coaster10"));
    const guides = await agent.get("/api/guides").expect(200);
    const peak = guides.body.data.find((g) => g.name === "林晓峰");
    assert.ok(peak);
    assert.ok(peak.bio);
    assert.equal(peak.phone, undefined);
    assert.ok(peak.languages);
    const detail = await agent.get(`/api/guides/${peak.id}`).expect(200);
    assert.equal(detail.body.data.name, "林晓峰");
    assert.ok(Array.isArray(detail.body.data.upcoming));
    assert.equal(typeof detail.body.data.tripCount, "number");
    await agent.get("/api/guides/99999").expect(404);
  });

  it("hides an off route from the catalog and from public trip dates", async () => {
    const { getDb } = require("../src/db");
    getDb().prepare("UPDATE routes SET status='off' WHERE id=?").run(seed.routeId);
    const listed = await agent.get("/api/routes").expect(200);
    assert.equal(listed.body.data.length, 0);
    await agent.get(`/api/routes/${seed.routeId}`).expect(404);
    const trips = await agent.get("/api/schedules?channel=trip").expect(200);
    assert.equal(trips.body.data.some((row) => Number(row.routeId) === Number(seed.routeId)), false);
  });

  it("filters routes by days and keyword", async () => {
    const all = await agent.get("/api/routes").expect(200);
    assert.equal(all.body.data.length, 1);
    const byDay = await agent.get("/api/routes?days=1").expect(200);
    assert.equal(byDay.body.data.length, 1);
    const none = await agent.get("/api/routes?days=5").expect(200);
    assert.equal(none.body.data.length, 0);
    const q = await agent.get("/api/routes?q=慕田峪").expect(200);
    assert.equal(q.body.data[0].code, "R01");
    const cat = await agent.get("/api/routes?category=长城&difficulty=休闲").expect(200);
    assert.equal(cat.body.data.length, 1);
  });

  it("publishes a self-guided itinerary without inventing fares, refunds or departures", async () => {
    const id = Number(seed.db.prepare(
      "INSERT INTO routes(code,title,source_key,status) VALUES (?,?,?,'on')"
    ).run("GUIDE", "运河自助游", "field-guide:canal").lastInsertRowid);
    const list = (await agent.get("/api/routes").expect(200)).body.data;
    const card = list.find(route => route.id === id);
    assert.equal(card.selfGuided, true);
    assert.equal(card.memberFromPrice, undefined);
    assert.equal(card.studentFromPrice, undefined);
    assert.equal(list.find(route => route.id === seed.routeId).selfGuided, false);
    const detail = (await agent.get(`/api/routes/${id}`).expect(200)).body.data;
    assert.equal(detail.selfGuided, true);
    assert.deepEqual(detail.priceTiers, []);
    assert.deepEqual(detail.schedules, []);
    assert.equal(detail.refundPolicy, null);
  });

  it("filters coastal inspiration by its category rather than a sea character in another route's region or title", async () => {
    const insert = seed.db.prepare("INSERT INTO routes (code,title,category,region,tags_json,status) VALUES (?,?,?,?,?,'on')");
    const coastId = Number(insert.run("CAT-SEA", "北戴河海边漫步", "海滨", "秦皇岛", "[]").lastInsertRowid);
    const mountainId = Number(insert.run("CAT-MOUNTAIN", "凤凰岭登山", "登山", "北京海淀", "[]").lastInsertRowid);
    const cultureId = Number(insert.run("CAT-CULTURE", "山海文化展馆", "文化", "北京", "[]").lastInsertRowid);

    const keyword = await agent.get("/api/routes?q=海").expect(200);
    const keywordIds = keyword.body.data.map((route) => route.id);
    assert.ok(keywordIds.includes(coastId));
    assert.ok(keywordIds.includes(mountainId));
    assert.ok(keywordIds.includes(cultureId));

    const coastal = await agent.get("/api/routes?category=海滨").expect(200);
    assert.deepEqual(coastal.body.data.map((route) => route.id), [coastId]);
    const mountain = await agent.get("/api/routes?category=登山").expect(200);
    assert.deepEqual(mountain.body.data.map((route) => route.id), [mountainId]);
  });

  it("combines an inspiration category with keyword, duration and play filters", async () => {
    const insert = seed.db.prepare("INSERT INTO routes (code,title,category,days,tags_json,status) VALUES (?,?,?,?,?,'on')");
    const wantedId = Number(insert.run("CAT-MATCH", "北戴河亲子两日游", "海滨", 2, JSON.stringify(["亲子"])).lastInsertRowid);
    insert.run("CAT-DAY", "北戴河亲子一日游", "海滨", 1, JSON.stringify(["亲子"]));
    insert.run("CAT-KEYWORD", "青岛亲子两日游", "海滨", 2, JSON.stringify(["亲子"]));
    insert.run("CAT-TAG", "北戴河摄影两日游", "海滨", 2, JSON.stringify(["摄影"]));
    insert.run("CAT-OTHER", "北戴河亲子登山两日游", "登山", 2, JSON.stringify(["亲子"]));

    const response = await agent.get("/api/routes?category=海滨&q=北戴河&days=2&tag=亲子").expect(200);
    assert.deepEqual(response.body.data.map((route) => route.id), [wantedId]);
  });

  it("returns route detail, 404, and favored flag", async () => {
    await agent.get("/api/routes/99999").expect(404);
    const token = await loginUser(agent);
    await agent.post(`/api/favorites/${seed.routeId}`).set(auth(token)).expect(200);
    const detail = await agent.get(`/api/routes/${seed.routeId}`).set(auth(token)).expect(200);
    assert.equal(detail.body.data.favored, true);
    assert.ok(detail.body.data.priceTiers.length >= 1);
    assert.ok(detail.body.data.schedules.length >= 1);
    assert.ok(detail.body.data.story.some((b) => b.type === "text" && b.body === "介绍"));
    assert.ok(detail.body.data.story.some((b) => b.type === "image"));
  });

  it("lists and details schedules with masked chain names", async () => {
    const list = await agent.get("/api/schedules").expect(200);
    assert.ok(list.body.data.length >= 2);
    const byRoute = await agent.get(`/api/schedules?routeId=${seed.routeId}`).expect(200);
    assert.ok(byRoute.body.data.every((s) => s.routeId === seed.routeId));
    const company = await agent.get("/api/schedules?organizerType=company").expect(200);
    assert.equal(company.body.data.every((s) => s.organizerType === "company"), true);
    const token = await loginUser(agent);
    await agent.post("/api/enroll").set(auth(token)).send({
      scheduleId: seed.individualScheduleId,
      travelerName: "林北野",
      travelerPhone: "13800138000",
      idCard: "110101199205121219",
      emergencyName: "紧急联系人",
      emergencyPhone: "13700000002",
      waiverAccepted: true,
      healthOk: true,
    });
    const detail = await agent.get(`/api/schedules/${seed.individualScheduleId}`).expect(200);
    assert.equal(detail.body.data.chain[0].name, "林**");
    await agent.get("/api/schedules/99999").expect(404);
  });

  it("share token redirects; invalid token 404", async () => {
    const res = await agent.get("/api/share/shareind01").redirects(0);
    assert.equal(res.status, 302);
    assert.match(res.headers.location, /\/m\/schedule\//);
    const withRef = await agent.get("/api/share/shareind01?ref=BX1").redirects(0);
    assert.equal(withRef.status, 302);
    assert.match(withRef.headers.location, /ref=BX1/);
    await agent.get("/api/share/no-such-token").expect(404);
  });

  it("creates individual and company schedules", async () => {
    const token = await loginUser(agent);
    await agent.post("/api/schedules").set(auth(token)).send({}).expect(400);
    const ok = await agent
      .post("/api/schedules")
      .set(auth(token))
      .send({
        routeId: seed.routeId,
        startDate: "2099-08-01",
        busTypeId: "coaster10",
        organizerType: "individual",
        meetupPoint: "东直门东方银座C口",
      })
      .expect(200);
    assert.equal(ok.body.data.status, "recruiting");
    assert.equal(ok.body.data.maxSeats, 10);

    const companyToken = await loginUser(agent, "13900139000");
    const company = await agent
      .post("/api/schedules")
      .set(auth(companyToken))
      .send({
        routeId: seed.routeId,
        startDate: "2099-09-01",
        busTypeId: "bus30",
        organizerType: "company",
      })
      .expect(200);
    assert.equal(company.body.data.organizerType, "company");

    const noCompany = await agent
      .post("/api/schedules")
      .set(auth(token))
      .send({
        routeId: seed.routeId,
        startDate: "2099-10-01",
        busTypeId: "bus30",
        organizerType: "company",
      });
    assert.equal(noCompany.status, 400);

    const noSchool = await agent
      .post("/api/schedules")
      .set(auth(token))
      .send({
        routeId: seed.routeId,
        startDate: "2099-11-01",
        busTypeId: "bus30",
        organizerType: "campus",
      });
    assert.equal(noSchool.status, 400);

    const campus = await agent
      .post("/api/schedules")
      .set(auth(token))
      .send({
        routeId: seed.routeId,
        startDate: "2099-12-01",
        busTypeId: "bus30",
        organizerType: "campus",
        companyName: "北京大学",
      })
      .expect(200);
    assert.equal(campus.body.data.organizerType, "campus");
    assert.equal(campus.body.data.companyName, "北京大学");
  });

  it("returns poster qr", async () => {
    const fs = require("fs");
    const path = require("path");
    const config = require("../src/config");
    const dir = path.join(config.publicDir, "static", "photos");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "wall1.jpg"),
      Buffer.from(
        "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
        "base64"
      )
    );
    const res = await agent.get(`/api/schedules/${seed.individualScheduleId}/poster`).expect(200);
    assert.match(res.body.data.qr, /^data:image\/png;base64,/);
    assert.match(res.body.data.url, /\/m\/schedule\//);
    assert.match(res.body.data.posterSvg, /svg/);
    assert.match(res.body.data.posterSvg, /href="data:image\/jpeg;base64,/);
    assert.match(res.body.data.facts.coverEmbed, /^data:image\/jpeg;base64,/);
    assert.match(res.body.data.facts.cover, /\/static\/photos\/wall1\.jpg/);
    assert.match(res.body.data.shareTitle, /立即报名|免费/);
    assert.equal(res.body.data.referralCode, "");
    const token = await loginUser(agent);
    const mine = await agent.get(`/api/schedules/${seed.individualScheduleId}/poster`).set(auth(token)).expect(200);
    assert.ok(mine.body.data.referralCode);
    assert.match(mine.body.data.url, new RegExp(`ref=${mine.body.data.referralCode}`));
    assert.match(mine.body.data.mpPath, /ref=/);
    await agent.get("/api/schedules/99999/poster").expect(404);
  });
});

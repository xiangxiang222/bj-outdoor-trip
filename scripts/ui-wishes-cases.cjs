const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

module.exports = async function wishesCases({ test, pageFor, goto, db, seed, origin, userToken, output }) {
  const { signUser } = require('../server/src/middleware/auth');
  const headers = { authorization:'Bearer '+userToken, 'content-type':'application/json' };
  const tasks = ['选公园', '准备餐食', '记录照片'];
  const teamTitle = '周末奥森野餐';
  const detailPath = token => '/m/wishes/' + token;
  const paymentCount = () => db.prepare('SELECT COUNT(*) AS n FROM payments').get().n;
  const taskRows = page => page.locator('.wish-team-panel .wish-tasks li');
  const screenshot = (page, name) => page.screenshot({ path:path.join(output, name + '.png'), fullPage:true });
  let sample;

  async function create(body = {}) {
    const response = await fetch(origin + '/api/wishes', {
      method:'POST', headers,
      body:JSON.stringify({ idempotencyKey:randomUUID(), kind:'drink', title:'周末的一杯咖啡', ...body }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    return (await response.json()).data;
  }

  async function friendPage(id = seed.companyUserId) {
    const page = await pageFor('guest');
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    await page.addInitScript(token => localStorage.setItem('bj_token', token), signUser(user));
    return page;
  }

  async function confirm(page, button) {
    await button.click();
    const dialog = page.locator('dialog.wish-confirm');
    await dialog.locator('.wish-primary').click();
    await dialog.waitFor({ state:'hidden' });
  }

  await test('two friends create, share, return and finish the individual jobs on a picnic checklist', async () => {
    const owner = await pageFor();
    const friend = await friendPage();
    const otherId = Number(db.prepare('INSERT INTO users(nickname) VALUES(?)').run('野餐摄影师').lastInsertRowid);
    const other = await friendPage(otherId);
    try {
      const before = paymentCount();
      await goto(owner, '/m/activities');
      await owner.locator('.activity-wish-entry').click();
      await owner.locator('[data-scene=picnic]').click();
      await owner.locator('#wish-title').fill(teamTitle);
      const editor = owner.locator('.wish-edit-row input');
      assert.equal(await editor.count(), tasks.length);
      for (let i = 0; i < tasks.length; i++) await editor.nth(i).fill(tasks[i]);
      await owner.locator('.wish-create-submit').click();
      await owner.locator('.wish-team-panel').waitFor();
      const token = new URL(owner.url()).pathname.split('/').pop();
      assert.ok(await owner.locator('.wish-share').isVisible());
      assert.deepEqual(await taskRows(owner).locator('strong').allTextContents(), tasks);
      assert.equal(await owner.locator('.wish-pay').count(), 0);
      sample = token;

      const url = detailPath(token);
      await goto(friend, url);
      await confirm(friend, taskRows(friend).nth(0).locator('.task-claim'));
      await confirm(friend, taskRows(friend).nth(0).locator('.task-release'));
      await confirm(friend, taskRows(friend).nth(0).locator('.task-claim'));
      await confirm(friend, taskRows(friend).nth(0).locator('.task-complete'));
      assert.equal(await friend.locator('.wish-ended-note').count(), 0);

      await goto(other, url);
      await confirm(other, taskRows(other).nth(1).locator('.task-claim'));
      await confirm(other, taskRows(other).nth(2).locator('.task-claim'));
      await screenshot(other, 'wish-team-claimed');
      await confirm(other, taskRows(other).nth(1).locator('.task-complete'));
      await confirm(other, taskRows(other).nth(2).locator('.task-complete'));
      await other.locator('.wish-ended-note').waitFor();
      assert.equal(await other.locator('.wish-tasks li[data-status=completed]').count(), tasks.length);
      assert.equal(await other.locator('.task-claim,.task-complete,.task-release').count(), 0);
      const stored = db.prepare('SELECT t.claimed_by, t.completed_at FROM wish_tasks t JOIN wishes w ON t.wish_id=w.id WHERE w.token=? ORDER BY t.id').all(token);
      assert.deepEqual(stored.map(t => t.claimed_by), [seed.companyUserId, otherId, otherId]);
      assert.ok(stored.every(t => t.completed_at));
      for (const page of [friend, other]) {
        await goto(page, '/m/wishes');
        await page.locator('[data-tab=joined]').click();
        await page.locator('.wish-list-card').filter({ hasText:teamTitle }).click();
        await page.locator('.wish-ended-note').waitFor();
        assert.equal(new URL(page.url()).pathname, url);
      }
      assert.equal(paymentCount(), before);
    } finally {
      await Promise.all([owner.close(), friend.close(), other.close()]);
    }
  });

  await test('the owner can close an unfinished checklist and retain its history', async () => {
    const wish = await create({ kind:'meal', title:'周五下班聚餐', tasks:['约时间','选餐厅'] });
    const friend = await friendPage();
    const owner = await pageFor();
    try {
      const url = detailPath(wish.token);
      await goto(friend, url);
      await confirm(friend, taskRows(friend).nth(1).locator('.task-claim'));
      await goto(owner, url);
      await confirm(owner, owner.locator('.wish-close'));
      await owner.locator('.wish-ended-note').waitFor();
      await goto(friend, url);
      await friend.locator('.wish-ended-note').waitFor();
      assert.equal(await friend.locator('.task-claim,.task-complete,.task-release,.wish-share').count(), 0);
      assert.equal(await taskRows(friend).nth(1).getAttribute('data-status'), 'claimed');
      assert.equal(db.prepare('SELECT status FROM wishes WHERE token=?').get(wish.token).status, 'closed');
    } finally {
      await Promise.all([owner.close(), friend.close()]);
    }
  });

  await test('a solo wish can be created, claimed, blessed and completed for free', async () => {
    const owner = await pageFor();
    const friend = await friendPage();
    try {
      const before = paymentCount();
      await goto(owner, '/m/wishes');
      await owner.locator('.wish-solo').click();
      await owner.locator('[data-wish-kind=drink]').waitFor();
      assert.equal(await owner.locator('[data-wish-kind]').count(), 7);
      await owner.locator('[data-wish-kind=drink]').click();
      await owner.locator('#wish-title').fill('周末请我喝杯咖啡');
      await owner.locator('#wish-recipient').fill('小林');
      await owner.locator('#wish-note').fill('约个有阳光的午后。');
      await owner.locator('.wish-create-submit').click();
      await owner.locator('.wish-arrange-panel').waitFor();
      assert.match(await owner.locator('.wish-arrange-panel').innerText(), /无需付款/);
      await goto(friend, new URL(owner.url()).pathname);
      await confirm(friend, friend.locator('.wish-claim'));
      await friend.locator('.wish-blessing-input').fill('周六见，咖啡我来安排。');
      await friend.locator('.wish-bless-submit').click();
      await friend.locator('.wish-blessing').waitFor();
      assert.equal(await friend.locator('.wish-bless-submit').count(), 0);
      await confirm(friend, friend.locator('.wish-complete'));
      await friend.locator('.wish-ended-note').waitFor();
      assert.equal(await friend.locator('.wish-complete,.wish-pay').count(), 0);
      assert.equal(paymentCount(), before);
    } finally {
      await Promise.all([owner.close(), friend.close()]);
    }
  });

  await test('historical trip wishes remain readable and cannot issue a payment link', async () => {
    const token = randomUUID();
    const enrollment = db.prepare("INSERT INTO enrollments(schedule_id,user_id,traveler_name,status,pay_status,pay_amount) VALUES(?,?,?,'joined','unpaid',101)").run(seed.individualScheduleId, seed.userId, '林北野');
    db.prepare('INSERT INTO wishes(token,owner_id,request_key,request_json,kind,title,recipient_name,enrollment_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(token, seed.userId, randomUUID(), '{}', 'trip', '以前的一次旅行', '林**', enrollment.lastInsertRowid, new Date().toISOString());
    const before = paymentCount();
    const owner = await pageFor();
    const friend = await friendPage();
    try {
      for (const page of [owner, friend]) {
        await goto(page, detailPath(token));
        await page.locator('.wish-order-panel').waitFor();
        assert.match(await page.locator('.wish-order-panel').innerText(), /历史旅行心愿/);
        assert.match(await page.locator('.wish-real-order').innerText(), /101/);
        assert.equal(await page.locator('.wish-pay,.wish-share,.wish-close,.wish-claim,.wish-bless-submit').count(), 0);
      }
      const res = await fetch(origin + '/api/wishes/' + token + '/payment', { headers });
      assert.equal(res.status, 409);
      assert.equal(paymentCount(), before);
      await screenshot(owner, 'wish-trip-archive');
    } finally {
      await Promise.all([owner.close(), friend.close()]);
    }
  });

  await test('shared checklists recover from load errors and adapt to narrow, dark, English and large type views', async () => {
    const wish = await create({ kind:'outing', title:teamTitle, tasks });
    const url = detailPath(wish.token);
    const guest = await pageFor('guest');
    try {
      const endpoint = '**/api/wishes/' + wish.token;
      await guest.route(endpoint, route => route.abort('failed'));
      await goto(guest, url);
      await guest.locator('.wish-retry').waitFor();
      await guest.unroute(endpoint);
      await guest.locator('.wish-retry').click();
      await taskRows(guest).first().locator('.task-claim').click();
      await guest.waitForURL(u => u.pathname === '/m/login');
      assert.equal(new URL(guest.url()).searchParams.get('redirect'), url);
    } finally {
      await guest.close();
    }
    for (const [width, look] of [[320, {}], [390, {night:'dark'}], [390, {size:4}], [390, {lang:'en'}], [1440, {}]]) {
      const page = await pageFor('user', width, look);
      try {
        for (const [name, route, ready, heading] of [
          ['hub', '/m/wishes', '.wish-create-entry', '.wish-hero h1'],
          ['new', '/m/wishes/new?mode=team&scene=picnic', '.wish-edit-row', '.wish-form-heading h1'],
          ['detail', url, '.wish-team-panel', '#wish-checklist-title'],
        ]) {
          await goto(page, route);
          await page.locator(ready).first().waitFor();
          if (look.lang === 'en') assert.match(await page.locator(heading).innerText(), /[A-Za-z]{2}/);
          if (look.night === 'dark') assert.equal(await page.locator('html').getAttribute('data-night'), 'dark');
          if (look.size === 4) assert.equal(await page.locator('html').evaluate(el => el.style.getPropertyValue('--ui-scale')), '1.36');
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' overflows at width ' + width);
          await screenshot(page, ['wish', name, width, look.night || look.lang || look.size || 'day'].join('-'));
        }
      } finally {
        await page.close();
      }
    }
  });
  return sample;
};

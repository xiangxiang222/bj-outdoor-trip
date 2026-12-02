const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const config = require("./config");
const { backfillBusPhotos } = require("./seed/bus-art");
const { initializeRoutePreferences } = require("./services/route-preferences");

function ensureDirs() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.join(config.publicDir, "static", "routes"), { recursive: true });
  fs.mkdirSync(path.join(config.publicDir, "static", "uploads"), { recursive: true });
}

function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_key TEXT NOT NULL,
      request_json TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      recipient_name TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      enrollment_id INTEGER REFERENCES enrollments(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'open',
      claimed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      claimed_at TEXT,
      completed_at TEXT,
      revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(owner_id, request_key)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS wishes_enrollment ON wishes(enrollment_id) WHERE enrollment_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS wishes_owner ON wishes(owner_id,id);
    CREATE TABLE IF NOT EXISTS wish_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wish_id INTEGER NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      claimed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      completed_at TEXT,
      UNIQUE(wish_id, title)
    );
    CREATE INDEX IF NOT EXISTS wish_tasks_claimant ON wish_tasks(claimed_by) WHERE claimed_by IS NOT NULL;
    CREATE TABLE IF NOT EXISTS wish_participants (
      wish_id INTEGER NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY(wish_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS wish_participants_user ON wish_participants(user_id,wish_id);
    CREATE TABLE IF NOT EXISTS wish_blessings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wish_id INTEGER NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_key TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(wish_id,user_id)
    );
  `);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE,
      password_hash TEXT,
      nickname TEXT,
      avatar TEXT,
      gender TEXT,
      birthday TEXT,
      id_card TEXT,
      hometown TEXT,
      wechat_openid TEXT,
      wechat_unionid TEXT,
      is_member INTEGER DEFAULT 0,
      member_expire_at TEXT,
      member_gift_left INTEGER DEFAULT 0,
      points INTEGER DEFAULT 0,
      wallet_balance INTEGER DEFAULT 0,
      wallet_pin_hash TEXT,
      company_name TEXT,
      role TEXT DEFAULT 'user',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS legal_versions (
      version TEXT PRIMARY KEY,
      snapshot_json TEXT NOT NULL,
      snapshot_sha256 TEXT NOT NULL,
      archived_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS legal_versions_no_update
    BEFORE UPDATE ON legal_versions BEGIN
      SELECT RAISE(ABORT, 'Archived legal documents are immutable');
    END;
    CREATE TABLE IF NOT EXISTS legal_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      version TEXT NOT NULL REFERENCES legal_versions(version),
      scope TEXT NOT NULL CHECK(scope='user_agreement_and_privacy_policy'),
      channel TEXT NOT NULL,
      accepted_at TEXT NOT NULL,
      UNIQUE(user_id, version, scope)
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password_hash TEXT,
      name TEXT,
      role TEXT DEFAULT 'admin',
      status TEXT DEFAULT 'on',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS sms_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT,
      code TEXT,
      scene TEXT,
      expire_at TEXT,
      used INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS captchas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT UNIQUE,
      code TEXT,
      expire_at TEXT,
      used INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS bus_types (
      id TEXT PRIMARY KEY,
      name TEXT,
      seats INTEGER,
      description TEXT,
      photo TEXT,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      title TEXT,
      subtitle TEXT,
      days INTEGER,
      distance_km INTEGER,
      difficulty TEXT,
      category TEXT,
      region TEXT,
      season TEXT,
      tags_json TEXT,
      cover TEXT,
      gallery_json TEXT,
      videos_json TEXT,
      min_group_size INTEGER,
      description TEXT,
      story_json TEXT,
      highlights_json TEXT,
      itinerary_json TEXT,
      fee_include TEXT,
      fee_exclude TEXT,
      equipment TEXT,
      notices TEXT,
      meetup_json TEXT,
      refund_rules_json TEXT,
      status TEXT DEFAULT 'on',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS route_price_tiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER,
      min_people INTEGER,
      max_people INTEGER,
      price INTEGER,
      member_price INTEGER
    );

    CREATE TABLE IF NOT EXISTS route_buses (
      route_id INTEGER,
      bus_type_id TEXT
    );

    CREATE TABLE IF NOT EXISTS guides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      phone TEXT,
      gender TEXT,
      years INTEGER,
      languages TEXT,
      specialties TEXT,
      rating REAL DEFAULT 4.8,
      avatar TEXT,
      bio TEXT,
      status TEXT DEFAULT 'idle'
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER,
      start_date TEXT,
      end_date TEXT,
      organizer_type TEXT,
      organizer_id INTEGER,
      organizer_name TEXT,
      company_name TEXT,
      bus_type_id TEXT,
      min_group_size INTEGER,
      max_seats INTEGER,
      meetup_point TEXT,
      meetup_time TEXT,
      status TEXT DEFAULT 'recruiting',
      share_token TEXT UNIQUE,
      notes TEXT,
      cancel_reason TEXT,
      cancelled_at TEXT,
      cancelled_by TEXT,
      cancelled_by_id INTEGER,
      cost_transport INTEGER DEFAULT 0,
      cost_ticket INTEGER DEFAULT 0,
      cost_hotel INTEGER DEFAULT 0,
      cost_meal INTEGER DEFAULT 0,
      cost_guide INTEGER DEFAULT 0,
      cost_other INTEGER DEFAULT 0,
      guide_id INTEGER,
      plate_no TEXT,
      bus_photo TEXT,
      locked_seats TEXT DEFAULT '[]',
      consult_group TEXT,
      consult_group_qr_image TEXT,
      offer_type TEXT DEFAULT 'full',
      offer_price INTEGER,
      review_status TEXT DEFAULT 'approved',
      play_tags_json TEXT DEFAULT '[]',
      city TEXT,
      started_at TEXT,
      started_by TEXT,
      started_by_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      heat_mode TEXT DEFAULT 'auto',
      heat_locked INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS play_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      color TEXT,
      cover TEXT,
      sort_order INTEGER DEFAULT 0,
      status TEXT DEFAULT 'on'
    );

    CREATE TABLE IF NOT EXISTS admin_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT,
      title TEXT,
      body TEXT,
      href TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      read_at TEXT,
      read_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      user_id INTEGER,
      traveler_name TEXT,
      traveler_phone TEXT,
      id_card TEXT,
      gender TEXT,
      birthday TEXT,
      hometown TEXT,
      traveler_type TEXT DEFAULT 'adult',
      pay_status TEXT,
      pay_amount INTEGER DEFAULT 0,
      points_used INTEGER DEFAULT 0,
      pay_channel TEXT,
      join_mode TEXT DEFAULT 'chain',
      status TEXT DEFAULT 'joined',
      waitlisted_at TEXT,
      promoted_at TEXT,
      seat_no TEXT,
      insurance_code TEXT DEFAULT 'none',
      insurance_fee INTEGER DEFAULT 0,
      checkin_at TEXT,
      checkin_by INTEGER,
      emergency_name TEXT,
      emergency_phone TEXT,
      waiver_accepted_at TEXT,
      health_declared_at TEXT,
      coupon_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS checkin_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      kind TEXT,
      stop_index INTEGER DEFAULT -1,
      title TEXT,
      status TEXT DEFAULT 'open',
      opened_at TEXT,
      opened_by TEXT,
      opened_by_id INTEGER,
      confirmed_at TEXT,
      confirmed_by TEXT,
      confirmed_by_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS checkin_marks (
      session_id INTEGER,
      enrollment_id INTEGER,
      marked_at TEXT,
      marked_by TEXT,
      marked_by_id INTEGER,
      PRIMARY KEY (session_id, enrollment_id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enrollment_id INTEGER,
      user_id INTEGER,
      schedule_id INTEGER,
      amount INTEGER,
      channel TEXT,
      status TEXT,
      trade_no TEXT,
      wechat_prepay_id TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS enrollment_refund_plans (
      enrollment_id INTEGER PRIMARY KEY,
      amount INTEGER NOT NULL,
      original_amount INTEGER NOT NULL,
      percent INTEGER NOT NULL DEFAULT 100,
      remark TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS payment_splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      party TEXT,
      name TEXT,
      amount INTEGER,
      rate REAL,
      status TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS points_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      delta INTEGER,
      balance INTEGER,
      reason TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER,
      route_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      PRIMARY KEY (user_id, route_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      user_id INTEGER,
      rating INTEGER,
      content TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(user_id, schedule_id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT,
      scene TEXT,
      content TEXT,
      status TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS wechat_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      openid TEXT,
      scene TEXT,
      template_id TEXT,
      page TEXT,
      payload TEXT,
      status TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS coupon_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      schedule_id INTEGER,
      name TEXT,
      kind TEXT,
      value INTEGER,
      cap_amount INTEGER DEFAULT 0,
      floor_price INTEGER DEFAULT 0,
      total INTEGER,
      claimed INTEGER DEFAULT 0,
      per_user_limit INTEGER DEFAULT 1,
      claim_start TEXT,
      claim_end TEXT,
      use_start TEXT,
      use_end TEXT,
      valid_hours INTEGER DEFAULT 0,
      idle_months INTEGER DEFAULT 0,
      min_trips INTEGER DEFAULT 0,
      stack_member INTEGER DEFAULT 0,
      stack_student INTEGER DEFAULT 0,
      audience TEXT DEFAULT 'public',
      status TEXT DEFAULT 'on',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS user_coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      user_id INTEGER,
      code TEXT UNIQUE,
      status TEXT DEFAULT 'unused',
      used_enrollment_id INTEGER,
      used_at TEXT,
      expires_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS coupon_allowlist (
      campaign_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      PRIMARY KEY (campaign_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      user_id INTEGER,
      route_id INTEGER,
      schedule_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_route ON page_views(route_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_id, created_at);
  `);
}

function addColumnIfMissing(db, table, name, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
}

function uniquifyPaymentTradeNos(db) {
  const dups = db
    .prepare(
      `SELECT trade_no FROM payments
       WHERE trade_no IS NOT NULL AND trade_no != ''
       GROUP BY trade_no
       HAVING COUNT(*) > 1`
    )
    .all();
  if (!dups.length) return 0;
  const taken = new Set(
    db
      .prepare(`SELECT trade_no FROM payments WHERE trade_no IS NOT NULL AND trade_no != ''`)
      .all()
      .map((row) => String(row.trade_no))
  );
  const update = db.prepare("UPDATE payments SET trade_no=? WHERE id=?");
  let changed = 0;
  for (const { trade_no } of dups) {
    const rows = db.prepare("SELECT id FROM payments WHERE trade_no=? ORDER BY id ASC").all(trade_no);
    rows.forEach((row, idx) => {
      if (idx === 0) return;
      let next = `D${row.id}`;
      let n = 0;
      while (taken.has(next)) {
        n += 1;
        next = `D${row.id}x${n}`;
      }
      update.run(next, row.id);
      taken.add(next);
      changed += 1;
    });
  }
  if (changed) console.warn(`payments.trade_no 有 ${changed} 条重复，已改成唯一值后再建索引`);
  return changed;
}

function ensurePaymentTradeNoIndex(db) {
  uniquifyPaymentTradeNos(db);
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_trade_no ON payments(trade_no) WHERE trade_no IS NOT NULL AND trade_no != ''"
  );
}

function migrateSchema(db) {
  addColumnIfMissing(db, "sms_codes", "attempts", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "schedules", "cancel_reason", "TEXT");
  addColumnIfMissing(db, "schedules", "cancelled_at", "TEXT");
  addColumnIfMissing(db, "schedules", "cancelled_by", "TEXT");
  addColumnIfMissing(db, "schedules", "cancelled_by_id", "INTEGER");
  addColumnIfMissing(db, "users", "deleted_at", "TEXT");
  addColumnIfMissing(db, "admin_users", "status", "TEXT DEFAULT 'on'");
  addColumnIfMissing(db, "enrollments", "waitlisted_at", "TEXT");
  addColumnIfMissing(db, "enrollments", "promoted_at", "TEXT");
  addColumnIfMissing(db, "enrollments", "seat_no", "TEXT");
  addColumnIfMissing(db, "enrollments", "insurance_code", "TEXT DEFAULT 'none'");
  addColumnIfMissing(db, "enrollments", "insurance_fee", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "enrollments", "checkin_at", "TEXT");
  addColumnIfMissing(db, "enrollments", "checkin_by", "INTEGER");
  addColumnIfMissing(db, "enrollments", "emergency_name", "TEXT");
  addColumnIfMissing(db, "enrollments", "emergency_phone", "TEXT");
  addColumnIfMissing(db, "enrollments", "waiver_accepted_at", "TEXT");
  addColumnIfMissing(db, "enrollments", "health_declared_at", "TEXT");
  addColumnIfMissing(db, "bus_types", "photo", "TEXT");
  addColumnIfMissing(db, "schedules", "plate_no", "TEXT");
  addColumnIfMissing(db, "schedules", "bus_photo", "TEXT");
  addColumnIfMissing(db, "schedules", "locked_seats", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "schedules", "consult_group", "TEXT");
  addColumnIfMissing(db, "schedules", "consult_group_qr_image", "TEXT");
  addColumnIfMissing(db, "schedules", "offer_type", "TEXT DEFAULT 'full'");
  addColumnIfMissing(db, "schedules", "offer_price", "INTEGER");
  addColumnIfMissing(db, "schedules", "review_status", "TEXT DEFAULT 'approved'");
  addColumnIfMissing(db, "schedules", "play_tags_json", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "schedules", "city", "TEXT");
  addColumnIfMissing(db, "schedules", "channel", "TEXT DEFAULT 'trip'");
  addColumnIfMissing(db, "schedules", "member_price_on", "INTEGER DEFAULT 1");
  addColumnIfMissing(db, "schedules", "student_price_on", "INTEGER DEFAULT 1");
  addColumnIfMissing(db, "schedules", "combo_rule_json", "TEXT DEFAULT '{}'");
  addColumnIfMissing(db, "schedules", "student_only", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "schedules", "schools_json", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "schedules", "colleges_json", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "schedules", "campus_targets_json", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "schedules", "gender_ratio_json", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "schedules", "alumni_ok", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "schedules", "oversub", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "schedules", "drawn_at", "TEXT");
  addColumnIfMissing(db, "schedules", "draw_over", "INTEGER");
  addColumnIfMissing(db, "schedules", "join_code", "TEXT");
  addColumnIfMissing(db, "enrollments", "draw_rank", "INTEGER");
  addColumnIfMissing(db, "enrollments", "combo_json", "TEXT");
  addColumnIfMissing(db, "enrollments", "supplies_json", "TEXT");
  addColumnIfMissing(db, "enrollments", "supplies_fee", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "is_student", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "student_status", "TEXT");
  addColumnIfMissing(db, "users", "student_revision", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "users", "student_history_json", "TEXT DEFAULT '[]'");
  addColumnIfMissing(db, "enrollments", "campus_snapshot_json", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "users", "school", "TEXT");
  addColumnIfMissing(db, "users", "college", "TEXT");
  addColumnIfMissing(db, "users", "major", "TEXT");
  addColumnIfMissing(db, "users", "student_no", "TEXT");
  addColumnIfMissing(db, "users", "student_card_url", "TEXT");
  addColumnIfMissing(db, "users", "campus_kind", "TEXT");
  addColumnIfMissing(db, "users", "group_status", "TEXT");
  addColumnIfMissing(db, "users", "group_name", "TEXT");
  addColumnIfMissing(db, "users", "group_kind", "TEXT");
  addColumnIfMissing(db, "users", "leader_status", "TEXT");
  addColumnIfMissing(db, "users", "leader_name", "TEXT");
  addColumnIfMissing(db, "users", "leader_years", "INTEGER");
  addColumnIfMissing(db, "users", "leader_intro", "TEXT");
  addColumnIfMissing(db, "users", "real_name", "TEXT");
  addColumnIfMissing(db, "users", "id_verified", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "member_level", "INTEGER");
  db.exec(`
    CREATE TABLE IF NOT EXISTS feedbacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      kind TEXT,
      channel TEXT,
      content TEXT,
      images_json TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  addColumnIfMissing(db, "feedbacks", "channel", "TEXT");
  addColumnIfMissing(db, "feedbacks", "images_json", "TEXT");
  addColumnIfMissing(db, "users", "member_gift_left", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "is_virtual", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "referral_code", "TEXT");
  addColumnIfMissing(db, "enrollments", "referrer_user_id", "INTEGER");
  addColumnIfMissing(db, "enrollments", "auto_alt", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "enrollments", "coupon_id", "INTEGER");
  addColumnIfMissing(db, "enrollments", "completed_at", "TEXT");
  db.exec(`
    CREATE TABLE IF NOT EXISTS lottery_draws (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      schedule_id INTEGER DEFAULT 0,
      phase TEXT,
      prize_key TEXT,
      prize_label TEXT,
      doubled INTEGER DEFAULT 0,
      claimed_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(user_id, schedule_id, phase)
    );
    CREATE TABLE IF NOT EXISTS contest_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      user_id INTEGER,
      url TEXT,
      caption TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS contest_votes (
      post_id INTEGER,
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      PRIMARY KEY (post_id, user_id)
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      url TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS schedule_leaders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      slot INTEGER,
      guide_id INTEGER,
      user_id INTEGER,
      status TEXT DEFAULT 'assigned',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(schedule_id, slot)
    );
    CREATE TABLE IF NOT EXISTS enrollment_fallbacks (
      enrollment_id INTEGER,
      schedule_id INTEGER,
      kind TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      PRIMARY KEY (enrollment_id, schedule_id)
    );
    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_id INTEGER,
      enrollment_id INTEGER,
      amount INTEGER,
      rate REAL,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS leader_referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_id INTEGER,
      leader_user_id INTEGER,
      schedule_id INTEGER,
      amount INTEGER DEFAULT 200,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  db.exec(`
    UPDATE users SET referral_code='BX' || id WHERE referral_code IS NULL OR referral_code='';
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT,
      title TEXT,
      body TEXT,
      href TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      read_at TEXT,
      read_by INTEGER
    );
    CREATE TABLE IF NOT EXISTS play_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      color TEXT,
      cover TEXT,
      sort_order INTEGER DEFAULT 0,
      status TEXT DEFAULT 'on'
    );
  `);
  const tagCount = db.prepare("SELECT COUNT(*) AS c FROM play_tags").get().c;
  if (!tagCount) {
    const defaults = [
      ["徒步", "#2d6a4f"],
      ["登山", "#bc4749"],
      ["玩水", "#1d6a9f"],
      ["亲子", "#c77d3a"],
      ["摄影", "#6b4c9a"],
      ["露营", "#3d6b4f"],
      ["文化", "#8b5a2b"],
      ["看星空", "#1b3a5f"],
      ["团建", "#40916c"],
    ];
    const insertTag = db.prepare("INSERT INTO play_tags (name, color, cover, sort_order, status) VALUES (?,?,?,?,?)");
    defaults.forEach((t, i) => insertTag.run(t[0], t[1], "", i + 1, "on"));
  }
  initializeRoutePreferences(db);
  backfillBusPhotos(db);
  db.exec(`
    DELETE FROM reviews
    WHERE id NOT IN (SELECT MIN(id) FROM reviews GROUP BY user_id, schedule_id);
  `);
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_user_schedule ON reviews(user_id, schedule_id)");
  db.exec(`
    CREATE TABLE IF NOT EXISTS coupon_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      schedule_id INTEGER,
      name TEXT,
      kind TEXT,
      value INTEGER,
      cap_amount INTEGER DEFAULT 0,
      floor_price INTEGER DEFAULT 0,
      total INTEGER,
      claimed INTEGER DEFAULT 0,
      per_user_limit INTEGER DEFAULT 1,
      claim_start TEXT,
      claim_end TEXT,
      use_start TEXT,
      use_end TEXT,
      valid_hours INTEGER DEFAULT 0,
      idle_months INTEGER DEFAULT 0,
      min_trips INTEGER DEFAULT 0,
      stack_member INTEGER DEFAULT 0,
      stack_student INTEGER DEFAULT 0,
      audience TEXT DEFAULT 'public',
      status TEXT DEFAULT 'on',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS user_coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER,
      user_id INTEGER,
      code TEXT UNIQUE,
      status TEXT DEFAULT 'unused',
      used_enrollment_id INTEGER,
      used_at TEXT,
      expires_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_campaigns_code ON coupon_campaigns(code);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_coupons_code ON user_coupons(code);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_coupons_campaign_user ON user_coupons(campaign_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_user_coupons_user ON user_coupons(user_id);
    CREATE INDEX IF NOT EXISTS idx_coupon_campaigns_schedule ON coupon_campaigns(schedule_id);
    CREATE TABLE IF NOT EXISTS coupon_allowlist (
      campaign_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      PRIMARY KEY (campaign_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_coupon_allowlist_user ON coupon_allowlist(user_id);
  `);
  addColumnIfMissing(db, "routes", "story_json", "TEXT");
  addColumnIfMissing(db, "routes", "videos_json", "TEXT");
  addColumnIfMissing(db, "routes", "refund_rules_json", "TEXT");
  db.exec(`
    CREATE TABLE IF NOT EXISTS lottery_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL UNIQUE,
      enabled INTEGER DEFAULT 0,
      title TEXT DEFAULT '本团抽奖',
      spin_seconds INTEGER DEFAULT 5,
      note TEXT DEFAULT '',
      draw_mode TEXT DEFAULT 'both',
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS lottery_prizes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      sort_order INTEGER DEFAULT 0,
      name TEXT NOT NULL,
      prize_key TEXT,
      level INTEGER DEFAULT 4,
      kind TEXT DEFAULT 'thanks',
      points INTEGER DEFAULT 0,
      weight INTEGER DEFAULT 0,
      stock INTEGER DEFAULT -1,
      stock_used INTEGER DEFAULT 0,
      color TEXT DEFAULT '#c8ccc4',
      coupon_campaign_id INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS lottery_assigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      prize_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      note TEXT DEFAULT '',
      used_at TEXT,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(campaign_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_lottery_prizes_campaign ON lottery_prizes(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_lottery_assigns_campaign ON lottery_assigns(campaign_id);
  `);
  addColumnIfMissing(db, "lottery_draws", "prize_id", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "lottery_draws", "campaign_id", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "lottery_draws", "assigned", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "lottery_draws", "level", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "lottery_draws", "claimed_at", "TEXT");
  addColumnIfMissing(db, "payments", "scene", "TEXT");
  addColumnIfMissing(db, "payments", "wechat_transaction_id", "TEXT");
  addColumnIfMissing(db, "payments", "refunded_amount", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "payments", "refund_of", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "payments", "parent_payment_id", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "enrollments", "pay_share_token", "TEXT");
  addColumnIfMissing(db, "routes", "submitted_by", "INTEGER");
  addColumnIfMissing(db, "routes", "contact_phone", "TEXT");
  addColumnIfMissing(db, "routes", "contact_wechat", "TEXT");
  addColumnIfMissing(db, "routes", "review_status", "TEXT DEFAULT 'approved'");
  addColumnIfMissing(db, "routes", "review_note", "TEXT");
  addColumnIfMissing(db, "routes", "reviewed_at", "TEXT");
  addColumnIfMissing(db, "routes", "bounty_status", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "routes", "bounty_amount", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "routes", "bounty_paid_at", "TEXT");
  addColumnIfMissing(db, "routes", "bounty_schedule_id", "INTEGER");
  addColumnIfMissing(db, "routes", "i18n_json", "TEXT");
  addColumnIfMissing(db, "routes", "source", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "routes", "source_url", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "routes", "source_key", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "routes", "auto_official_trips", "INTEGER NOT NULL DEFAULT 1");
  addColumnIfMissing(db, "routes", "suggested_price", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "routes", "photo_sources_json", "TEXT DEFAULT '[]'");
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_routes_source_key ON routes(source_key) WHERE IFNULL(source_key,'') != ''"
  );
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      kind TEXT,
      title TEXT,
      body TEXT,
      href TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      read_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_user_notices_user ON user_notices(user_id, id DESC);
    CREATE TABLE IF NOT EXISTS companions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT,
      phone TEXT,
      emergency_name TEXT,
      emergency_phone TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_companions_user ON companions(user_id, id DESC);
    CREATE TABLE IF NOT EXISTS follows (
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      PRIMARY KEY (user_id, target_user_id)
    );
  `);
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_pay_share ON enrollments(pay_share_token) WHERE pay_share_token IS NOT NULL AND pay_share_token != ''"
  );
  ensurePaymentTradeNoIndex(db);
  addColumnIfMissing(db, "lottery_campaigns", "draw_mode", "TEXT DEFAULT 'both'");
  addColumnIfMissing(db, "coupon_campaigns", "valid_hours", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "coupon_campaigns", "idle_months", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "coupon_campaigns", "min_trips", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "coupon_campaigns", "stack_member", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "coupon_campaigns", "stack_student", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "user_coupons", "expires_at", "TEXT");
  addColumnIfMissing(db, "schedules", "started_at", "TEXT");
  addColumnIfMissing(db, "schedules", "started_by", "TEXT");
  addColumnIfMissing(db, "schedules", "started_by_id", "INTEGER");
  addColumnIfMissing(db, "schedules", "completed_at", "TEXT");
  addColumnIfMissing(db, "schedules", "completed_by", "TEXT");
  addColumnIfMissing(db, "schedules", "completed_by_id", "INTEGER");
  addColumnIfMissing(db, "schedules", "bounty_status", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "schedules", "bounty_amount", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "schedules", "bounty_paid_at", "TEXT");
  addColumnIfMissing(db, "schedules", "merged_into", "INTEGER");
  addColumnIfMissing(db, "users", "wallet_balance", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "users", "wallet_pin_hash", "TEXT");
  addColumnIfMissing(db, "schedules", "created_at", "TEXT");
  addColumnIfMissing(db, "schedules", "heat_mode", "TEXT DEFAULT 'auto'");
  addColumnIfMissing(db, "schedules", "heat_locked", "INTEGER DEFAULT 0");
  db.prepare("UPDATE schedules SET created_at=datetime('now','localtime') WHERE created_at IS NULL OR created_at=''").run();
  db.prepare("UPDATE schedules SET heat_mode='auto' WHERE heat_mode IS NULL OR heat_mode=''").run();
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallet_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      delta INTEGER NOT NULL,
      balance INTEGER NOT NULL,
      reason TEXT,
      scene TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger(user_id, id DESC);
    CREATE TABLE IF NOT EXISTS bank_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      holder_name TEXT,
      bank_name TEXT,
      last4 TEXT,
      card_no_masked TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  try {
    require("./services/wallet").backfillHistoricCredits(db);
  } catch {
    /* 旧库补账失败不影响启动 */
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS wechat_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      openid TEXT,
      scene TEXT,
      template_id TEXT,
      page TEXT,
      payload TEXT,
      status TEXT,
      ref_type TEXT,
      ref_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkin_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER,
      kind TEXT,
      stop_index INTEGER DEFAULT -1,
      title TEXT,
      status TEXT DEFAULT 'open',
      opened_at TEXT,
      opened_by TEXT,
      opened_by_id INTEGER,
      confirmed_at TEXT,
      confirmed_by TEXT,
      confirmed_by_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS checkin_marks (
      session_id INTEGER,
      enrollment_id INTEGER,
      marked_at TEXT,
      marked_by TEXT,
      marked_by_id INTEGER,
      PRIMARY KEY (session_id, enrollment_id)
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      user_id INTEGER,
      route_id INTEGER,
      schedule_id INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_route ON page_views(route_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_id, created_at);
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_signins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      streak INTEGER NOT NULL,
      points INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(user_id, day)
    );
    CREATE INDEX IF NOT EXISTS idx_user_signins_user ON user_signins(user_id, day);
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS poster_lineups (
      code TEXT PRIMARY KEY,
      ids_key TEXT UNIQUE,
      ids_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  hideStashedRoutes(db);
  require("./services/payment").repairSkippedWalletRefunds();
}

function hideStashedRoutes(db) {
  const done = db.prepare("SELECT value FROM settings WHERE key='demo_routes_hidden'").get();
  if (done && done.value === "1") return;
  db.prepare(
    `UPDATE routes SET status='off'
     WHERE IFNULL(status,'on')='on'
     AND id NOT IN (
       SELECT route_id FROM schedules
       WHERE IFNULL(channel,'trip')='activity'
       AND route_id NOT IN (
         SELECT route_id FROM schedules WHERE IFNULL(channel,'trip')!='activity'
       )
     )`
  ).run();
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('demo_routes_hidden','1') ON CONFLICT(key) DO UPDATE SET value='1'"
  ).run();
}

let _db;
function getDb() {
  if (_db) return _db;
  ensureDirs();
  _db = new Database(config.dbFile);
  createSchema(_db);
  migrateSchema(_db);
  return _db;
}

function parseRouteVideos(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function toRoute(row, extra = {}) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    subtitle: row.subtitle,
    days: row.days,
    distanceKm: row.distance_km,
    difficulty: row.difficulty,
    category: row.category,
    region: row.region,
    season: row.season,
    tags: JSON.parse(row.tags_json || "[]"),
    cover: row.cover,
    gallery: JSON.parse(row.gallery_json || "[]"),
    videos: parseRouteVideos(row.videos_json),
    minGroupSize: row.min_group_size,
    description: row.description,
    story: JSON.parse(row.story_json || "[]"),
    highlights: JSON.parse(row.highlights_json || "[]"),
    itinerary: JSON.parse(row.itinerary_json || "[]"),
    feeInclude: row.fee_include,
    feeExclude: row.fee_exclude,
    equipment: row.equipment,
    notices: row.notices,
    packingList: String(row.equipment || "")
      .split(/[、，,;；/\n]+/)
      .map((s) => s.replace(/^(请自备|装备|含)[:：]?\s*/, "").trim())
      .filter((s) => s.length >= 2 && s.length <= 48),
    meetupPoints: JSON.parse(row.meetup_json || "[]"),
    status: row.status,
    ...extra,
  };
}

function resetDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}

module.exports = { getDb, toRoute, ensureDirs, resetDb, createSchema, hideStashedRoutes };

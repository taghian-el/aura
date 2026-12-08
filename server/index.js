process.env.TZ = process.env.TZ || 'Africa/Cairo';

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, CATEGORIES } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;
const PIN = String(process.env.AURA_PIN || '1234');

const app = express();
app.use(express.json({ limit: '1mb' }));

/* ---------------- أدوات ---------------- */
const p2 = (n) => (n < 10 ? '0' : '') + n;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const uid = (pre) => pre + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

function dayStart(ms = Date.now()) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function dayStr(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/* ---------------- قفل بسيط ---------------- */
app.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  const given = req.get('x-aura-pin') || req.query.pin || '';
  if (String(given) !== PIN) {
    return res.status(401).json({ ok: false, error: 'الرقم السري غلط' });
  }
  next();
});

/* ---------------- قراءات ---------------- */
function productsList() {
  return db
    .prepare('SELECT * FROM products ORDER BY sort, rowid')
    .all()
    .map((p) => ({
      ...p,
      active: !!p.active,
      price: Number(p.price),
      price2: p.price2 == null ? null : Number(p.price2)
    }));
}

function itemsOf(orderId) {
  return db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid')
    .all(orderId)
    .map((i) => ({ ...i, price: Number(i.price), qty: Number(i.qty) }));
}

function orderObj(row) {
  if (!row) return null;
  return { ...row, items: itemsOf(row.id) };
}

function staffList() {
  return db
    .prepare('SELECT * FROM staff ORDER BY active DESC, rowid')
    .all()
    .map((s) => ({ ...s, active: !!s.active }));
}

function bookingsList() {
  const from = dayStr(Date.now() - 86400000);
  return db
    .prepare('SELECT * FROM bookings WHERE date >= ? ORDER BY date, time')
    .all(from)
    .map((b) => ({ ...b, price: Number(b.price), deposit: Number(b.deposit), duration: Number(b.duration), guests: Number(b.guests) }));
}

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'aura', now: Date.now() }));

app.get('/api/bootstrap', (req, res) => {
  const open = db.prepare("SELECT * FROM orders WHERE status = 'open' ORDER BY opened_at").all();
  const recent = db
    .prepare("SELECT * FROM orders WHERE status <> 'open' AND closed_at >= ? ORDER BY closed_at DESC LIMIT 300")
    .all(dayStart(Date.now() - 86400000));

  const attendance = db
    .prepare('SELECT * FROM attendance WHERE date >= ? ORDER BY in_at DESC')
    .all(dayStr(Date.now() - 40 * 86400000));

  res.json({
    ok: true,
    now: Date.now(),
    today: dayStr(),
    categories: CATEGORIES,
    products: productsList(),
    orders: [...open, ...recent].map(orderObj),
    staff: staffList(),
    attendance,
    bookings: bookingsList()
  });
});

app.get('/api/reports', (req, res) => {
  const days = Math.min(60, Math.max(1, parseInt(req.query.days, 10) || 7));
  const since = dayStart(Date.now() - (days - 1) * 86400000);
  const orders = db
    .prepare("SELECT * FROM orders WHERE status = 'closed' AND closed_at >= ? ORDER BY closed_at")
    .all(since);

  const byDay = {};
  for (let i = 0; i < days; i++) {
    byDay[dayStr(since + i * 86400000)] = { date: dayStr(since + i * 86400000), total: 0, count: 0 };
  }
  const top = {};
  const pay = {};
  const byStaff = {};

  for (const o of orders) {
    const d = dayStr(o.closed_at);
    if (!byDay[d]) byDay[d] = { date: d, total: 0, count: 0 };
    byDay[d].total = round2(byDay[d].total + Number(o.total));
    byDay[d].count += 1;
    pay[o.payment || 'غير محدد'] = round2((pay[o.payment || 'غير محدد'] || 0) + Number(o.total));
    const st = o.staff || 'غير محدد';
    byStaff[st] = round2((byStaff[st] || 0) + Number(o.total));
    for (const it of itemsOf(o.id)) {
      const k = it.name;
      top[k] = top[k] || { name: k, qty: 0, total: 0 };
      top[k].qty += Number(it.qty);
      top[k].total = round2(top[k].total + Number(it.price) * Number(it.qty));
    }
  }

  res.json({
    ok: true,
    days,
    daily: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
    top: Object.values(top).sort((a, b) => b.qty - a.qty).slice(0, 12),
    payments: Object.entries(pay).map(([k, v]) => ({ name: k, total: v })),
    staff: Object.entries(byStaff).map(([k, v]) => ({ name: k, total: v })),
    total: round2(orders.reduce((a, o) => a + Number(o.total), 0)),
    count: orders.length
  });
});

/* ---------------- الأوردرات ---------------- */
function computeTotals(items, discount) {
  const sub = round2(items.reduce((a, i) => a + Number(i.price) * Number(i.qty), 0));
  const disc = Math.max(0, Math.min(round2(discount || 0), sub));
  return { subtotal: sub, discount: disc, total: round2(sub - disc) };
}

function nextCode() {
  const c = db.prepare('SELECT COUNT(*) AS c FROM orders WHERE created_at >= ?').get(dayStart()).c;
  return String(c + 1).padStart(3, '0');
}

app.post('/api/orders', (req, res) => {
  const b = req.body || {};
  const items = (b.items || []).filter((i) => Number(i.qty) > 0);
  if (!items.length) return res.status(400).json({ ok: false, error: 'الفاتورة فاضية' });
  const t = computeTotals(items, b.discount);
  const id = b.id || uid('o');
  const exists = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(id);

  const save = db.transaction(() => {
    if (exists) {
      db.prepare(
        `UPDATE orders SET table_name=?, guests=?, subtotal=?, discount=?, total=?, staff=?, note=? WHERE id=?`
      ).run(b.table || '', Number(b.guests) || 0, t.subtotal, t.discount, t.total, b.staff || '', b.note || '', id);
      db.prepare('DELETE FROM order_items WHERE order_id = ?').run(id);
    } else {
      db.prepare(
        `INSERT INTO orders (id, code, table_name, status, guests, subtotal, discount, total, payment, staff, note, opened_at, created_at)
         VALUES (?,?,?,?,?,?,?,?,'',?,?,?,?)`
      ).run(
        id, nextCode(), b.table || '', 'open', Number(b.guests) || 0,
        t.subtotal, t.discount, t.total, b.staff || '', b.note || '', Date.now(), Date.now()
      );
    }
    const ins = db.prepare(
      'INSERT INTO order_items (id, order_id, product_id, name, price, qty, variant, note) VALUES (?,?,?,?,?,?,?,?)'
    );
    for (const i of items) {
      ins.run(uid('i'), id, i.product_id || i.productId || '', i.name || '', Number(i.price) || 0, Number(i.qty) || 1, i.variant || '', i.note || '');
    }
  });
  save();
  res.json({ ok: true, order: orderObj(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)) });
});

app.post('/api/orders/:id/close', (req, res) => {
  const id = req.params.id;
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ ok: false, error: 'الفاتورة مش موجودة' });
  const items = itemsOf(id);
  if (!items.length) return res.status(400).json({ ok: false, error: 'الفاتورة فاضية' });
  const b = req.body || {};
  const t = computeTotals(items, b.discount != null ? b.discount : row.discount);
  db.prepare(
    `UPDATE orders SET status='closed', subtotal=?, discount=?, total=?, payment=?, closed_at=?, staff=? WHERE id=?`
  ).run(t.subtotal, t.discount, t.total, b.payment || 'كاش', Date.now(), b.staff || row.staff || '', id);
  res.json({ ok: true, order: orderObj(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)) });
});

app.post('/api/orders/:id/cancel', (req, res) => {
  const id = req.params.id;
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ ok: false, error: 'الفاتورة مش موجودة' });
  db.prepare("UPDATE orders SET status='canceled', closed_at=? WHERE id=?").run(Date.now(), id);
  res.json({ ok: true });
});

/* ---------------- المنتجات ---------------- */
function productBody(b) {
  return {
    name: String(b.name || '').trim(),
    category: String(b.category || 'other'),
    price: round2(b.price),
    price2: b.price2 == null || b.price2 === '' ? null : round2(b.price2),
    emoji: String(b.emoji || '').trim(),
    active: b.active === false ? 0 : 1
  };
}

app.post('/api/products', (req, res) => {
  const p = productBody(req.body || {});
  if (!p.name) return res.status(400).json({ ok: false, error: 'اسم الصنف مطلوب' });
  const id = uid('p');
  const sort = (db.prepare('SELECT MAX(sort) AS m FROM products').get().m || 0) + 1;
  db.prepare(
    `INSERT INTO products (id, name, category, price, price2, emoji, active, sort, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(id, p.name, p.category, p.price, p.price2, p.emoji, p.active, sort, Date.now());
  res.json({ ok: true, product: productsList().find((x) => x.id === id) });
});

app.put('/api/products/:id', (req, res) => {
  const id = req.params.id;
  const cur = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!cur) return res.status(404).json({ ok: false, error: 'الصنف مش موجود' });
  const p = productBody({ ...cur, ...(req.body || {}) });
  db.prepare('UPDATE products SET name=?, category=?, price=?, price2=?, emoji=?, active=? WHERE id=?').run(
    p.name, p.category, p.price, p.price2, p.emoji, p.active, id
  );
  res.json({ ok: true, product: productsList().find((x) => x.id === id) });
});

app.delete('/api/products/:id', (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

/* ---------------- العمال ---------------- */
app.post('/api/staff', (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) return res.status(400).json({ ok: false, error: 'اسم العامل مطلوب' });
  const id = uid('s');
  db.prepare('INSERT INTO staff (id, name, role, phone, shift, active, created_at) VALUES (?,?,?,?,?,1,?)').run(
    id, String(b.name).trim(), b.role || '', b.phone || '', b.shift || '', Date.now()
  );
  res.json({ ok: true, staff: staffList().find((s) => s.id === id) });
});

app.put('/api/staff/:id', (req, res) => {
  const id = req.params.id;
  const cur = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!cur) return res.status(404).json({ ok: false, error: 'العامل مش موجود' });
  const b = { ...cur, ...(req.body || {}) };
  db.prepare('UPDATE staff SET name=?, role=?, phone=?, shift=?, active=? WHERE id=?').run(
    b.name, b.role || '', b.phone || '', b.shift || '', b.active === false ? 0 : 1, id
  );
  res.json({ ok: true, staff: staffList().find((s) => s.id === id) });
});

app.post('/api/staff/:id/punch', (req, res) => {
  const id = req.params.id;
  const type = (req.body || {}).type === 'out' ? 'out' : 'in';
  const staff = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!staff) return res.status(404).json({ ok: false, error: 'العامل مش موجود' });
  const today = dayStr();
  const rec = db.prepare('SELECT * FROM attendance WHERE staff_id = ? AND date = ?').get(id, today);
  if (type === 'in') {
    if (!rec) {
      db.prepare('INSERT INTO attendance (id, staff_id, date, in_at, out_at) VALUES (?,?,?,?,NULL)').run(
        uid('a'), id, today, Date.now()
      );
    }
  } else if (rec) {
    db.prepare('UPDATE attendance SET out_at = ? WHERE id = ?').run(Date.now(), rec.id);
  }
  res.json({ ok: true, attendance: db.prepare('SELECT * FROM attendance WHERE date = ?').all(today) });
});

/* ---------------- الحجوزات ---------------- */
function toMin(t) {
  const [h, m] = String(t || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function conflict(b, ignoreId) {
  const rows = db
    .prepare("SELECT * FROM bookings WHERE date = ? AND room = ? AND status <> 'ملغي' AND id <> ?")
    .all(b.date, b.room, ignoreId || '');
  const s = toMin(b.time);
  const e = s + Math.round((Number(b.duration) || 1) * 60);
  for (const r of rows) {
    const rs = toMin(r.time);
    const re = rs + Math.round((Number(r.duration) || 1) * 60);
    if (s < re && rs < e) return r;
  }
  return null;
}

function bookingBody(b) {
  return {
    type: b.type === 'party' ? 'party' : 'room',
    name: String(b.name || '').trim(),
    phone: String(b.phone || '').trim(),
    room: String(b.room || '').trim(),
    date: String(b.date || '').trim(),
    time: String(b.time || '').trim(),
    duration: Number(b.duration) || 1,
    guests: Number(b.guests) || 0,
    pkg: String(b.pkg || '').trim(),
    price: round2(b.price),
    deposit: round2(b.deposit),
    note: String(b.note || '').trim(),
    status: String(b.status || 'مبدئي')
  };
}

app.post('/api/bookings', (req, res) => {
  const b = bookingBody(req.body || {});
  if (!b.name || !b.date || !b.time || !b.room) {
    return res.status(400).json({ ok: false, error: 'الاسم والتاريخ والوقت والمكان مطلوبين' });
  }
  const c = conflict(b);
  if (c) {
    return res.status(409).json({
      ok: false,
      error: `${b.room} محجوز في ${c.time} باسم ${c.name}`,
      conflict: c
    });
  }
  const id = uid('b');
  db.prepare(
    `INSERT INTO bookings (id, type, name, phone, room, date, time, duration, guests, pkg, price, deposit, note, status, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(id, b.type, b.name, b.phone, b.room, b.date, b.time, b.duration, b.guests, b.pkg, b.price, b.deposit, b.note, b.status, Date.now());
  res.json({ ok: true, booking: bookingsList().find((x) => x.id === id) });
});

app.put('/api/bookings/:id', (req, res) => {
  const id = req.params.id;
  const cur = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!cur) return res.status(404).json({ ok: false, error: 'الحجز مش موجود' });
  const b = bookingBody({ ...cur, ...(req.body || {}) });
  const c = conflict(b, id);
  if (c) {
    return res.status(409).json({
      ok: false,
      error: `${b.room} محجوز في ${c.time} باسم ${c.name}`,
      conflict: c
    });
  }
  db.prepare(
    `UPDATE bookings SET type=?, name=?, phone=?, room=?, date=?, time=?, duration=?, guests=?, pkg=?, price=?, deposit=?, note=?, status=? WHERE id=?`
  ).run(b.type, b.name, b.phone, b.room, b.date, b.time, b.duration, b.guests, b.pkg, b.price, b.deposit, b.note, b.status, id);
  res.json({ ok: true, booking: bookingsList().find((x) => x.id === id) });
});

app.delete('/api/bookings/:id', (req, res) => {
  db.prepare('DELETE FROM bookings WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

/* ---------------- الملفات الثابتة ---------------- */
const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (req, res) =>
    res
      .status(200)
      .send('<div style="font-family:sans-serif;direction:rtl;padding:40px">الواجهة لسه ما اتبنتش. شغّل <b>npm run build</b> الأول.</div>')
  );
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: 'حصل خطأ في السيرفر' });
});

app.listen(PORT, () => {
  console.log(`[aura] شغال على البورت ${PORT} — المنطقة الزمنية ${process.env.TZ}`);
});

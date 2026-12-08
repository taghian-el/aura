import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, SEED } from './catalog.js';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'aura.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  price2 REAL,
  emoji TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  code TEXT,
  table_name TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  guests INTEGER DEFAULT 0,
  subtotal REAL DEFAULT 0,
  discount REAL DEFAULT 0,
  total REAL DEFAULT 0,
  payment TEXT,
  staff TEXT,
  note TEXT,
  opened_at INTEGER,
  closed_at INTEGER,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  product_id TEXT,
  name TEXT,
  price REAL DEFAULT 0,
  qty INTEGER DEFAULT 1,
  variant TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT,
  phone TEXT,
  shift TEXT,
  active INTEGER DEFAULT 1,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  date TEXT NOT NULL,
  in_at INTEGER,
  out_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_att ON attendance(staff_id, date);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'room',
  name TEXT,
  phone TEXT,
  room TEXT,
  date TEXT,
  time TEXT,
  duration REAL DEFAULT 1,
  guests INTEGER DEFAULT 0,
  pkg TEXT,
  price REAL DEFAULT 0,
  deposit REAL DEFAULT 0,
  note TEXT,
  status TEXT DEFAULT 'مبدئي',
  created_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_book_date ON bookings(date);
`);

/* ---------- زرع المنيو أول مرة ---------- */
const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
if (count === 0) {
  const ins = db.prepare(
    `INSERT INTO products (id, name, category, price, price2, emoji, active, sort, created_at)
     VALUES (@id, @name, @category, @price, @price2, @emoji, 1, @sort, @created_at)`
  );
  const now = Date.now();
  const seed = db.transaction(() => {
    SEED.forEach((row, i) => {
      const [category, name, price, price2, emoji] = row;
      ins.run({
        id: 'p' + (i + 1),
        name,
        category,
        price,
        price2: price2 == null ? null : price2,
        emoji: emoji || '',
        sort: i,
        created_at: now
      });
    });
  });
  seed();
  console.log('[aura] تم زرع ' + SEED.length + ' صنف من المنيو');
}

export { CATEGORIES };

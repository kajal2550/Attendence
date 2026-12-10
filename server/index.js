const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('path');
const { rateLimit } = require('express-rate-limit');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const AUTH_ENABLED = process.env.NODE_ENV === 'production';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const SESSION_COOKIE = 'painter_khata_session';
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

if (
  AUTH_ENABLED &&
  (!ADMIN_USERNAME || ADMIN_PASSWORD.length < 12 || SESSION_SECRET.length < 32)
) {
  throw new Error(
    'Production requires ADMIN_USERNAME, an ADMIN_PASSWORD of at least 12 characters, and a SESSION_SECRET of at least 32 characters.'
  );
}

if (AUTH_ENABLED) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json());

// Initialize SQLite database
const db = new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'khata.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    rate INTEGER NOT NULL DEFAULT 600,
    role TEXT DEFAULT 'Wall Painter',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('P', 'H', 'A')),
    UNIQUE(worker_id, date),
    FOREIGN KEY(worker_id) REFERENCES workers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    date TEXT NOT NULL,
    mode TEXT DEFAULT 'Cash',
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(worker_id) REFERENCES workers(id) ON DELETE CASCADE
  );
`);

// Seed 10 default workers if table is empty
const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM workers').get();
if (countRow.cnt === 0) {
  const insert = db.prepare('INSERT INTO workers (name, phone, rate, role) VALUES (?, ?, ?, ?)');
  const seedWorkers = [
    ['Worker 01', '', 650, 'Wall Painter'],
    ['Worker 02', '', 600, 'Putty & Primer'],
    ['Worker 03', '', 600, 'Wall Painter'],
    ['Worker 04', '', 700, 'Texture & Design'],
    ['Worker 05', '', 550, 'Helper / Primer'],
    ['Worker 06', '', 600, 'Wall Painter'],
    ['Worker 07', '', 650, 'Exterior Painter'],
    ['Worker 08', '', 550, 'Helper / Sanding'],
    ['Worker 09', '', 700, 'Senior Painter'],
    ['Worker 10', '', 600, 'Wall Painter'],
  ];
  for (const w of seedWorkers) {
    insert.run(...w);
  }
}

function safeEqual(value, expected) {
  if (typeof value !== 'string') return false;
  const actual = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return actual.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actual, expectedBuffer);
}

function getSessionToken(req) {
  const cookiePrefix = `${SESSION_COOKIE}=`;
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookiePrefix));
  return cookie ? cookie.slice(cookiePrefix.length) : '';
}

function hasValidSession(req) {
  if (!AUTH_ENABLED) return true;

  const token = getSessionToken(req);
  const [expiresAt, nonce, signature, ...extra] = token.split('.');
  if (
    extra.length ||
    !/^\d+$/.test(expiresAt || '') ||
    !/^[a-f0-9]{32}$/.test(nonce || '') ||
    !signature
  ) {
    return false;
  }

  const payload = `${expiresAt}.${nonce}`;
  const expectedSignature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const actual = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);
  return Number(expiresAt) > Date.now() &&
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected);
}

function setSessionCookie(req, res, token, maxAge) {
  const cookie = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (req.secure) cookie.push('Secure');
  res.setHeader('Set-Cookie', cookie.join('; '));
}

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => !AUTH_ENABLED,
});

app.get('/api/auth/session', (req, res) => {
  if (hasValidSession(req)) return res.json({ authenticated: true });
  return res.status(401).json({ error: 'Login required' });
});

app.post('/api/auth/login', loginRateLimit, (req, res) => {
  if (!AUTH_ENABLED) return res.json({ authenticated: true });

  const { username, password } = req.body || {};
  if (!safeEqual(username, ADMIN_USERNAME) || !safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Username ya password galat hai.' });
  }

  const expiresAt = Date.now() + SESSION_DURATION_SECONDS * 1000;
  const payload = `${expiresAt}.${crypto.randomBytes(16).toString('hex')}`;
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  setSessionCookie(req, res, `${payload}.${signature}`, SESSION_DURATION_SECONDS);
  return res.json({ authenticated: true });
});

app.post('/api/auth/logout', (req, res) => {
  setSessionCookie(req, res, '', 0);
  res.json({ authenticated: false });
});

app.use('/api', (req, res, next) => {
  if (hasValidSession(req)) return next();
  return res.status(401).json({ error: 'Login required' });
});

// --- WORKERS API ---
app.get('/api/workers', (req, res) => {
  const rows = db.prepare('SELECT * FROM workers ORDER BY id ASC').all();
  res.json(rows);
});

app.post('/api/workers', (req, res) => {
  const { name, phone = '', rate = 600, role = 'Wall Painter' } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const info = db
    .prepare('INSERT INTO workers (name, phone, rate, role) VALUES (?, ?, ?, ?)')
    .run(name, phone, Number(rate), role);
  const created = db.prepare('SELECT * FROM workers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/workers/:id', (req, res) => {
  const { name, phone = '', rate = 600, role = 'Wall Painter' } = req.body;
  db.prepare('UPDATE workers SET name = ?, phone = ?, rate = ?, role = ? WHERE id = ?').run(
    name,
    phone,
    Number(rate),
    role,
    req.params.id
  );
  const updated = db.prepare('SELECT * FROM workers WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/workers/:id', (req, res) => {
  db.prepare('DELETE FROM workers WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- WORKER INDIVIDUAL ATTENDANCE & STATS ---
app.get('/api/workers/:id/attendance', (req, res) => {
  const worker = db.prepare('SELECT * FROM workers WHERE id = ?').get(req.params.id);
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const records = db
    .prepare('SELECT date, status FROM attendance WHERE worker_id = ? ORDER BY date DESC')
    .all(req.params.id);

  const monthlySummary = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month,
              SUM(CASE WHEN status = 'P' THEN 1 ELSE 0 END) AS present,
              SUM(CASE WHEN status = 'H' THEN 1 ELSE 0 END) AS half,
              SUM(CASE WHEN status = 'A' THEN 1 ELSE 0 END) AS absent,
              SUM(CASE WHEN status = 'P' THEN 1 WHEN status = 'H' THEN 0.5 ELSE 0 END) AS totalDays
       FROM attendance
       WHERE worker_id = ?
       GROUP BY substr(date, 1, 7)
       ORDER BY month DESC`
    )
    .all(req.params.id);

  const payRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE worker_id = ?')
    .get(req.params.id);

  const totalDays = monthlySummary.reduce((sum, m) => sum + (m.totalDays || 0), 0);
  const totalEarned = totalDays * worker.rate;
  const totalPaid = payRow.paid || 0;

  res.json({
    worker,
    monthlySummary,
    records,
    totals: {
      totalDays,
      totalEarned,
      totalPaid,
      balanceDue: totalEarned - totalPaid,
    },
  });
});

// --- ATTENDANCE API ---
app.get('/api/attendance', (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date query param required' });
  const rows = db.prepare('SELECT worker_id, status FROM attendance WHERE date = ?').all(date);
  const map = {};
  for (const r of rows) map[r.worker_id] = r.status;
  res.json(map);
});

app.get('/api/attendance/month', (req, res) => {
  const { month } = req.query; // YYYY-MM
  if (!month) return res.status(400).json({ error: 'month query param required' });
  const rows = db
    .prepare('SELECT worker_id, date, status FROM attendance WHERE date LIKE ?')
    .all(`${month}-%`);
  res.json(rows);
});

app.post('/api/attendance', (req, res) => {
  const { worker_id, date, status } = req.body;
  db.prepare(
    `INSERT INTO attendance (worker_id, date, status) VALUES (?, ?, ?)
     ON CONFLICT(worker_id, date) DO UPDATE SET status = excluded.status`
  ).run(worker_id, date, status);
  res.json({ success: true });
});

app.post('/api/attendance/mark-all', (req, res) => {
  const { date, status = 'P' } = req.body;
  const workers = db.prepare('SELECT id FROM workers').all();
  const stmt = db.prepare(
    `INSERT INTO attendance (worker_id, date, status) VALUES (?, ?, ?)
     ON CONFLICT(worker_id, date) DO UPDATE SET status = excluded.status`
  );
  for (const w of workers) {
    stmt.run(w.id, date, status);
  }
  res.json({ success: true });
});

app.delete('/api/attendance', (req, res) => {
  const { worker_id, date } = req.body;
  db.prepare('DELETE FROM attendance WHERE worker_id = ? AND date = ?').run(worker_id, date);
  res.json({ success: true });
});

// --- PAYMENTS API ---
app.get('/api/payments', (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, w.name AS worker_name
       FROM payments p
       JOIN workers w ON w.id = p.worker_id
       ORDER BY p.date DESC, p.id DESC`
    )
    .all();
  res.json(rows);
});

app.post('/api/payments', (req, res) => {
  const { worker_id, amount, date, mode = 'Cash', note = '' } = req.body;
  if (!worker_id || !amount || !date) {
    return res.status(400).json({ error: 'worker_id, amount, and date are required' });
  }
  const info = db
    .prepare('INSERT INTO payments (worker_id, amount, date, mode, note) VALUES (?, ?, ?, ?, ?)')
    .run(worker_id, Number(amount), date, mode, note);
  res.status(201).json({ id: info.lastInsertRowid });
});

app.delete('/api/payments/:id', (req, res) => {
  db.prepare('DELETE FROM payments WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// --- SUMMARY / HISAAB API ---
app.get('/api/summary', (req, res) => {
  const today = req.query.today || new Date().toISOString().slice(0, 10);
  const workers = db.prepare('SELECT * FROM workers ORDER BY id ASC').all();

  const attAgg = db
    .prepare(
      `SELECT worker_id,
              SUM(CASE WHEN status = 'P' THEN 1 WHEN status = 'H' THEN 0.5 ELSE 0 END) AS days
       FROM attendance
       GROUP BY worker_id`
    )
    .all();
  const daysMap = {};
  for (const r of attAgg) daysMap[r.worker_id] = r.days || 0;

  const payAgg = db
    .prepare('SELECT worker_id, SUM(amount) AS paid FROM payments GROUP BY worker_id')
    .all();
  const paidMap = {};
  for (const r of payAgg) paidMap[r.worker_id] = r.paid || 0;

  const todayPresentRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE date = ? AND status IN ('P', 'H')")
    .get(today);

  let totalEarned = 0;
  let totalPaid = 0;
  const workerSummaries = workers.map((w) => {
    const days = daysMap[w.id] || 0;
    const earned = days * w.rate;
    const paid = paidMap[w.id] || 0;
    const due = earned - paid;
    totalEarned += earned;
    totalPaid += paid;
    return { ...w, days, earned, paid, due };
  });

  res.json({
    totalWorkers: workers.length,
    presentToday: todayPresentRow.cnt || 0,
    totalEarned,
    totalPaid,
    balanceDue: totalEarned - totalPaid,
    workers: workerSummaries,
  });
});

const clientBuildPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath));
  app.get('/{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(clientBuildPath, 'index.html'), (error) => {
      if (error) next(error);
    });
  });
}

app.listen(PORT, () => {
  console.log(`Painter Khata server listening on port ${PORT}`);
});

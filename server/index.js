const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('path');
const { rateLimit } = require('express-rate-limit');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const AUTH_ENABLED = process.env.NODE_ENV === 'production';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const SESSION_COOKIE = 'painter_khata_session';
const SESSION_DURATION_SECONDS = 8 * 60 * 60;
const REMEMBERED_SESSION_DURATION_SECONDS = 400 * 24 * 60 * 60;
const SESSION_REFRESH_THRESHOLD_SECONDS = 30 * 24 * 60 * 60;

if (AUTH_ENABLED && !DATABASE_URL) {
  throw new Error('Production requires DATABASE_URL to connect to the persistent PostgreSQL database.');
}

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

const sqliteDb = DATABASE_URL
  ? null
  : new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'khata.db'));
const pool = DATABASE_URL
  ? new Pool({ connectionString: DATABASE_URL, max: 5, connectionTimeoutMillis: 10000 })
  : null;

if (pool) {
  pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error:', error));
}

async function query(sql, params = []) {
  if (pool) return pool.query(sql, params);

  const sqliteSql = sql.replace(/\$(\d+)/g, '?$1');
  const statement = sqliteDb.prepare(sqliteSql);
  if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
    const rows = statement.all(...params);
    return { rows, rowCount: rows.length };
  }

  const result = statement.run(...params);
  return { rows: [], rowCount: Number(result.changes) };
}

function isValidISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}

async function initializeDatabase() {
  const schemas = DATABASE_URL
    ? [
        `CREATE TABLE IF NOT EXISTS workers (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          phone TEXT DEFAULT '',
          rate INTEGER NOT NULL DEFAULT 600,
          role TEXT DEFAULT 'Wall Painter',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS attendance (
          id SERIAL PRIMARY KEY,
          worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
          date TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('P', 'H', 'A')),
          UNIQUE(worker_id, date)
        )`,
        `CREATE TABLE IF NOT EXISTS payments (
          id SERIAL PRIMARY KEY,
          worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
          amount INTEGER NOT NULL,
          date TEXT NOT NULL,
          mode TEXT DEFAULT 'Cash',
          note TEXT DEFAULT '',
          period_start_date TEXT,
          period_end_date TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS salary_deductions (
          id SERIAL PRIMARY KEY,
          worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
          amount INTEGER NOT NULL CHECK(amount > 0),
          date TEXT NOT NULL,
          note TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS app_migrations (
          name TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
      ]
    : [
        `CREATE TABLE IF NOT EXISTS workers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT DEFAULT '',
          rate INTEGER NOT NULL DEFAULT 600,
          role TEXT DEFAULT 'Wall Painter',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS attendance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          worker_id INTEGER NOT NULL,
          date TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('P', 'H', 'A')),
          UNIQUE(worker_id, date),
          FOREIGN KEY(worker_id) REFERENCES workers(id) ON DELETE CASCADE
        )`,
        `CREATE TABLE IF NOT EXISTS payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          worker_id INTEGER NOT NULL,
          amount INTEGER NOT NULL,
          date TEXT NOT NULL,
          mode TEXT DEFAULT 'Cash',
          note TEXT DEFAULT '',
          period_start_date TEXT,
          period_end_date TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY(worker_id) REFERENCES workers(id) ON DELETE CASCADE
        )`,
        `CREATE TABLE IF NOT EXISTS salary_deductions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          worker_id INTEGER NOT NULL,
          amount INTEGER NOT NULL CHECK(amount > 0),
          date TEXT NOT NULL,
          note TEXT DEFAULT '',
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY(worker_id) REFERENCES workers(id) ON DELETE CASCADE
        )`,
      ];

  for (const schema of schemas) await query(schema);

  if (DATABASE_URL) {
    await query('ALTER TABLE payments ADD COLUMN IF NOT EXISTS period_start_date TEXT');
    await query('ALTER TABLE payments ADD COLUMN IF NOT EXISTS period_end_date TEXT');
  } else {
    const { rows: paymentColumns } = await query('PRAGMA table_info(payments)');
    const existingColumns = new Set(paymentColumns.map((column) => column.name));
    if (!existingColumns.has('period_start_date')) {
      await query('ALTER TABLE payments ADD COLUMN period_start_date TEXT');
    }
    if (!existingColumns.has('period_end_date')) {
      await query('ALTER TABLE payments ADD COLUMN period_end_date TEXT');
    }
  }

  if (DATABASE_URL) {
    const migrationResult = await query(
      `WITH migration AS (
         INSERT INTO app_migrations (name)
         VALUES ($1)
         ON CONFLICT (name) DO NOTHING
         RETURNING name
       ), deleted AS (
         DELETE FROM payments
         WHERE EXISTS (SELECT 1 FROM migration)
         RETURNING id
       )
       SELECT COUNT(*) AS deleted_count FROM deleted`,
      ['20261210-clear-test-payments-for-deductions']
    );
    console.log(
      `Deductions-only migration cleared ${migrationResult.rows[0].deleted_count} test payment records.`
    );
  }

  const { rows } = await query('SELECT COUNT(*) AS cnt FROM workers');
  if (Number(rows[0].cnt) === 0) {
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

    for (const worker of seedWorkers) {
      await query(
        'INSERT INTO workers (name, phone, rate, role) VALUES ($1, $2, $3, $4)',
        worker
      );
    }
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

function getSessionDetails(req) {
  const token = getSessionToken(req);
  const parts = token.split('.');
  let expiresAt;
  let nonce;
  let signature;
  let payload;
  let rememberDevice;
  let legacyToken = false;

  if (parts.length === 3) {
    [expiresAt, nonce, signature] = parts;
    payload = `${expiresAt}.${nonce}`;
    rememberDevice = true;
    legacyToken = true;
  } else if (parts.length === 4) {
    const rememberFlag = parts[1];
    if (rememberFlag !== '0' && rememberFlag !== '1') return null;
    [expiresAt, , nonce, signature] = parts;
    payload = `${expiresAt}.${rememberFlag}.${nonce}`;
    rememberDevice = rememberFlag === '1';
  } else {
    return null;
  }

  if (!/^\d+$/.test(expiresAt || '') || !/^[a-f0-9]{32}$/.test(nonce || '') || !signature) {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const actual = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    return null;
  }

  return { expiresAt: Number(expiresAt), rememberDevice, legacyToken };
}

function hasValidSession(req) {
  if (!AUTH_ENABLED) return true;
  const session = getSessionDetails(req);
  return Boolean(session && session.expiresAt > Date.now());
}

function createSession(rememberDevice) {
  const duration = rememberDevice
    ? REMEMBERED_SESSION_DURATION_SECONDS
    : SESSION_DURATION_SECONDS;
  const expiresAt = Date.now() + duration * 1000;
  const rememberFlag = rememberDevice ? '1' : '0';
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${expiresAt}.${rememberFlag}.${nonce}`;
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${signature}`, duration };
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

function refreshRememberedSession(req, res) {
  const session = getSessionDetails(req);
  if (
    !session ||
    !session.rememberDevice ||
    (!session.legacyToken &&
      session.expiresAt - Date.now() > SESSION_REFRESH_THRESHOLD_SECONDS * 1000)
  ) {
    return;
  }

  const renewedSession = createSession(true);
  setSessionCookie(req, res, renewedSession.token, renewedSession.duration);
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
  if (!hasValidSession(req)) return res.status(401).json({ error: 'Login required' });
  refreshRememberedSession(req, res);
  return res.json({ authenticated: true });
});

app.post('/api/auth/login', loginRateLimit, (req, res) => {
  if (!AUTH_ENABLED) return res.json({ authenticated: true });

  const { username, password, rememberDevice } = req.body || {};
  if (!safeEqual(username, ADMIN_USERNAME) || !safeEqual(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: 'Username ya password galat hai.' });
  }

  const session = createSession(rememberDevice === true);
  setSessionCookie(req, res, session.token, session.duration);
  return res.json({ authenticated: true });
});

app.post('/api/auth/logout', (req, res) => {
  setSessionCookie(req, res, '', 0);
  res.json({ authenticated: false });
});

app.use('/api', (req, res, next) => {
  if (hasValidSession(req)) {
    refreshRememberedSession(req, res);
    return next();
  }
  return res.status(401).json({ error: 'Login required' });
});

// --- WORKERS API ---
app.get('/api/workers', async (req, res) => {
  const { rows } = await query('SELECT * FROM workers ORDER BY id ASC');
  res.json(rows);
});

app.post('/api/workers', async (req, res) => {
  const { name, phone = '', rate = 600, role = 'Wall Painter' } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const { rows } = await query(
    'INSERT INTO workers (name, phone, rate, role) VALUES ($1, $2, $3, $4) RETURNING *',
    [name, phone, Number(rate), role]
  );
  res.status(201).json(rows[0]);
});

app.put('/api/workers/:id', async (req, res) => {
  const { name, phone = '', rate = 600, role = 'Wall Painter' } = req.body;
  const { rows } = await query(
    'UPDATE workers SET name = $1, phone = $2, rate = $3, role = $4 WHERE id = $5 RETURNING *',
    [name, phone, Number(rate), role, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Worker not found' });
  res.json(rows[0]);
});

app.delete('/api/workers/:id', async (req, res) => {
  await query('DELETE FROM workers WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// --- WORKER INDIVIDUAL ATTENDANCE & STATS ---
app.get('/api/workers/:id/attendance', async (req, res) => {
  const workerResult = await query('SELECT * FROM workers WHERE id = $1', [req.params.id]);
  const worker = workerResult.rows[0];
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const recordsResult = await query(
    'SELECT date, status FROM attendance WHERE worker_id = $1 ORDER BY date DESC',
    [req.params.id]
  );

  const monthlySummaryResult = await query(
    `SELECT substr(date, 1, 7) AS month,
              SUM(CASE WHEN status = 'P' THEN 1 ELSE 0 END) AS present,
              SUM(CASE WHEN status = 'H' THEN 1 ELSE 0 END) AS half,
              SUM(CASE WHEN status = 'A' THEN 1 ELSE 0 END) AS absent,
              SUM(CASE WHEN status = 'P' THEN 1 WHEN status = 'H' THEN 0.5 ELSE 0 END) AS "totalDays"
       FROM attendance
       WHERE worker_id = $1
       GROUP BY substr(date, 1, 7)
       ORDER BY month DESC`,
    [req.params.id]
  );

  const monthlySummary = monthlySummaryResult.rows.map((row) => ({
    ...row,
    present: Number(row.present || 0),
    half: Number(row.half || 0),
    absent: Number(row.absent || 0),
    totalDays: Number(row.totalDays || 0),
  }));
  res.json({
    worker,
    monthlySummary,
    records: recordsResult.rows,
  });
});

// --- ATTENDANCE API ---
app.get('/api/attendance', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date query param required' });
  const { rows } = await query(
    'SELECT worker_id, status FROM attendance WHERE date = $1',
    [date]
  );
  const map = {};
  for (const r of rows) map[r.worker_id] = r.status;
  res.json(map);
});

app.get('/api/attendance/month', async (req, res) => {
  const { month } = req.query; // YYYY-MM
  if (!month) return res.status(400).json({ error: 'month query param required' });
  const { rows } = await query(
    'SELECT worker_id, date, status FROM attendance WHERE date LIKE $1',
    [`${month}-%`]
  );
  res.json(rows);
});

app.post('/api/attendance', async (req, res) => {
  const { worker_id, date, status } = req.body;
  await query(
    `INSERT INTO attendance (worker_id, date, status) VALUES ($1, $2, $3)
     ON CONFLICT(worker_id, date) DO UPDATE SET status = EXCLUDED.status`,
    [worker_id, date, status]
  );
  res.json({ success: true });
});

app.post('/api/attendance/mark-all', async (req, res) => {
  const { date, status = 'P' } = req.body;
  await query(
    `INSERT INTO attendance (worker_id, date, status)
     SELECT id, $1, $2 FROM workers WHERE true
     ON CONFLICT(worker_id, date) DO UPDATE SET status = EXCLUDED.status`,
    [date, status]
  );
  res.json({ success: true });
});

app.delete('/api/attendance', async (req, res) => {
  const { worker_id, date } = req.body;
  await query('DELETE FROM attendance WHERE worker_id = $1 AND date = $2', [worker_id, date]);
  res.json({ success: true });
});

// --- PAYMENTS API ---
app.get('/api/payments/calculate', async (req, res) => {
  const workerId = Number(req.query.worker_id);
  const startDate = req.query.start_date;
  const endDate = req.query.end_date;
  if (
    !Number.isInteger(workerId) ||
    workerId <= 0 ||
    !isValidISODate(startDate) ||
    !isValidISODate(endDate) ||
    startDate > endDate
  ) {
    return res.status(400).json({ error: 'Worker and a valid start/end date range are required.' });
  }

  const workerResult = await query(
    'SELECT id, name, rate FROM workers WHERE id = $1',
    [workerId]
  );
  const worker = workerResult.rows[0];
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const [attendanceResult, deductionResult] = await Promise.all([
    query(
      `SELECT SUM(CASE WHEN status = 'P' THEN 1 WHEN status = 'H' THEN 0.5 ELSE 0 END) AS total_days
       FROM attendance
       WHERE worker_id = $1 AND date BETWEEN $2 AND $3`,
      [workerId, startDate, endDate]
    ),
    query(
      `SELECT SUM(amount) AS total_deductions
       FROM salary_deductions
       WHERE worker_id = $1 AND date BETWEEN $2 AND $3`,
      [workerId, startDate, endDate]
    ),
  ]);
  const totalDays = Number(attendanceResult.rows[0].total_days || 0);
  const dailyRate = Number(worker.rate);
  const deductionAmount = Number(deductionResult.rows[0].total_deductions || 0);
  const grossAmount = totalDays * dailyRate;

  res.json({
    worker_id: worker.id,
    worker_name: worker.name,
    start_date: startDate,
    end_date: endDate,
    total_days: totalDays,
    daily_rate: dailyRate,
    gross_amount: grossAmount,
    deduction_amount: deductionAmount,
    payable_amount: grossAmount - deductionAmount,
  });
});

app.get('/api/payments', async (req, res) => {
  const { rows } = await query(
    `SELECT p.*, w.name AS worker_name
       FROM payments p
       JOIN workers w ON w.id = p.worker_id
       ORDER BY p.date DESC, p.id DESC`
  );
  res.json(rows);
});

app.post('/api/payments', async (req, res) => {
  const {
    worker_id,
    amount,
    date,
    mode = 'Cash',
    note = '',
    period_start_date,
    period_end_date,
  } = req.body || {};
  const workerId = Number(worker_id);
  const paymentAmount = Number(amount);
  const validModes = ['Cash', 'UPI / PhonePe', 'Bank Transfer'];
  const hasSalaryPeriod = period_start_date !== undefined || period_end_date !== undefined;
  const validSalaryPeriod =
    !hasSalaryPeriod ||
    (isValidISODate(period_start_date) &&
      isValidISODate(period_end_date) &&
      period_start_date <= period_end_date);
  if (
    !Number.isInteger(workerId) ||
    workerId <= 0 ||
    !Number.isInteger(paymentAmount) ||
    paymentAmount <= 0 ||
    !isValidISODate(date) ||
    !validSalaryPeriod ||
    !validModes.includes(mode) ||
    typeof note !== 'string' ||
    note.length > 500
  ) {
    return res.status(400).json({ error: 'Worker, positive amount, valid date, mode, and short note are required.' });
  }

  const workerResult = await query('SELECT id FROM workers WHERE id = $1', [workerId]);
  if (!workerResult.rows[0]) return res.status(404).json({ error: 'Worker not found' });

  const { rows } = await query(
    `INSERT INTO payments (
       worker_id, amount, date, mode, note, period_start_date, period_end_date
     ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      workerId,
      paymentAmount,
      date,
      mode,
      note.trim(),
      period_start_date || null,
      period_end_date || null,
    ]
  );
  res.status(201).json({ id: rows[0].id });
});

app.delete('/api/payments/:id', async (req, res) => {
  const result = await query('DELETE FROM payments WHERE id = $1', [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Payment not found' });
  res.json({ success: true });
});

// --- SALARY DEDUCTIONS API ---
app.get('/api/deductions', async (req, res) => {
  const { rows } = await query(
    `SELECT d.*, w.name AS worker_name
       FROM salary_deductions d
       JOIN workers w ON w.id = d.worker_id
       ORDER BY d.date DESC, d.id DESC`
  );
  res.json(rows);
});

app.post('/api/deductions', async (req, res) => {
  const { worker_id, amount, date, note = '' } = req.body || {};
  const workerId = Number(worker_id);
  const deductionAmount = Number(amount);
  const parsedDate = typeof date === 'string' ? new Date(`${date}T00:00:00.000Z`) : null;
  if (
    !Number.isInteger(workerId) ||
    workerId <= 0 ||
    !Number.isInteger(deductionAmount) ||
    deductionAmount <= 0 ||
    !date ||
    !parsedDate ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    typeof note !== 'string' ||
    note.length > 500
  ) {
    return res.status(400).json({ error: 'Worker, positive amount, valid date, and short note are required.' });
  }

  const workerResult = await query('SELECT id FROM workers WHERE id = $1', [workerId]);
  if (!workerResult.rows[0]) return res.status(404).json({ error: 'Worker not found' });

  const { rows } = await query(
    'INSERT INTO salary_deductions (worker_id, amount, date, note) VALUES ($1, $2, $3, $4) RETURNING id',
    [workerId, deductionAmount, date, note.trim()]
  );
  res.status(201).json({ id: rows[0].id });
});

app.delete('/api/deductions/:id', async (req, res) => {
  const result = await query('DELETE FROM salary_deductions WHERE id = $1', [req.params.id]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Deduction not found' });
  res.json({ success: true });
});

// --- SUMMARY / HISAAB API ---
app.get('/api/summary', async (req, res) => {
  const today = req.query.today || new Date().toISOString().slice(0, 10);
  const workersResult = await query('SELECT * FROM workers ORDER BY id ASC');

  const attAggResult = await query(
    `SELECT worker_id,
              SUM(CASE WHEN status = 'P' THEN 1 WHEN status = 'H' THEN 0.5 ELSE 0 END) AS days
       FROM attendance
       GROUP BY worker_id`
  );
  const daysMap = {};
  for (const r of attAggResult.rows) daysMap[r.worker_id] = Number(r.days || 0);

  const todayPresentResult = await query(
    "SELECT COUNT(*) AS cnt FROM attendance WHERE date = $1 AND status IN ('P', 'H')",
    [today]
  );

  const workerSummaries = workersResult.rows.map((w) => {
    const days = daysMap[w.id] || 0;
    return { ...w, days };
  });

  res.json({
    totalWorkers: workersResult.rows.length,
    presentToday: Number(todayPresentResult.rows[0].cnt || 0),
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

let server;

initializeDatabase()
  .then(() => {
    server = app.listen(PORT, () => {
      console.log(`Painter Records server listening on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Database initialization failed:', error);
    if (pool) {
      pool.end().finally(() => {
        process.exitCode = 1;
      });
    } else {
      sqliteDb.close();
      process.exitCode = 1;
    }
  });

process.on('SIGTERM', () => {
  if (!server) return;
  server.close(() => {
    if (pool) {
      pool.end().catch((error) => {
        console.error('Failed to close PostgreSQL pool:', error);
        process.exitCode = 1;
      });
    } else {
      sqliteDb.close();
    }
  });
});

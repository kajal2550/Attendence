const express = require('express');
const cors = require('cors');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// Initialize SQLite database
const db = new DatabaseSync(path.join(__dirname, 'khata.db'));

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

app.listen(PORT, () => {
  console.log(`Painter Khata SQLite server running on http://localhost:${PORT}`);
});

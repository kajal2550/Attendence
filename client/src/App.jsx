import { useEffect, useState, useCallback } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  useNavigate,
} from 'react-router-dom';
import {
  Paintbrush,
  LayoutDashboard,
  Users,
  CalendarCheck,
  IndianRupee,
  Wallet,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit3,
  CalendarDays,
  Phone,
  X,
  Menu,
  Bell,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import WorkerDetail from './WorkerDetail.jsx';
import WorkerPayment from './WorkerPayment.jsx';

const todayISO = () => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
};

const currentMonthISO = () => todayISO().slice(0, 7);
const formatINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

function AuthGate({ children }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/session')
      .then((response) => {
        if (active) setAuthenticated(response.ok);
      })
      .catch(() => {
        if (active) setError('Server se connection nahi ho paaya. Refresh karke try karein.');
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (event) => {
    event.preventDefault();
    setError('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberDevice }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || 'Login nahi ho paaya.');
        return;
      }

      setAuthenticated(true);
      setPassword('');
    } catch {
      setError('Server se connection nahi ho paaya. Dobara try karein.');
    }
  };

  const logout = async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Logout nahi ho paaya. Dobara try karein.');
    setAuthenticated(false);
    setPassword('');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100 text-slate-600">
        Loading Painter Khata...
      </div>
    );
  }

  if (authenticated) return children(logout);

  return (
    <div className="min-h-screen grid place-items-center bg-slate-100 p-4">
      <form
        onSubmit={login}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white">
            <Paintbrush className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Painter Khata</h1>
            <p className="text-sm text-slate-500">Admin login</p>
          </div>
        </div>
        <label className="mb-1 block text-sm font-semibold text-slate-700" htmlFor="admin-username">
          Username
        </label>
        <input
          id="admin-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          required
          className="mb-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <label className="mb-1 block text-sm font-semibold text-slate-700" htmlFor="admin-password">
          Password
        </label>
        <input
          id="admin-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <label
          htmlFor="remember-device"
          className="mt-4 flex items-center gap-2 text-sm text-slate-600"
        >
          <input
            id="remember-device"
            type="checkbox"
            checked={rememberDevice}
            onChange={(event) => setRememberDevice(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          Is phone par login yaad rakho (Logout tak)
        </label>
        <p className="mt-1 text-xs text-slate-500">
          Password store nahi hota; app khulte hi auto-login hoga.
        </p>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
        <button
          type="submit"
          className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700"
        >
          Login
        </button>
      </form>
    </div>
  );
}

function AppContent({ onLogout }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [summary, setSummary] = useState({
    totalWorkers: 0,
    presentToday: 0,
    totalEarned: 0,
    totalPaid: 0,
    balanceDue: 0,
    workers: [],
  });

  const [attDate, setAttDate] = useState(todayISO());
  const [attendanceMap, setAttendanceMap] = useState({});
  const [payments, setPayments] = useState([]);
  const [paymentFilter, setPaymentFilter] = useState('all');

  const [regMonth, setRegMonth] = useState(currentMonthISO());
  const [monthRows, setMonthRows] = useState([]);

  const [workerModal, setWorkerModal] = useState(null);
  const [paymentModal, setPaymentModal] = useState(null);
  const [toast, setToast] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, text: 'Painter Khata ready hai!', time: 'Just now' },
  ]);

  const addNotif = (text) => {
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setNotifications((prev) => [{ id: Date.now(), text, time }, ...prev].slice(0, 15));
  };

  const showToast = (msg) => {
    setToast(msg);
    addNotif(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleLogout = async () => {
    try {
      await onLogout();
    } catch (logoutError) {
      showToast(logoutError.message);
    }
  };

  const fetchSummary = useCallback(async () => {
    const res = await fetch(`/api/summary?today=${todayISO()}`);
    const data = await res.json();
    setSummary(data);
  }, []);

  const fetchAttendance = useCallback(async (date) => {
    const res = await fetch(`/api/attendance?date=${date}`);
    const data = await res.json();
    setAttendanceMap(data);
  }, []);

  const fetchPayments = useCallback(async () => {
    const res = await fetch('/api/payments');
    const data = await res.json();
    setPayments(data);
  }, []);

  const fetchMonthRegister = useCallback(async (month) => {
    const res = await fetch(`/api/attendance/month?month=${month}`);
    const data = await res.json();
    setMonthRows(data);
  }, []);

  useEffect(() => {
    fetchSummary();
    fetchPayments();
  }, [fetchSummary, fetchPayments]);

  useEffect(() => {
    fetchAttendance(attDate);
  }, [attDate, fetchAttendance]);

  useEffect(() => {
    fetchMonthRegister(regMonth);
  }, [regMonth, fetchMonthRegister]);

  const setWorkerAttendance = async (worker_id, status) => {
    setAttendanceMap((prev) => ({ ...prev, [worker_id]: status }));
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worker_id, date: attDate, status }),
    });
    const w = summary.workers.find((x) => x.id === worker_id);
    const label = status === 'P' ? 'Present' : status === 'H' ? 'Half Day' : 'Chutti';
    addNotif(`${w ? w.name : 'Worker'} marked ${label} (${attDate})`);
    fetchSummary();
  };

  const clearWorkerAttendance = async (worker_id) => {
    setAttendanceMap((prev) => {
      const next = { ...prev };
      delete next[worker_id];
      return next;
    });
    await fetch('/api/attendance', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ worker_id, date: attDate }),
    });
    fetchSummary();
  };

  const markAllPresent = async () => {
    await fetch('/api/attendance/mark-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: attDate, status: 'P' }),
    });
    fetchAttendance(attDate);
    fetchSummary();
    showToast('Sabhi workers Present mark ho gaye!');
  };

  const shiftDay = (delta) => {
    const d = new Date(attDate);
    d.setDate(d.getDate() + delta);
    setAttDate(d.toISOString().slice(0, 10));
  };

  const saveWorker = async (e) => {
    e.preventDefault();
    const isEdit = Boolean(workerModal.id);
    const url = isEdit ? `/api/workers/${workerModal.id}` : '/api/workers';
    const method = isEdit ? 'PUT' : 'POST';

    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workerModal),
    });
    setWorkerModal(null);
    fetchSummary();
    showToast(isEdit ? 'Worker update ho gaya!' : 'Naya worker add ho gaya!');
  };

  const deleteWorker = async (id) => {
    if (!confirm('Kya aap is worker ko remove karna chahte hain?')) return;
    await fetch(`/api/workers/${id}`, { method: 'DELETE' });
    fetchSummary();
    fetchPayments();
    showToast('Worker remove ho gaya');
  };

  const savePayment = async (e) => {
    e.preventDefault();
    await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(paymentModal),
    });
    setPaymentModal(null);
    fetchSummary();
    fetchPayments();
    showToast('Payment save ho gaya!');
  };

  const deletePayment = async (id) => {
    if (!confirm('Is payment entry ko delete karein?')) return;
    await fetch(`/api/payments/${id}`, { method: 'DELETE' });
    fetchSummary();
    fetchPayments();
    showToast('Payment delete ho gaya');
  };

  const filteredPayments =
    paymentFilter === 'all'
      ? payments
      : payments.filter((p) => String(p.worker_id) === String(paymentFilter));

  const [regYear, regMon] = regMonth.split('-').map(Number);
  const daysInMonth = new Date(regYear, regMon, 0).getDate();
  const monthLookup = {};
  for (const r of monthRows) {
    if (!monthLookup[r.worker_id]) monthLookup[r.worker_id] = {};
    monthLookup[r.worker_id][r.date] = r.status;
  }

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/attendance', label: 'Daily Attendance', icon: CalendarCheck },
    { to: '/workers', label: 'Workers List', icon: Users },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden transition-colors ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top Navbar (Hero Blue) */}
      <header className="bg-blue-600 text-white sticky top-0 z-40 shadow-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 grid place-items-center shadow">
              <Paintbrush className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-2xl leading-tight">Painter Khata</div>
              <div className="text-sm text-slate-300">Thekedar Register</div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[8px] text-xs font-bold transition-all bg-white text-blue-600 border border-slate-200 shadow-[0_2px_8px_rgba(15,23,42,0.18)] ${
                      isActive
                        ? 'ring-2 ring-blue-300 shadow-[0_4px_12px_rgba(15,23,42,0.22)]'
                        : 'hover:-translate-y-px hover:shadow-[0_5px_14px_rgba(15,23,42,0.22)]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 relative">
            {/* Day / Night Mode Toggle */}
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl bg-white hover:bg-blue-50 text-amber-500 cursor-pointer transition"
              title={darkMode ? 'Switch to Day Mode' : 'Switch to Night Mode'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="p-2 rounded-xl bg-white hover:bg-blue-50 text-blue-600 cursor-pointer relative transition"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold grid place-items-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                  <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
                    <span className="font-bold text-xs uppercase text-slate-500">
                      Activity Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setNotifications([])}
                        className="text-xs text-blue-600 hover:underline cursor-pointer"
                      >
                        Clear all
                      </button>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        aria-label="Close notifications"
                        title="Close"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No new notifications
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                        >
                          <div className="font-semibold text-slate-800">{n.text}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{n.time}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="hidden rounded-xl bg-white p-2 text-blue-600 transition hover:bg-blue-50 md:inline-flex"
              aria-label="Logout"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg bg-slate-800 text-slate-200"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Nav Dropdown */}
        {sidebarOpen && (
          <div className="md:hidden border-t border-slate-800 px-4 py-2 space-y-1 bg-slate-900">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold ${
                      isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              );
            })}
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto">
          <Routes>
            {/* PAGE 1: DASHBOARD */}
            <Route
              path="/"
              element={
                <div className="relative left-1/2 -translate-x-1/2 -mt-4 md:-mt-6 flex h-[calc(100dvh-7.5rem)] w-screen flex-col justify-end overflow-hidden px-4 py-6 shadow-md md:h-[calc(100dvh-8rem)] md:px-8 md:py-10">
                  <img
                    src="/painting-banner.jpg"
                    alt="House Wall Painting"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-slate-900/45" />
                  <div className="relative z-10 mx-auto w-full max-w-6xl space-y-5">
                    <div className="text-white">
                      <h1 className="text-3xl font-extrabold md:text-4xl">Painter Khata</h1>
                      <p className="mt-1 text-sm text-slate-200 md:text-base">
                        Aaj ka hisaab, workers ki haazri aur payment register
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-white/70 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                          <span>Total Workers</span>
                          <Users className="h-4 w-4 text-slate-400" />
                        </div>
                        <div className="text-2xl font-extrabold">{summary.totalWorkers}</div>
                      </div>

                      <div className="rounded-2xl border border-white/70 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                          <span>Today Present</span>
                          <CalendarCheck className="h-4 w-4 text-emerald-500" />
                        </div>
                        <div className="text-2xl font-extrabold text-emerald-600">
                          {summary.presentToday}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <button
                        onClick={() => navigate('/attendance')}
                        className="cursor-pointer rounded-2xl border-[5px] border-blue-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-blue-700"
                      >
                        <CalendarCheck className="mb-1.5 h-5 w-5 text-blue-600" />
                        <div className="text-sm font-bold">Mark Today Attendance</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Kaun aaya, kaun chutti par hai
                        </div>
                      </button>

                      <button
                        onClick={() => navigate('/workers')}
                        className="cursor-pointer rounded-2xl border-[5px] border-blue-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-blue-700"
                      >
                        <Users className="mb-1.5 h-5 w-5 text-emerald-600" />
                        <div className="text-sm font-bold">Workers List</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Sabhi workers aur unki monthly details
                        </div>
                      </button>

                      <button
                        onClick={() => navigate('/payments')}
                        className="cursor-pointer rounded-2xl border-[5px] border-blue-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-blue-700"
                      >
                        <Wallet className="mb-1.5 h-5 w-5 text-rose-600" />
                        <div className="text-sm font-bold">Salary Deduction</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Worker chunein aur salary se deduction karein
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              }
            />

            {/* PAGE 2: DAILY ATTENDANCE */}
            <Route
              path="/attendance"
              element={
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => shiftDay(-1)}
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <input
                        type="date"
                        value={attDate}
                        onChange={(e) => setAttDate(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium"
                      />
                      <button
                        onClick={() => shiftDay(1)}
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setAttDate(todayISO())}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold cursor-pointer"
                      >
                        Today
                      </button>
                    </div>

                    <button
                      onClick={markAllPresent}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Mark All Present
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {summary.workers.map((w) => {
                      const status = attendanceMap[w.id] || '';
                      const initials = w.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <div
                          key={w.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold grid place-items-center text-sm">
                              {initials}
                            </div>
                            <div>
                              <button
                                onClick={() => navigate(`/worker/${w.id}`)}
                                className="font-bold text-slate-900 hover:text-blue-600 hover:underline text-left cursor-pointer"
                              >
                                {w.name}
                              </button>
                              <div className="text-xs text-slate-500">
                                {w.role} • {formatINR(w.rate)}/day
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setWorkerAttendance(w.id, 'P')}
                              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                status === 'P'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Present
                            </button>

                            <button
                              onClick={() => setWorkerAttendance(w.id, 'H')}
                              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                status === 'H'
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" /> Half
                            </button>

                            <button
                              onClick={() => setWorkerAttendance(w.id, 'A')}
                              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                status === 'A'
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" /> Chutti
                            </button>

                            {status && (
                              <button
                                onClick={() => clearWorkerAttendance(w.id)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                                title="Clear attendance"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              }
            />

            {/* PAGE 3: PAYMENTS & HISAAB */}
            <Route
              path="/payments"
              element={
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <h2 className="text-lg font-bold">Worker Payment &amp; Balance (Hisaab)</h2>
                    <button
                      onClick={() =>
                        setPaymentModal({
                          worker_id: summary.workers[0]?.id || '',
                          amount: '',
                          date: todayISO(),
                          mode: 'Cash',
                          note: '',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Give Payment
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                          <th className="py-3 px-3">Worker</th>
                          <th className="py-3 px-3">Rate</th>
                          <th className="py-3 px-3">Days</th>
                          <th className="py-3 px-3">Earned</th>
                          <th className="py-3 px-3">Paid</th>
                          <th className="py-3 px-3">Balance Due</th>
                          <th className="py-3 px-3">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.workers.map((w) => (
                          <tr key={w.id} className="border-b border-slate-100 hover:bg-slate-50/60">
                            <td className="py-3 px-3 font-semibold">
                              <button
                                onClick={() => navigate(`/worker/${w.id}`)}
                                className="hover:text-blue-600 hover:underline cursor-pointer"
                              >
                                {w.name}
                              </button>
                            </td>
                            <td className="py-3 px-3">{formatINR(w.rate)}</td>
                            <td className="py-3 px-3">{w.days}</td>
                            <td className="py-3 px-3">{formatINR(w.earned)}</td>
                            <td className="py-3 px-3">{formatINR(w.paid)}</td>
                            <td
                              className={`py-3 px-3 font-bold ${
                                w.due > 0 ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {formatINR(w.due)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() =>
                                    setPaymentModal({
                                      worker_id: w.id,
                                      amount: '',
                                      date: todayISO(),
                                      mode: 'Cash',
                                      note: '',
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  + Pay
                                </button>
                                <button
                                  onClick={() => navigate(`/worker/${w.id}/payment`)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Deduct
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-7 pt-5 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <h3 className="font-bold text-base">Recent Payment Entries</h3>
                      <select
                        value={paymentFilter}
                        onChange={(e) => setPaymentFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      >
                        <option value="all">All Workers</option>
                        {summary.workers.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {filteredPayments.length === 0 ? (
                      <div className="text-center py-8 text-slate-400 text-sm">
                        Abhi tak koi payment entry nahi hai.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredPayments.map((p) => (
                          <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                          >
                            <div>
                              <div className="font-semibold text-sm">{p.worker_name}</div>
                              <div className="text-xs text-slate-500">
                                {p.date} • {p.mode}
                                {p.note ? ` • ${p.note}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-emerald-600">
                                {formatINR(p.amount)}
                              </span>
                              <button
                                onClick={() => deletePayment(p.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              }
            />

            {/* PAGE 4: WORKERS LIST */}
            <Route
              path="/workers"
              element={
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-bold">Manage Workers</h2>
                    <button
                      onClick={() =>
                        setWorkerModal({ name: '', phone: '', rate: 600, role: 'Wall Painter' })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add New Worker
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {summary.workers.map((w) => (
                      <div
                        key={w.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <button
                            onClick={() => navigate(`/worker/${w.id}`)}
                            className="font-bold text-base hover:text-blue-600 hover:underline text-left cursor-pointer"
                          >
                            {w.name}
                          </button>
                          <div className="text-xs text-slate-500 mb-2">{w.role}</div>
                          <div className="text-xs text-slate-600 flex items-center gap-1.5 mb-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {w.phone || 'No phone'}
                          </div>
                          <div className="text-xs text-slate-600">
                            Rate: <strong>{formatINR(w.rate)}/day</strong> • Days:{' '}
                            <strong>{w.days}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                          <button
                            onClick={() => setWorkerModal({ ...w })}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            onClick={() => deleteWorker(w.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              }
            />

            {/* PAGE 5: MONTHLY REGISTER */}
            <Route
              path="/register"
              element={
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="text-lg font-bold">Monthly Attendance Register</h2>
                    <input
                      type="month"
                      value={regMonth}
                      onChange={(e) => setRegMonth(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                      P = Present (1)
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">
                      H = Half Day (0.5)
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700">
                      A = Chutti (0)
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-center border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="py-2 px-2 text-left sticky left-0 bg-slate-50">Worker</th>
                          {Array.from({ length: daysInMonth }, (_, i) => (
                            <th key={i + 1} className="py-2 px-1.5">
                              {i + 1}
                            </th>
                          ))}
                          <th className="py-2 px-2">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.workers.map((w) => {
                          let total = 0;
                          return (
                            <tr key={w.id} className="border-b border-slate-100">
                              <td className="py-2 px-2 text-left font-semibold sticky left-0 bg-white whitespace-nowrap">
                                {w.name}
                              </td>
                              {Array.from({ length: daysInMonth }, (_, i) => {
                                const dStr = `${regMonth}-${String(i + 1).padStart(2, '0')}`;
                                const s = monthLookup[w.id]?.[dStr] || '-';
                                if (s === 'P') total += 1;
                                else if (s === 'H') total += 0.5;
                                const color =
                                  s === 'P'
                                    ? 'text-emerald-600 font-bold'
                                    : s === 'H'
                                    ? 'text-amber-600 font-bold'
                                    : s === 'A'
                                    ? 'text-rose-600 font-bold'
                                    : 'text-slate-300';
                                return (
                                  <td key={i} className={`py-2 px-1.5 ${color}`}>
                                    {s}
                                  </td>
                                );
                              })}
                              <td className="py-2 px-2 font-bold">{total}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            />

            {/* PAGE 6: WORKER INDIVIDUAL ATTENDANCE DETAIL */}
            <Route path="/worker/:id" element={<WorkerDetail />} />
            <Route path="/worker/:id/payment" element={<WorkerPayment />} />
          </Routes>
        </main>
      </div>

      <footer
        className={`flex h-10 shrink-0 items-center justify-center border-t text-xs ${
          darkMode
            ? 'border-slate-800 bg-slate-900 text-slate-400'
            : 'border-slate-200 bg-white text-slate-500'
        }`}
      >
        © {new Date().getFullYear()} Painter Khata · Thekedar Register
      </footer>

      {/* MODAL: ADD / EDIT WORKER */}
      {workerModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {workerModal.id ? 'Edit Worker' : 'Add Worker'}
              </h3>
              <button
                onClick={() => setWorkerModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveWorker} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Worker Name *
                </label>
                <input
                  required
                  value={workerModal.name}
                  onChange={(e) => setWorkerModal({ ...workerModal, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  placeholder="e.g., Ramesh Kumar"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Phone
                  </label>
                  <input
                    value={workerModal.phone}
                    onChange={(e) => setWorkerModal({ ...workerModal, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Daily Rate (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    value={workerModal.rate}
                    onChange={(e) => setWorkerModal({ ...workerModal, rate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Work Type
                </label>
                <input
                  value={workerModal.role}
                  onChange={(e) => setWorkerModal({ ...workerModal, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  placeholder="Wall Painter, Putty, Primer"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWorkerModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PAYMENT */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Record Payment (Paisa Diya)</h3>
              <button
                onClick={() => setPaymentModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={savePayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Select Worker *
                </label>
                <select
                  required
                  value={paymentModal.worker_id}
                  onChange={(e) =>
                    setPaymentModal({ ...paymentModal, worker_id: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {summary.workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={paymentModal.amount}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, amount: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    placeholder="1000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentModal.date}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Mode
                  </label>
                  <select
                    value={paymentModal.mode}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, mode: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI / PhonePe">UPI / PhonePe</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Note
                  </label>
                  <input
                    value={paymentModal.note}
                    onChange={(e) =>
                      setPaymentModal({ ...paymentModal, note: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    placeholder="Kharchi / Hafta"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg z-50">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthGate>{(logout) => <AppContent onLogout={logout} />}</AuthGate>
    </BrowserRouter>
  );
}

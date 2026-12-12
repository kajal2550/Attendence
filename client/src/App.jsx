import { useEffect, useState, useCallback } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useNavigate,
  useLocation,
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
import Payments from './Payments.jsx';
import SalaryDeductions from './SalaryDeductions.jsx';
import { LanguageProvider, useLanguage } from './i18n.jsx';

const todayISO = () => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
};

const currentMonthISO = () => todayISO().slice(0, 7);
const formatINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

function AuthGate({ children }) {
  const { t } = useLanguage();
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
        if (active) setError(t('Server se connection nahi ho paaya. Refresh karke try karein.'));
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
        setError(result.error || t('Login nahi ho paaya.'));
        return;
      }

      setAuthenticated(true);
      setPassword('');
    } catch {
      setError(t('Server se connection nahi ho paaya. Dobara try karein.'));
    }
  };

  const logout = async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error(t('Logout nahi ho paaya. Dobara try karein.'));
    setAuthenticated(false);
    setPassword('');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-100 text-slate-600">
        {t('Loading Painter Record...')}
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
            <h1 className="text-xl font-extrabold text-slate-900">Painter Record</h1>
            <p className="text-sm text-slate-500">{t('Admin login')}</p>
          </div>
        </div>
        <label className="mb-1 block text-sm font-semibold text-slate-700" htmlFor="admin-username">
          {t('Username')}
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
          {t('Password')}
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
          {t('Is phone par login yaad rakho (Logout tak)')}
        </label>
        <p className="mt-1 text-xs text-slate-500">
          {t('Password store nahi hota; app khulte hi auto-login hoga.')}
        </p>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
        <button
          type="submit"
          className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700"
        >
          {t('Login')}
        </button>
      </form>
    </div>
  );
}

function AppContent({ onLogout }) {
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [summary, setSummary] = useState({
    totalWorkers: 0,
    presentToday: 0,
    workers: [],
  });

  const [attDate, setAttDate] = useState(todayISO());
  const [attendanceMap, setAttendanceMap] = useState({});

  const [regMonth, setRegMonth] = useState(currentMonthISO());
  const [monthRows, setMonthRows] = useState([]);

  const [workerModal, setWorkerModal] = useState(null);
  const [workerEditMode, setWorkerEditMode] = useState(false);
  const [toast, setToast] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, text: 'Painter Record ready hai!', time: 'Just now' },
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

  const fetchMonthRegister = useCallback(async (month) => {
    const res = await fetch(`/api/attendance/month?month=${month}`);
    const data = await res.json();
    setMonthRows(data);
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchAttendance(attDate);
  }, [attDate, fetchAttendance]);

  useEffect(() => {
    fetchMonthRegister(regMonth);
  }, [regMonth, fetchMonthRegister]);

  const setWorkerAttendance = async (worker_id, status) => {
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worker_id, date: attDate, status }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Attendance save nahi hui.');

      await Promise.all([
        fetchAttendance(attDate),
        fetchMonthRegister(attDate.slice(0, 7)),
        fetchSummary(),
      ]);
      const w = summary.workers.find((x) => x.id === worker_id);
      const workerName = t(w?.name || 'Worker');
      const label = t(status === 'P' ? 'Present' : status === 'H' ? 'Half' : 'Chutti');
      showToast(
        language === 'hi'
          ? `${workerName}: ${label} दर्ज (${attDate})`
          : `${workerName}: ${label} saved (${attDate})`
      );
    } catch (error) {
      showToast(error.message || (language === 'hi' ? 'हाज़िरी सेव नहीं हुई।' : 'Could not save attendance.'));
      await fetchAttendance(attDate);
    }
  };

  const clearWorkerAttendance = async (worker_id) => {
    try {
      const res = await fetch('/api/attendance', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worker_id, date: attDate }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Attendance clear nahi hui.');

      await Promise.all([
        fetchAttendance(attDate),
        fetchMonthRegister(attDate.slice(0, 7)),
        fetchSummary(),
      ]);
      showToast(language === 'hi' ? 'हाज़िरी हटा दी गई।' : 'Attendance cleared.');
    } catch (error) {
      showToast(error.message || (language === 'hi' ? 'हाज़िरी नहीं हटाई गई।' : 'Could not clear attendance.'));
      await fetchAttendance(attDate);
    }
  };

  const markAllPresent = async () => {
    try {
      const res = await fetch('/api/attendance/mark-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: attDate, status: 'P' }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Mark all fail hua.');

      await Promise.all([
        fetchAttendance(attDate),
        fetchMonthRegister(attDate.slice(0, 7)),
        fetchSummary(),
      ]);
      showToast(t('Sabhi workers Present mark ho gaye!'));
    } catch (error) {
      showToast(error.message || (language === 'hi' ? 'सभी को उपस्थित दर्ज नहीं कर पाए।' : 'Could not mark all present.'));
      await fetchAttendance(attDate);
    }
  };

  const shiftDay = (delta) => {
    const d = new Date(`${attDate}T12:00:00`);
    d.setDate(d.getDate() + delta);
    const shiftedDate = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
    setAttDate(shiftedDate);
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
    showToast(t(isEdit ? 'Worker update ho gaya!' : 'Naya worker add ho gaya!'));
  };

  const deleteWorker = async (id) => {
    if (!confirm(t('Kya aap is worker ko remove karna chahte hain?'))) return;
    await fetch(`/api/workers/${id}`, { method: 'DELETE' });
    fetchSummary();
    showToast(t('Worker remove ho gaya'));
  };

  const [regYear, regMon] = regMonth.split('-').map(Number);
  const daysInMonth = new Date(regYear, regMon, 0).getDate();
  const monthLookup = {};
  for (const r of monthRows) {
    if (!monthLookup[r.worker_id]) monthLookup[r.worker_id] = {};
    monthLookup[r.worker_id][r.date] = r.status;
  }

  const navItems = [
    { to: '/', label: t('Dashboard'), icon: LayoutDashboard },
    { to: '/attendance', label: t('Daily Attendance'), icon: CalendarCheck },
    { to: '/workers', label: t('Workers List'), icon: Users },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden transition-colors ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top Navbar (Hero Blue) */}
      <header className="bg-blue-600 text-white sticky top-0 z-40 shadow-md">
        <div className="w-full mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 grid place-items-center shadow">
              <Paintbrush className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-2xl leading-tight">Painter Record</div>
              <div className="text-sm text-slate-300">{t('Thekedar Register')}</div>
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
              title={t(darkMode ? 'Switch to Day Mode' : 'Switch to Night Mode')}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div
              className="flex items-center rounded-xl bg-white p-1 text-xs font-bold text-blue-700"
              aria-label={language === 'hi' ? 'भाषा' : 'Language'}
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`rounded-lg px-2 py-1 transition ${language === 'en' ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                aria-pressed={language === 'hi'}
                className={`rounded-lg px-2 py-1 transition ${language === 'hi' ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'}`}
              >
                हिंदी
              </button>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="p-2 rounded-xl bg-white hover:bg-blue-50 text-blue-600 cursor-pointer relative transition"
                title={t('Notifications')}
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
                      {t('Activity Notifications')}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setNotifications([])}
                        className="text-xs text-blue-600 hover:underline cursor-pointer"
                      >
                        {t('Clear all')}
                      </button>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        aria-label={t('Close notifications')}
                        title={t('Close')}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      {t('No new notifications')}
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                        >
                          <div className="font-semibold text-slate-800">{t(n.text)}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{t(n.time)}</div>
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
              aria-label={t('Logout')}
              title={t('Logout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg bg-white text-blue-600 hover:bg-blue-50"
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
              {t('Logout')}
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
                <div className="relative left-1/2 -translate-x-1/2 -mt-4 flex min-h-[calc(100dvh-7.5rem)] w-screen flex-col overflow-hidden bg-slate-100 shadow-md md:-mt-6 md:h-[calc(100dvh-8rem)] md:min-h-0 md:justify-end md:px-8 md:py-10">
                  <img
                    src="/painting-banner.jpg"
                    alt="House Wall Painting"
                    className="absolute inset-x-0 top-0 h-[38vh] min-h-[220px] max-h-[320px] w-full object-cover object-center md:inset-0 md:h-full md:max-h-none"
                  />
                  <div className="absolute inset-x-0 top-0 h-[38vh] min-h-[220px] max-h-[320px] bg-slate-900/45 md:inset-0 md:h-full md:max-h-none" />
                  <div className="relative z-10 mx-auto w-full max-w-6xl md:space-y-5">
                    <div className="flex h-[38vh] min-h-[220px] max-h-[320px] flex-col justify-end px-4 pb-6 text-white md:h-auto md:min-h-0 md:max-h-none md:px-0 md:pb-0">
                      <h1 className="text-3xl font-extrabold md:text-4xl">Painter Record</h1>
                      <p className="mt-1 text-sm text-slate-200 md:text-base">
                        {t('Workers ki haazri aur salary deductions')}
                      </p>
                    </div>

                    <div className="space-y-4 bg-slate-100 px-4 py-5 md:space-y-5 md:bg-transparent md:px-0 md:py-0">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-white/70 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                          <span>{t('Total Workers')}</span>
                          <Users className="h-4 w-4 text-slate-400" />
                        </div>
                        <div className="text-2xl font-extrabold">{summary.totalWorkers}</div>
                      </div>

                      <div className="rounded-2xl border border-white/70 bg-white/95 p-4 shadow-sm backdrop-blur-sm">
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                          <span>{t('Today Present')}</span>
                          <CalendarCheck className="h-4 w-4 text-emerald-500" />
                        </div>
                        <div className="text-2xl font-extrabold text-emerald-600">
                          {summary.presentToday}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-6">
                      <button
                        onClick={() => navigate('/attendance')}
                        className="cursor-pointer rounded-2xl border-[5px] border-red-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-red-700"
                        style={{ borderColor: '#dc2626' }}
                      >
                        <CalendarCheck className="mb-1.5 h-5 w-5 text-blue-600" />
                        <div className="text-sm font-bold">{t('Mark Today Attendance')}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {t('Kaun aaya, kaun chutti par hai')}
                        </div>
                      </button>

                      <button
                        onClick={() => navigate('/deductions')}
                        className="cursor-pointer rounded-2xl border-[5px] border-red-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-red-700 lg:mr-3"
                        style={{ borderColor: '#dc2626' }}
                      >
                        <Wallet className="mb-1.5 h-5 w-5 text-rose-600" />
                        <div className="text-sm font-bold">{t('Salary Deduction')}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {t('Worker chunein aur salary se deduction karein')}
                        </div>
                      </button>

                      <button
                        onClick={() => navigate('/payments')}
                        className="cursor-pointer rounded-2xl border-[5px] border-blue-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-blue-700 lg:ml-3"
                      >
                        <IndianRupee className="mb-1.5 h-5 w-5 text-emerald-600" />
                        <div className="text-sm font-bold">{t('Payment')}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {t('Worker ko diye gaye paison ka record')}
                        </div>
                      </button>

                      <button
                        onClick={() => navigate('/workers')}
                        className="cursor-pointer rounded-2xl border-[5px] border-blue-600 bg-white/95 p-4 text-left shadow-sm backdrop-blur-sm transition hover:border-blue-700"
                      >
                        <Users className="mb-1.5 h-5 w-5 text-emerald-600" />
                        <div className="text-sm font-bold">{t('Workers List')}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {t('Sabhi workers aur unki monthly details')}
                        </div>
                      </button>
                    </div>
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
                        {t('Today')}
                      </button>
                    </div>

                    <button
                      onClick={markAllPresent}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> {t('Mark All Present')}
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
                                {t(w.name)}
                              </button>
                              <div className="text-xs text-slate-500">
                                {t(w.role)} • {formatINR(w.rate)}/{t('day')}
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
                              <CheckCircle2 className="w-3.5 h-3.5" /> {t('Present')}
                            </button>

                            <button
                              onClick={() => setWorkerAttendance(w.id, 'H')}
                              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                status === 'H'
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" /> {t('Half')}
                            </button>

                            <button
                              onClick={() => setWorkerAttendance(w.id, 'A')}
                              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                status === 'A'
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" /> {t('Chutti')}
                            </button>

                            {status && (
                              <button
                                onClick={() => clearWorkerAttendance(w.id)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                                title={t('Clear attendance')}
                              >
                                {t('Clear')}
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

            {/* PAGE 3: SALARY DEDUCTIONS */}
            <Route path="/deductions" element={<SalaryDeductions />} />
            <Route path="/payments" element={<Payments />} />

            {/* PAGE 4: WORKERS LIST */}
            <Route
              path="/workers"
              element={
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <h2 className="text-lg font-bold">{t('Manage Workers')}</h2>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setWorkerEditMode((current) => !current)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-sm font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" /> {t(workerEditMode ? 'Done' : 'Edit')}
                      </button>
                      <button
                        onClick={() =>
                          setWorkerModal({ name: '', phone: '', rate: 600, role: 'Wall Painter' })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> {t('Add New Worker')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {summary.workers.map((w) => (
                      <div
                        key={w.id}
                        className="p-4 rounded-2xl border-[3px] border-blue-600 bg-slate-50/70 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <button
                            onClick={() => navigate(`/worker/${w.id}`)}
                            className="font-bold text-base hover:text-blue-600 hover:underline text-left cursor-pointer"
                          >
                            {t(w.name)}
                          </button>
                          <div className="text-xs text-slate-500 mb-2">{w.role}</div>
                          <div className="text-xs text-slate-600 flex items-center gap-1.5 mb-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {w.phone || t('No phone')}
                          </div>
                          <div className="text-xs text-slate-600">
                            {t('Rate')}: <strong>{formatINR(w.rate)}/{t('day')}</strong> • {t('Days')}:{' '}
                            <strong>{w.days}</strong>
                          </div>
                        </div>

                        {workerEditMode && (
                          <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                            <button
                              onClick={() => setWorkerModal({ ...w })}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> {t('Edit')}
                            </button>
                            <button
                              onClick={() => deleteWorker(w.id)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> {t('Remove')}
                            </button>
                          </div>
                        )}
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
                    <h2 className="text-lg font-bold">{t('Monthly Attendance Register')}</h2>
                    <input
                      type="month"
                      value={regMonth}
                      onChange={(e) => setRegMonth(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">
                      {t('P = Present (1)')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">
                      {t('H = Half Day (0.5)')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700">
                      {t('A = Chutti (0)')}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-center border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="py-2 px-2 text-left sticky left-0 bg-slate-50">{t('Worker')}</th>
                          {Array.from({ length: daysInMonth }, (_, i) => (
                            <th key={i + 1} className="py-2 px-1.5">
                              {i + 1}
                            </th>
                          ))}
                          <th className="py-2 px-2">{t('Total')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.workers.map((w) => {
                          let total = 0;
                          return (
                            <tr key={w.id} className="border-b border-slate-100">
                              <td className="py-2 px-2 text-left font-semibold sticky left-0 bg-white whitespace-nowrap">
                                {t(w.name)}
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
            <Route path="/worker/:id/payment" element={<Navigate to="/payments" replace />} />
          </Routes>
        </main>
      </div>

      {location.pathname === '/' && (
        <div className="h-10 w-full shrink-0 bg-white" aria-hidden="true" />
      )}

      <footer className="shrink-0 border-t-4 border-blue-600 bg-blue-500 text-white">
        <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
          <div className="max-w-sm">
            <div className="mb-3 flex items-center gap-3">
              <img
                src="/icons/painter-khata-192.png"
                alt="Painter Record logo"
                className="h-12 w-12 rounded-xl"
                width="48"
                height="48"
              />
              <div>
                <h2 className="font-extrabold text-white">Painter Record</h2>
                <p className="text-sm text-blue-50">{t('Thekedar Register')}</p>
              </div>
            </div>
            <p className="max-w-xs text-sm leading-6 text-blue-50">
              {t('Workers ki attendance, salary deductions aur payments ka hisaab ek jagah.')}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <NavLink
                to="/attendance"
                aria-label={t('Daily Attendance')}
                title={t('Daily Attendance')}
                className="grid h-10 w-10 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-white hover:text-blue-600"
              >
                <CalendarCheck className="h-4 w-4" />
              </NavLink>
              <NavLink
                to="/deductions"
                aria-label={t('Salary Deduction')}
                title={t('Salary Deduction')}
                className="grid h-10 w-10 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-white hover:text-blue-600"
              >
                <Wallet className="h-4 w-4" />
              </NavLink>
              <NavLink
                to="/payments"
                aria-label={t('Payment')}
                title={t('Payment')}
                className="grid h-10 w-10 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-white hover:text-blue-600"
              >
                <IndianRupee className="h-4 w-4" />
              </NavLink>
              <NavLink
                to="/workers"
                aria-label={t('Workers List')}
                title={t('Workers List')}
                className="grid h-10 w-10 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-white hover:text-blue-600"
              >
                <Users className="h-4 w-4" />
              </NavLink>
            </div>
          </div>
        </div>
      </footer>

      {/* MODAL: ADD / EDIT WORKER */}
      {workerModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {t(workerModal.id ? 'Edit Worker' : 'Add Worker')}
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
                  {t('Worker Name *')}
                </label>
                <input
                  required
                  value={workerModal.name}
                  onChange={(e) => setWorkerModal({ ...workerModal, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  placeholder={t('e.g., Ramesh Kumar')}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {t('Phone')}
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
                    {t('Daily Rate (₹) *')}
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
                  {t('Work Type')}
                </label>
                <input
                  value={workerModal.role}
                  onChange={(e) => setWorkerModal({ ...workerModal, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  placeholder={t('Wall Painter, Putty, Primer')}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWorkerModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
                >
                  {t('Save Worker')}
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
    <LanguageProvider>
      <BrowserRouter>
        <AuthGate>{(logout) => <AppContent onLogout={logout} />}</AuthGate>
      </BrowserRouter>
    </LanguageProvider>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Trash2, Wallet } from 'lucide-react';
import { useLanguage } from './i18n.jsx';

const todayISO = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const formatINR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN');

export default function SalaryDeductions() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [workers, setWorkers] = useState([]);
  const [deductions, setDeductions] = useState([]);
  const [historyWorkerId, setHistoryWorkerId] = useState('');
  const [form, setForm] = useState({
    worker_id: '',
    amount: '',
    date: todayISO(),
    note: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    const [workersResponse, deductionsResponse] = await Promise.all([
      fetch('/api/workers'),
      fetch('/api/deductions'),
    ]);
    if (!workersResponse.ok || !deductionsResponse.ok) {
      throw new Error(t('Data load nahi hua. Page refresh karke try karein.'));
    }

    const [workerRows, deductionRows] = await Promise.all([
      workersResponse.json(),
      deductionsResponse.json(),
    ]);
    setWorkers(workerRows);
    setDeductions(deductionRows);
    setForm((current) => ({
      ...current,
      worker_id: current.worker_id || String(workerRows[0]?.id || ''),
    }));
    setHistoryWorkerId((current) =>
      current || String(deductionRows[0]?.worker_id || workerRows[0]?.id || '')
    );
  }, []);

  useEffect(() => {
    let active = true;
    loadData()
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadData]);

  const saveDeduction = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);

    try {
      const response = await fetch('/api/deductions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t('Deduction save nahi hui.'));

      setHistoryWorkerId(String(form.worker_id));
      setForm((current) => ({ ...current, amount: '', note: '', date: todayISO() }));
      setNotice(t('Salary deduction save ho gayi.'));
      try {
        await loadData();
      } catch (refreshError) {
        setError(
          language === 'hi'
            ? `कटौती सेव हो गई, लेकिन इतिहास अपडेट नहीं हुआ: ${refreshError.message}`
            : `Deduction saved, but history could not be refreshed: ${refreshError.message}`
        );
      }
    } catch (saveError) {
      setError(saveError.message || t('Deduction save nahi hui. Dobara try karein.'));
    } finally {
      setSaving(false);
    }
  };

  const deleteDeduction = async (deduction) => {
    const confirmation =
      language === 'hi'
        ? `${t(deduction.worker_name)} की ${formatINR(deduction.amount)} कटौती हटाएँ?`
        : `Delete ${formatINR(deduction.amount)} deduction for ${t(deduction.worker_name)}?`;
    if (!confirm(confirmation)) {
      return;
    }
    setError('');
    setNotice('');

    try {
      const response = await fetch(`/api/deductions/${deduction.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t('Deduction delete nahi hui.'));
      setNotice(t('Deduction delete ho gayi.'));
      try {
        await loadData();
      } catch (refreshError) {
        setError(
          language === 'hi'
            ? `कटौती हट गई, लेकिन इतिहास अपडेट नहीं हुआ: ${refreshError.message}`
            : `Deduction deleted, but history could not be refreshed: ${refreshError.message}`
        );
      }
    } catch (deleteError) {
      setError(deleteError.message || t('Deduction delete nahi hui. Dobara try karein.'));
    }
  };

  const visibleDeductions = deductions.filter(
    (deduction) => String(deduction.worker_id) === historyWorkerId
  );
  const selectedWorker = workers.find((worker) => String(worker.id) === historyWorkerId);
  const totalDeductions = visibleDeductions.reduce(
    (total, deduction) => total + Number(deduction.amount || 0),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/')}
          className="rounded-xl border border-slate-200 bg-white p-2.5 hover:bg-slate-50"
          aria-label={t('Back to dashboard')}
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold">{t('Salary Deduction')}</h1>
          <p className="text-sm text-slate-500">{t('Worker-wise deduction records')}</p>
        </div>
      </div>

      <form
        onSubmit={saveDeduction}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Wallet className="h-5 w-5 text-rose-600" />
          {t('Add Deduction')}
        </h2>

        {workers.length === 0 && !loading ? (
          <p className="text-sm text-slate-500">{t('Pehle Workers List mein worker add karein.')}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-600">
                {t('Worker')}
                <select
                  required
                  value={form.worker_id}
                  onChange={(event) => setForm({ ...form, worker_id: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                >
                  {workers.map((worker) => (
                    <option key={worker.id} value={worker.id}>
                      {t(worker.name)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-600">
                {t('Deduction Amount (₹)')}
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  placeholder="e.g. 500"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                />
              </label>

              <label className="text-sm font-semibold text-slate-600">
                {t('Date')}
                <span className="relative mt-1 block">
                  <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(event) => setForm({ ...form, date: event.target.value })}
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-normal"
                  />
                </span>
              </label>

              <label className="text-sm font-semibold text-slate-600">
                {t('Reason / Note (optional)')}
                <input
                  maxLength="500"
                  value={form.note}
                  onChange={(event) => setForm({ ...form, note: event.target.value })}
                  placeholder={t('Reason for deduction')}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={saving || loading}
              className="rounded-xl bg-rose-600 px-5 py-2.5 font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? t('Saving...') : t('Save Deduction')}
            </button>
          </>
        )}
      </form>

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t('Deduction History')}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">
              <span className="sr-only">{t('Select worker for deduction history')}</span>
              <select
                value={historyWorkerId}
                onChange={(event) => setHistoryWorkerId(event.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2"
                aria-label={t('Select worker for deduction history')}
              >
                {workers.map((worker) => (
                  <option key={worker.id} value={worker.id}>
                    {t(worker.name)}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm font-bold text-rose-700">
              {t('Total')}: {formatINR(totalDeductions)}
            </p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">{t('Loading deductions...')}</p>
        ) : visibleDeductions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {selectedWorker
              ? language === 'hi'
                ? `${t(selectedWorker.name)} की कटौती का कोई रिकॉर्ड नहीं है।`
                : `No deduction records for ${t(selectedWorker.name)}.`
              : t('Abhi koi deduction record nahi hai.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="px-3 py-3">{t('Worker')}</th>
                  <th className="px-3 py-3">{t('Date')}</th>
                  <th className="px-3 py-3">{t('Reason')}</th>
                  <th className="px-3 py-3 text-right">{t('Amount')}</th>
                  <th className="px-3 py-3 text-right">{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleDeductions.map((deduction) => (
                  <tr key={deduction.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-3 font-semibold">{t(deduction.worker_name)}</td>
                    <td className="px-3 py-3">{deduction.date}</td>
                    <td className="px-3 py-3">{deduction.note || '—'}</td>
                    <td className="px-3 py-3 text-right font-bold text-rose-700">
                      {formatINR(deduction.amount)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteDeduction(deduction)}
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                        aria-label={`${t('Delete deduction')}: ${t(deduction.worker_name)}`}
                        title={t('Delete deduction')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

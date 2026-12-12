import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, IndianRupee, Trash2 } from 'lucide-react';
import { useLanguage } from './i18n.jsx';

const todayISO = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const formatINR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN');

const formatMonth = (date, language) => {
  const monthDate = new Date(`${date.slice(0, 7)}-01T00:00:00.000Z`);
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(monthDate);
};

export default function Payments() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [workers, setWorkers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [historyWorkerId, setHistoryWorkerId] = useState('');
  const [calculationPreview, setCalculationPreview] = useState(null);
  const [calculation, setCalculation] = useState(null);
  const [editingValues, setEditingValues] = useState(false);
  const [editableValues, setEditableValues] = useState({
    total_days: '',
    daily_rate: '',
    deduction_amount: '',
  });
  const [form, setForm] = useState({
    worker_id: '',
    start_date: todayISO(),
    end_date: todayISO(),
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    const [workersResponse, paymentsResponse] = await Promise.all([
      fetch('/api/workers'),
      fetch('/api/payments'),
    ]);
    if (!workersResponse.ok || !paymentsResponse.ok) {
      throw new Error(t('Data load nahi hua. Page refresh karke try karein.'));
    }

    const [workerRows, paymentRows] = await Promise.all([
      workersResponse.json(),
      paymentsResponse.json(),
    ]);
    setWorkers(workerRows);
    setPayments(paymentRows);
    setForm((current) => ({
      ...current,
      worker_id: current.worker_id || String(workerRows[0]?.id || ''),
    }));
    setHistoryWorkerId((current) =>
      current || String(paymentRows[0]?.worker_id || workerRows[0]?.id || '')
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

  useEffect(() => {
    let active = true;
    setCalculation(null);
    setCalculationPreview(null);
    setEditingValues(false);
    if (!form.worker_id || !form.start_date || !form.end_date || form.start_date > form.end_date) {
      setCalculating(false);
      return () => {
        active = false;
      };
    }

    setCalculating(true);
    setError('');
    const loadCalculationPreview = async () => {
      try {
        const params = new URLSearchParams({
          worker_id: form.worker_id,
          start_date: form.start_date,
          end_date: form.end_date,
        });
        const response = await fetch(`/api/payments/calculate?${params}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t('Attendance ya deduction load nahi hui.'));
        if (active) setCalculationPreview(result);
      } catch (previewError) {
        if (active) {
          setError(previewError.message || t('Attendance ya deduction load nahi hui. Dobara try karein.'));
        }
      } finally {
        if (active) setCalculating(false);
      }
    };
    loadCalculationPreview();

    return () => {
      active = false;
    };
  }, [form.worker_id, form.start_date, form.end_date]);

  const calculateSalary = () => {
    setError('');
    setNotice('');
    if (!calculationPreview) {
      setError(t('Attendance aur deductions load hone ka wait karein.'));
      return;
    }

    setCalculation(calculationPreview);
  };

  const startEditingValues = () => {
    if (!calculationPreview) return;
    setError('');
    setCalculation(null);
    setEditableValues({
      total_days: String(calculationPreview.total_days),
      daily_rate: String(calculationPreview.daily_rate),
      deduction_amount: String(calculationPreview.deduction_amount),
    });
    setEditingValues(true);
  };

  const applyEditedValues = () => {
    const totalDays = Number(editableValues.total_days);
    const dailyRate = Number(editableValues.daily_rate);
    const deductionAmount = Number(editableValues.deduction_amount);
    if (
      editableValues.total_days === '' ||
      editableValues.daily_rate === '' ||
      editableValues.deduction_amount === '' ||
      !Number.isFinite(totalDays) ||
      totalDays < 0 ||
      !Number.isInteger(totalDays * 2) ||
      !Number.isInteger(dailyRate) ||
      dailyRate < 0 ||
      !Number.isInteger(deductionAmount) ||
      deductionAmount < 0
    ) {
      setError(t('Present days 0.5 ke step mein aur rate/deduction poore rupees mein bharein.'));
      return;
    }

    const grossAmount = totalDays * dailyRate;
    setCalculationPreview((current) => ({
      ...current,
      total_days: totalDays,
      daily_rate: dailyRate,
      deduction_amount: deductionAmount,
      gross_amount: grossAmount,
      payable_amount: grossAmount - deductionAmount,
    }));
    setCalculation(null);
    setEditingValues(false);
    setError('');
  };

  const cancelEditingValues = () => {
    setEditingValues(false);
    setError('');
  };

  const savePayment = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!canSavePayment) {
      setError(t('Pehle salary calculate karein.'));
      return;
    }

    setSaving(true);

    try {
      const response = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: form.worker_id,
          amount: calculation.payable_amount,
          date: todayISO(),
          period_start_date: form.start_date,
          period_end_date: form.end_date,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t('Payment save nahi hua.'));

      setHistoryWorkerId(String(form.worker_id));
      setForm((current) => ({
        ...current,
        start_date: todayISO(),
        end_date: todayISO(),
      }));
      setCalculation(null);
      setEditingValues(false);
      setNotice(t('Payment save ho gaya.'));
      try {
        await loadData();
      } catch (refreshError) {
        setError(
          language === 'hi'
            ? `भुगतान सेव हो गया, लेकिन इतिहास अपडेट नहीं हुआ: ${refreshError.message}`
            : `Payment saved, but history could not be refreshed: ${refreshError.message}`
        );
      }
    } catch (saveError) {
      setError(saveError.message || t('Payment save nahi hua. Dobara try karein.'));
    } finally {
      setSaving(false);
    }
  };

  const deletePayment = async (payment) => {
    const confirmation =
      language === 'hi'
        ? `${t(payment.worker_name)} का ${formatINR(payment.amount)} भुगतान रिकॉर्ड हटाएँ?`
        : `Delete ${t(payment.worker_name)}'s ${formatINR(payment.amount)} payment record?`;
    if (!confirm(confirmation)) {
      return;
    }
    setError('');
    setNotice('');

    try {
      const response = await fetch(`/api/payments/${payment.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t('Payment delete nahi hua.'));
      setNotice(t('Payment delete ho gaya.'));
      try {
        await loadData();
      } catch (refreshError) {
        setError(
          language === 'hi'
            ? `भुगतान हट गया, लेकिन इतिहास अपडेट नहीं हुआ: ${refreshError.message}`
            : `Payment deleted, but history could not be refreshed: ${refreshError.message}`
        );
      }
    } catch (deleteError) {
      setError(deleteError.message || t('Payment delete nahi hua. Dobara try karein.'));
    }
  };

  const visiblePayments = payments.filter(
    (payment) => String(payment.worker_id) === historyWorkerId
  );
  const selectedWorker = workers.find((worker) => String(worker.id) === historyWorkerId);
  const paymentWorker = workers.find((worker) => String(worker.id) === form.worker_id);
  const totalPayments = visiblePayments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0
  );
  const payableAmount = calculation ? Number(calculation.payable_amount) : 0;
  const canSavePayment =
    Boolean(calculation) && Number.isInteger(payableAmount) && payableAmount > 0;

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
          <h1 className="text-2xl font-extrabold">{t('Payment')}</h1>
          <p className="text-sm text-slate-500">{t('Worker ko diye gaye paison ka record')}</p>
        </div>
      </div>

      <form
        onSubmit={savePayment}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <IndianRupee className="h-5 w-5 text-emerald-600" />
          {t('Record Payment')}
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
                  onChange={(event) => {
                    setForm({ ...form, worker_id: event.target.value });
                    setCalculation(null);
                    setCalculationPreview(null);
                    setEditingValues(false);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                >
                  {workers.map((worker) => (
                    <option key={worker.id} value={worker.id}>
                      {t(worker.name)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="text-sm font-semibold text-slate-600">
                  {t('Start Date')}
                  <span className="relative mt-1 block">
                    <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="date"
                      required
                      max={form.end_date}
                      value={form.start_date}
                      onChange={(event) => {
                        setForm({ ...form, start_date: event.target.value });
                        setCalculation(null);
                        setCalculationPreview(null);
                        setEditingValues(false);
                      }}
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-normal"
                    />
                  </span>
                </label>
                <label className="text-sm font-semibold text-slate-600">
                  {t('End Date')}
                  <span className="relative mt-1 block">
                    <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="date"
                      required
                      min={form.start_date}
                      value={form.end_date}
                      onChange={(event) => {
                        setForm({ ...form, end_date: event.target.value });
                        setCalculation(null);
                        setCalculationPreview(null);
                        setEditingValues(false);
                      }}
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-normal"
                    />
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 sm:col-span-2">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-bold text-slate-800">{t('Salary Calculator')}</h3>
                  {editingValues ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={applyEditedValues}
                        className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        {t('Apply')}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditingValues}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        {t('Cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startEditingValues}
                      disabled={!calculationPreview || calculating}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {t('Edit')}
                    </button>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">{t('Total Present Days')}</p>
                    {editingValues ? (
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        aria-label={t('Total Present Days')}
                        value={editableValues.total_days}
                        onChange={(event) =>
                          setEditableValues({ ...editableValues, total_days: event.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-center font-extrabold"
                      />
                    ) : (
                      <p className="mt-1 font-extrabold text-slate-800">
                        {calculationPreview
                          ? `${calculationPreview.total_days} ${t('Days')}`
                          : calculating
                            ? t('Loading...')
                            : '—'}
                      </p>
                    )}
                  </div>
                  <span className="text-xl font-bold text-slate-500" aria-hidden="true">×</span>
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">{t('Per Day Rate')}</p>
                    {editingValues ? (
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={t('Per Day Rate')}
                        value={editableValues.daily_rate}
                        onChange={(event) =>
                          setEditableValues({ ...editableValues, daily_rate: event.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-center font-extrabold"
                      />
                    ) : (
                      <p className="mt-1 font-extrabold text-slate-800">
                        {calculationPreview
                          ? formatINR(calculationPreview.daily_rate)
                          : paymentWorker
                            ? formatINR(paymentWorker.rate)
                            : '—'}
                      </p>
                    )}
                  </div>
                  <span className="text-xl font-bold text-slate-500" aria-hidden="true">−</span>
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">{t('Deduction')}</p>
                    {editingValues ? (
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={t('Deduction Amount (₹)')}
                        value={editableValues.deduction_amount}
                        onChange={(event) =>
                          setEditableValues({
                            ...editableValues,
                            deduction_amount: event.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-center font-extrabold"
                      />
                    ) : (
                      <p className="mt-1 font-extrabold text-rose-700">
                        {calculationPreview
                          ? formatINR(calculationPreview.deduction_amount)
                          : calculating
                            ? t('Loading...')
                            : '—'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={calculateSalary}
                    disabled={
                      calculating || loading || editingValues || !form.worker_id || !calculationPreview
                    }
                    className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t('Calculate')}
                  </button>
                </div>
                {calculation && (
                  <div className="mt-4 rounded-xl bg-white p-4">
                    <p className="text-lg font-extrabold text-emerald-700">
                      {t('Total Salary')}: {formatINR(calculation.payable_amount)}
                    </p>
                  </div>
                )}
              </div>

            </div>

            <button
              type="submit"
              disabled={saving || loading || !canSavePayment}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? t('Saving...') : `${t('Save Payment')} (${formatINR(payableAmount)})`}
            </button>
          </>
        )}
      </form>

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t('Payment History')}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">
              <span className="sr-only">{t('Select worker for payment history')}</span>
              <select
                value={historyWorkerId}
                onChange={(event) => setHistoryWorkerId(event.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2"
                aria-label={t('Select worker for payment history')}
              >
                {workers.map((worker) => (
                  <option key={worker.id} value={worker.id}>
                    {t(worker.name)}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm font-bold text-emerald-700">{t('Total')}: {formatINR(totalPayments)}</p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">{t('Loading payments...')}</p>
        ) : visiblePayments.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {selectedWorker
              ? language === 'hi'
                ? `${t(selectedWorker.name)} का कोई भुगतान रिकॉर्ड नहीं है।`
                : `No payment records for ${t(selectedWorker.name)}.`
              : t('Abhi koi payment record nahi hai.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="px-3 py-3">{t('Worker')}</th>
                  <th className="px-3 py-3">{t('Payment Date / Salary Period')}</th>
                  <th className="px-3 py-3 text-right">{t('Amount')}</th>
                  <th className="px-3 py-3 text-right">{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.map((payment) => (
                  <tr key={payment.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-3 font-semibold">{t(payment.worker_name)}</td>
                    <td className="px-3 py-3">
                      <div>{payment.date}</div>
                      {payment.period_start_date && payment.period_end_date && (
                        <div className="text-xs text-slate-500">
                          ({formatMonth(payment.period_start_date, language)} - {formatMonth(payment.period_end_date, language)})
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-700">
                      {formatINR(payment.amount)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deletePayment(payment)}
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                        aria-label={`${t('Delete payment')}: ${t(payment.worker_name)}`}
                        title={t('Delete payment')}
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

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, IndianRupee, Trash2 } from 'lucide-react';

const todayISO = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const formatINR = (amount) => '₹' + Number(amount || 0).toLocaleString('en-IN');

export default function Payments() {
  const navigate = useNavigate();
  const [workers, setWorkers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [historyWorkerId, setHistoryWorkerId] = useState('');
  const [calculationPreview, setCalculationPreview] = useState(null);
  const [calculation, setCalculation] = useState(null);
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
      throw new Error('Data load nahi hua. Page refresh karke try karein.');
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
        if (!response.ok) throw new Error(result.error || 'Attendance ya deduction load nahi hui.');
        if (active) setCalculationPreview(result);
      } catch (previewError) {
        if (active) {
          setError(previewError.message || 'Attendance ya deduction load nahi hui. Dobara try karein.');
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
      setError('Attendance aur deductions load hone ka wait karein.');
      return;
    }

    setCalculation(calculationPreview);
  };

  const savePayment = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!canSavePayment) {
      setError('Pehle salary calculate karein. Payment amount positive whole rupees me hona chahiye.');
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
          date: form.end_date,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Payment save nahi hua.');

      setHistoryWorkerId(String(form.worker_id));
      setForm((current) => ({
        ...current,
        start_date: todayISO(),
        end_date: todayISO(),
      }));
      setCalculation(null);
      setNotice('Payment record save ho gaya.');
      try {
        await loadData();
      } catch (refreshError) {
        setError(`Payment save ho gaya, lekin history refresh nahi hui: ${refreshError.message}`);
      }
    } catch (saveError) {
      setError(saveError.message || 'Payment save nahi hua. Dobara try karein.');
    } finally {
      setSaving(false);
    }
  };

  const deletePayment = async (payment) => {
    if (!confirm(`${payment.worker_name} ka ${formatINR(payment.amount)} payment record delete karein?`)) {
      return;
    }
    setError('');
    setNotice('');

    try {
      const response = await fetch(`/api/payments/${payment.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Payment record delete nahi hua.');
      setNotice('Payment record delete ho gaya.');
      try {
        await loadData();
      } catch (refreshError) {
        setError(`Payment delete ho gaya, lekin history refresh nahi hui: ${refreshError.message}`);
      }
    } catch (deleteError) {
      setError(deleteError.message || 'Payment record delete nahi hua. Dobara try karein.');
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
          aria-label="Back to dashboard"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold">Payment</h1>
          <p className="text-sm text-slate-500">Worker ko diye gaye paison ka record</p>
        </div>
      </div>

      <form
        onSubmit={savePayment}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <IndianRupee className="h-5 w-5 text-emerald-600" />
          Record Payment
        </h2>

        {workers.length === 0 && !loading ? (
          <p className="text-sm text-slate-500">Pehle Workers List mein worker add karein.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-600">
                Worker
                <select
                  required
                  value={form.worker_id}
                  onChange={(event) => {
                    setForm({ ...form, worker_id: event.target.value });
                    setCalculation(null);
                    setCalculationPreview(null);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                >
                  {workers.map((worker) => (
                    <option key={worker.id} value={worker.id}>
                      {worker.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="text-sm font-semibold text-slate-600">
                  Start Date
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
                      }}
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-normal"
                    />
                  </span>
                </label>
                <label className="text-sm font-semibold text-slate-600">
                  End Date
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
                      }}
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-normal"
                    />
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 sm:col-span-2">
                <h3 className="font-bold text-slate-800">Salary Calculator</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Selected date range mein P = 1 din aur H = 0.5 din count hoga.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">Total Present Days</p>
                    <p className="mt-1 font-extrabold text-slate-800">
                      {calculationPreview
                        ? `${calculationPreview.total_days} din`
                        : calculating
                          ? 'Loading...'
                          : '—'}
                    </p>
                  </div>
                  <span className="text-xl font-bold text-slate-500" aria-hidden="true">×</span>
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">Per Day Rate</p>
                    <p className="mt-1 font-extrabold text-slate-800">
                      {calculationPreview
                        ? formatINR(calculationPreview.daily_rate)
                        : paymentWorker
                          ? formatINR(paymentWorker.rate)
                          : '—'}
                    </p>
                  </div>
                  <span className="text-xl font-bold text-slate-500" aria-hidden="true">−</span>
                  <div className="min-w-[145px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">Deduction</p>
                    <p className="mt-1 font-extrabold text-rose-700">
                      {calculationPreview
                        ? formatINR(calculationPreview.deduction_amount)
                        : calculating
                          ? 'Loading...'
                          : '—'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={calculateSalary}
                    disabled={calculating || loading || !form.worker_id || !calculationPreview}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Calculate
                  </button>
                </div>
                {calculation && (
                  <div className="mt-4 rounded-xl bg-white p-4">
                    <p className="text-sm text-slate-600">
                      {calculation.start_date} se {calculation.end_date} tak: {calculation.total_days} din ×{' '}
                      {formatINR(calculation.daily_rate)} = {formatINR(calculation.gross_amount)}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Gross Salary − Deduction ({formatINR(calculation.deduction_amount)})
                    </p>
                    <p className="mt-2 text-lg font-extrabold text-emerald-700">
                      Total Salary: {formatINR(calculation.payable_amount)}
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
              {saving ? 'Saving...' : `Save Payment (${formatINR(payableAmount)})`}
            </button>
            {calculation && !canSavePayment && (
              <p className="text-sm text-slate-500">
                Save Payment ke liye calculated amount positive whole rupees me hona chahiye.
              </p>
            )}
          </>
        )}
      </form>

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Payment History</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-semibold text-slate-600">
              <span className="sr-only">Select worker for payment history</span>
              <select
                value={historyWorkerId}
                onChange={(event) => setHistoryWorkerId(event.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2"
                aria-label="Select worker for payment history"
              >
                {workers.map((worker) => (
                  <option key={worker.id} value={worker.id}>
                    {worker.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm font-bold text-emerald-700">Total: {formatINR(totalPayments)}</p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading payments...</p>
        ) : visiblePayments.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {selectedWorker ? `${selectedWorker.name} ka koi payment record nahi hai.` : 'Abhi koi payment record nahi hai.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="px-3 py-3">Worker</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.map((payment) => (
                  <tr key={payment.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-3 font-semibold">{payment.worker_name}</td>
                    <td className="px-3 py-3">{payment.date}</td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-700">
                      {formatINR(payment.amount)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deletePayment(payment)}
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete ${payment.worker_name} payment`}
                        title="Delete payment"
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

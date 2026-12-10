import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Calculator, IndianRupee, Wallet, Trash2, CheckCircle2 } from 'lucide-react';

const formatINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

const todayISO = () => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
};

export default function WorkerPayment() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [worker, setWorker] = useState(null);
  const [days, setDays] = useState(0);
  const [rate, setRate] = useState(0);
  const [deducted, setDeducted] = useState(0);
  const [payDate, setPayDate] = useState(todayISO());
  const [mode, setMode] = useState('Cash');
  const [note, setNote] = useState('');
  const [calculated, setCalculated] = useState(null);
  const [history, setHistory] = useState([]);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const loadData = useCallback(async () => {
    const res = await fetch(`/api/workers/${id}/attendance`);
    const data = await res.json();
    setWorker(data.worker);
    setDays(data.totals?.totalDays || 0);
    setRate(data.worker?.rate || 0);

    const payRes = await fetch('/api/payments');
    const allPays = await payRes.json();
    setHistory(allPays.filter((p) => String(p.worker_id) === String(id)));
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!worker) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center text-slate-500 border border-slate-200">
        Loading payment dashboard...
      </div>
    );
  }

  const handleCalculate = () => {
    const grossTotal = Number(days || 0) * Number(rate || 0);
    const ded = Number(deducted || 0);
    const finalPayable = Math.max(0, grossTotal - ded);
    setCalculated({ grossTotal, ded, finalPayable });
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    const grossTotal = Number(days || 0) * Number(rate || 0);
    const finalPayable = Math.max(0, grossTotal - Number(deducted || 0));
    if (finalPayable <= 0) {
      showToast('Final amount 0 se zyada hona chahiye!');
      return;
    }
    await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        worker_id: worker.id,
        amount: finalPayable,
        date: payDate,
        mode,
        note: note || `${days} days × ₹${rate} (Deducted: ₹${deducted || 0})`,
      }),
    });
    showToast('Payment save ho gaya!');
    setDeducted(0);
    setNote('');
    loadData();
  };

  const deletePayment = async (payId) => {
    if (!confirm('Is payment entry ko delete karein?')) return;
    await fetch(`/api/payments/${payId}`, { method: 'DELETE' });
    loadData();
    showToast('Payment delete ho gaya');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(`/worker/${id}`)}
          className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold">{worker.name} — Payment Dashboard</h1>
          <p className="text-xs text-slate-500">
            {worker.role} • Default Rate: {formatINR(worker.rate)}/day
          </p>
        </div>
      </div>

      {/* Calculator Card */}
      <form
        onSubmit={handleSavePayment}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Calculator className="w-5 h-5 text-emerald-600" />
          Payment Calculator
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Total Days
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Per Day Money (₹)
            </label>
            <input
              type="number"
              min="0"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Deducted Money (₹)
            </label>
            <input
              type="number"
              min="0"
              value={deducted}
              onChange={(e) => setDeducted(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50/40 text-base font-bold text-rose-700"
            />
          </div>
        </div>

        {/* Calculate Button */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleCalculate}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm cursor-pointer"
          >
            <Calculator className="w-4 h-4" /> Calculate
          </button>
        </div>

        {/* Result shown after clicking Calculate */}
        {calculated && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase">
                Total Paisa ({days || 0} × {formatINR(rate)})
              </div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {formatINR(calculated.grossTotal)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-xs font-semibold text-rose-600 uppercase">
                Deducted Money
              </div>
              <div className="text-xl font-extrabold text-rose-700 mt-1">
                - {formatINR(calculated.ded)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300">
              <div className="text-xs font-semibold text-emerald-700 uppercase">
                Final Payable Money
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                {formatINR(calculated.finalPayable)}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-center pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" /> Save Payment
          </button>
        </div>
      </form>

      {/* Worker Payment History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-2 font-bold text-base mb-4">
          <Wallet className="w-4 h-4 text-blue-600" />
          {worker.name} — Payment History
        </div>
        {history.length === 0 ? (
          <div className="text-sm text-slate-400 py-4">
            Abhi tak koi payment record nahi hai.
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div>
                  <div className="font-semibold text-sm flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                    {formatINR(p.amount)}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.date} • {p.mode}
                    {p.note ? ` • ${p.note}` : ''}
                  </div>
                </div>
                <button
                  onClick={() => deletePayment(p.id)}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg z-50">
          {toast}
        </div>
      )}
    </div>
  );
}

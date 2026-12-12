import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  IndianRupee,
  Phone,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useLanguage } from './i18n.jsx';

const formatINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

const WEEKDAYS = {
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  hi: ['सो', 'मं', 'बु', 'गु', 'शु', 'श', 'र'],
};

function MonthCalendar({ year, monthIndex, recordMap, language, t }) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  // Convert Sunday=0..Saturday=6 to Monday=0..Sunday=6
  const firstDayJS = new Date(year, monthIndex, 1).getDay();
  const startOffset = (firstDayJS + 6) % 7;

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const monthStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  return (
    <div className="bg-white rounded-2xl border-[3px] border-blue-600 p-3 shadow-sm">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
        <h3 className="font-bold text-xs text-slate-900">
          {new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-US', {
            month: 'long',
          }).format(new Date(year, monthIndex, 1))}{' '}
          {year}
        </h3>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-bold text-slate-500 mb-1">
        {WEEKDAYS[language].map((wd) => (
          <div key={wd} className="py-0.5">
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-6" />;
          const dateKey = `${monthStr}-${String(day).padStart(2, '0')}`;
          const status = recordMap[dateKey];

          let cellClass = 'text-slate-700 hover:bg-slate-100';
          if (status === 'P') {
            cellClass = 'bg-emerald-200 text-emerald-900 font-bold';
          } else if (status === 'H') {
            cellClass = 'bg-amber-200 text-amber-900 font-bold';
          } else if (status === 'A') {
            cellClass = 'bg-rose-200 text-rose-900 font-bold';
          }

          return (
            <div
              key={dateKey}
              title={
                status === 'P'
                  ? `${dateKey}: ${t('Present')}`
                  : status === 'H'
                  ? `${dateKey}: ${t('Half')}`
                  : status === 'A'
                  ? `${dateKey}: ${t('Chutti')}`
                  : dateKey
              }
              className={`relative h-6 w-6 mx-auto rounded-md grid place-items-center transition ${cellClass}`}
            >
              <span>{day}</span>
              {status === 'A' && (
                <X
                  className="pointer-events-none absolute h-5 w-5 text-rose-600"
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function WorkerDetail() {
  const { language, t } = useLanguage();
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [year, setYear] = useState(2027);

  useEffect(() => {
    fetch(`/api/workers/${id}/attendance`)
      .then((r) => r.json())
      .then(setData);
  }, [id]);

  if (!data) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center text-slate-500 border border-slate-200">
        Loading worker attendance...
      </div>
    );
  }

  const { worker, records } = data;
  const recordMap = {};
  for (const r of records) {
    recordMap[r.date] = r.status;
  }

  // Compute summary for the selected year
  const yearRecords = records.filter(
    (record) =>
      record.date.startsWith(`${year}-`) ||
      (year === 2027 && record.date.startsWith('2026-12-'))
  );
  const presentCount = yearRecords.filter((r) => r.status === 'P').length;
  const halfCount = yearRecords.filter((r) => r.status === 'H').length;
  const absentCount = yearRecords.filter((r) => r.status === 'A').length;
  const yearTotalDays = presentCount + halfCount * 0.5;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold">{t(worker.name)}</h1>
            <div className="text-xs text-slate-500 flex items-center gap-3">
              <span>{t(worker.role)}</span>
              <span>• {formatINR(worker.rate)}/{t('day')}</span>
              {worker.phone && (
                <span className="inline-flex items-center gap-1">
                  • <Phone className="w-3 h-3" /> {worker.phone}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Year Switcher */}
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm">
          <button
            onClick={() => setYear((y) => Math.max(2027, y - 1))}
            disabled={year <= 2027}
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-bold text-sm px-2">{year}</span>
          <button
            onClick={() => setYear((y) => y + 1)}
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Total Attendance Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
            <span>{t('Total Attendance')}</span>
            <CalendarCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">
            {yearTotalDays} {t('Days')}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
            <span>{t('Daily Rate')}</span>
            <IndianRupee className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-extrabold text-blue-600">
            {formatINR(worker.rate)}/day
          </div>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-200 text-emerald-900">
          ● {t('Present (Full Day)')}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-200 text-amber-900">
          ● {t('Half Day (Aadhi Chutti)')}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-200 text-rose-900">
          ● {t('Absent (Chutti)')}
        </span>
      </div>

      {/* December 2026 is an extra starting month only in the 2027 calendar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {year === 2027 && (
          <MonthCalendar
            year={2026}
            monthIndex={11}
            recordMap={recordMap}
            language={language}
            t={t}
          />
        )}
        {Array.from({ length: 12 }, (_, idx) => (
          <MonthCalendar
            key={idx}
            year={year}
            monthIndex={idx}
            recordMap={recordMap}
            language={language}
            t={t}
          />
        ))}
      </div>

      {/* Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h2 className="text-lg font-bold mb-3">{t('Attendance Summary')} ({year})</h2>
        <div className="overflow-x-auto w-full">
          <table className="w-full text-sm border border-slate-200 rounded-xl overflow-hidden border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                <th className="py-2.5 px-4 text-left font-bold">{t('Attendance Type')}</th>
                <th className="py-2.5 px-4 text-right font-bold">{t('Total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2.5 px-4 font-semibold text-slate-700">{t('Total Full Day Present')}</td>
                <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700">
                  {presentCount} {t('Days')}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-slate-700">{t('Total Half Day')}</td>
                <td className="py-2.5 px-4 text-right font-extrabold text-amber-700">
                  {halfCount} {t('Days')}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-slate-700">{t('Total Absent (Chutti)')}</td>
                <td className="py-2.5 px-4 text-right font-extrabold text-rose-700">
                  {absentCount} {t('Days')}
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td className="py-3 px-4 font-bold text-slate-900">{t('Total Days')}</td>
                <td className="py-3 px-4 text-right">
                  <span className="inline-block px-3 py-1 rounded-md bg-emerald-100 border border-emerald-400 text-emerald-800 font-extrabold">
                    {yearTotalDays} {t('Days')}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}

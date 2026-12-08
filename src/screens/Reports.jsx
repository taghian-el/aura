import { useEffect, useState } from 'react';
import { api } from '../api';
import { toast } from '../ui.jsx';
import { money, fmtDay, cx } from '../util.js';

export default function Reports() {
  const [days, setDays] = useState(7);
  const [rep, setRep] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (d) => {
    setBusy(true);
    try {
      const r = await api.reports(d);
      setRep(r);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  if (!rep) {
    return <div className="empty">{busy ? 'بنجهز الأرقام…' : 'مفيش بيانات'}</div>;
  }

  const max = Math.max(1, ...rep.daily.map((d) => d.total));
  const todayRow = rep.daily[rep.daily.length - 1];
  const avg = rep.count ? rep.total / rep.count : 0;

  return (
    <>
      <div className="toolbar">
        <div className="seg">
          {[7, 14, 30].map((d) => (
            <button key={d} className={cx(days === d && 'on')} onClick={() => setDays(d)}>
              آخر {d} يوم
            </button>
          ))}
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="k">مبيعات النهاردة</div>
          <div className="v">{money(todayRow ? todayRow.total : 0)}</div>
        </div>
        <div className="stat">
          <div className="k">إجمالي الفترة</div>
          <div className="v">{money(rep.total)}</div>
        </div>
        <div className="stat">
          <div className="k">عدد الفواتير</div>
          <div className="v">{rep.count}</div>
        </div>
        <div className="stat">
          <div className="k">متوسط الفاتورة</div>
          <div className="v">{money(avg)}</div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>مبيعات الأيام</h2>
        </div>
        <div className="bars">
          {rep.daily.map((d) => (
            <div className="bar" key={d.date} title={d.date + ' · ' + money(d.total)}>
              <div className="fill" style={{ height: Math.max(3, (d.total / max) * 100) + '%' }} />
              <span className="lbl">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>الأصناف الأكثر بيعاً</h2>
        </div>
        {rep.top.length === 0 ? (
          <div className="empty">لسه مفيش مبيعات في الفترة دي.</div>
        ) : (
          <div className="list-rows">
            {rep.top.map((t) => (
              <div className="list-row" key={t.name}>
                <span>
                  {t.name} <span style={{ color: 'var(--muted)' }}>· {t.qty} قطعة</span>
                </span>
                <b>{money(t.total)}</b>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <div className="section">
          <div className="section-head">
            <h2>طرق الدفع</h2>
          </div>
          {rep.payments.length === 0 ? (
            <div className="empty">—</div>
          ) : (
            <div className="list-rows">
              {rep.payments.map((p) => (
                <div className="list-row" key={p.name}>
                  <span>{p.name}</span>
                  <b>{money(p.total)}</b>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="section">
          <div className="section-head">
            <h2>مبيعات الكاشيرين</h2>
          </div>
          {rep.staff.length === 0 ? (
            <div className="empty">—</div>
          ) : (
            <div className="list-rows">
              {rep.staff.map((s) => (
                <div className="list-row" key={s.name}>
                  <span>{s.name}</span>
                  <b>{money(s.total)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

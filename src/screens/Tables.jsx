import { useMemo, useState } from 'react';
import { api } from '../api';
import { Modal, toast } from '../ui.jsx';
import { money, elapsed, fmtClock, cx, PAYMENTS, todayStr } from '../util.js';

export default function Tables({ data, loadOrder, reload }) {
  const [payFor, setPayFor] = useState(null);
  const [method, setMethod] = useState('كاش');
  const [busy, setBusy] = useState(false);

  const open = data.orders.filter((o) => o.status === 'open');
  const closedToday = useMemo(
    () =>
      data.orders
        .filter((o) => o.status !== 'open' && o.closed_at && new Date(o.closed_at).toDateString() === new Date().toDateString())
        .sort((a, b) => b.closed_at - a.closed_at),
    [data.orders]
  );

  const openTotal = open.reduce((a, o) => a + Number(o.total), 0);
  const closedTotal = closedToday.filter((o) => o.status === 'closed').reduce((a, o) => a + Number(o.total), 0);

  const doPay = async () => {
    if (!payFor) return;
    setBusy(true);
    try {
      await api.closeOrder(payFor.id, { payment: method, discount: payFor.discount });
      toast('اتحصل ' + money(payFor.total));
      setPayFor(null);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (o) => {
    if (!confirm(`تلغي حساب ${o.table_name || 'تيك أواي'}؟`)) return;
    try {
      await api.cancelOrder(o.id);
      toast('الحساب اتلغى');
      reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="k">حسابات مفتوحة</div>
          <div className="v">{open.length}</div>
        </div>
        <div className="stat">
          <div className="k">إجمالي المفتوح</div>
          <div className="v">{money(openTotal)}</div>
        </div>
        <div className="stat">
          <div className="k">اتحصّل النهاردة</div>
          <div className="v">{money(closedTotal)}</div>
        </div>
        <div className="stat">
          <div className="k">عدد الفواتير المقفولة</div>
          <div className="v">{closedToday.filter((o) => o.status === 'closed').length}</div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>الحسابات المفتوحة</h2>
          <span className="count">{open.length} طاولة</span>
        </div>
        {open.length === 0 ? (
          <div className="empty">مفيش حسابات مفتوحة دلوقتي. أي طاولة تفتحها من الكاشير هتظهر هنا.</div>
        ) : (
          <div className="cards">
            {open.map((o) => (
              <div className="card" key={o.id}>
                <div className="card-row">
                  <h3>{o.table_name || 'تيك أواي'}</h3>
                  <span className="chip">#{o.code}</span>
                </div>
                <div className="sub">
                  {elapsed(o.opened_at)} · {fmtClock(o.opened_at)} · {(o.items || []).length} صنف
                </div>
                <div className="card-row">
                  <span className="amount">{money(o.total)}</span>
                  <span className="sub">{(o.items || []).reduce((a, i) => a + i.qty, 0)} قطعة</span>
                </div>
                <div className="sub" style={{ lineHeight: 1.7 }}>
                  {(o.items || [])
                    .slice(0, 4)
                    .map((i) => `${i.qty}× ${i.name}${i.variant ? ' (' + i.variant + ')' : ''}`)
                    .join(' · ')}
                  {(o.items || []).length > 4 ? ' …' : ''}
                </div>
                <div className="card-actions">
                  <button className="btn sm btn-primary" onClick={() => loadOrder(o)}>
                    فتح في الكاشير
                  </button>
                  <button
                    className="btn sm btn-ok"
                    onClick={() => {
                      setMethod('كاش');
                      setPayFor(o);
                    }}
                  >
                    تحصيل
                  </button>
                  <button className="btn sm btn-danger" onClick={() => cancel(o)}>
                    إلغاء
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section">
        <div className="section-head">
          <h2>مقفولة النهاردة</h2>
          <span className="count">{closedToday.length}</span>
        </div>
        {closedToday.length === 0 ? (
          <div className="empty">لسه مفيش فواتير مقفولة النهاردة.</div>
        ) : (
          <div className="list-rows">
            {closedToday.map((o) => (
              <div className="list-row" key={o.id}>
                <span>
                  #{o.code} · {o.table_name || 'تيك أواي'}
                  <span style={{ color: 'var(--muted)' }}> · {fmtClock(o.closed_at)}</span>
                </span>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span className={cx('chip', o.status === 'canceled' && 'off')}>
                    {o.status === 'canceled' ? 'ملغي' : o.payment || '—'}
                  </span>
                  <b>{money(o.total)}</b>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {payFor && (
        <Modal
          title={'تحصيل ' + (payFor.table_name || 'تيك أواي')}
          onClose={() => setPayFor(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setPayFor(null)}>
                رجوع
              </button>
              <button className="btn btn-primary" onClick={doPay} disabled={busy}>
                تأكيد · {money(payFor.total)}
              </button>
            </>
          }
        >
          <div style={{ textAlign: 'center', marginBottom: 14 }}>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 700 }}>المطلوب</div>
            <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--burgundy)' }}>{money(payFor.total)}</div>
          </div>
          <div className="seg">
            {PAYMENTS.map((p) => (
              <button key={p} className={cx(method === p && 'on')} onClick={() => setMethod(p)}>
                {p}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

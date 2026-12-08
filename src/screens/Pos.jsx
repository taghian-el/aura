import { useMemo, useState } from 'react';
import { Modal, Field, toast } from '../ui.jsx';
import { money, catOf, cx, elapsed, fmtClock, PAYMENTS } from '../util.js';

const TABLES = Array.from({ length: 14 }, (_, i) => 'طاولة ' + (i + 1));

export default function Pos({ data, cart, setCart, addItem, setQty, totals, saveOrder, closeOrder, loadOrder, busy }) {
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const [payMethod, setPayMethod] = useState('كاش');
  const [collapsed, setCollapsed] = useState(true);

  const openTabs = data.orders.filter((o) => o.status === 'open');

  const cats = useMemo(
    () => data.categories.filter((c) => data.products.some((p) => p.active && p.category === c.id)),
    [data]
  );

  const products = useMemo(() => {
    const term = q.trim();
    return data.products
      .filter((p) => p.active)
      .filter((p) => cat === 'all' || p.category === cat)
      .filter((p) => !term || p.name.includes(term));
  }, [data.products, cat, q]);

  const qtyOf = (pid) => cart.items.filter((i) => i.product_id === pid).reduce((a, i) => a + i.qty, 0);

  const usedTables = new Set(openTabs.map((o) => o.table_name));
  const freeTables = TABLES.filter((t) => !usedTables.has(t));

  const pickTable = (name) => {
    setCart((c) => ({ ...c, table: name }));
    setModal(null);
  };

  const doPay = async () => {
    setModal(null);
    const order = await closeOrder({ payment: payMethod, discount: cart.discount });
    if (order) toast('تم تحصيل ' + money(order.total));
  };

  const tableLabel = cart.table || 'تيك أواي';

  return (
    <div className="pos">
      <div className="pos-main">
        <div className="toolbar">
          <button className="table-btn" onClick={() => setModal('table')}>
            <span className="dot" />
            {tableLabel}
          </button>
          <div className="search">
            <input
              placeholder="دور على صنف…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="بحث"
            />
          </div>
        </div>

        {openTabs.length > 0 && (
          <div className="opentabs">
            {openTabs.map((o) => (
              <button
                key={o.id}
                className={cx('opentab', cart.orderId === o.id && 'sel')}
                onClick={() => loadOrder(o)}
              >
                <span className="t-name">
                  {o.table_name || 'تيك أواي'}
                  <span className="t-code">#{o.code}</span>
                </span>
                <span className="t-total">{money(o.total)}</span>
                <span className="t-meta">
                  {(o.items || []).length} صنف · {elapsed(o.opened_at)}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="cats">
          <button className={cx('cat', cat === 'all' && 'active')} onClick={() => setCat('all')}>
            الكل
          </button>
          {cats.map((c) => (
            <button
              key={c.id}
              className={cx('cat', cat === c.id && 'active')}
              onClick={() => setCat(c.id)}
            >
              {c.ar}
              <span className="en">{c.en}</span>
            </button>
          ))}
        </div>

        {products.length === 0 ? (
          <div className="empty">مفيش أصناف هنا. جرّب قسم تاني أو أضف صنف من صفحة المنيو.</div>
        ) : (
          <div className="grid">
            {products.map((p) => {
              const n = qtyOf(p.id);
              const dual = p.price2 != null;
              return (
                <div key={p.id} className="prod">
                  {n > 0 ? <span className="qty-badge">{n}</span> : null}
                  <span className="prod-emoji">{p.emoji || catOf(data.categories, p.category).emoji}</span>
                  <span className="prod-name">{p.name}</span>
                  {dual ? (
                    <div className="variants">
                      <button type="button" onClick={() => addItem(p, p.price, 'كوب')}>
                        <span>كوب</span>
                        {p.price}
                      </button>
                      <button type="button" onClick={() => addItem(p, p.price2, 'كان')}>
                        <span>كان</span>
                        {p.price2}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="prod-price"
                      style={{ background: 'none', border: 0 }}
                      onClick={() => addItem(p, p.price, '')}
                    >
                      {money(p.price)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ---------- الفاتورة ---------- */}
      <aside className={cx('cart', !cart.items.length && 'empty', collapsed && 'collapsed')}>
        <div className="cart-head">
          <div className="c-title">
            {cart.orderId ? 'حساب مفتوح' : 'فاتورة جديدة'}
            <span className="pill">{tableLabel}</span>
            {cart.code ? <span className="pill">#{cart.code}</span> : null}
          </div>
          <button className="c-toggle" onClick={() => setCollapsed((v) => !v)}>
            {collapsed ? 'عرض الأصناف' : 'طي'}
          </button>
        </div>

        <div className="cart-items">
          {cart.items.length === 0 ? (
            <div className="cart-empty">اضغط على أي صنف يضاف هنا</div>
          ) : (
            cart.items.map((i) => (
              <div className="ci" key={i.key}>
                <div className="ci-main">
                  <span className="ci-name">
                    {i.name}
                    {i.variant ? ` · ${i.variant}` : ''}
                  </span>
                  <span className="ci-price">{money(i.price)}</span>
                </div>
                <div className="qty">
                  <button onClick={() => setQty(i.key, i.qty - 1)}>−</button>
                  <b>{i.qty}</b>
                  <button onClick={() => setQty(i.key, i.qty + 1)}>+</button>
                </div>
                <span className="ci-total">{money(i.price * i.qty)}</span>
                <button className="ci-x" onClick={() => setQty(i.key, 0)} title="حذف">
                  ✕
                </button>
              </div>
            ))
          )}
        </div>

        <div className="cart-foot">
          <div className="tot-row">
            <span>عدد الأصناف</span>
            <b>{totals.qty}</b>
          </div>
          <div className="tot-row">
            <span>الإجمالي</span>
            <b>{money(totals.sub)}</b>
          </div>
          <div className="tot-row">
            <span>خصم</span>
            <input
              type="number"
              min="0"
              value={cart.discount || ''}
              placeholder="0"
              onChange={(e) => setCart((c) => ({ ...c, discount: Math.max(0, Number(e.target.value) || 0) }))}
              style={{
                width: 84,
                padding: '4px 8px',
                borderRadius: 8,
                border: '1.5px solid var(--line)',
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums'
              }}
            />
          </div>
          <div className="tot-row big">
            <span>المطلوب</span>
            <b>{money(totals.total)}</b>
          </div>
          <div className="cart-actions">
            <button
              className="btn btn-ghost"
              disabled={!cart.items.length || busy}
              onClick={() => saveOrder()}
            >
              حفظ الطاولة
            </button>
            <button
              className="btn btn-primary"
              disabled={!cart.items.length || busy}
              onClick={() => {
                setPayMethod('كاش');
                setModal('pay');
              }}
            >
              تحصيل الحساب
            </button>
            {cart.items.length > 0 && (
              <button
                className="btn btn-danger sm wide"
                onClick={() => {
                  if (confirm('تمسح الفاتورة الحالية من الشاشة؟')) {
                    setCart({
                      orderId: null,
                      code: '',
                      table: '',
                      guests: 0,
                      items: [],
                      discount: 0,
                      staff: '',
                      note: '',
                      openedAt: 0
                    });
                  }
                }}
              >
                فاتورة جديدة
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* ---------- اختيار الطاولة ---------- */}
      {modal === 'table' && (
        <Modal title="اختار الطاولة" onClose={() => setModal(null)}>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>طاولات عليها حساب مفتوح</p>
          <div className="seg" style={{ marginBottom: 16 }}>
            {openTabs.length === 0 && <span style={{ fontSize: 13, color: 'var(--muted)' }}>مفيش حسابات مفتوحة</span>}
            {openTabs.map((o) => (
              <button
                key={o.id}
                className={cx(cart.orderId === o.id && 'on')}
                onClick={() => {
                  loadOrder(o);
                  setModal(null);
                }}
              >
                {o.table_name} · {money(o.total)}
              </button>
            ))}
          </div>

          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>طاولات فاضية</p>
          <div className="seg" style={{ marginBottom: 16 }}>
            {freeTables.map((t) => (
              <button key={t} className={cx(cart.table === t && 'on')} onClick={() => pickTable(t)}>
                {t}
              </button>
            ))}
          </div>

          <button className="btn btn-ghost block" onClick={() => pickTable('تيك أواي')}>
            🥡 تيك أواي (من غير طاولة)
          </button>
        </Modal>
      )}

      {/* ---------- التحصيل ---------- */}
      {modal === 'pay' && (
        <Modal
          title={'تحصيل ' + tableLabel}
          onClose={() => setModal(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setModal(null)}>
                رجوع
              </button>
              <button className="btn btn-primary" onClick={doPay} disabled={busy}>
                تأكيد التحصيل · {money(totals.total)}
              </button>
            </>
          }
        >
          <div
            style={{
              background: 'var(--card)',
              border: '1.5px solid var(--line)',
              borderRadius: 14,
              padding: 14,
              marginBottom: 14,
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 700 }}>المطلوب من العميل</div>
            <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--burgundy)' }}>{money(totals.total)}</div>
            {cart.discount > 0 && (
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>بعد خصم {money(cart.discount)}</div>
            )}
          </div>

          <Field label="طريقة الدفع">
            <div className="seg">
              {PAYMENTS.map((p) => (
                <button key={p} className={cx(payMethod === p && 'on')} onClick={() => setPayMethod(p)}>
                  {p}
                </button>
              ))}
            </div>
          </Field>

          <Field label="الكاشير اللي بيحصّل">
            <select value={cart.staff} onChange={(e) => setCart((c) => ({ ...c, staff: e.target.value }))}>
              <option value="">— اختياري —</option>
              {data.staff.filter((s) => s.active).map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>

          <p style={{ fontSize: 12, color: 'var(--muted)' }}>
            بعد التأكيد الحساب بيتقفل، والفاتورة بتنزل في التقارير وفي شيت الحسابات.
          </p>
        </Modal>
      )}
    </div>
  );
}

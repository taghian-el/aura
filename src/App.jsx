import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getPin, setPin as savePin } from './api';
import { cx, todayStr } from './util';
import { Toasts, toast, Receipt } from './ui.jsx';
import Pos from './screens/Pos.jsx';
import Tables from './screens/Tables.jsx';
import Bookings from './screens/Bookings.jsx';
import Staff from './screens/Staff.jsx';
import Menu from './screens/Menu.jsx';
import Reports from './screens/Reports.jsx';

const NAV = [
  { id: 'pos', label: 'المشتريات', ic: '🧾' },
  { id: 'tables', label: 'الطاولات', ic: '🪑' },
  { id: 'bookings', label: 'الحجوزات', ic: '🎮' },
  { id: 'staff', label: 'العمال', ic: '👥' },
  { id: 'menu', label: 'المنيو', ic: '☕' },
  { id: 'reports', label: 'التقارير', ic: '📊' }
];

function emptyCart() {
  return { orderId: null, code: '', table: '', guests: 0, items: [], discount: 0, staff: '', note: '', openedAt: 0 };
}

/* ---------------- شاشة القفل ---------------- */
function Lock({ onOk }) {
  const [pin, setPinLocal] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (p) => {
    setBusy(true);
    setErr('');
    savePin(p);
    try {
      await api.bootstrap();
      onOk();
    } catch (e) {
      savePin('');
      setPinLocal('');
      setErr(e.code === 401 ? 'الرقم السري غلط' : e.message);
    } finally {
      setBusy(false);
    }
  };

  const press = (k) => {
    if (busy) return;
    if (k === 'clear') return setPinLocal('');
    if (k === 'back') return setPinLocal((v) => v.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPinLocal(next);
    if (next.length === 4) submit(next);
  };

  return (
    <div className="lock">
      <div className="lock-card">
        <img src="/logo.png" alt="Aura" className="lock-logo" />
        <p className="lock-hint">اكتب الرقم السري</p>
        <div className="pin-dots">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={pin.length > i ? 'on' : ''} />
          ))}
        </div>
        <div className="keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
            <button key={k} type="button" onClick={() => press(k)}>
              {k}
            </button>
          ))}
          <button type="button" className="k-soft" onClick={() => press('clear')}>
            مسح
          </button>
          <button type="button" onClick={() => press('0')}>
            0
          </button>
          <button type="button" className="k-soft" onClick={() => press('back')}>
            ⌫
          </button>
        </div>
        <p className="lock-err">{err}</p>
      </div>
    </div>
  );
}

/* ---------------- التطبيق ---------------- */
export default function App() {
  const [locked, setLocked] = useState(!getPin());
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [screen, setScreen] = useState('pos');
  const [cart, setCart] = useState(emptyCart);
  const [toasts, setToasts] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const lastSaved = useRef('');

  /* توست */
  useEffect(() => {
    const onT = (e) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((t) => [...t, { id, ...e.detail }]);
    };
    window.addEventListener('aura-toast', onT);
    return () => window.removeEventListener('aura-toast', onT);
  }, []);

  const reload = useCallback(async (quiet) => {
    try {
      const d = await api.bootstrap();
      setData(d);
      setErr('');
      return d;
    } catch (e) {
      if (e.code === 401) {
        savePin('');
        setLocked(true);
        return null;
      }
      if (!quiet) setErr(e.message);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!locked) reload();
  }, [locked, reload]);

  /* ساعة + تحديث هادي كل 45 ثانية */
  useEffect(() => {
    const t1 = setInterval(() => setTick((t) => t + 1), 30000);
    const t2 = setInterval(() => {
      if (document.visibilityState === 'visible' && !document.querySelector('.modal-wrap')) reload(true);
    }, 45000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [reload]);

  /* ---------- الكارت ---------- */
  const totals = useMemo(() => {
    const sub = cart.items.reduce((a, i) => a + i.price * i.qty, 0);
    const disc = Math.min(cart.discount || 0, sub);
    return { sub, disc, total: Math.max(0, sub - disc), qty: cart.items.reduce((a, i) => a + i.qty, 0) };
  }, [cart.items, cart.discount]);

  const addItem = useCallback((p, price, variant) => {
    setCart((c) => {
      const key = p.id + '|' + (variant || '');
      const i = c.items.findIndex((x) => x.key === key);
      let items;
      if (i >= 0) {
        items = c.items.slice();
        items[i] = { ...items[i], qty: items[i].qty + 1 };
      } else {
        items = [
          ...c.items,
          { key, product_id: p.id, name: p.name, price: Number(price), qty: 1, variant: variant || '' }
        ];
      }
      return { ...c, items };
    });
  }, []);

  const setQty = useCallback((key, qty) => {
    setCart((c) => {
      if (qty <= 0) return { ...c, items: c.items.filter((i) => i.key !== key) };
      return { ...c, items: c.items.map((i) => (i.key === key ? { ...i, qty } : i)) };
    });
  }, []);

  const loadOrder = useCallback((order) => {
    lastSaved.current = '';
    setCart({
      orderId: order.id,
      code: order.code,
      table: order.table_name,
      guests: order.guests || 0,
      items: (order.items || []).map((i) => ({
        key: (i.product_id || i.name) + '|' + (i.variant || '') + '|' + i.id,
        product_id: i.product_id,
        name: i.name,
        price: Number(i.price),
        qty: Number(i.qty),
        variant: i.variant || ''
      })),
      discount: Number(order.discount) || 0,
      staff: order.staff || '',
      note: order.note || '',
      openedAt: order.opened_at || 0
    });
    setScreen('pos');
  }, []);

  const saveOrder = useCallback(
    async (silent) => {
      if (!cart.items.length) {
        if (!silent) toast('الفاتورة فاضية', true);
        return null;
      }
      const payload = {
        id: cart.orderId || undefined,
        table: cart.table || 'تيك أواي',
        guests: cart.guests,
        items: cart.items.map((i) => ({
          product_id: i.product_id,
          name: i.name,
          price: i.price,
          qty: i.qty,
          variant: i.variant
        })),
        discount: cart.discount,
        staff: cart.staff,
        note: cart.note
      };
      const r = await api.saveOrder(payload);
      lastSaved.current = JSON.stringify([
        cart.items.map((i) => [i.key, i.qty, i.price]),
        cart.discount
      ]);
      setCart((c) => ({
        ...c,
        orderId: r.order.id,
        code: r.order.code,
        table: r.order.table_name,
        openedAt: r.order.opened_at
      }));
      if (!silent) toast('اتحفظت على ' + (r.order.table_name || 'تيك أواي'));
      reload(true);
      return r.order;
    },
    [cart, reload]
  );

  /* حفظ تلقائي للطاولة المفتوحة */
  useEffect(() => {
    if (!cart.orderId || !cart.items.length) return;
    const sig = JSON.stringify([cart.items.map((i) => [i.key, i.qty, i.price]), cart.discount]);
    if (sig === lastSaved.current) return;
    const t = setTimeout(() => {
      saveOrder(true).catch(() => toast('مش قادر أحفظ — راجع النت', true));
    }, 1400);
    return () => clearTimeout(t);
  }, [cart.items, cart.discount, cart.orderId, saveOrder]);

  const closeOrder = useCallback(
    async ({ payment, discount }) => {
      setBusy(true);
      try {
        const saved = await saveOrder(true);
        if (!saved) return null;
        const r = await api.closeOrder(saved.id, { payment, discount });
        setReceipt(r.order);
        setCart(emptyCart());
        lastSaved.current = '';
        reload(true);
        return r.order;
      } catch (e) {
        toast(e.message, true);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [saveOrder, reload]
  );

  const nav = useMemo(() => {
    const openCount = (data?.orders || []).filter((o) => o.status === 'open').length;
    const todayBookings = (data?.bookings || []).filter((b) => b.date === todayStr() && b.status !== 'ملغي').length;
    return NAV.map((n) => ({
      ...n,
      badge: n.id === 'tables' ? openCount : n.id === 'bookings' ? todayBookings : 0
    }));
  }, [data]);

  if (locked) return <Lock onOk={() => setLocked(false)} />;

  if (!data) {
    return (
      <div className="lock" style={{ background: 'var(--page)' }}>
        <div className="lock-card" style={{ textAlign: 'center' }}>
          <img src="/logo.png" alt="Aura" className="lock-logo" />
          {err ? (
            <>
              <p style={{ color: 'var(--danger)', fontWeight: 700, marginBottom: 12 }}>{err}</p>
              <button className="btn btn-primary" onClick={() => reload()}>
                حاول تاني
              </button>
            </>
          ) : (
            <p style={{ color: 'var(--muted)', fontWeight: 700 }}>بنجهز البيانات…</p>
          )}
        </div>
      </div>
    );
  }

  const props = { data, reload, cart, setCart, addItem, setQty, totals, saveOrder, closeOrder, loadOrder, busy };

  return (
    <>
      <div id="app">
        <aside className="sidebar">
          <div className="brand">
            <img src="/logo.png" alt="Aura" />
          </div>
          <nav className="nav">
            {nav.map((n) => (
              <button
                key={n.id}
                className={cx(screen === n.id && 'active')}
                onClick={() => setScreen(n.id)}
              >
                <span className="ic">{n.ic}</span>
                <span>{n.label}</span>
                {n.badge > 0 ? <span className="badge">{n.badge}</span> : null}
              </button>
            ))}
          </nav>
          <div className="side-foot">
            Aura Speciality Coffee
            <br />
            نظام الكاشير
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">
              <h1>{NAV.find((n) => n.id === screen)?.label}</h1>
              {err ? <span className="sync-note" style={{ color: 'var(--danger)' }}>{err}</span> : null}
            </div>
            <div className="topbar-actions">
              <span className="clock">
                {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </span>
              <button className="btn btn-ghost sm" onClick={() => reload().then(() => toast('اتحدثت'))}>
                تحديث
              </button>
            </div>
          </header>

          <main className="screen">
            {screen === 'pos' && <Pos {...props} />}
            {screen === 'tables' && <Tables {...props} />}
            {screen === 'bookings' && <Bookings {...props} />}
            {screen === 'staff' && <Staff {...props} />}
            {screen === 'menu' && <Menu {...props} />}
            {screen === 'reports' && <Reports {...props} />}
          </main>
        </div>
      </div>

      <Toasts items={toasts} onDone={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />

      {receipt ? (
        <div className="modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && setReceipt(null)}>
          <div className="modal">
            <div className="modal-head">
              <h3>الفاتورة اتقفلت</h3>
              <button onClick={() => setReceipt(null)}>✕</button>
            </div>
            <div className="modal-body">
              <Receipt order={receipt} />
            </div>
            <div className="modal-foot">
              <button className="btn btn-ghost" onClick={() => setReceipt(null)}>
                إغلاق
              </button>
              <button className="btn btn-primary" onClick={() => window.print()}>
                🖨️ طباعة
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div id="print-area">{receipt ? <Receipt order={receipt} /> : null}</div>
    </>
  );
}

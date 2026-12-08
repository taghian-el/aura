import { useEffect } from 'react';
import { money, fmtClock, pad2, cx } from './util';

export function toast(msg, isErr) {
  window.dispatchEvent(new CustomEvent('aura-toast', { detail: { msg, err: !!isErr } }));
}

export function Toasts({ items, onDone }) {
  useEffect(() => {
    if (!items.length) return;
    const t = setTimeout(() => onDone(items[0].id), items[0].err ? 4200 : 2200);
    return () => clearTimeout(t);
  }, [items, onDone]);
  return (
    <div id="toast-root">
      {items.map((t) => (
        <div key={t.id} className={cx('toast', t.err && 'err')}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-wrap"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={cx('modal', wide && 'wide')}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" onClick={onClose} aria-label="إغلاق">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Receipt({ order }) {
  if (!order) return null;
  const items = order.items || [];
  const closed = order.closed_at || Date.now();
  const d = new Date(closed);
  return (
    <div className="receipt">
      <div className="r-head">
        <img src="/logo.png" alt="Aura" />
      </div>
      <div className="r-line">
        <span>فاتورة #{order.code || '—'}</span>
        <span>{order.table_name || 'تيك أواي'}</span>
      </div>
      <div className="r-line">
        <span>
          {pad2(d.getDate())}/{pad2(d.getMonth() + 1)}/{d.getFullYear()}
        </span>
        <span>{fmtClock(closed)}</span>
      </div>
      <div className="r-sep" />
      {items.map((it, i) => (
        <div className="r-line" key={it.id || i}>
          <span>
            {it.qty} × {it.name}
            {it.variant ? ` (${it.variant})` : ''}
          </span>
          <span>{money(it.price * it.qty)}</span>
        </div>
      ))}
      <div className="r-sep" />
      <div className="r-line">
        <span>الإجمالي قبل الخصم</span>
        <span>{money(order.subtotal)}</span>
      </div>
      {Number(order.discount) > 0 && (
        <div className="r-line">
          <span>خصم</span>
          <span>- {money(order.discount)}</span>
        </div>
      )}
      <div className="r-total">
        <span>الإجمالي</span>
        <span>{money(order.total)}</span>
      </div>
      <div className="r-line">
        <span>طريقة الدفع</span>
        <span>{order.payment || '—'}</span>
      </div>
      {order.staff ? (
        <div className="r-line">
          <span>الكاشير</span>
          <span>{order.staff}</span>
        </div>
      ) : null}
      <div className="r-foot">شكراً لزيارتكم · Aura Speciality Coffee</div>
    </div>
  );
}

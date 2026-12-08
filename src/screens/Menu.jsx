import { useMemo, useState } from 'react';
import { api } from '../api';
import { Modal, Field, toast } from '../ui.jsx';
import { money, catOf, cx } from '../util.js';

const BLANK = { name: '', category: 'hot_coffee', price: '', price2: '', emoji: '', active: true };

export default function Menu({ data, reload }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  const cats = data.categories;

  const list = useMemo(() => {
    const term = q.trim();
    return data.products
      .filter((p) => cat === 'all' || p.category === cat)
      .filter((p) => !term || p.name.includes(term));
  }, [data.products, cat, q]);

  const counts = useMemo(() => {
    const m = {};
    data.products.forEach((p) => {
      m[p.category] = (m[p.category] || 0) + 1;
    });
    return m;
  }, [data.products]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.name.trim()) return toast('اكتب اسم الصنف', true);
    setBusy(true);
    try {
      const body = {
        name: form.name.trim(),
        category: form.category,
        price: Number(form.price) || 0,
        price2: form.price2 === '' ? null : Number(form.price2),
        emoji: form.emoji,
        active: form.active
      };
      if (form.id) await api.updateProduct(form.id, body);
      else await api.addProduct(body);
      toast('اتحفظ');
      setForm(null);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (p) => {
    try {
      await api.updateProduct(p.id, { ...p, active: !p.active });
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  const del = async (p) => {
    if (!confirm(`تحذف "${p.name}" خالص من المنيو؟`)) return;
    try {
      await api.deleteProduct(p.id);
      toast('اتحذف');
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  return (
    <>
      <div className="toolbar">
        <button className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
          + صنف جديد
        </button>
        <div className="search">
          <input placeholder="دور على صنف…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="cats">
        <button className={cx('cat', cat === 'all' && 'active')} onClick={() => setCat('all')}>
          الكل ({data.products.length})
        </button>
        {cats.map((c) => (
          <button key={c.id} className={cx('cat', cat === c.id && 'active')} onClick={() => setCat(c.id)}>
            {c.ar}
            <span className="en">
              {c.en} · {counts[c.id] || 0}
            </span>
          </button>
        ))}
      </div>

      <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '0 0 12px' }}>
        أي صنف تضيفه أو تعدّل سعره هنا بيظهر في الكاشير على طول.
      </p>

      {list.length === 0 ? (
        <div className="empty">مفيش أصناف في القسم ده.</div>
      ) : (
        <div className="list-rows">
          {list.map((p) => (
            <div className="list-row" key={p.id} style={{ alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                <span style={{ fontSize: 18 }}>{p.emoji || catOf(cats, p.category).emoji}</span>
                <span style={{ minWidth: 0 }}>
                  <b style={{ fontWeight: 700 }}>{p.name}</b>
                  <span style={{ color: 'var(--muted)', fontSize: 12 }}> · {catOf(cats, p.category).ar}</span>
                  {!p.active ? <span className="chip off" style={{ marginInlineStart: 8 }}>مقفول</span> : null}
                </span>
              </span>
              <span style={{ display: 'flex', gap: 10, alignItems: 'center', flex: '0 0 auto' }}>
                <b>
                  {money(p.price)}
                  {p.price2 != null ? <span style={{ color: 'var(--muted)' }}> / {p.price2}</span> : null}
                </b>
                <button className="btn sm btn-ghost" onClick={() => setForm({ ...p, price: String(p.price), price2: p.price2 == null ? '' : String(p.price2) })}>
                  تعديل
                </button>
                <button className="btn sm btn-ghost" onClick={() => toggle(p)}>
                  {p.active ? 'إيقاف' : 'تشغيل'}
                </button>
                <button className="btn sm btn-danger" onClick={() => del(p)}>
                  حذف
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {form && (
        <Modal
          title={form.id ? 'تعديل صنف' : 'صنف جديد'}
          onClose={() => setForm(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setForm(null)}>
                إلغاء
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                حفظ
              </button>
            </>
          }
        >
          <Field label="اسم الصنف">
            <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="مثال: آيس لاتيه" />
          </Field>

          <Field label="القسم">
            <select value={form.category} onChange={(e) => set('category', e.target.value)}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ar} — {c.en}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid2">
            <Field label="السعر (كوب / عادي)">
              <input
                type="number"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label="سعر الكان (اختياري)">
              <input
                type="number"
                inputMode="decimal"
                value={form.price2}
                onChange={(e) => set('price2', e.target.value)}
                placeholder="سيبه فاضي لو مفيش"
              />
            </Field>
          </div>

          <Field label="إيموجي (اختياري)" hint="زي ☕ أو 🍰 — بيظهر على زرار الصنف">
            <input value={form.emoji} onChange={(e) => set('emoji', e.target.value)} placeholder="☕" maxLength={4} />
          </Field>

          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={!!form.active}
              onChange={(e) => set('active', e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            الصنف متاح في الكاشير
          </label>
        </Modal>
      )}
    </>
  );
}

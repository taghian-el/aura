import { useMemo, useState } from 'react';
import { api } from '../api';
import { Modal, Field, toast } from '../ui.jsx';
import { money, fmtDay, todayStr, addMinutes, cx, PS_ROOMS, PARTY_HALLS, B_STATUS } from '../util.js';

const blank = (type = 'room') => ({
  type,
  name: '',
  phone: '',
  room: type === 'room' ? PS_ROOMS[0] : PARTY_HALLS[0],
  date: todayStr(),
  time: '19:00',
  duration: type === 'room' ? 1 : 3,
  guests: type === 'room' ? 4 : 20,
  pkg: '',
  price: '',
  deposit: '',
  note: '',
  status: 'مبدئي'
});

const waLink = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  return 'https://wa.me/' + (d.startsWith('0') ? '2' + d : d);
};

const statusClass = (s) => (s === 'مؤكد' ? 'ok' : s === 'ملغي' ? 'off' : s === 'مبدئي' ? 'warn' : '');

export default function Bookings({ data, reload }) {
  const [tab, setTab] = useState('all');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = todayStr();

  const list = useMemo(() => {
    let rows = data.bookings || [];
    if (tab === 'today') rows = rows.filter((b) => b.date === today);
    if (tab === 'room') rows = rows.filter((b) => b.type === 'room');
    if (tab === 'party') rows = rows.filter((b) => b.type === 'party');
    return rows
      .filter((b) => b.date >= today)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }, [data.bookings, tab, today]);

  const todayList = (data.bookings || [])
    .filter((b) => b.date === today && b.status !== 'ملغي')
    .sort((a, b) => a.time.localeCompare(b.time));

  const grouped = useMemo(() => {
    const g = {};
    list.forEach((b) => {
      (g[b.date] = g[b.date] || []).push(b);
    });
    return Object.entries(g).sort((a, b) => a[0].localeCompare(b[0]));
  }, [list]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const openNew = (type) => setForm(blank(type));

  const save = async () => {
    if (!form.name.trim()) return toast('اكتب اسم صاحب الحجز', true);
    setBusy(true);
    try {
      const body = {
        ...form,
        price: Number(form.price) || 0,
        deposit: Number(form.deposit) || 0,
        duration: Number(form.duration) || 1,
        guests: Number(form.guests) || 0
      };
      if (form.id) await api.updateBooking(form.id, body);
      else await api.addBooking(body);
      toast('الحجز اتحفظ');
      setForm(null);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (b, status) => {
    try {
      await api.updateBooking(b.id, { ...b, status });
      toast('اتغير لـ ' + status);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  const del = async (b) => {
    if (!confirm(`تحذف حجز ${b.name}؟`)) return;
    try {
      await api.deleteBooking(b.id);
      toast('اتحذف');
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  const rooms = form?.type === 'party' ? PARTY_HALLS : PS_ROOMS;

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="k">حجوزات النهاردة</div>
          <div className="v">{todayList.length}</div>
        </div>
        <div className="stat">
          <div className="k">غرف بلايستيشن النهاردة</div>
          <div className="v">{todayList.filter((b) => b.type === 'room').length}</div>
        </div>
        <div className="stat">
          <div className="k">حفلات النهاردة</div>
          <div className="v">{todayList.filter((b) => b.type === 'party').length}</div>
        </div>
        <div className="stat">
          <div className="k">عربون متحصّل</div>
          <div className="v">
            {money(
              (data.bookings || [])
                .filter((b) => b.status !== 'ملغي' && b.date >= today)
                .reduce((a, b) => a + Number(b.deposit || 0), 0)
            )}
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>اللي جاي النهاردة</h2>
          <span className="count">{fmtDay(today)}</span>
        </div>
        {todayList.length === 0 ? (
          <div className="empty">مفيش حجوزات النهاردة.</div>
        ) : (
          <div className="list-rows">
            {todayList.map((b) => (
              <div className="list-row" key={b.id} style={{ alignItems: 'center' }}>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                  <b style={{ fontVariantNumeric: 'tabular-nums' }}>{b.time}</b>
                  <span style={{ minWidth: 0 }}>
                    <b>{b.name}</b>
                    <span style={{ color: 'var(--muted)' }}>
                      {' '}
                      · {b.room} · {b.type === 'party' ? 'حفلة' : 'بلايستيشن'} ·{' '}
                      {addMinutes(b.time, Number(b.duration) * 60)}
                    </span>
                  </span>
                </span>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', flex: '0 0 auto' }}>
                  <span className={cx('chip', statusClass(b.status))}>{b.status}</span>
                  {b.phone ? (
                    <a className="btn sm btn-ghost" href={waLink(b.phone)} target="_blank" rel="noreferrer">
                      واتساب
                    </a>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="toolbar">
        <button className="btn btn-primary" onClick={() => openNew('room')}>
          + حجز بلايستيشن
        </button>
        <button className="btn" onClick={() => openNew('party')}>
          🎂 + حفلة عيد ميلاد
        </button>
        <div className="seg" style={{ marginInlineStart: 'auto' }}>
          {[
            ['all', 'الكل'],
            ['today', 'النهاردة'],
            ['room', 'بلايستيشن'],
            ['party', 'حفلات']
          ].map(([k, l]) => (
            <button key={k} className={cx(tab === k && 'on')} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="empty">مفيش حجوزات جاية.</div>
      ) : (
        grouped.map(([date, rows]) => (
          <div className="section" key={date}>
            <div className="section-head">
              <h2>{fmtDay(date)}</h2>
              <span className="count">{rows.length} حجز</span>
            </div>
            <div className="cards">
              {rows.map((b) => (
                <div className="card" key={b.id}>
                  <div className="card-row">
                    <h3>
                      {b.time} — {b.name}
                    </h3>
                    <span className={cx('chip', statusClass(b.status))}>{b.status}</span>
                  </div>
                  <div className="sub">
                    {b.type === 'party' ? '🎂 حفلة عيد ميلاد' : '🎮 بلايستيشن'} · {b.room} ·{' '}
                    {b.duration} ساعة · لحد {addMinutes(b.time, Number(b.duration) * 60)}
                  </div>
                  <div className="sub">
                    {b.guests ? b.guests + ' فرد' : ''}
                    {b.pkg ? ' · ' + b.pkg : ''}
                    {b.phone ? ' · ' + b.phone : ''}
                  </div>
                  {b.note ? <div className="sub">📝 {b.note}</div> : null}
                  <div className="card-row">
                    <span className="amount">{b.price ? money(b.price) : '—'}</span>
                    {Number(b.deposit) > 0 ? <span className="chip">عربون {money(b.deposit)}</span> : null}
                  </div>
                  <div className="card-actions">
                    {b.status !== 'مؤكد' && (
                      <button className="btn sm btn-ok" onClick={() => setStatus(b, 'مؤكد')}>
                        تأكيد
                      </button>
                    )}
                    {b.status !== 'تم' && (
                      <button className="btn sm btn-ghost" onClick={() => setStatus(b, 'تم')}>
                        تم
                      </button>
                    )}
                    <button
                      className="btn sm btn-ghost"
                      onClick={() => setForm({ ...b, price: String(b.price ?? ''), deposit: String(b.deposit ?? '') })}
                    >
                      تعديل
                    </button>
                    {b.status !== 'ملغي' ? (
                      <button className="btn sm btn-danger" onClick={() => setStatus(b, 'ملغي')}>
                        إلغاء
                      </button>
                    ) : (
                      <button className="btn sm btn-danger" onClick={() => del(b)}>
                        حذف
                      </button>
                    )}
                    {b.phone ? (
                      <a className="btn sm btn-ghost" href={waLink(b.phone)} target="_blank" rel="noreferrer">
                        واتساب
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {form && (
        <Modal
          title={form.id ? 'تعديل حجز' : form.type === 'party' ? 'حفلة عيد ميلاد' : 'حجز بلايستيشن'}
          onClose={() => setForm(null)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setForm(null)}>
                إلغاء
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                حفظ الحجز
              </button>
            </>
          }
        >
          {!form.id && (
            <Field label="نوع الحجز">
              <div className="seg">
                <button
                  className={cx(form.type === 'room' && 'on')}
                  onClick={() =>
                    setForm((f) => ({ ...f, type: 'room', room: PS_ROOMS[0], duration: 1, guests: 4 }))
                  }
                >
                  🎮 بلايستيشن بالساعة
                </button>
                <button
                  className={cx(form.type === 'party' && 'on')}
                  onClick={() =>
                    setForm((f) => ({ ...f, type: 'party', room: PARTY_HALLS[0], duration: 3, guests: 20 }))
                  }
                >
                  🎂 حفلة عيد ميلاد
                </button>
              </div>
            </Field>
          )}

          <div className="grid2">
            <Field label="اسم العميل">
              <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="الاسم" />
            </Field>
            <Field label="الموبايل">
              <input
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                placeholder="01xxxxxxxxx"
                inputMode="tel"
              />
            </Field>
          </div>

          <div className="grid2">
            <Field label={form.type === 'party' ? 'المكان' : 'الغرفة'}>
              <select value={form.room} onChange={(e) => set('room', e.target.value)}>
                {rooms.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="عدد الأفراد">
              <input
                type="number"
                min="1"
                value={form.guests}
                onChange={(e) => set('guests', e.target.value)}
                inputMode="numeric"
              />
            </Field>
          </div>

          <div className="grid3">
            <Field label="التاريخ">
              <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
            </Field>
            <Field label="من الساعة">
              <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} />
            </Field>
            <Field label="المدة (ساعة)">
              <select value={form.duration} onChange={(e) => set('duration', e.target.value)}>
                {[0.5, 1, 1.5, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <p style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12 }}>
            الحجز من {form.time} لـ {addMinutes(form.time, Number(form.duration) * 60)} — النظام مش هيسمح بحجزين في نفس
            الغرفة في نفس الوقت.
          </p>

          {form.type === 'party' && (
            <Field label="الباقة / الملاحظات الأساسية">
              <input
                value={form.pkg}
                onChange={(e) => set('pkg', e.target.value)}
                placeholder="مثال: تورتة + مشروبات + تزيين"
              />
            </Field>
          )}

          <div className="grid2">
            <Field label="سعر الحجز">
              <input
                type="number"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
                placeholder="0"
                inputMode="decimal"
              />
            </Field>
            <Field label="العربون">
              <input
                type="number"
                value={form.deposit}
                onChange={(e) => set('deposit', e.target.value)}
                placeholder="0"
                inputMode="decimal"
              />
            </Field>
          </div>

          <Field label="الحالة">
            <select value={form.status} onChange={(e) => set('status', e.target.value)}>
              {B_STATUS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>

          <Field label="ملاحظات">
            <textarea value={form.note} onChange={(e) => set('note', e.target.value)} placeholder="أي تفاصيل تانية" />
          </Field>
        </Modal>
      )}
    </>
  );
}

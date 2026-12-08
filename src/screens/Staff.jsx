import { useMemo, useState } from 'react';
import { api } from '../api';
import { Modal, Field, toast } from '../ui.jsx';
import { fmtClock, todayStr, cx, ROLES, SHIFTS } from '../util.js';

const BLANK = { name: '', role: 'باريستا', phone: '', shift: 'صباحي', active: true };

function hoursText(rec) {
  if (!rec || !rec.in_at) return '';
  const end = rec.out_at || Date.now();
  const mins = Math.max(0, Math.round((end - rec.in_at) / 60000));
  return Math.floor(mins / 60) + 'س ' + (mins % 60) + 'د';
}

export default function Staff({ data, reload }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = todayStr();

  const att = useMemo(() => {
    const m = {};
    data.attendance
      .filter((a) => a.date === today)
      .forEach((a) => {
        m[a.staff_id] = a;
      });
    return m;
  }, [data.attendance, today]);

  const onShift = data.staff.filter((s) => s.active && att[s.id] && att[s.id].in_at && !att[s.id].out_at);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.name.trim()) return toast('اكتب اسم العامل', true);
    setBusy(true);
    try {
      const body = { name: form.name.trim(), role: form.role, phone: form.phone, shift: form.shift, active: form.active };
      if (form.id) await api.updateStaff(form.id, body);
      else await api.addStaff(body);
      toast('اتحفظ');
      setForm(null);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  };

  const punch = async (s, type) => {
    try {
      await api.punch(s.id, type);
      toast(type === 'in' ? 'حضور ' + s.name : 'انصراف ' + s.name);
      await reload(true);
    } catch (e) {
      toast(e.message, true);
    }
  };

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="k">عدد العمال</div>
          <div className="v">{data.staff.filter((s) => s.active).length}</div>
        </div>
        <div className="stat">
          <div className="k">على الشيفت دلوقتي</div>
          <div className="v">{onShift.length}</div>
        </div>
        <div className="stat">
          <div className="k">سجّلوا حضور النهاردة</div>
          <div className="v">{Object.keys(att).length}</div>
        </div>
      </div>

      <div className="section-head">
        <h2>فريق الكافيه</h2>
        <button className="btn btn-primary sm" onClick={() => setForm({ ...BLANK })}>
          + عامل جديد
        </button>
      </div>

      {data.staff.length === 0 ? (
        <div className="empty">لسه مفيش عمال. ضيف أول عامل وابدأ تسجل حضوره وانصرافه.</div>
      ) : (
        <div className="cards">
          {data.staff.map((s) => {
            const rec = att[s.id];
            const inside = rec && rec.in_at && !rec.out_at;
            return (
              <div className="card" key={s.id}>
                <div className="card-row">
                  <h3>{s.name}</h3>
                  <span className={cx('chip', inside && 'ok', !s.active && 'off')}>
                    {!s.active ? 'موقوف' : inside ? 'على الشيفت' : rec && rec.in_at ? 'انصرف' : 'لسه مجاش'}
                  </span>
                </div>
                <div className="sub">
                  {s.role || '—'} · شيفت {s.shift || '—'}
                  {s.phone ? ' · ' + s.phone : ''}
                </div>
                {rec && rec.in_at ? (
                  <div className="sub">
                    حضور {fmtClock(rec.in_at)}
                    {rec.out_at ? ' · انصراف ' + fmtClock(rec.out_at) : ''} · {hoursText(rec)}
                  </div>
                ) : (
                  <div className="sub">مسجلش حضور النهاردة</div>
                )}
                <div className="card-actions">
                  {!rec || !rec.in_at ? (
                    <button className="btn sm btn-ok" onClick={() => punch(s, 'in')}>
                      تسجيل حضور
                    </button>
                  ) : inside ? (
                    <button className="btn sm btn-primary" onClick={() => punch(s, 'out')}>
                      تسجيل انصراف
                    </button>
                  ) : (
                    <button className="btn sm btn-ghost" onClick={() => punch(s, 'in')}>
                      حضور تاني
                    </button>
                  )}
                  <button
                    className="btn sm btn-ghost"
                    onClick={() => setForm({ ...s, active: !!s.active })}
                  >
                    تعديل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <Modal
          title={form.id ? 'تعديل عامل' : 'عامل جديد'}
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
          <Field label="الاسم">
            <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="اسم العامل" />
          </Field>
          <div className="grid2">
            <Field label="الوظيفة">
              <select value={form.role} onChange={(e) => set('role', e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="الشيفت">
              <select value={form.shift} onChange={(e) => set('shift', e.target.value)}>
                {SHIFTS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="الموبايل (اختياري)">
            <input
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              placeholder="01xxxxxxxxx"
              inputMode="tel"
            />
          </Field>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={!!form.active}
              onChange={(e) => set('active', e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            العامل شغال
          </label>
        </Modal>
      )}
    </>
  );
}

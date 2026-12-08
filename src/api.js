const PIN_KEY = 'aura_pin';

export function getPin() {
  try {
    return localStorage.getItem(PIN_KEY) || '';
  } catch {
    return '';
  }
}
export function setPin(v) {
  try {
    localStorage.setItem(PIN_KEY, v);
  } catch {
    /* ignore */
  }
}

async function req(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        'x-aura-pin': getPin(),
        ...(opts.headers || {})
      }
    });
  } catch {
    const e = new Error('مش قادر أوصل للسيرفر — اتأكد من النت');
    e.code = 0;
    throw e;
  }
  let j = null;
  try {
    j = await res.json();
  } catch {
    /* ignore */
  }
  if (res.status === 401) {
    const e = new Error('الرقم السري غلط');
    e.code = 401;
    throw e;
  }
  if (!res.ok || (j && j.ok === false)) {
    const e = new Error((j && j.error) || 'حصل خطأ في السيرفر');
    e.code = res.status;
    e.payload = j;
    throw e;
  }
  return j;
}

const post = (path, body) => req(path, { method: 'POST', body: JSON.stringify(body || {}) });

export const api = {
  bootstrap: () => req('/api/bootstrap'),
  reports: (days = 7) => req('/api/reports?days=' + days),

  saveOrder: (o) => post('/api/orders', o),
  closeOrder: (id, p) => post(`/api/orders/${id}/close`, p),
  cancelOrder: (id) => post(`/api/orders/${id}/cancel`),

  addProduct: (p) => post('/api/products', p),
  updateProduct: (id, p) => req(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(p) }),
  deleteProduct: (id) => req(`/api/products/${id}`, { method: 'DELETE' }),

  addStaff: (s) => post('/api/staff', s),
  updateStaff: (id, s) => req(`/api/staff/${id}`, { method: 'PUT', body: JSON.stringify(s) }),
  punch: (id, type) => post(`/api/staff/${id}/punch`, { type }),

  addBooking: (b) => post('/api/bookings', b),
  updateBooking: (id, b) => req(`/api/bookings/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deleteBooking: (id) => req(`/api/bookings/${id}`, { method: 'DELETE' })
};

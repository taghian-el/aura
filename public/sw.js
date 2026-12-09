/* Service worker بسيط: بيخلي التطبيق قابل للتثبيت على الموبايل،
   ومن غير كاش عشان أي تحديث يوصلك على طول. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

/* Минимальный сервис-воркер: нужен, чтобы браузер предлагал установить игру на экран. Игра работает только онлайн. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});

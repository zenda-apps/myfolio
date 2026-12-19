// =====================================================================
// MyFolio - sw.js (el "ayudante" que trabaja en segundo plano)
// Guarda una copia de la app en el aparato, así abre aunque no haya internet.
// Cada vez que publiques cambios, subí el número de VERSION (v1 -> v2...)
// para que los celulares bajen la versión nueva.
// =====================================================================

const VERSION = "myfolio-v3";
const ARCHIVOS = [
  "./",
  "index.html",
  "estilos.css",
  "datos.js",
  "sync.js",
  "app.js",
  "manifest.json",
  "iconos/icono-192.png",
  "iconos/icono-512.png",
  "iconos/icono-maskable-512.png",
  "iconos/apple-touch-icon.png",
  "iconos/favicon.png",
];

// Al instalarse: guarda todos los archivos de la app
self.addEventListener("install", evento => {
  evento.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

// Al activarse: borra las copias de versiones viejas
self.addEventListener("activate", evento => {
  evento.waitUntil(
    caches.keys().then(nombres =>
      Promise.all(nombres.filter(n => n !== VERSION).map(n => caches.delete(n))))
      .then(() => self.clients.claim()));
});

// Cada vez que la app pide un archivo: primero intenta internet (para tener
// siempre lo último) y, si no hay conexión, usa la copia guardada.
self.addEventListener("fetch", evento => {
  const pedido = evento.request;
  if (pedido.method !== "GET" || new URL(pedido.url).origin !== location.origin) return;
  evento.respondWith(
    fetch(pedido)
      .then(respuesta => {
        const copia = respuesta.clone();
        caches.open(VERSION).then(c => c.put(pedido, copia));
        return respuesta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true })
        .then(r => r || caches.match("index.html"))));
});

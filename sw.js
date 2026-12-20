/* Bawabet Al Tamreed Platform PWA v3 — main nursing platform only.
   Academy pages and teacher-academy assets remain available to administrators,
   but are intentionally outside the student app's offline package. */
const CACHE_NAME = "bawabet-platform-v12";
const RUNTIME_CACHE = "bawabet-runtime-v12";
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/assets/images/logo.png",
  "/assets/images/favicon.png",
  "/404.html",
  "/about.html",
  "/account-suspended.html",
  "/admin-login.html",
  "/admin.html",
  "/bookmarks.html",
  "/community.html",
  "/contact.html",
  "/daily-challenge.html",
  "/dashboard.html",
  "/email-action.html",
  "/exam-result.html",
  "/exam.html",
  "/exams.html",
  "/faq.html",
  "/forgot-password.html",
  "/founder.html",
  "/gamification.html",
  "/group.html",
  "/install.html",
  "/leaderboard.html",
  "/library.html",
  "/live-room.html",
  "/login.html",
  "/messages.html",
  "/notifications.html",
  "/pdf-viewer.html",
  "/privacy.html",
  "/profile.html",
  "/quick-revision.html",
  "/register.html",
  "/simulation.html",
  "/simulations/hand-hygiene.html",
  "/simulations/index.html",
  "/study-planner.html",
  "/terms.html",
  "/verify-email.html",
  "/deutsch.html",
  "/deutsch-lesson.html",
  "/deutsch-admin.html",
  "/css/deutsch.css",
  "/js/deutsch.js",
  "/js/deutsch-lesson.js",
  "/js/deutsch-admin.js",
  "/assets/css/index.css",
  "/assets/css/style.css",
  "/css/auth.css",
  "/css/community.css",
  "/css/components.css",
  "/css/dashboard.css",
  "/css/exams.css",
  "/css/global.css",
  "/css/layout.css",
  "/css/platform.css",
  "/css/reset.css",
  "/css/responsive.css",
  "/css/simulation.css",
  "/css/variables.css",
  "/simulations/hand-hygiene.css",
  "/simulations/simulation.css",
  "/js/admin-login.js",
  "/js/admin.js",
  "/js/auth-email-settings.js",
  "/js/auth.js",
  "/js/config.js",
  "/js/email-action.js",
  "/js/forgot-password.js",
  "/js/gamification.js",
  "/js/live-room.js",
  "/js/navigation.js",
  "/js/pdf-viewer.js",
  "/js/platform.js",
  "/js/achievement-video.js",
  "/js/pwa.js",
  "/js/register.js",
  "/js/site-footer.js",
  "/js/verify-email.js",
  "/simulations/hand-hygiene.js",
  "/simulations/simulation.js",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key.startsWith("bawabet-") && key !== CACHE_NAME && key !== RUNTIME_CACHE
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function offlinePageFor(requestUrl) {
  const path = requestUrl.pathname;
  if (path === "/" || path === "") return "/index.html";
  if (!path.includes(".")) return path.replace(/\/$/, "") + ".html";
  return path;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cache = await caches.open(CACHE_NAME);
    const direct = await cache.match(request);
    if (direct) return direct;
    const fallback = await cache.match(offlinePageFor(new URL(request.url)));
    if (fallback) return fallback;
    return cache.match("/404.html") || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > 140) await cache.delete(keys[0]);
    }
    return response;
  } catch (_) {
    return (await caches.match(request)) || Response.error();
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  if (/\.(?:css|js|json|webmanifest|png|jpe?g|webp|svg|woff2?|pdf)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

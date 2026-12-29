// Only handle page loads. A duel needs a live server, including when reopened from the home screen.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate") return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f6f3ec">
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#15140f">
    <title>Semantle Duel</title>
    <style>
      body { margin: 0; min-height: 100dvh; display: grid; place-content: center; text-align: center;
             font: 1.2rem Georgia, serif; background: #f6f3ec; color: #1d1b18; }
      @media (prefers-color-scheme: dark) { body { background: #15140f; color: #ece6d8; } }
      i { color: #d4471f; }
      a { color: inherit; }
    </style>
    <main>semantle <i>duel</i><p>Couldn’t reach the server.</p><a href="">try again</a></main>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});

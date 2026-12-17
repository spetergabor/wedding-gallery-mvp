import { resolveIrisDelivery } from "@/lib/iris-delivery";
import { isR2StorageEnabled } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive, noimageindex",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": [
    "default-src 'none'", "style-src 'self'", "script-src 'self'",
    "img-src 'self' https://*.r2.cloudflarestorage.com blob:",
    "connect-src 'self' https://*.r2.cloudflarestorage.com",
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"
  ].join("; ")
};

// A standalone, tracking-free document. The bearer token lives in the URL
// fragment, outside page requests, analytics, query logs and referrers.
export function GET() {
  return new Response(documentHTML, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

export async function POST(request: Request) {
  const unavailable = (status: number) => new Response(null, { status, headers });
  const length = request.headers.get("content-length");
  if (request.headers.get("content-type") !== "application/octet-stream" ||
      (length !== null && length !== "64") || !request.body) return unavailable(400);
  if (!isR2StorageEnabled()) return unavailable(503);
  try {
    // HTTP/2 clients can omit Content-Length. Bound the body in either case.
    const reader = request.body.getReader();
    let token = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (token.length + value.length > 64) {
        await reader.cancel();
        return unavailable(400);
      }
      token += Buffer.from(value).toString("latin1");
    }
    const delivery = await resolveIrisDelivery(token);
    if (!delivery) return unavailable(404);
    return Response.json(delivery, { headers });
  } catch (error) {
    const code = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    return unavailable(code === 404 || code === 403 ? 404 : 503);
  }
}

const documentHTML = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Ihre Irisbilder · irismoment</title>
  <link rel="icon" type="image/png" href="/iris-delivery/logo.png">
  <link rel="stylesheet" href="/iris-delivery/gallery.css">
  <script defer src="/iris-delivery/gallery.js"></script>
</head>
<body>
  <main>
    <header>
      <img class="brand" src="/iris-delivery/logo.png" alt="irismoment">
      <span id="counter" aria-live="polite"></span>
    </header>
    <section id="status" role="status">
      <h1 id="notice">Ihre Bilder werden geladen …</h1>
      <p id="detail"></p>
      <noscript>Bitte aktivieren Sie JavaScript oder verwenden Sie den ZIP-Link in Ihrer E-Mail.</noscript>
      <button id="retry" hidden>Erneut versuchen</button>
    </section>
    <div id="gallery" hidden>
      <section id="stage" aria-label="Bildansicht">
        <button id="enlarge" aria-label="Bild vergrößern"><img id="photo" alt=""></button>
        <button class="arrow" id="prev" aria-label="Vorheriges Bild">‹</button>
        <button class="arrow" id="next" aria-label="Nächstes Bild">›</button>
        <button id="reload" hidden>Vorschau erneut laden</button>
      </section>
      <div id="strip" aria-label="Bild auswählen"></div>
      <div class="actions">
        <button id="save" class="primary" hidden>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V2m-5 5 5-5 5 5M6 10H4v12h16V10h-2"/></svg>
          <span id="label">Dieses Bild speichern</span>
        </button>
        <p id="hint" role="status"></p>
        <a id="download" download>Original herunterladen</a>
        <a id="archive" download>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h18v4H3zm2 4v13h14V8m-9 4h4"/></svg>
          <span>Alle Bilder als ZIP</span>
        </a>
        <p id="until"></p>
      </div>
    </div>
    <dialog aria-label="Großansicht">
      <img id="large" alt=""><button id="close" aria-label="Schließen">×</button>
    </dialog>
  </main>
</body>
</html>`;

export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function error(status: number, code: string, extra: Record<string, unknown> = {}, headers: HeadersInit = {}): Response {
  return json({ status: code, ...extra }, { status, headers });
}

/**
 * True when the request says its body is JSON. Every POST must: a browser sends a cross-site
 * POST without asking the server first (a CORS preflight) only for text/plain, form or multipart
 * bodies, so refusing those means no web page can make its visitors' browsers call this API.
 */
export function isJson(request: Request): boolean {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  return type === 'application/json';
}

export type JsonRead = { ok: true; value: unknown } | { ok: false; tooLarge: boolean };

/**
 * The request's body as JSON, read only up to `maxBytes`: a body that says it is larger is
 * refused unread, and one that does not say is read in chunks and dropped as soon as it passes
 * the limit, so no one can make the Worker hold a large upload.
 */
export async function readJson(request: Request, maxBytes: number): Promise<JsonRead> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) return { ok: false, tooLarge: true };
  if (!request.body) return { ok: false, tooLarge: false };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, tooLarge: false };
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)) };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

/** The answer to a body over its route's limit. */
export function tooLarge(maxBytes: number): Response {
  return error(413, 'too-large', { maxBytes });
}

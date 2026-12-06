export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function error(status: number, code: string, extra: Record<string, unknown> = {}, headers: HeadersInit = {}): Response {
  return json({ status: code, ...extra }, { status, headers });
}

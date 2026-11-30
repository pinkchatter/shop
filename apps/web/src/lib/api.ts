import { initData } from './telegram';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** Outside Telegram the API only answers in dev mode, where a locally stored id stands in for the user. */
function devUser(): string {
  let id = localStorage.getItem('stellz-dev-user');
  if (!id) {
    id = String(100_000 + Math.floor(Math.random() * 900_000));
    localStorage.setItem('stellz-dev-user', id);
  }
  return id;
}

/** GET without a body, POST with one. */
export async function api<T>(path: string, body?: object): Promise<T> {
  const headers: Record<string, string> = initData ? { Authorization: `tma ${initData}` } : { 'X-Dev-User': devUser() };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'internal');
  return json as T;
}

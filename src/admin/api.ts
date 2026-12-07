/** Fetch helpers for the staff workspace. Same-origin only; cookies are HttpOnly. */

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; code: string; message: string; correlationId?: string; missing?: string }

export async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body !== undefined || method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    })
  } catch {
    return { ok: false, status: 0, code: 'network', message: 'We couldn’t reach the server. Check your connection and try again.' }
  }
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (response.ok) return { ok: true, status: response.status, data: json as T }
  const error = (json?.error ?? {}) as { code?: string; message?: string; details?: { missing?: string } }
  return {
    ok: false,
    status: response.status,
    // Our API: { error: { code, message } }. Better Auth: { code, message }.
    code: error.code ?? (json?.code as string) ?? 'error',
    message: error.message ?? (json?.message as string) ?? 'Something went wrong. Please try again.',
    correlationId: json?.correlationId as string | undefined,
    missing: error.details?.missing,
  }
}

export const auth = (path: string, body?: unknown) => call<Record<string, unknown>>('POST', `/api/staff/auth/${path}`, body)
export const v1 = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => call<T>(method, `/api/v1/${path}`, body)

export type Me = { id: string; name: string; email: string; mfaEnabled: boolean; roles: string[]; capabilities: string[] }

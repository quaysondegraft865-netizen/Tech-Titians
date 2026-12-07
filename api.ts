type Role = 'staff' | 'student'
const key = (r: Role) => 'qs_' + r
export const getToken = (r: Role) => sessionStorage.getItem(key(r)) || ''
export const setToken = (r: Role, t: string) => t ? sessionStorage.setItem(key(r), t) : sessionStorage.removeItem(key(r))
export async function call<T = any>(role: Role | null, method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', ...(role ? { Authorization: 'Bearer ' + getToken(role) } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Request failed')
  return d
}
export const quizTokenFrom = (v: string) => v.trim().split(/[/?#]/).filter(Boolean).pop() || ''

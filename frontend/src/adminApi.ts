export interface AdminSettings {
  site_closed: boolean
  site_closed_message: string
  global_theme: string
  banner_enabled: boolean
  banner_transparent: boolean
  banner_title: string
  banner_text: string
  banner_emoji: string
  banner_clickable: boolean
  banner_link: string
  banner_bg: string
}

export interface AdminUser {
  name: string
  login: string
  score: number
  role: string
}

export const DEFAULT_SETTINGS: AdminSettings = {
  site_closed: false,
  site_closed_message: 'Идут технические работы. Скоро вернёмся — все ваши уроки и работы сохранены.',
  global_theme: 'default',
  banner_enabled: true,
  banner_transparent: false,
  banner_title: 'Плановые работы на сервере',
  banner_text: '25 ноября с 12:00 МСК (09:00 UTC) меняем оборудование на подстанции. Сайт может быть недоступен 5–20 минут.',
  banner_emoji: '🛠️',
  banner_clickable: true,
  banner_link: '/updates',
  banner_bg: '#ff7a00',
}

export const DEMO_USERS: AdminUser[] = [
  { name: 'Бузмаков Григорий Андреевич', login: 'grabuzm', score: 0, role: 'admin' },
  { name: 'Шаповалов Алексей Юрьевич', login: 'shapovalov', score: 0, role: 'user' },
]

async function req<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const tok = localStorage.getItem('teacher_token')
  if (tok) headers.Authorization = `Bearer ${tok}`
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  if (res.status === 204) return null as T
  const data = await res.json().catch(() => ({ detail: res.statusText }))
  if (!res.ok) throw { status: res.status, detail: data?.detail ?? res.statusText }
  return data as T
}

export const adminApi = {
  settings: () => req<AdminSettings>('/api/admin/settings'),
  saveSettings: (s: AdminSettings) => req<AdminSettings>('/api/admin/settings', { method: 'POST', body: s }),
  users: () => req<AdminUser[]>('/api/admin/users'),
  toggleAdmin: (name: string) => req<unknown>('/api/admin/user/toggle_admin', { method: 'POST', body: { name } }),
  deleteUser: (name: string) => req<unknown>('/api/admin/user/delete', { method: 'POST', body: { name } }),
  password: (name: string, password: string) => req<unknown>('/api/admin/user/password', { method: 'POST', body: { name, password } }),
}

export const isAdmin = (u: AdminUser) => (u.role || '').toLowerCase() === 'admin'
export const errText = (e: any): string => String(e?.detail ?? e?.message ?? 'Неизвестная ошибка')
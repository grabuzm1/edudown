// Кабинет ученика и единый вход (бета).
// Токен ученика хранится в localStorage под ключом account_token.

export type Role = 'teacher' | 'student'

export interface LoginResult {
  role: Role
  token: string
  name: string
  is_admin: boolean
}

export interface GradeItem {
  lesson_title: string
  grade: number | null
  comment: string
  date: string
}

export interface JournalItem {
  lesson_title: string
  date: string | null
  plus: number
  total: number
  status: 'in_progress' | 'suggested' | 'published'
  grade: number | null
  comment: string
}

export interface TopicStat {
  topic: string
  total: number
  correct: number
  percent: number
}

export interface Memory {
  topics: TopicStat[]
  weak: string[]
  strong: string[]
}

export interface TrainingTask {
  id: string
  topic: string
  title: string
  description: string
  solved: boolean
  correct: boolean | null
}

export interface AnswerResult {
  correct: boolean
  feedback: string
  correct_answer: string | null
}

export function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'detail' in e) return String((e as { detail: unknown }).detail)
  return 'Что-то пошло не так. Попробуй ещё раз.'
}

async function call<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = localStorage.getItem('account_token')
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const data = await res.json().catch(() => ({ detail: res.statusText }))
  if (!res.ok) throw data
  return data as T
}

export const accountApi = {
  login: (login: string, password: string) =>
    call<LoginResult>('/api/auth/login', { method: 'POST', body: { login, password } }),
  me: () => call<{ id: string; name: string; login: string }>('/api/account/me'),
  grades: () => call<GradeItem[]>('/api/account/grades'),
  journal: () => call<JournalItem[]>('/api/account/journal'),
  memory: () => call<Memory>('/api/account/memory'),
  training: () => call<TrainingTask[]>('/api/account/training'),
  makeTraining: (count = 3) =>
    call<{ tasks: TrainingTask[]; weak_topics: string[] }>('/api/account/training', { method: 'POST', body: { count } }),
  answer: (id: string, answer: string) =>
    call<AnswerResult>(`/api/account/training/${id}/answer`, { method: 'POST', body: { answer } }),
}

/** Сохраняет вход и возвращает, куда идти дальше. Учитель и ученик используют разные ключи. */
export function saveLogin(res: LoginResult): string {
  if (res.role === 'teacher') {
    localStorage.setItem('teacher_token', res.token)
    localStorage.setItem('teacher_name', res.name)
    if (res.is_admin) localStorage.setItem('is_admin', '1')
    else localStorage.removeItem('is_admin')
    localStorage.removeItem('account_token')
    return '/teacher'
  }
  localStorage.setItem('account_token', res.token)
  localStorage.setItem('account_name', res.name)
  localStorage.removeItem('teacher_token')
  localStorage.removeItem('is_admin')
  return '/student'
}

/** Вход по логину: сохраняет сессию и возвращает путь кабинета (/teacher или /student). */
export async function signIn(login: string, password: string): Promise<string> {
  const res = await accountApi.login(login, password)
  const next = saveLogin(res)
  if (res.role === 'student') {
    const me = await accountApi.me()
    const [surname = '', ...rest] = me.name.split(' ')
    localStorage.setItem('student_account', JSON.stringify({ id: me.id, login: me.login, surname, name: rest.join(' ') }))
  }
  return next
}

export function logout() {
  ['account_token', 'account_name', 'student_account', 'teacher_token', 'teacher_name', 'is_admin']
    .forEach(k => localStorage.removeItem(k))
}

export function cabinetPath(): string | null {
  if (localStorage.getItem('teacher_token')) return '/teacher'
  if (localStorage.getItem('account_token')) return '/student'
  return null
}


import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Globe, Info, LayoutDashboard, RefreshCw, Shield, Undo2, X } from 'lucide-react'
import { adminApi, DEFAULT_SETTINGS, DEMO_USERS, errText, isAdmin, type AdminSettings, type AdminUser } from '../adminApi'
import BannerForm from '../components/admin/BannerForm'
import UsersTable from '../components/admin/UsersTable'
import { Card, Field, SaveButton, Toggle, cx, inputCls } from '../components/admin/ui'

type Toast = { id: number; kind: 'ok' | 'err' | 'info'; msg: string; action?: { label: string; fn: () => void } }

const ADMIN_STYLE = `
@keyframes adminRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.admin-rise { animation: adminRise .45s cubic-bezier(.2,.8,.3,1) both; }
@keyframes toastIn { from { opacity: 0; transform: translateX(24px) scale(.96); } to { opacity: 1; transform: none; } }
.admin-toast { animation: toastIn .3s cubic-bezier(.2,.8,.3,1) both; }
.admin-scroll::-webkit-scrollbar { height: 10px; width: 10px; }
.admin-scroll::-webkit-scrollbar-track { background: #f4f6fb; border-radius: 8px; }
.admin-scroll::-webkit-scrollbar-thumb { background: #ffd9b8; border-radius: 8px; }
.admin-scroll::-webkit-scrollbar-thumb:hover { background: #ff7a00; }
`

function ToastStack({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 sm:right-6 sm:bottom-6">
      {toasts.map(t => (
        <div key={t.id} className={cx('admin-toast pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white/95 p-4 shadow-[0_18px_45px_-18px_rgba(26,31,46,0.35)] backdrop-blur',
          t.kind === 'ok' ? 'border-[#bbe7c8]' : t.kind === 'err' ? 'border-[#f6c9c9]' : 'border-[#c9d8f6]')}
          style={{ borderLeftWidth: 4, borderLeftColor: t.kind === 'ok' ? '#16a34a' : t.kind === 'err' ? '#ef4444' : '#4f7dff' }}>
          <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white',
            t.kind === 'ok' ? 'bg-[#16a34a]' : t.kind === 'err' ? 'bg-[#ef4444]' : 'bg-[#4f7dff]')}>
            {t.kind === 'ok' ? <Check size={13} /> : t.kind === 'err' ? <X size={13} /> : <Info size={13} />}
          </span>
          <p className="min-w-0 flex-1 text-sm font-semibold text-[#1a1f2e]">{t.msg}</p>
          {t.action && (
            <button onClick={() => { t.action!.fn(); dismiss(t.id) }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#fff1e4] px-2.5 py-1.5 text-xs font-bold text-[#ff7a00] transition hover:brightness-95">
              <Undo2 size={12} /> {t.action.label}
            </button>
          )}
          <button onClick={() => dismiss(t.id)} className="shrink-0 text-[#93a9d1] transition hover:text-[#1a1f2e]"><X size={14} /></button>
        </div>
      ))}
    </div>
  )
}

export default function AdminPanel() {
  const nav = useNavigate()
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_SETTINGS)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [demo, setDemo] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const idRef = useRef(1)
  const pendingDeletes = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const adminName = localStorage.getItem('teacher_name') || 'Администратор'

  useEffect(() => {
    if (localStorage.getItem('is_admin') !== '1') { nav('/'); return }
  }, [])

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), [])
  const toast = useCallback((kind: Toast['kind'], msg: string, action?: Toast['action']) => {
    const id = idRef.current++
    setToasts(t => [...t.slice(-3), { id, kind, msg, action }])
    setTimeout(() => dismiss(id), action ? 6000 : 4200)
  }, [dismiss])

  const load = useCallback(async () => {
    setLoadingUsers(true)
    let demoMode = false
    try {
      const s = await adminApi.settings()
      setSettings({ ...DEFAULT_SETTINGS, ...s })
    } catch { demoMode = true }
    try {
      const u = await adminApi.users()
      setUsers(u)
    } catch {
      demoMode = true
      setUsers(DEMO_USERS)
    }
    setDemo(demoMode)
    setLoadingUsers(false)
    if (demoMode) toast('info', 'Бэкенд недоступен — демо-режим.')
  }, [toast])

  useEffect(() => { load() }, [load])
  useEffect(() => () => { pendingDeletes.current.forEach(clearTimeout) }, [])

  const patch = (p: Partial<AdminSettings>) => setSettings(s => ({ ...s, ...p }))

  const persist = async (key: string) => {
    setBusy(key)
    try {
      if (!demo) await adminApi.saveSettings(settings)
      toast('ok', 'Настройки сохранены')
    } catch (e) { toast('err', 'Не удалось сохранить: ' + errText(e)) }
    finally { setBusy(null) }
  }

  const toggleAdmin = async (name: string) => {
    const flip = (list: AdminUser[]) => list.map(u => u.name === name ? { ...u, role: isAdmin(u) ? 'user' : 'admin' } : u)
    setUsers(flip)
    if (demo) { toast('ok', `Роль ${name} изменена (демо)`); return }
    try { await adminApi.toggleAdmin(name); toast('ok', `Роль ${name} изменена`) }
    catch (e) { setUsers(flip); toast('err', 'Не удалось изменить роль: ' + errText(e)) }
  }

  const removeUser = (name: string) => {
    const idx = users.findIndex(u => u.name === name)
    const removed = users[idx]
    if (!removed) return
    setUsers(list => list.filter(u => u.name !== name))
    const commit = async () => {
      pendingDeletes.current.delete(name)
      if (demo) return
      try { await adminApi.deleteUser(name) }
      catch (e) {
        setUsers(list => { const next = [...list]; next.splice(Math.min(idx, next.length), 0, removed); return next })
        toast('err', 'Не удалось удалить: ' + errText(e))
      }
    }
    const timer = setTimeout(commit, 5000)
    pendingDeletes.current.set(name, timer)
    toast('info', `Аккаунт ${name} удалён`, {
      label: 'Отменить',
      fn: () => {
        clearTimeout(timer)
        pendingDeletes.current.delete(name)
        setUsers(list => { const next = [...list]; next.splice(Math.min(idx, next.length), 0, removed); return next })
        toast('ok', 'Удаление отменено')
      },
    })
  }

  const changePassword = async (name: string, password: string): Promise<boolean> => {
    if (demo) { toast('ok', `Пароль ${name} обновлён (демо)`); return true }
    try { await adminApi.password(name, password); toast('ok', `Пароль ${name} обновлён`); return true }
    catch (e) { toast('err', 'Не удалось сменить пароль: ' + errText(e)); return false }
  }

  return (
    <div className="min-h-screen text-[#1a1f2e]"
      style={{ background: '#f4f6fb', backgroundImage: 'radial-gradient(1100px 560px at 88% -10%, rgba(79,125,255,0.10), transparent 60%), radial-gradient(900px 520px at -12% 0%, rgba(255,122,0,0.12), transparent 55%)' }}>
      <style>{ADMIN_STYLE}</style>

      <header className="sticky top-0 z-40 border-b border-[#e7ecf6] bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[#ff7a00] to-[#ff5400] text-white shadow-[0_12px_28px_-12px_rgba(255,122,0,0.9)]">
              <LayoutDashboard size={20} />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">Админка</h1>
              <p className="text-sm text-[#6b7a99]">EduDown Pro · Вы вошли как <b className="text-[#ff7a00]">{adminName}</b></p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} title="Перезагрузить данные"
              className="grid h-10 w-10 place-items-center rounded-xl border border-[#d5dcea] text-[#6b7a99] transition hover:border-[#ff7a00] hover:text-[#ff7a00]">
              <RefreshCw size={16} />
            </button>
            <Link to="/" className="inline-flex items-center gap-2 rounded-xl border border-[#d5dcea] px-4 py-2.5 text-sm font-semibold text-[#6b7a99] transition hover:border-[#ff7a00] hover:text-[#ff7a00]">
              <ArrowLeft size={15} /> На сайт
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {demo && (
          <div className="admin-rise flex items-center gap-3 rounded-2xl border border-[#ffd9b8] bg-[#fff6ee] px-4 py-3 text-sm text-[#9a5b1f]">
            <Info size={16} className="shrink-0 text-[#ff7a00]" />
            Демо-режим: бэкенд не ответил, данные ниже — примеры.
          </div>
        )}

        <Card icon={Shield} title="Управление доступом" subtitle="Режим технических работ для всего сайта" tone="#ef4444">
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <Toggle checked={settings.site_closed} onChange={v => patch({ site_closed: v })}
              label="Сайт закрыт" hint="Ученики и учителя видят заглушку вместо сайта" />
            <Field label="Текст заглушки" hint="Что увидит посетитель, пока сайт закрыт">
              <textarea className={cx(inputCls, 'min-h-[92px] resize-y')} value={settings.site_closed_message}
                onChange={e => patch({ site_closed_message: e.target.value })} />
            </Field>
          </div>
          <div className="mt-5 flex justify-end"><SaveButton busy={busy === 'access'} onClick={() => persist('access')} /></div>
        </Card>

        <Card icon={Globe} title="Глобальные настройки" subtitle="Тема оформления для всех пользователей" tone="#16a34a">
          <div className="grid gap-4 sm:grid-cols-[280px_1fr] sm:items-end">
            <Field label="Тема для всех">
              <select className={inputCls} value={settings.global_theme} onChange={e => patch({ global_theme: e.target.value })}>
                <option value="default">По умолчанию</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </Field>
            <p className="text-sm text-[#6b7a99]">
              «По умолчанию» оставляет выбор темы пользователю; Light и Dark принудительно включают светлую или тёмную тему на всём сайте.
            </p>
          </div>
          <div className="mt-5 flex justify-end"><SaveButton busy={busy === 'theme'} onClick={() => persist('theme')} /></div>
        </Card>

        <BannerForm value={settings} onChange={patch} busy={busy === 'banner'} onSave={() => persist('banner')} />

        <UsersTable users={users} loading={loadingUsers} onToggleAdmin={toggleAdmin} onDelete={removeUser} onPassword={changePassword} />

        <footer className="pb-6 text-center text-xs text-[#93a9d1]">EduDown Pro · панель администратора · edu.imdown.pro</footer>
      </main>

      <ToastStack toasts={toasts} dismiss={dismiss} />
    </div>
  )
}

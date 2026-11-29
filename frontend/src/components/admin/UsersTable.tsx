import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { KeyRound, Loader2, Search, Shield, ShieldAlert, Trash2, Users, X } from 'lucide-react'
import { isAdmin, type AdminUser } from '../../adminApi'
import { Card, cx, inputCls } from './ui'

type Sort = 'name' | 'score-desc' | 'score-asc'

export default function UsersTable({ users, loading, onToggleAdmin, onDelete, onPassword }: {
  users: AdminUser[]
  loading: boolean
  onToggleAdmin: (name: string) => void
  onDelete: (name: string) => void
  onPassword: (name: string, password: string) => Promise<boolean>
}) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<'all' | 'admin' | 'user'>('all')
  const [sort, setSort] = useState<Sort>('score-desc')
  const [pwd, setPwd] = useState<{ name: string; value: string; busy: boolean } | null>(null)
  const [del, setDel] = useState<{ name: string } | null>(null)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = users.filter(u =>
      (role === 'all' || (role === 'admin') === isAdmin(u)) &&
      (!q || u.name.toLowerCase().includes(q) || u.login.toLowerCase().includes(q)))
    list = [...list].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) :
      sort === 'score-desc' ? b.score - a.score : a.score - b.score)
    return list
  }, [users, query, role, sort])

  const submitPwd = async () => {
    if (!pwd || pwd.value.length < 4) return
    setPwd({ ...pwd, busy: true })
    const ok = await onPassword(pwd.name, pwd.value)
    setPwd(ok ? null : { ...pwd, busy: false })
  }

  return (
    <Card icon={Users} title="Пользователи" subtitle={`${users.length} аккаунтов · ${users.filter(isAdmin).length} админов`} tone="#16a34a">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#a8b3c9]" />
          <input className={cx(inputCls, 'pl-9')} placeholder="Поиск по нику или email…" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <select className={cx(inputCls, 'w-auto')} value={role} onChange={e => setRole(e.target.value as any)}>
          <option value="all">Все роли</option>
          <option value="admin">Только админы</option>
          <option value="user">Только ученики</option>
        </select>
        <select className={cx(inputCls, 'w-auto')} value={sort} onChange={e => setSort(e.target.value as Sort)}>
          <option value="score-desc">Счёт ↓</option>
          <option value="score-asc">Счёт ↑</option>
          <option value="name">По нику</option>
        </select>
      </div>

      <div className="admin-scroll overflow-x-auto rounded-2xl border border-[#e7ecf6]">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="bg-[#f4f6fb] text-xs uppercase tracking-wider text-[#6b7a99]">
              <th className="px-4 py-3 font-bold">ФИО</th>
              <th className="px-4 py-3 font-bold">Логин</th>
              <th className="px-4 py-3 font-bold">Счёт</th>
              <th className="px-4 py-3 font-bold">Роль</th>
              <th className="px-4 py-3 text-right font-bold">Действия</th>
            </tr>
          </thead>
          <tbody>
            {loading && Array.from({ length: 4 }).map((_, i) => (
              <tr key={i} className="border-t border-[#eef2f9]">
                {Array.from({ length: 5 }).map((__, j) => (
                  <td key={j} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-[#e7ecf6]" /></td>
                ))}
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr className="border-t border-[#eef2f9]">
                <td colSpan={5} className="px-4 py-10 text-center text-[#93a9d1]">Никого не найдено. Поменяй фильтр или запрос.</td>
              </tr>
            )}
            {!loading && rows.map(u => (
                            <tr key={u.name} className="border-t border-[#eef2f9] bg-white transition hover:bg-[#fff4ea]">
                <td className="px-4 py-3 font-bold text-[#1a1f2e]">{u.name}</td>
                <td className="px-4 py-3 font-mono text-[#6b7a99]">{u.login || '—'}</td>
                <td className="px-4 py-3 font-mono font-bold text-[#ff7a00]">{u.score}</td>
                <td className="px-4 py-3">
                  <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold',
                    isAdmin(u) ? 'bg-[#fff1e4] text-[#ff7a00]' : 'bg-[#eef2f9] text-[#6b7a99]')}>
                    {isAdmin(u) ? <Shield size={12} /> : <Users size={12} />}
                    {isAdmin(u) ? 'Admin' : 'User'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <button title="Сменить пароль" onClick={() => setPwd({ name: u.name, value: '', busy: false })}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-[#e0e6f2] text-[#6b7a99] transition hover:border-[#ff7a00] hover:text-[#ff7a00]">
                      <KeyRound size={14} />
                    </button>
                    <button title={isAdmin(u) ? 'Снять админа' : 'Сделать админом'} onClick={() => onToggleAdmin(u.name)}
                      className={cx('grid h-8 w-8 place-items-center rounded-lg border transition',
                        isAdmin(u) ? 'border-[#ffd9b8] bg-[#fff6ee] text-[#ff7a00] hover:brightness-95' : 'border-[#e0e6f2] text-[#6b7a99] hover:border-[#16a34a] hover:text-[#16a34a]')}>
                      <ShieldAlert size={14} />
                    </button>
                    <button title="Удалить" onClick={() => setDel({ name: u.name })}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-[#e0e6f2] text-[#6b7a99] transition hover:border-[#ef4444] hover:bg-[#fef2f2] hover:text-[#ef4444]">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pwd && createPortal(
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1a1f2e]/40 p-4 backdrop-blur-sm" onClick={() => !pwd.busy && setPwd(null)}>
          <div className="admin-rise w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#1a1f2e]">Новый пароль</h3>
              <button className="text-[#93a9d1] hover:text-[#1a1f2e]" onClick={() => !pwd.busy && setPwd(null)}><X size={18} /></button>
            </div>
            <p className="mb-3 text-sm text-[#6b7a99]">Аккаунт <b className="text-[#1a1f2e]">{pwd.name}</b>. Минимум 4 символа.</p>
            <input type="password" autoFocus className={inputCls} value={pwd.value} placeholder="Новый пароль"
              onChange={e => setPwd({ ...pwd, value: e.target.value })} onKeyDown={e => e.key === 'Enter' && submitPwd()} />
            <button onClick={submitPwd} disabled={pwd.busy || pwd.value.length < 4}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7a00] to-[#ff5400] py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50">
              {pwd.busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} Сменить пароль
            </button>
          </div>
        </div>, document.body)}

      {del && createPortal(
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1a1f2e]/40 p-4 backdrop-blur-sm" onClick={() => setDel(null)}>
          <div className="admin-rise w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-[#1a1f2e]">Удалить аккаунт?</h3>
            <p className="mt-2 text-sm text-[#6b7a99]">
              Аккаунт <b className="text-[#1a1f2e]">{del.name}</b> будет удалён. Действие можно отменить в тосте в течение 5 секунд.
            </p>
            <div className="mt-5 flex gap-2">
              <button className="flex-1 rounded-xl border border-[#d5dcea] py-2.5 text-sm font-semibold text-[#6b7a99] hover:border-[#1a1f2e]" onClick={() => setDel(null)}>Отмена</button>
              <button className="flex-1 rounded-xl bg-[#ef4444] py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                onClick={() => { onDelete(del.name); setDel(null) }}>Удалить</button>
            </div>
          </div>
        </div>, document.body)}
    </Card>
  )
}
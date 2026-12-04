import { useEffect, useState } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, LogIn, Loader2, Lock, Sparkles } from 'lucide-react'
import { cabinetPath } from '../accountApi'

export default function Layout() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [closed, setClosed] = useState(false)
  const [message, setMessage] = useState('')
  const [checked, setChecked] = useState(false)
  const [techOpen, setTechOpen] = useState(false)
  const [techLogin, setTechLogin] = useState('')
  const [techPass, setTechPass] = useState('')
  const [techBusy, setTechBusy] = useState(false)
  const [techErr, setTechErr] = useState('')

  useEffect(() => {
    const tok = localStorage.getItem('teacher_token')
    fetch('/api/site-config', { headers: tok ? { Authorization: `Bearer ${tok}` } : {} })
      .then(r => r.json())
      .then(cfg => {
        if (cfg.site_closed && !cfg.admin_bypass) { setClosed(true); setMessage(cfg.site_closed_message || '') }
        else setClosed(false)
        setChecked(true)
      })
      .catch(() => setChecked(true))
  }, [pathname])

  const techSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setTechBusy(true); setTechErr('')
    try {
      const res = await fetch('/api/teacher/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: techLogin, password: techPass }) })
      const data = await res.json()
      if (!res.ok) throw data
      if (!data.is_admin) { setTechErr('Нет прав администратора'); setTechBusy(false); return }
      localStorage.setItem('teacher_token', data.access_token)
      localStorage.setItem('teacher_name', data.full_name)
      localStorage.setItem('is_admin', '1')
      setClosed(false)
      setTechOpen(false)
      nav('/admin')
    } catch (err: any) { setTechErr(err?.detail || 'Ошибка входа') } finally { setTechBusy(false) }
  }

  if (!checked) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-[#4f7dff]" size={32} /></div>

  if (closed) return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4" style={{ background: '#f4f6fb' }}>
      <div className="glass rounded-3xl p-10 max-w-lg text-center space-y-4 rise">
        <span className="text-5xl">🛠️</span>
        <h1 className="text-2xl font-extrabold">Сайт временно закрыт</h1>
        <p className="text-[#93a9d1]">{message || 'Идут технические работы. Скоро вернёмся.'}</p>
      </div>
      {!techOpen ? (
        <button className="mt-6 text-xs text-[#93a9d1] hover:text-[#4f7dff] transition" onClick={() => setTechOpen(true)}>тех. вход</button>
      ) : (
        <form onSubmit={techSubmit} className="mt-6 glass rounded-2xl p-5 w-full max-w-xs space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold"><Lock size={14} /> Тех. вход</div>
          <input className="field" placeholder="Логин" value={techLogin} onChange={e => setTechLogin(e.target.value)} autoFocus />
          <input className="field" type="password" placeholder="Пароль" value={techPass} onChange={e => setTechPass(e.target.value)} />
          {techErr && <p className="text-xs text-[#f43f5e]">{techErr}</p>}
          <button className="neon w-full py-2 rounded-xl text-sm" disabled={techBusy}>{techBusy ? <Loader2 size={14} className="animate-spin inline" /> : 'Войти'}</button>
        </form>
      )}
    </div>
  )

  return (
    <div className="min-h-screen flex flex-col">
      <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <button className="logo-btn flex items-center gap-2 font-extrabold text-lg" onClick={() => nav('/')}>
            <Sparkles size={20} className="text-[#ff6b4a]" />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-[#4f7dff] to-[#8b5cf6]">EduDown</span>
            <span className="text-xs text-[#93a9d1] font-normal">pro</span>
          </button>
          <div className="flex items-center gap-2">
            {cabinetPath() ? (
              <button className="ghost px-3 py-1.5 rounded-xl text-xs flex items-center gap-1" onClick={() => nav(cabinetPath()!)}><LayoutDashboard size={13} /> Кабинет</button>
            ) : (
              <button className="neon px-4 py-1.5 rounded-xl text-xs flex items-center gap-1" onClick={() => nav('/login')}><LogIn size={13} /> Войти</button>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

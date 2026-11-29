import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, Loader2, LogIn, UserPlus } from 'lucide-react'
import { teacherApi, errText } from '../api'
import { useToast } from '../context/ToastContext'

export default function TeacherAuth() {
  const nav = useNavigate()
  const toast = useToast()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      const res = mode === 'login'
        ? await teacherApi.login({ login, password })
        : await teacherApi.register({ login, password, full_name: fullName })
      localStorage.setItem('teacher_token', res.access_token)
      localStorage.setItem('teacher_name', res.full_name)
      if ((res as any).is_admin) localStorage.setItem('is_admin', '1')
      else localStorage.removeItem('is_admin')
      toast(`Добро пожаловать, ${res.full_name}!`)
      nav('/teacher')
    } catch (err) { toast(errText(err), 'err') } finally { setBusy(false) }
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="glass rounded-2xl p-8 w-full max-w-md rise space-y-5">
        <div className="text-center">
          <BookOpen size={32} className="mx-auto text-[#4f7dff] mb-2" />
          <h2 className="text-2xl font-extrabold">{mode === 'login' ? 'Вход учителя' : 'Регистрация учителя'}</h2>
        </div>
        <div className="flex gap-2">
          <button className={`flex-1 py-2 rounded-xl text-sm font-semibold transition ${mode === 'login' ? 'neon' : 'ghost'}`} onClick={() => setMode('login')}>Вход</button>
          <button className={`flex-1 py-2 rounded-xl text-sm font-semibold transition ${mode === 'register' ? 'neon' : 'ghost'}`} onClick={() => setMode('register')}>Регистрация</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && <input className="field" placeholder="ФИО" value={fullName} onChange={e => setFullName(e.target.value)} required />}
          <input className="field" placeholder="Логин" value={login} onChange={e => setLogin(e.target.value)} required autoFocus />
          <input className="field" type="password" placeholder="Пароль" value={password} onChange={e => setPassword(e.target.value)} required />
          <button className="neon w-full py-3 rounded-xl flex items-center justify-center gap-2" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : mode === 'login' ? <><LogIn size={16} /> Войти</> : <><UserPlus size={16} /> Создать аккаунт</>}
          </button>
        </form>
      </div>
    </div>
  )
}
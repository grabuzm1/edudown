import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2, LogIn } from 'lucide-react'
import { errorText, signIn } from '../accountApi'

// Единый вход для учителя и ученика: сервер сам определяет, чей это аккаунт.
export default function Login() {
  const nav = useNavigate()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      nav(await signIn(login, password))
    } catch (ex) {
      setErr(errorText(ex))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rise min-h-[70vh] flex items-center justify-center py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <img src="/favicon.svg" alt="EduDown" className="mx-auto w-14 h-14" />
          <h1 className="text-3xl font-extrabold">Вход в EduDown</h1>
          <p className="text-sm text-[#93a9d1]">Учитель и ученик входят одинаково. Ты попадёшь в свой кабинет.</p>
        </div>

        <form onSubmit={submit} className="glass rounded-3xl p-7 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#93a9d1]">Логин</span>
            <input className="field" value={login} onChange={e => setLogin(e.target.value)} autoFocus autoComplete="username" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#93a9d1]">Пароль</span>
            <input className="field" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
          </label>

          {err && <p className="text-sm text-[#f43f5e]">{err}</p>}

          <button className="neon w-full py-3 rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            disabled={busy || !login || !password}>
            {busy ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />} Войти
          </button>
        </form>

        <div className="text-center text-sm text-[#93a9d1] space-y-4">
          <p>Нет аккаунта? <button className="text-[#4f7dff] font-semibold inline-flex items-center gap-1" onClick={() => nav('/register')}>Зарегистрироваться <ArrowRight size={13} /></button></p>
          <button className="ghost w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2"
            onClick={() => nav('/join', { state: { guest: true } })}>
            Зайти на урок без регистрации
          </button>
        </div>
      </div>
    </div>
  )
}


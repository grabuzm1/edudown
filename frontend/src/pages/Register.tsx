import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, Loader2, UserPlus } from 'lucide-react'
import { teacherApi, studentAuthApi, errText } from '../api'
import { saveLogin, signIn } from '../accountApi'
import { useToast } from '../context/ToastContext'

type Role = 'teacher' | 'student'

// Регистрация ученика или учителя. lockedRole — если страница открыта только для одной роли (/auth — только учитель).
export default function Register({ lockedRole }: { lockedRole?: Role }) {
  const nav = useNavigate()
  const toast = useToast()
  const [role, setRole] = useState<Role>(lockedRole ?? 'student')
  const [fullName, setFullName] = useState('')
  const [surname, setSurname] = useState('')
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      if (role === 'teacher') {
        const res = await teacherApi.register({ login: login.trim(), password, full_name: fullName.trim() })
        nav(saveLogin({ role: 'teacher', token: res.access_token, name: res.full_name, is_admin: !!res.is_admin }))
      } else {
        await studentAuthApi.register({ surname: surname.trim(), name: name.trim(), login: login.trim(), password })
        nav(await signIn(login.trim(), password))
      }
    } catch (err) { toast(errText(err), 'err') } finally { setBusy(false) }
  }

  const tabClass = (active: boolean) => `flex-1 py-2 rounded-xl text-sm font-semibold transition ${active ? 'neon' : 'ghost'}`

  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="glass rounded-2xl p-8 w-full max-w-md rise space-y-5">
        <div className="text-center">
          <BookOpen size={32} className="mx-auto text-[#4f7dff] mb-2" />
          <h2 className="text-2xl font-extrabold">{role === 'teacher' ? 'Регистрация учителя' : 'Регистрация ученика'}</h2>
        </div>

        {!lockedRole && (
          <div className="flex gap-2">
            <button type="button" className={tabClass(role === 'student')} onClick={() => setRole('student')}>Я ученик</button>
            <button type="button" className={tabClass(role === 'teacher')} onClick={() => setRole('teacher')}>Я учитель</button>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          {role === 'teacher' ? (
            <input className="field" placeholder="ФИО" value={fullName} onChange={e => setFullName(e.target.value)} required autoFocus />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <input className="field" placeholder="Фамилия" value={surname} onChange={e => setSurname(e.target.value)} required autoFocus />
              <input className="field" placeholder="Имя" value={name} onChange={e => setName(e.target.value)} required />
            </div>
          )}
          <input className="field" placeholder="Логин" value={login} onChange={e => setLogin(e.target.value)} required />
          <input className="field" type="password" placeholder="Пароль" value={password} onChange={e => setPassword(e.target.value)} required />
          <button className="neon w-full py-3 rounded-xl flex items-center justify-center gap-2" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <><UserPlus size={16} /> Создать аккаунт</>}
          </button>
        </form>

        <p className="text-center text-sm text-[#93a9d1]">
          Уже есть аккаунт? <button className="text-[#4f7dff] font-semibold" onClick={() => nav('/login')}>Войти</button>
        </p>
      </div>
    </div>
  )
}


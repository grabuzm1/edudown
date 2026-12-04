import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpen, Loader2, Users } from 'lucide-react'
import { studentApi, errText } from '../api'
import { useToast } from '../context/ToastContext'

type LessonType = 'class' | 'regular'

// Вход на урок по коду урока. Гость вводит имя и фамилию, ученик с аккаунтом — только код.
export default function StudentJoin() {
  const nav = useNavigate()
  const toast = useToast()
  const guest = !!(useLocation().state as { guest?: boolean } | null)?.guest
  const acc: { id: string; surname: string; name: string } | null = (() => {
    if (!localStorage.getItem('account_token')) return null
    try { return JSON.parse(localStorage.getItem('student_account') || 'null') } catch { return null }
  })()

  const [lessonType, setLessonType] = useState<LessonType | null>(null)
  const [busy, setBusy] = useState(false)
  const [accessCode, setAccessCode] = useState('')
  const [surname, setSurname] = useState('')
  const [name, setName] = useState('')

  const finish = (res: { session_token: string; lesson_title: string; student_display_name: string }) => {
    localStorage.setItem('student_token', res.session_token)
    localStorage.setItem('student_name', res.student_display_name)
    localStorage.setItem('student_lesson', res.lesson_title)
    toast(`Привет, ${res.student_display_name}!`)
    nav('/workspace')
  }

  const join = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      finish(await studentApi.join({
        access_code: accessCode.trim().toUpperCase(),
        surname: acc ? acc.surname : surname.trim(),
        name: acc ? acc.name : name.trim(),
        account_id: acc?.id ?? null,
      }))
    } catch (err) { toast(errText(err), 'err') } finally { setBusy(false) }
  }

  if (!lessonType) return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="glass rounded-2xl p-8 w-full max-w-md rise space-y-4">
        <h2 className="text-2xl font-extrabold">Вход на урок</h2>
        <p className="text-sm text-[#93a9d1]">Какой у тебя урок?</p>
        <button className="ghost w-full py-4 rounded-xl text-sm flex items-center justify-center gap-2" onClick={() => setLessonType('class')}>
          <Users size={16} /> Урок от моего класса
        </button>
        <button className="ghost w-full py-4 rounded-xl text-sm flex items-center justify-center gap-2" onClick={() => setLessonType('regular')}>
          <BookOpen size={16} /> Обычный урок
        </button>
        <button type="button" className="ghost w-full py-2 rounded-xl text-xs flex items-center justify-center gap-1"
          onClick={() => nav(guest ? '/login' : '/student')}>
          <ArrowLeft size={12} /> Назад
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="glass rounded-2xl p-8 w-full max-w-md rise">
        <h2 className="text-2xl font-extrabold mb-1">{lessonType === 'class' ? 'Урок от класса' : 'Обычный урок'}</h2>
        <p className="text-sm text-[#93a9d1] mb-6">Введи код урока от учителя</p>
        <form onSubmit={join} className="space-y-3">
          <input className="field text-center font-mono tracking-[.35em] uppercase text-lg" placeholder="КОД УРОКА" maxLength={8}
            value={accessCode} onChange={e => setAccessCode(e.target.value.toUpperCase())} required autoFocus />
          {acc ? (
            <div className="glass rounded-xl p-3 text-sm text-[#93a9d1]">Войдёшь как <span className="font-semibold">{acc.surname} {acc.name}</span></div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <input className="field" placeholder="Фамилия" value={surname} onChange={e => setSurname(e.target.value)} required />
              <input className="field" placeholder="Имя" value={name} onChange={e => setName(e.target.value)} required />
            </div>
          )}
          <button className="neon w-full py-3 rounded-xl" disabled={busy}>
            {busy ? <Loader2 className="animate-spin inline" size={16} /> : 'Войти на урок'}
          </button>
          <button type="button" className="ghost w-full py-2 rounded-xl text-xs flex items-center justify-center gap-1" onClick={() => setLessonType(null)}>
            <ArrowLeft size={12} /> Назад
          </button>
        </form>
      </div>
    </div>
  )
}


import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, BookOpen, Brain, Check, ClipboardList, Dumbbell, Loader2, LogIn, LogOut, RefreshCw, Sparkles, X } from 'lucide-react'
import { accountApi, errorText, logout, type GradeItem, type JournalItem, type Memory, type TrainingTask } from '../accountApi'

type Tab = 'grades' | 'training' | 'journal' | 'memory'

const TABS: { key: Tab; label: string; icon: typeof Award }[] = [
  { key: 'grades', label: 'Оценки', icon: Award },
  { key: 'training', label: 'Тренировка', icon: Dumbbell },
  { key: 'journal', label: 'Журнал', icon: ClipboardList },
  { key: 'memory', label: 'Что я знаю', icon: Brain },
]

const gradeColor = (g: number | null) =>
  g === 5 ? '#16a34a' : g === 4 ? '#4f7dff' : g === 3 ? '#f59e0b' : g === 2 ? '#f43f5e' : '#93a9d1'

export default function StudentPanel() {
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>('grades')
  const name = localStorage.getItem('account_name') || 'Ученик'

  useEffect(() => {
    if (!localStorage.getItem('account_token')) nav('/login')
  }, [])

  const exit = () => { logout(); nav('/login') }

  return (
    <div className="rise space-y-6 py-4">
      <div className="glass rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[#93a9d1]">Кабинет ученика</p>
          <h1 className="text-2xl font-extrabold">{name}</h1>
        </div>
        <div className="flex gap-2">
          <button className="neon px-4 py-2 rounded-xl text-sm flex items-center gap-2" onClick={() => nav('/join?account=1')}>
            <LogIn size={15} /> Войти на урок
          </button>
          <button className="ghost px-4 py-2 rounded-xl text-sm flex items-center gap-2" onClick={exit}>
            <LogOut size={15} /> Выйти
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition ${tab === t.key ? 'neon' : 'ghost'}`}>
            <t.icon size={15} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'grades' && <GradesTab />}
      {tab === 'training' && <TrainingTab />}
      {tab === 'journal' && <JournalTab />}
      {tab === 'memory' && <MemoryTab />}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="glass rounded-3xl p-10 text-center text-[#93a9d1] text-sm">{text}</div>
}

function Loading() {
  return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#4f7dff]" size={28} /></div>
}

function GradesTab() {
  const [items, setItems] = useState<GradeItem[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { accountApi.grades().then(setItems).catch(e => setErr(errorText(e))) }, [])
  if (err) return <Empty text={err} />
  if (!items) return <Loading />
  if (items.length === 0) return <Empty text="Оценок пока нет. Они появятся после того, как учитель подтвердит итоги урока." />
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {items.map((g, i) => (
        <div key={i} className="glass rounded-2xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-bold leading-snug">{g.lesson_title}</h3>
            <span className="text-4xl font-extrabold leading-none" style={{ color: gradeColor(g.grade) }}>{g.grade ?? '—'}</span>
          </div>
          {g.comment && <p className="text-sm text-[#93a9d1] leading-relaxed">«{g.comment}»</p>}
          <p className="text-xs text-[#93a9d1]">{new Date(g.date).toLocaleDateString('ru-RU')}</p>
        </div>
      ))}
    </div>
  )
}

function TrainingTab() {
  const [tasks, setTasks] = useState<TrainingTask[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [results, setResults] = useState<Record<string, { correct: boolean; feedback: string; correct_answer: string | null }>>({})

  useEffect(() => { accountApi.training().then(setTasks).catch(e => setErr(errorText(e))) }, [])

  const generate = async () => {
    setBusy(true); setErr('')
    try {
      const res = await accountApi.makeTraining(3)
      setTasks(prev => [...res.tasks, ...(prev ?? [])])
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  const check = async (id: string) => {
    const answer = answers[id]?.trim()
    if (!answer) return
    try {
      const res = await accountApi.answer(id, answer)
      setResults(r => ({ ...r, [id]: res }))
      setTasks(list => list?.map(t => (t.id === id ? { ...t, solved: true, correct: res.correct } : t)) ?? list)
    } catch (e) { setErr(errorText(e)) }
  }

  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-bold">Персональная тренировка</h3>
          <p className="text-sm text-[#93a9d1]">Задания подбираются под темы, с которыми тебе сложнее всего.</p>
        </div>
        <button className="neon px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 disabled:opacity-50" onClick={generate} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Новые задания
        </button>
      </div>
      {err && <p className="text-sm text-[#f43f5e]">{err}</p>}
      {!tasks && <Loading />}
      {tasks && tasks.length === 0 && <Empty text="Нажми «Новые задания», и ИИ подберёт тебе задачи." />}
      {tasks?.map(t => {
        const res = results[t.id]
        const done = t.solved
        return (
          <div key={t.id} className="glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8b5cf6]">{t.topic}</span>
              {done && (t.correct
                ? <span className="text-xs font-bold text-[#16a34a] flex items-center gap-1"><Check size={13} /> решено</span>
                : <span className="text-xs font-bold text-[#f43f5e] flex items-center gap-1"><X size={13} /> ошибка</span>)}
            </div>
            <h4 className="font-bold">{t.title}</h4>
            <p className="text-sm text-[#93a9d1] whitespace-pre-line leading-relaxed">{t.description}</p>
            {!done && (
              <div className="flex gap-2">
                <input className="field" placeholder="Твой ответ" value={answers[t.id] ?? ''}
                  onChange={e => setAnswers(a => ({ ...a, [t.id]: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && check(t.id)} />
                <button className="neon px-5 rounded-xl font-semibold whitespace-nowrap" onClick={() => check(t.id)} disabled={!answers[t.id]?.trim()}>Проверить</button>
              </div>
            )}
            {res && (
              <p className={`text-sm font-semibold ${res.correct ? 'text-[#16a34a]' : 'text-[#f43f5e]'}`}>
                {res.feedback}{res.correct_answer ? ` Правильный ответ: ${res.correct_answer}` : ''}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

function JournalTab() {
  const [items, setItems] = useState<JournalItem[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { accountApi.journal().then(setItems).catch(e => setErr(errorText(e))) }, [])
  if (err) return <Empty text={err} />
  if (!items) return <Loading />
  if (items.length === 0) return <Empty text="Здесь будут все уроки, в которых ты участвовал." />
  const statusText = { in_progress: 'в работе', suggested: 'ждёт подтверждения учителя', published: 'оценка выставлена' }
  return (
    <div className="glass rounded-3xl overflow-hidden">
      {items.map((j, i) => (
        <div key={i} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-black/5 last:border-0">
          <div className="min-w-0">
            <p className="font-semibold flex items-center gap-2"><BookOpen size={15} className="text-[#4f7dff] shrink-0" /> {j.lesson_title}</p>
            <p className="text-xs text-[#93a9d1] mt-0.5">
              {j.date ? new Date(j.date).toLocaleDateString('ru-RU') : ''} · плюсов {j.plus} из {j.total} · {statusText[j.status]}
              {j.status === 'published' && j.comment ? ` · «${j.comment}»` : ''}
            </p>
          </div>
          <span className="text-2xl font-extrabold" style={{ color: gradeColor(j.grade) }}>{j.grade ?? '—'}</span>
        </div>
      ))}
    </div>
  )
}

function MemoryTab() {
  const [mem, setMem] = useState<Memory | null>(null)
  const [err, setErr] = useState('')
  const load = () => accountApi.memory().then(setMem).catch(e => setErr(errorText(e)))
  useEffect(() => { load() }, [])
  if (err) return <Empty text={err} />
  if (!mem) return <Loading />
  if (mem.topics.length === 0) return <Empty text="Пока мало данных. Решай задания на уроках и тренировках — и здесь появится твой профиль." />
  return (
    <div className="glass rounded-3xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-bold flex items-center gap-2"><Brain size={17} className="text-[#8b5cf6]" /> Твой профиль знаний</h3>
        <button className="ghost px-3 py-1.5 rounded-xl text-xs flex items-center gap-1" onClick={load}><RefreshCw size={12} /> Обновить</button>
      </div>
      <div className="space-y-3">
        {mem.topics.map(t => (
          <div key={t.topic} className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">{t.topic}</span>
              <span className="text-[#93a9d1]">{t.correct} из {t.total} · {t.percent}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-black/5 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${t.percent}%`, background: t.percent >= 70 ? 'linear-gradient(90deg,#16a34a,#a3e635)' : 'linear-gradient(90deg,#f43f5e,#f59e0b)' }} />
            </div>
          </div>
        ))}
      </div>
      {mem.weak.length > 0 && (
        <p className="text-sm text-[#93a9d1]">Над чем поработать: <b className="text-[#f43f5e]">{mem.weak.join(', ')}</b>. Тренировка подберёт задания именно сюда.</p>
      )}
    </div>
  )
}


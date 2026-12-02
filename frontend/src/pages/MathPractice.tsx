import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Calculator, CheckCircle2, ChevronLeft, ChevronRight, Code2,
  Loader2, Moon, Pencil, Sparkles, Sun, XCircle,
} from 'lucide-react'
import { practiceApi, errText } from '../api'
import { useToast } from '../context/ToastContext'
import { useTheme } from '../context/ThemeContext'
import MathBoardPage from './MathBoardPage'
import type { MathTask } from './MathBoardPage'

type Verdict = { ok: boolean; text: string }

export default function MathPractice() {
  const nav = useNavigate()
  const toast = useToast()
  const { theme, toggle } = useTheme()

  const [grade, setGrade] = useState(7)
  const [topic, setTopic] = useState('алгебра')
  const [custom, setCustom] = useState(false)
  const [promptText, setPromptText] = useState('')
  const [count, setCount] = useState(3)
  const [genBusy, setGenBusy] = useState(false)

  const [tasks, setTasks] = useState<MathTask[]>([])
  const [sel, setSel] = useState(0)
  const [boardOpen, setBoardOpen] = useState(false)

  // ответы живут отдельно от выбранной задачи и никогда не сбрасываются при переключении
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [busy, setBusy] = useState(false)

  const task = tasks[sel]
  const plus = tasks.filter(t => t.done).length
  const minus = tasks.filter(t => !t.done && (t.failed || t.answerRevealed)).length

  const generate = async () => {
    setGenBusy(true)
    setTasks([])
    setSel(0)
    setVerdict(null)
    setAnswers({})
    setBoardOpen(false)

    try {
      const r = await practiceApi.generateMath({
        grade,
        topic: custom ? promptText.trim() : topic,
        count,
      })

      if (r.tasks?.length) {
        setTasks(r.tasks.map((item: { title: string; description: string; ai_criteria: string }) => ({
          title: item.title,
          description: item.description,
          answer: item.ai_criteria,
        })))
      } else {
        toast('Нейронка не вернула задач, попробуй ещё раз', 'err')
      }
    } catch (e) {
      toast(errText(e), 'err')
    } finally {
      setGenBusy(false)
    }
  }

  const pick = (i: number) => {
    if (i < 0 || i >= tasks.length) return
    setSel(i)
    setVerdict(null)
  }

  const saveResult = (index: number, ok: boolean, text: string, feedback = '') => {
    setTasks(prev => prev.map((x, i) =>
      i === index ? { ...x, done: ok || x.done, feedback: feedback || x.feedback } : x,
    ))

    // если решение на доске засчитано — подставляем правильный ответ в строку ответа
    if (ok) {
      const correct = tasks[index]?.answer
      if (correct) {
        setAnswers(prev => ({ ...prev, [index]: correct }))
      }
      toast('Задача решена: +')
    }

    setVerdict({ ok, text })
  }

  const checkText = async () => {
    if (!task || !answers[sel]?.trim()) return
    setBusy(true)
    setVerdict(null)
    try {
      const ok = answers[sel].trim().toLowerCase() === task.answer.trim().toLowerCase()
      saveResult(sel, ok, ok ? 'Верно! Задание засчитано.' : 'Неверно. Проверь вычисления и попробуй ещё раз.')
    } catch (e) {
      toast(errText(e), 'err')
    } finally {
      setBusy(false)
    }
  }

  const revealAnswer = (index = sel) => {
    const current = tasks[index]
    if (!current) return

    setTasks(prev => prev.map((x, i) =>
      i === index ? { ...x, tried: true, failed: !x.done, answerRevealed: true } : x,
    ))

    setVerdict({
      ok: false,
      text: current.feedback || `Правильный ответ: ${current.answer}`,
    })

    if (!current.done) toast('Ответ открыт: −', 'err')
  }

  return (
    <>
      <div className="rise space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold flex items-center gap-2">
              <Calculator size={22} className="text-[#ff8a3d]" /> Тренировка математики
            </h2>
            <p className="text-sm text-[#93a9d1]">Решай задачи по своему уровню — без урока и оценок</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="ghost px-3 py-2 rounded-xl text-xs flex items-center gap-1 !border-[#4f7dff]/40 !text-[#4f7dff]"
              onClick={() => nav('/practice/python')}
            >
              <Code2 size={14} /> Python
            </button>
            <button className="ghost p-2 rounded-xl" onClick={toggle} title={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}>
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button className="ghost px-3 py-2 rounded-xl text-xs flex items-center gap-1" onClick={() => nav('/join')}>
              <ArrowLeft size={12} /> К входу
            </button>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Класс (программа)</label>
              <select className="field" value={grade} onChange={e => setGrade(Number(e.target.value))}>
                {Array.from({ length: 11 }, (_, i) => i + 1).map(g => (
                  <option key={g} value={g}>{g} класс</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Раздел</label>
              <select className="field" value={topic} onChange={e => setTopic(e.target.value)} disabled={custom}>
                <option>алгебра</option>
                <option>геометрия</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Задач</label>
              <select className="field" value={count} onChange={e => setCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-sm">
            <input type="checkbox" className="w-4 h-4" checked={custom} onChange={e => setCustom(e.target.checked)} />
            Сам задам тему (иначе нейронка подберёт по школьной программе {grade} класса)
          </label>

          {custom && (
            <textarea
              className="field min-h-[60px]"
              placeholder="Например: задачи на дроби и проценты"
              value={promptText}
              onChange={e => setPromptText(e.target.value)}
            />
          )}

          <button className="neon w-full py-2.5 rounded-xl flex items-center justify-center gap-2" onClick={generate} disabled={genBusy}>
            {genBusy ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={16} />} Сгенерировать задачи
          </button>

          <div className="text-[10px] text-[#5b6c92] text-center">нейросеть: gpt-6-luna · бесплатно для всех</div>
        </div>

        {tasks.length > 0 && task && (
          <>
            <div className="flex gap-2 flex-wrap items-center">
              {tasks.map((t, i) => (
                <button
                  key={i}
                  onClick={() => pick(i)}
                  className={`ghost px-3 py-2 rounded-lg text-sm flex items-center gap-2 ${sel === i ? '!bg-[rgba(255,138,61,.28)] !text-white' : ''}`}
                >
                  #{i + 1}
                  <span className={`font-extrabold ${
                    t.done ? 'text-[#a3e635]' : (t.failed || t.answerRevealed) ? 'text-[#f43f5e]' : 'text-[#5b6c92]'
                  }`}>
                    {t.done ? '+' : (t.failed || t.answerRevealed) ? '−' : '·'}
                  </span>
                </button>
              ))}

              <span className="ml-auto font-mono text-sm">
                <span className="text-[#a3e635] font-bold">+{plus}</span>{' '}
                <span className="text-[#f43f5e] font-bold">−{minus}</span>{' '}
                <span className="text-[#93a9d1]">/ {tasks.length}</span>
              </span>
            </div>

            <div className="grid lg:grid-cols-[340px_1fr] gap-4">
              <div className="glass rounded-2xl p-5 space-y-3 h-fit lg:sticky lg:top-20">
                <div className="text-xs font-mono text-[#ff8a3d]">ЗАДАЧА {sel + 1} / {tasks.length}</div>
                <h3 className="font-bold">{task.title}</h3>
                <p className="text-sm whitespace-pre-wrap">{task.description}</p>

                <div className="flex items-center gap-2 pt-1">
                  <button className="ghost px-3 py-1.5 rounded-lg text-xs disabled:opacity-30" onClick={() => pick(sel - 1)} disabled={sel === 0}>
                    <ChevronLeft size={13} className="inline" /> Назад
                  </button>
                  <button className="ghost px-3 py-1.5 rounded-lg text-xs disabled:opacity-30" onClick={() => pick(sel + 1)} disabled={sel === tasks.length - 1}>
                    Далее <ChevronRight size={13} className="inline" />
                  </button>
                </div>

                {verdict && (
                  <div className={`rounded-xl p-4 border ${verdict.ok ? 'border-[rgba(163,230,53,.4)] bg-[rgba(163,230,53,.08)]' : 'border-[rgba(244,63,94,.4)] bg-[rgba(244,63,94,.08)]'}`}>
                    <div className="flex items-center gap-2 font-bold mb-1">
                      {verdict.ok ? <CheckCircle2 size={18} className="text-[#a3e635]" /> : <XCircle size={18} className="text-[#f43f5e]" />}
                      <span className={`text-2xl font-extrabold ${verdict.ok ? 'text-[#a3e635]' : 'text-[#f43f5e]'}`}>
                        {verdict.ok ? '+' : (task.failed || task.answerRevealed) ? '−' : '·'}
                      </span>
                    </div>
                    <p className="text-sm">{verdict.text}</p>

                    {!verdict.ok && !task.answerRevealed && !task.done && (
                      <button
                        onClick={() => revealAnswer()}
                        className="mt-3 rounded-xl bg-[#f43f5e] text-white px-3 py-2 text-xs font-bold hover:brightness-110"
                      >
                        Получить правильный ответ (−)
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4 min-w-0">
                <div className="glass rounded-2xl overflow-hidden flex flex-col">
                  <div className="flex items-center gap-2 px-3 py-2 bg-[#070b18] border-b border-[#233052] flex-wrap">
                    <span className="font-mono text-xs text-[#93a9d1] flex-1">solution.math</span>
                    <button className="ghost px-2 py-1 rounded text-xs" onClick={() => setAnswers(prev => ({ ...prev, [sel]: '' }))}>
                      <XCircle size={12} />
                    </button>
                    <button
                      className="ghost px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 !border-[#ff8a3d]/40 !text-[#ff8a3d]"
                      onClick={() => { setBoardOpen(true); setVerdict(null) }}
                    >
                      <Pencil size={12} /> Открыть доску
                    </button>
                    <button className="neon px-3 py-1.5 rounded-lg text-xs" onClick={checkText} disabled={busy || !answers[sel]?.trim()}>
                      {busy ? <Loader2 size={12} className="animate-spin inline" /> : 'Проверить'}
                    </button>
                  </div>

                  <div className="p-4 space-y-3">
                    <label className="text-xs text-[#93a9d1] block">Твой ответ</label>
                    <input
                      className="field"
                      placeholder="Введи ответ..."
                      value={answers[sel] ?? ''}
                      onChange={e => setAnswers(prev => ({ ...prev, [sel]: e.target.value }))}
                      onKeyDown={e => e.key === 'Enter' && checkText()}
                    />
                    <p className="text-[11px] text-[#5b6c92]">
                      Ответ сохраняется при переключении задач. Если решение на доске засчитано —
                      правильный ответ подставится сюда автоматически.
                    </p>
                  </div>
                </div>

                <div className="glass rounded-2xl p-4 font-mono text-sm bg-[#070b18]">
                  <div className="text-[#5b6c92] text-xs uppercase tracking-widest mb-2">Подсказка</div>
                  <p className="text-[#93a9d1] text-xs leading-relaxed">
                    Решай по шагам: сначала условие, потом преобразования, и только затем ответ.
                    На доске есть мел, маркер, ластик, фигуры и несколько страниц.
                    Минус ставится только если открыл правильный ответ.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {boardOpen && task && (
        <MathBoardPage
          tasks={tasks}
          selected={sel}
          grade={grade}
          busy={busy}
          verdict={verdict}
          onBack={() => setBoardOpen(false)}
          onSelectedChange={setSel}
          onBusyChange={setBusy}
          onVerdictChange={setVerdict}
          onSaveResult={saveResult}
          onRevealAnswer={revealAnswer}
        />
      )}
    </>
  )
}
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, Calculator, CheckCircle2, GraduationCap, Newspaper, PenTool, Sparkles, Star, Terminal, Users } from 'lucide-react'

interface SiteConfig {
  site_closed: boolean
  site_closed_message: string
  banner_enabled: boolean
  banner_transparent: boolean
  banner_title: string
  banner_text: string
  banner_emoji: string
  banner_clickable: boolean
  banner_link: string
  banner_bg: string
}

export default function Home() {
  const nav = useNavigate()
  const [cfg, setCfg] = useState<SiteConfig | null>(null)

  useEffect(() => {
    fetch('/api/site-config').then(r => r.json()).then(setCfg).catch(() => {})
  }, [])

  if (cfg?.site_closed) return (
    <div className="min-h-[80vh] flex items-center justify-center">
      <div className="glass rounded-3xl p-10 max-w-lg text-center space-y-4 rise">
        <span className="text-5xl">🛠️</span>
        <h1 className="text-2xl font-extrabold">Сайт временно закрыт</h1>
        <p className="text-[#93a9d1]">{cfg.site_closed_message || 'Идут технические работы. Скоро вернёмся.'}</p>
      </div>
    </div>
  )

  const features = [
    { icon: Sparkles, color: 'text-[#4f7dff]', title: 'AI-проверка решений', text: 'Нейросеть оценивает код ученика по критериям, даёт обратную связь и баллы. Недоступна — учитель проверит вручную.' },
    { icon: Calculator, color: 'text-violet-500', title: 'Тренировка математики', text: 'Алгебра и геометрия по школьной программе. Решай задачи, проверяй ответы, рисуй на интерактивной доске.' },
    { icon: PenTool, color: 'text-violet-500', title: 'Доска как в OpenBoard', text: 'Перо, маркер, фигуры, текст, несколько страниц. Полноэкранная доска для решения задач с рисунками.' },
    { icon: Users, color: 'text-[#4f7dff]', title: 'Классы и коды учеников', text: 'Создай класс, добавь учеников — каждый получит личный код. Ученик входит по коду и сразу видит свои активные уроки.' },
    { icon: Terminal, color: 'text-[#4f7dff]', title: 'Живая песочница Python', text: 'Редактор как в IDE, запуск кода прямо в браузере урока, консоль с выводом и ошибками.' },
    { icon: Star, color: 'text-[#4f7dff]', title: 'Архив и шаблоны', text: 'Сохраняй удачные уроки в избранное и переиспользуй задания. Архив уроков класса — опубликуй заново в один клик.' },
  ]

  const steps = [
    ['1', 'Создай урок', 'Вручную или сгенерируй задания через AI-конструктор'],
    ['2', 'Ученики входят', 'По коду урока или личному коду ученика из класса'],
    ['3', 'AI проверяет', 'Мгновенный вердикт, баллы и подсказки ученику'],
    ['4', 'Ты оцениваешь', 'Смотришь код и вывод, ставишь свою оценку: ++ / + / ± / − / −−'],
  ]

  const bannerStyle = cfg?.banner_transparent
    ? { background: 'rgba(255,255,255,0.6)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.8)' }
    : { background: cfg?.banner_bg || '#ff7a00', color: '#fff' }

  return (
    <div className="rise space-y-16 py-6">
      {cfg?.banner_enabled && (
        <div className={`max-w-3xl mx-auto rounded-2xl p-4 flex items-start gap-3 ${cfg.banner_clickable ? 'cursor-pointer hover:brightness-105 transition' : ''}`}
          style={bannerStyle}
          onClick={() => cfg.banner_clickable && cfg.banner_link && nav(cfg.banner_link)}>
          <span className="text-xl leading-none">{cfg.banner_emoji || '📣'}</span>
          <div className="text-sm">
            <div className="font-bold" style={{ color: cfg.banner_transparent ? undefined : '#fff' }}>{cfg.banner_title}</div>
            <p className="mt-1" style={{ color: cfg.banner_transparent ? '#93a9d1' : 'rgba(255,255,255,0.85)' }}>{cfg.banner_text}</p>
          </div>
        </div>
      )}

      <section className="text-center space-y-6 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 glass rounded-full px-4 py-1.5 text-xs text-[#93a9d1]">
          <Sparkles size={13} className="text-[#4f7dff] hero-float" /> AI-платформа для уроков информатики и математики
        </div>
        <h1 className="text-5xl sm:text-6xl font-extrabold leading-tight">
          Уроки Python,{' '}
          <span className="bg-clip-text text-transparent bg-gradient-to-r from-[#4f7dff] via-[#8b5cf6] to-[#a3e635]">которые проверяют себя сами</span>
        </h1>
        <p className="text-lg text-[#93a9d1] max-w-xl mx-auto">
          Создавай задания за минуту, выдавай классу коды доступа и получай проверенные работы учеников — без ручной рутины.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <button className="neon px-6 py-3 rounded-xl font-semibold flex items-center gap-2"
            onClick={() => nav(localStorage.getItem('teacher_token') ? '/teacher' : '/auth')}>
            <BookOpen size={17} /> Начать как учитель <ArrowRight size={16} />
          </button>
          <button className="ghost px-6 py-3 rounded-xl font-semibold flex items-center gap-2"
            onClick={() => nav(localStorage.getItem('student_token') ? '/workspace' : '/join')}>
            <GraduationCap size={17} /> Я ученик — войти на урок
          </button>
          <button className="ghost px-6 py-3 rounded-xl font-semibold flex items-center gap-2" onClick={() => nav('/practice')}>
            <Calculator size={17} /> Тренировка
          </button>
          <button className="ghost px-6 py-3 rounded-xl font-semibold flex items-center gap-2" onClick={() => nav('/updates')}>
            <Newspaper size={17} /> Что нового
          </button>
        </div>
      </section>

      {/* Фичи — 6 карточек, сетка 3 колонки */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {features.map(f => (
          <div key={f.title} className="glass feature-card rounded-2xl p-5 space-y-3">
            <f.icon size={26} className={f.color} />
            <h3 className="font-bold">{f.title}</h3>
            <p className="text-sm text-[#93a9d1] leading-relaxed">{f.text}</p>
          </div>
        ))}
      </section>

      <section className="space-y-6">
        <h2 className="text-3xl font-extrabold text-center">Как это работает</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map(([n, title, text]) => (
            <div key={n} className="glass rounded-2xl p-5 space-y-2 relative overflow-hidden">
              <span className="absolute -top-3 -right-1 text-7xl font-extrabold opacity-10 select-none">{n}</span>
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#4f7dff] to-[#8b5cf6] text-white flex items-center justify-center font-bold text-sm">{n}</div>
              <h3 className="font-bold">{title}</h3>
              <p className="text-sm text-[#93a9d1]">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="glass rounded-3xl p-10 text-center space-y-4">
        <CheckCircle2 size={32} className="mx-auto text-[#a3e635]" />
        <h2 className="text-2xl font-extrabold">Готов провести первый урок?</h2>
        <p className="text-[#93a9d1] text-sm">Создай класс, сгенерируй задания через AI и раздай коды — всё за 5 минут.</p>
        <button className="neon px-8 py-3 rounded-xl font-semibold" onClick={() => nav('/auth')}>Создать аккаунт учителя</button>
      </section>
      <footer className="text-center text-xs text-[#5b6c92] pb-4">EduDown Pro · edu.imdown.pro</footer>
    </div>
  )
}
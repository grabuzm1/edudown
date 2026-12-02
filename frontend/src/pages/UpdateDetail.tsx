import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Calculator, PenTool, Cpu, Archive, Sparkles, type LucideIcon } from 'lucide-react'

type UpdateInfo = {
  slug: string
  date: string
  icon: LucideIcon
  title: string
  badge?: 'new' | 'tech'
  summary: string
  details: string[]
  link?: { label: string; to: string }
}

const UPDATES: UpdateInfo[] = [
  {
    slug: 'math-practice',
    date: '02.12.2026',
    icon: Calculator,
    title: 'Тренировка математики',
    badge: 'new',
    summary: 'Новый раздел «Математика» — решай задачи по алгебре и геометрии без привязки к уроку.',
    details: [
      'Выбор класса от 1 до 11 и темы: алгебра, геометрия или своя тема.',
      'Количество задач от 1 до 10 — генерируются нейросетью по школьной программе.',
      'Проверка ответа текстом: вводишь ответ — система сравнивает с эталоном.',
      'Счёт плюс/минус: плюс за верный ответ, минус за попытку. Можно получить правильный ответ (−).',
      'Режим «Доска» — полноэкранная интерактивная доска в стиле OpenBoard для решения задач с рисунками.',
      'Фиолетовые акценты (violet-500/600) — отдельный визуальный стиль от информатики.',
    ],
    link: { label: 'Попробовать тренировку математики', to: '/practice/math' },
  },
  {
    slug: 'openboard',
    date: '02.12.2026',
    icon: PenTool,
    title: 'Интерактивная доска в стиле OpenBoard',
    badge: 'new',
    summary: 'Полноэкранная доска для решения математических задач с рисунками, фигурами и текстом.',
    details: [
      'Инструменты: перо, маркер, ластик, указка, прямая линия, фигуры (круг / овал / прямоугольник), текст.',
      'Фоны: белый, клетка, линейка, тёмный — переключаются одной кнопкой.',
      'Несколько страниц с миниатюрами слева — создавай, переключай, удаляй.',
      'Undo / Redo (Ctrl+Z / Ctrl+Shift+Z) с лимитом 40 шагов, хранит и рисунок, и текст.',
      'Ластик стирает только штрихи — фон и клетка остаются целыми.',
      'Круг рисуется от центра (радиус = расстояние до курсора), овал — отдельный инструмент.',
      'Экспорт доски на проверку: фон + чернила + текст собираются в одно изображение и отправляются AI.',
      'Панель управления внизу экрана (плавающий док), не перекрывает рабочее пространство.',
    ],
    link: { label: 'Открыть доску (через тренировку математики)', to: '/practice/math' },
  },
  {
    slug: 'ai-upgrade',
    date: '26.11.2026',
    icon: Cpu,
    title: 'Улучшение нейросети',
    badge: 'tech',
    summary: 'Сменили модель GigaChat на ChatGPT 6. Проверка и генерация задач стали заметно точнее.',
    details: [
      'Нейросеть теперь лучше понимает контекст заданий и работает строго в рамках выбранного класса.',
      'Генерация задач учитывает программу конкретного класса (1–11) и уровень ученика.',
      'Проверка кода стала точнее: меньше ложных срабатываний, больше полезных подсказок.',
      'Сайт полностью бесплатный — все запросы идут через ChatGPT без ограничений.',
    ],
  },
  {
    slug: 'archive-training',
    date: '23.11.2026',
    icon: Archive,
    title: 'Архив и режим тренировок',
    badge: 'new',
    summary: 'Архив позволяет восстанавливать старые уроки. Тренировка — решать задачи без привязки к уроку.',
    details: [
      'Архивные уроки можно «достать» и привязать к другому классу — задания копируются автоматически.',
      'При повторной публикации выбираешь название и класс (или не привязываешь вовсе).',
      'Режим тренировки: ученик выбирает класс и уровень, нейросеть генерирует задачи по программе.',
      'Тренировка не влияет на оценки и журнал — чистая практика.',
    ],
    link: { label: 'Перейти к тренировке', to: '/practice' },
  },
  {
    slug: 'release',
    date: '23.11.2026',
    icon: Sparkles,
    title: 'Релиз сайта EduDown Pro',
    summary: 'Официальный запуск платформы для уроков информатики с AI-проверкой.',
    details: [
      'Учителя создают уроки вручную или генерируют задания через AI-конструктор.',
      'Ученики входят по коду урока или личному коду из класса — без регистраций.',
      'Код выполняется в браузере (Pyodide), AI проверяет решение и даёт обратную связь.',
      'Учитель видит работы учеников, ставит оценки в журнал (++ / + / ± / − / −−).',
      'Классы, архив уроков, избранное (шаблоны) — всё в панели учителя.',
    ],
  },
]

export function getUpdateBySlug(slug: string): UpdateInfo | undefined {
  return UPDATES.find(u => u.slug === slug)
}

export function getAllUpdates(): UpdateInfo[] {
  return UPDATES
}

export default function UpdateDetail() {
  const { slug } = useParams<{ slug: string }>()
  const nav = useNavigate()
  const update = getUpdateBySlug(slug || '')

  if (!update) return (
    <div className="rise min-h-[60vh] flex items-center justify-center">
      <div className="bg-white rounded-2xl p-10 text-center space-y-4 border border-[#e2e8f0] shadow-sm">
        <p className="text-[#6b7a99]">Обновление не найдено.</p>
        <Link to="/updates" className="neon px-4 py-2 rounded-xl text-sm inline-block">← К списку обновлений</Link>
      </div>
    </div>
  )

  const Icon = update.icon

  return (
    <div className="rise max-w-3xl mx-auto space-y-6 py-6">
      <button className="inline-flex items-center gap-1 text-sm text-[#6b7a99] hover:text-[#ff7a00] transition-colors" onClick={() => nav('/updates')}>
        <ArrowLeft size={14} /> Все обновления
      </button>

      <div className="bg-white rounded-2xl p-6 sm:p-8 space-y-5 border border-[#e2e8f0] shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#ff7a00]/10 border border-[#ff7a00]/20 flex items-center justify-center flex-shrink-0 text-[#ff7a00]">
            <Icon size={24} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-2xl font-extrabold text-[#1a1f2e]">{update.title}</h2>
              {update.badge && (
                <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-md border ${
                  update.badge === 'new' ? 'bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/30' : 'bg-[#f1f5f9] text-[#6b7a99] border-[#e2e8f0]'
                }`}>
                  {update.badge === 'new' ? 'New' : 'Tech'}
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-[#6b7a99] mt-1">{update.date}</div>
          </div>
        </div>

        <p className="text-sm text-[#4a5568] leading-relaxed">{update.summary}</p>

        <ul className="space-y-2">
          {update.details.map((d, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-[#4a5568]">
              <span className="text-[#ff7a00] mt-0.5 flex-shrink-0">•</span>
              <span>{d}</span>
            </li>
          ))}
        </ul>

        {update.link && (
          <Link to={update.link.to} className="neon inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold">
            {update.link.label} →
          </Link>
        )}
      </div>
    </div>
  )
}
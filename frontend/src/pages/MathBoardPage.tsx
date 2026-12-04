import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, TouchEvent } from 'react'
import {
  ArrowLeft, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  Circle, Eraser, Grid3X3, Highlighter, Layers, Loader2, Minus,
  MousePointer2, Pencil, Plus, Redo2, Square, Trash2, Type, Undo2, XCircle,
} from 'lucide-react'
import { practiceApi, errText } from '../api'
import { useToast } from '../context/ToastContext'

export type MathTask = {
  title: string
  description: string
  answer: string
  done?: boolean
  tried?: boolean
  failed?: boolean
  feedback?: string
  answerRevealed?: boolean
}

type Verdict = { ok: boolean; text: string }

type BoardTool = 'pen' | 'eraser' | 'highlighter' | 'pointer' | 'line' | 'shape' | 'text'
type BoardShape = 'circle' | 'oval' | 'rect'
type BoardBackground = 'plain' | 'grid' | 'lined' | 'chalk' | 'chalkGrid' | 'chalkLined'

type DrawEvent = MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>

type TextNode = { id: string; x: number; y: number; text: string; color: string; fontSize: number }
type BoardPageData = { id: string; dataUrl: string | null; texts: TextNode[] }
type HistoryState = { dataUrl: string | null; texts: TextNode[] }

type Props = {
  tasks: MathTask[]
  selected: number
  grade: number
  busy: boolean
  verdict: Verdict | null
  onBack: () => void
  onSelectedChange: (index: number) => void
  onBusyChange: (busy: boolean) => void
  onVerdictChange: (verdict: Verdict | null) => void
  onSaveResult: (index: number, ok: boolean, text: string, feedback?: string) => void
  onRevealAnswer: (index: number) => void
}

const CANVAS_WIDTH = 1920
const CANVAS_HEIGHT = 1080

const PAPER_BG = '#fdfdf8'
const CHALK_BG = '#1f4d3a'
const PAPER_LINE = '#c3d0e0'
const CHALK_LINE = 'rgba(255,255,255,.16)'

const COLORS_CHALK = ['#ffffff', '#ffd166', '#ff9f68', '#8ee4af', '#8ecae6', '#ffadad']
const COLORS_PAPER = ['#111827', '#ea580c', '#2563eb', '#16a34a', '#ca8a04', '#db2777']

const LINE_WIDTHS = [2, 5, 10]
const ERASER_SIZES = [18, 34, 58]

const BG_OPTIONS: { value: BoardBackground; label: string }[] = [
  { value: 'plain', label: 'Белый лист' },
  { value: 'grid', label: 'Белая клетка' },
  { value: 'lined', label: 'Белая линейка' },
  { value: 'chalk', label: 'Зелёная доска' },
  { value: 'chalkGrid', label: 'Зелёная клетка' },
  { value: 'chalkLined', label: 'Зелёная линейка' },
]

const SHAPE_OPTIONS: { value: BoardShape; label: string }[] = [
  { value: 'circle', label: 'Круг' },
  { value: 'oval', label: 'Овал' },
  { value: 'rect', label: 'Прямоуг.' },
]

const isGreenBg = (bg: BoardBackground) =>
  bg === 'chalk' || bg === 'chalkGrid' || bg === 'chalkLined'

// Фон запоминаем в браузере этого устройства; по умолчанию — белая клетка
const BOARD_BG_KEY = 'edudown.boardBackground'
const DEFAULT_BOARD_BG: BoardBackground = 'grid'
const loadBoardBg = (): BoardBackground => {
  try {
    const saved = localStorage.getItem(BOARD_BG_KEY)
    if (saved && BG_OPTIONS.some(o => o.value === saved)) return saved as BoardBackground
  } catch {
    // localStorage может быть недоступен (например, в приватном режиме)
  }
  return DEFAULT_BOARD_BG
}

const makeId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const createEmptyPage = (): BoardPageData => ({ id: makeId(), dataUrl: null, texts: [] })
const cloneTexts = (texts: TextNode[]) => texts.map(t => ({ ...t }))

const canvasToDataUrl = (canvas: HTMLCanvasElement): string | null => {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] !== 0) return canvas.toDataURL('image/png')
  }
  return null
}

const getEventPoint = (e: DrawEvent) => {
  if ('touches' in e) {
    const t = e.touches[0] ?? e.changedTouches[0]
    return { clientX: t?.clientX ?? 0, clientY: t?.clientY ?? 0 }
  }
  return { clientX: e.clientX, clientY: e.clientY }
}

const getBackgroundStyle = (bg: BoardBackground, step: number): CSSProperties => {
  const green = isGreenBg(bg)
  const base = green ? CHALK_BG : PAPER_BG
  const line = green ? CHALK_LINE : PAPER_LINE

  if (bg === 'plain' || bg === 'chalk') {
    return green
      ? {
          backgroundColor: base,
          backgroundImage:
            'radial-gradient(circle at 20% 15%, rgba(255,255,255,.07), transparent 45%), radial-gradient(circle at 80% 85%, rgba(255,255,255,.05), transparent 40%)',
        }
      : { backgroundColor: base }
  }

  if (bg === 'lined' || bg === 'chalkLined') {
    return {
      backgroundColor: base,
      backgroundImage: `linear-gradient(to bottom, transparent ${step - 1}px, ${line} ${step}px)`,
      backgroundSize: `100% ${step}px`,
    }
  }

  return {
    backgroundColor: base,
    backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
    backgroundSize: `${step}px ${step}px`,
  }
}

export default function MathBoardPage({
  tasks,
  selected,
  grade,
  busy,
  verdict,
  onBack,
  onSelectedChange,
  onBusyChange,
  onVerdictChange,
  onSaveResult,
  onRevealAnswer,
}: Props) {
  const toast = useToast()
  const task = tasks[selected]

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const shapeStartRef = useRef({ x: 0, y: 0 })
  const shapeSnapshotRef = useRef<ImageData | null>(null)
  const lastPointRef = useRef({ x: 0, y: 0 })

  const pagesRef = useRef<BoardPageData[]>([createEmptyPage()])
  const pageIdxRef = useRef(0)
  const historyRef = useRef<Record<string, { undo: HistoryState[]; redo: HistoryState[] }>>({})

  // якоря для поповеров — они живут ВНЕ скроллящегося дока
  const shapeBtnRef = useRef<HTMLButtonElement>(null)
  const bgBtnRef = useRef<HTMLButtonElement>(null)
  const [shapeAnchor, setShapeAnchor] = useState({ x: 0, y: 0 })
  const [bgAnchor, setBgAnchor] = useState({ x: 0, y: 0 })

  const [pages, setPages] = useState<BoardPageData[]>(() => pagesRef.current)
  const [pageIdx, setPageIdx] = useState(0)

  const [tool, setTool] = useState<BoardTool>('pen')
  const [shape, setShape] = useState<BoardShape>('circle')
  const [color, setColor] = useState('#ffffff')
  const [lineWidth, setLineWidth] = useState(5)
  const [eraserSize, setEraserSize] = useState(34)

  const [background, setBackground] = useState<BoardBackground>(loadBoardBg)
  const [gridSpacing, setGridSpacing] = useState(36)

  useEffect(() => {
    try {
      localStorage.setItem(BOARD_BG_KEY, background)
    } catch {
      // без localStorage просто не запомним выбор
    }
  }, [background])

  const [showBgMenu, setShowBgMenu] = useState(false)
  const [showShapeMenu, setShowShapeMenu] = useState(false)
  const [showPages, setShowPages] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)

  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const textDragUndoSavedRef = useRef(false)

  const [, setHistoryVersion] = useState(0)

  const currentPage = pages[pageIdx] ?? pages[0]
  const green = isGreenBg(background)
  const palette = green ? COLORS_CHALK : COLORS_PAPER

  const plus = tasks.filter(t => t.done).length
  const minus = tasks.filter(t => !t.done && (t.failed || t.answerRevealed)).length

  /* ---------- тема интерфейса под фон ---------- */

  const ui = green
    ? {
        panel: 'border-[#ff8a3d]/30 bg-[#070b18]/85 text-[#dbe6ff]',
        text: 'text-[#dbe6ff]',
        muted: 'text-[#93a9d1]',
        soft: 'text-[#c7d6f5]',
        idle: 'text-[#93a9d1] hover:bg-white/10 hover:text-white',
        chip: 'bg-white/5',
        divider: 'bg-white/10',
        border: 'border-white/10',
        good: 'text-[#a3e635]',
        bad: 'text-[#f43f5e]',
        goodBox: 'border-[rgba(163,230,53,.45)] bg-[rgba(20,40,15,.9)]',
        badBox: 'border-[rgba(244,63,94,.45)] bg-[rgba(45,10,20,.9)]',
        thumbEmpty: 'text-white/50',
      }
    : {
        panel: 'border-[#ea580c]/25 bg-white/92 text-[#0f172a]',
        text: 'text-[#0f172a]',
        muted: 'text-[#5b6b85]',
        soft: 'text-[#334155]',
        idle: 'text-[#475569] hover:bg-black/[.06] hover:text-black',
        chip: 'bg-black/[.05]',
        divider: 'bg-black/10',
        border: 'border-black/10',
        good: 'text-[#15803d]',
        bad: 'text-[#be123c]',
        goodBox: 'border-[rgba(21,128,61,.35)] bg-[rgba(220,252,231,.96)]',
        badBox: 'border-[rgba(190,18,60,.35)] bg-[rgba(255,228,230,.96)]',
        thumbEmpty: 'text-slate-400',
      }

  const panel = `rounded-2xl border backdrop-blur-xl shadow-[0_10px_40px_rgba(0,0,0,.28)] ${ui.panel}`

  const btn = (active: boolean) =>
    `shrink-0 p-1.5 rounded-xl transition ${
      active ? 'bg-[#ff8a3d] text-[#0b1020] shadow-[0_0_16px_rgba(255,138,61,.45)]' : ui.idle
    }`

  const chipBtn = `shrink-0 p-1 rounded-lg ${ui.idle} disabled:opacity-25`

  const divider = <div className={`shrink-0 h-6 w-px ${ui.divider} mx-0.5`} />

  /* ---------- поповеры: позиция от кнопок ---------- */

  const openShapeMenu = () => {
    const el = shapeBtnRef.current
    if (el) {
      const r = el.getBoundingClientRect()
      setShapeAnchor({ x: r.left + r.width / 2, y: r.top - 8 })
    }
    setTool('shape')
    setShowBgMenu(false)
    setShowShapeMenu(v => !v)
  }

  const openBgMenu = () => {
    const el = bgBtnRef.current
    if (el) {
      const r = el.getBoundingClientRect()
      setBgAnchor({ x: r.left + r.width / 2, y: r.top - 8 })
    }
    setShowShapeMenu(false)
    setShowBgMenu(v => !v)
  }

  useEffect(() => {
    const close = () => {
      setShowShapeMenu(false)
      setShowBgMenu(false)
    }
    window.addEventListener('resize', close)
    return () => window.removeEventListener('resize', close)
  }, [])

  /* ---------- история ---------- */

  const getBucket = (id: string) => {
    if (!historyRef.current[id]) historyRef.current[id] = { undo: [], redo: [] }
    return historyRef.current[id]
  }

  const getCurrentState = (): HistoryState => {
    const canvas = canvasRef.current
    return {
      dataUrl: canvas ? canvasToDataUrl(canvas) : currentPage?.dataUrl ?? null,
      texts: cloneTexts(currentPage?.texts ?? []),
    }
  }

  const pushUndo = () => {
    const page = pagesRef.current[pageIdxRef.current]
    if (!page) return
    const b = getBucket(page.id)
    b.undo.push(getCurrentState())
    if (b.undo.length > 40) b.undo.shift()
    b.redo = []
    setHistoryVersion(v => v + 1)
  }

  const syncCurrentPage = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const idx = pageIdxRef.current
    const dataUrl = canvasToDataUrl(canvas)
    setPages(prev => {
      const next = prev.map((p, i) => (i === idx ? { ...p, dataUrl } : p))
      pagesRef.current = next
      return next
    })
  }

  const restoreState = (state: HistoryState) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const idx = pageIdxRef.current

    setPages(prev => {
      const next = prev.map((p, i) =>
        i === idx ? { ...p, dataUrl: state.dataUrl, texts: cloneTexts(state.texts) } : p,
      )
      pagesRef.current = next
      return next
    })

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!state.dataUrl) return

    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = state.dataUrl
  }

  const undo = () => {
    const page = pagesRef.current[pageIdxRef.current]
    if (!page) return
    const b = getBucket(page.id)
    const prev = b.undo.pop()
    if (!prev) return
    b.redo.push(getCurrentState())
    restoreState(prev)
    setHistoryVersion(v => v + 1)
  }

  const redo = () => {
    const page = pagesRef.current[pageIdxRef.current]
    if (!page) return
    const b = getBucket(page.id)
    const next = b.redo.pop()
    if (!next) return
    b.undo.push(getCurrentState())
    restoreState(next)
    setHistoryVersion(v => v + 1)
  }

  /* ---------- страницы ---------- */

  const loadPage = (dataUrl: string | null) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!dataUrl) return

    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = dataUrl
  }

  useEffect(() => {
    pagesRef.current = pages
  }, [pages])

  useEffect(() => {
    pageIdxRef.current = pageIdx
  }, [pageIdx])

  useEffect(() => {
    loadPage(pagesRef.current[pageIdx]?.dataUrl ?? null)
    setEditingTextId(null)
    setDraggingTextId(null)
  }, [pageIdx])

  useEffect(() => {
    if (green && COLORS_PAPER.includes(color)) {
      setColor(COLORS_CHALK[COLORS_PAPER.indexOf(color)])
    } else if (!green && COLORS_CHALK.includes(color)) {
      setColor(COLORS_PAPER[COLORS_CHALK.indexOf(color)])
    }
  }, [green])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const tag = el?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || el?.isContentEditable) return

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }

      if (e.key === 'Escape') {
        setShowBgMenu(false)
        setShowShapeMenu(false)
        setShowPages(false)
        setEditingTextId(null)
        setTaskOpen(false)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const addPage = () => {
    syncCurrentPage()
    const page = createEmptyPage()
    const nextIndex = pagesRef.current.length

    setPages(prev => {
      const next = [...prev, page]
      pagesRef.current = next
      return next
    })

    pageIdxRef.current = nextIndex
    setPageIdx(nextIndex)
    setHistoryVersion(v => v + 1)
  }

  const switchPage = (index: number) => {
    if (index < 0 || index >= pagesRef.current.length || index === pageIdxRef.current) return
    syncCurrentPage()
    pageIdxRef.current = index
    setPageIdx(index)
  }

  const clearBoard = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    pushUndo()
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const idx = pageIdxRef.current
    setPages(prev => {
      const next = prev.map((p, i) => (i === idx ? { ...p, dataUrl: null, texts: [] } : p))
      pagesRef.current = next
      return next
    })
  }

  const deletePage = (index: number) => {
    if (pagesRef.current.length <= 1) {
      clearBoard()
      return
    }

    syncCurrentPage()
    const removed = pagesRef.current[index]
    if (removed) delete historyRef.current[removed.id]

    const cur = pageIdxRef.current
    let nextIndex = cur
    if (index < cur) nextIndex = cur - 1
    else if (index === cur) nextIndex = Math.min(cur, pagesRef.current.length - 2)

    setPages(prev => {
      const next = prev.filter((_, i) => i !== index)
      pagesRef.current = next
      return next
    })

    pageIdxRef.current = nextIndex
    setPageIdx(nextIndex)
    setHistoryVersion(v => v + 1)
  }

  /* ---------- рисование ---------- */

  const getCoords = (e: DrawEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0, cssX: 0, cssY: 0 }

    const rect = canvas.getBoundingClientRect()
    const p = getEventPoint(e)
    const cssX = p.clientX - rect.left
    const cssY = p.clientY - rect.top

    return {
      x: cssX * (canvas.width / rect.width),
      y: cssY * (canvas.height / rect.height),
      cssX,
      cssY,
    }
  }

  const startDrawing = (e: DrawEvent) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    e.preventDefault()

    setShowShapeMenu(false)
    setShowBgMenu(false)

    const { x, y, cssX, cssY } = getCoords(e)
    if (tool === 'eraser') setCursor({ x: cssX, y: cssY })

    if (tool === 'pointer') return

    if (tool === 'text') {
      pushUndo()
      const node: TextNode = { id: makeId(), x: cssX, y: cssY, text: '', color, fontSize: 28 }
      const idx = pageIdxRef.current

      setPages(prev => {
        const next = prev.map((p, i) => (i === idx ? { ...p, texts: [...p.texts, node] } : p))
        pagesRef.current = next
        return next
      })

      setEditingTextId(node.id)
      setTool('pointer')
      return
    }

    pushUndo()
    drawingRef.current = true

    if (tool === 'shape' || tool === 'line') {
      shapeStartRef.current = { x, y }
      shapeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height)
      return
    }

    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.strokeStyle = 'rgba(0,0,0,1)'
      ctx.lineWidth = eraserSize
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = green ? 0.35 : 0.28
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth * 6
    } else {
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth
    }

    ctx.beginPath()
    ctx.moveTo(x, y)
    lastPointRef.current = { x, y }
  }

  const draw = (e: DrawEvent) => {
    const { x, y, cssX, cssY } = getCoords(e)
    if (tool === 'eraser') setCursor({ x: cssX, y: cssY })
    if (!drawingRef.current) return
    e.preventDefault()

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    if (tool === 'line' || tool === 'shape') {
      const snap = shapeSnapshotRef.current
      if (!snap) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = rect.width ? canvas.width / rect.width : 1
      const scaleY = rect.height ? canvas.height / rect.height : 1

      ctx.putImageData(snap, 0, 0)
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.strokeStyle = color
      ctx.lineWidth = lineWidth
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()

      const s = shapeStartRef.current
      const dx = x - s.x
      const dy = y - s.y

      if (tool === 'line') {
        ctx.moveTo(s.x, s.y)
        ctx.lineTo(x, y)
      } else if (shape === 'circle') {
        // радиус меряем в ЭКРАННЫХ px, потом переводим в пиксели канваса по каждой оси
        const radiusCss = Math.hypot(dx / scaleX, dy / scaleY)
        ctx.ellipse(s.x, s.y, radiusCss * scaleX, radiusCss * scaleY, 0, 0, Math.PI * 2)
      } else if (shape === 'oval') {
        ctx.ellipse(s.x + dx / 2, s.y + dy / 2, Math.abs(dx) / 2, Math.abs(dy) / 2, 0, 0, Math.PI * 2)
      } else {
        ctx.rect(s.x, s.y, dx, dy)
      }

      ctx.stroke()
      ctx.restore()
      return
    }

    // Берём все промежуточные точки ввода (getCoalescedEvents): линия получается плавной,
    // даже когда браузер присылает события реже, чем экран/перо. Каждый отрезок — отдельный путь,
    // поэтому старые штрихи не перерисовываются заново при каждом движении.
    const rect = canvas.getBoundingClientRect()
    const native = e.nativeEvent as PointerEvent
    const coalesced = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
    const samples = coalesced.length ? coalesced : [native]
    for (const s of samples) {
      const px = (s.clientX - rect.left) * (canvas.width / rect.width)
      const py = (s.clientY - rect.top) * (canvas.height / rect.height)
      ctx.beginPath()
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y)
      ctx.lineTo(px, py)
      ctx.stroke()
      lastPointRef.current = { x: px, y: py }
    }
  }

  const stopDrawing = () => {
    if (!drawingRef.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx && (tool === 'pen' || tool === 'eraser' || tool === 'highlighter')) ctx.restore()
    drawingRef.current = false
    shapeSnapshotRef.current = null
    syncCurrentPage()
  }

  /* ---------- текст ---------- */

  const updateText = (id: string, patch: Partial<TextNode>) => {
    const idx = pageIdxRef.current
    setPages(prev => {
      const next = prev.map((p, i) =>
        i === idx ? { ...p, texts: p.texts.map(t => (t.id === id ? { ...t, ...patch } : t)) } : p,
      )
      pagesRef.current = next
      return next
    })
  }

  const deleteText = (id: string) => {
    pushUndo()
    const idx = pageIdxRef.current
    setPages(prev => {
      const next = prev.map((p, i) => (i === idx ? { ...p, texts: p.texts.filter(t => t.id !== id) } : p))
      pagesRef.current = next
      return next
    })
    setEditingTextId(null)
  }

  const onWorkspaceMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!draggingTextId) return
    const rect = e.currentTarget.getBoundingClientRect()
    updateText(draggingTextId, {
      x: e.clientX - rect.left - dragOffsetRef.current.x,
      y: e.clientY - rect.top - dragOffsetRef.current.y,
    })
  }

  const onWorkspaceUp = () => {
    setDraggingTextId(null)
    textDragUndoSavedRef.current = false
  }

  /* ---------- проверка ---------- */

  const exportBoard = () => {
    const src = canvasRef.current
    if (!src) return ''

    const out = document.createElement('canvas')
    out.width = src.width
    out.height = src.height
    const ctx = out.getContext('2d')
    if (!ctx) return src.toDataURL('image/png')

    ctx.fillStyle = green ? CHALK_BG : PAPER_BG
    ctx.fillRect(0, 0, out.width, out.height)

    const hasGrid = background === 'grid' || background === 'chalkGrid'
    const hasLines = background === 'lined' || background === 'chalkLined' || hasGrid

    if (hasLines) {
      ctx.strokeStyle = green ? 'rgba(255,255,255,0.18)' : PAPER_LINE
      ctx.lineWidth = 1

      if (hasGrid) {
        for (let x = gridSpacing; x < out.width; x += gridSpacing) {
          ctx.beginPath()
          ctx.moveTo(x, 0)
          ctx.lineTo(x, out.height)
          ctx.stroke()
        }
      }

      for (let y = gridSpacing; y < out.height; y += gridSpacing) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(out.width, y)
        ctx.stroke()
      }
    }

    ctx.drawImage(src, 0, 0)

    const rect = src.getBoundingClientRect()
    const sx = rect.width ? out.width / rect.width : 1
    const sy = rect.height ? out.height / rect.height : 1

    currentPage.texts.forEach(t => {
      if (!t.text.trim()) return
      ctx.fillStyle = t.color
      ctx.font = `600 ${Math.round(t.fontSize * sy)}px sans-serif`
      t.text.split('\n').forEach((line, i) => {
        ctx.fillText(line, t.x * sx, (t.y + t.fontSize + i * t.fontSize * 1.25) * sy)
      })
    })

    return out.toDataURL('image/png')
  }

  const checkBoard = async () => {
    if (!task || !canvasRef.current) return
    onBusyChange(true)
    onVerdictChange(null)

    try {
      const r = await practiceApi.checkMathImage({
        task_text: task.description,
        correct_answer: task.answer,
        image_base64: exportBoard(),
      })

      if (r.is_correct) {
        onSaveResult(selected, true, r.feedback || 'Решение верное!')
      } else {
        onSaveResult(
          selected,
          false,
          'Решение не засчитано. Попробуй ещё раз или открой правильный ответ.',
          r.feedback || '',
        )
      }
    } catch (e) {
      toast(errText(e), 'err')
    } finally {
      onBusyChange(false)
    }
  }

  const changeTask = (index: number) => {
    if (index < 0 || index >= tasks.length) return
    syncCurrentPage()
    onSelectedChange(index)
    onVerdictChange(null)
  }

  const bucket = currentPage ? getBucket(currentPage.id) : null
  const canUndo = !!bucket?.undo.length
  const canRedo = !!bucket?.redo.length

  if (!task) {
    return (
      <div className="fixed inset-0 z-[100] grid place-items-center bg-[#05070f]">
        <div className="rounded-2xl border border-[#ff8a3d]/30 bg-[#070b18]/85 backdrop-blur-xl p-6 max-w-md space-y-4 text-[#dbe6ff]">
          <h2 className="text-xl font-extrabold">Задание не найдено</h2>
          <p className="text-sm text-[#93a9d1]">Сначала создай тренировку и выбери задачу.</p>
          <button className="neon px-4 py-2.5 rounded-xl font-bold" onClick={onBack}>
            Вернуться к задачам
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-[#05070f] select-none">
      {/* ===================== ДОСКА ===================== */}
      <div
        className="absolute inset-0"
        style={getBackgroundStyle(background, gridSpacing)}
        onMouseMove={onWorkspaceMove}
        onMouseUp={onWorkspaceUp}
        onMouseLeave={onWorkspaceUp}
      >
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            boxShadow: green
              ? 'inset 0 0 180px rgba(0,0,0,.5), inset 0 0 0 10px rgba(255,255,255,.05)'
              : 'inset 0 0 130px rgba(15,23,42,.10), inset 0 0 0 10px rgba(15,23,42,.03)',
          }}
        />

        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onPointerDown={e => {
            // захватываем указатель: мазок не обрывается, если рука/перо уехали за край канваса
            e.currentTarget.setPointerCapture(e.pointerId)
            startDrawing(e)
          }}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
          onPointerLeave={() => setCursor(null)}
          className={`absolute inset-0 w-full h-full touch-none ${
            tool === 'pointer' ? 'cursor-default' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair'
          }`}
        />

        {currentPage.texts.map(t => (
          <div
            key={t.id}
            className="absolute z-20 group"
            style={{ left: t.x, top: t.y, color: t.color, fontSize: t.fontSize }}
            onMouseDown={e => {
              if (editingTextId === t.id) return
              e.stopPropagation()

              if (!textDragUndoSavedRef.current) {
                pushUndo()
                textDragUndoSavedRef.current = true
              }

              const parent = e.currentTarget.parentElement?.getBoundingClientRect()
              const own = e.currentTarget.getBoundingClientRect()

              dragOffsetRef.current = {
                x: parent ? own.left - parent.left : 0,
                y: parent ? own.top - parent.top : 0,
              }

              setDraggingTextId(t.id)
            }}
          >
            {editingTextId === t.id ? (
              <div className="relative">
                <textarea
                  autoFocus
                  value={t.text}
                  onChange={e => updateText(t.id, { text: e.target.value })}
                  onBlur={() => setEditingTextId(null)}
                  placeholder="Введите текст..."
                  className={`rounded-2xl border border-dashed border-[#ff8a3d] px-3 py-2 outline-none min-w-[180px] min-h-[52px] backdrop-blur-md ${
                    green ? 'bg-[#070b18]/90 text-[#dbe6ff]' : 'bg-white/95 text-[#0f172a]'
                  }`}
                />
                <button
                  onMouseDown={e => e.stopPropagation()}
                  onClick={() => deleteText(t.id)}
                  className="absolute -top-3 -right-3 w-6 h-6 rounded-full bg-[#f43f5e] text-white text-xs grid place-items-center shadow"
                >
                  ×
                </button>
              </div>
            ) : (
              <div
                onDoubleClick={() => setEditingTextId(t.id)}
                className="px-2 py-1 rounded-xl border border-transparent group-hover:border-dashed group-hover:border-[#ff8a3d] whitespace-pre-wrap font-semibold cursor-move"
              >
                {t.text || 'Двойной клик...'}
              </div>
            )}
          </div>
        ))}

        {tool === 'eraser' && cursor && (
          <div
            className="pointer-events-none absolute z-30 rounded-full border-2 border-[#ff8a3d] bg-[#ff8a3d]/15"
            style={{
              width: eraserSize,
              height: eraserSize,
              left: cursor.x - eraserSize / 2,
              top: cursor.y - eraserSize / 2,
            }}
          />
        )}
      </div>

      {/* ===================== ВЕРХНЯЯ ПЛАШКА ===================== */}
      <div className={`absolute top-3 left-3 right-3 z-40 ${panel} overflow-hidden`}>
        <div className="flex items-center gap-3 px-3 py-2.5">
          <button
            className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl border ${ui.border} ${ui.idle} text-xs font-bold`}
            onClick={onBack}
            title="Вернуться к задачам"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">К задачам</span>
          </button>

          <div className="shrink-0 text-[10px] font-mono uppercase tracking-widest text-[#ea580c]">
            Задание {selected + 1}/{tasks.length}
          </div>

          <div className="flex-1 min-w-0">
            <div className={`text-sm font-bold truncate ${ui.text}`}>{task.title}</div>
            {!taskOpen && <div className={`text-[11px] truncate ${ui.muted}`}>{task.description}</div>}
          </div>

          <button
            onClick={() => setTaskOpen(v => !v)}
            className={`shrink-0 p-2 rounded-xl ${ui.idle}`}
            title={taskOpen ? 'Свернуть условие' : 'Показать условие'}
          >
            {taskOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          <div className={`hidden md:flex shrink-0 items-center gap-2 font-mono text-sm px-3 py-1.5 rounded-xl ${ui.chip}`}>
            <span className={`${ui.good} font-bold`}>+{plus}</span>
            <span className={ui.muted}>/</span>
            <span className={`${ui.bad} font-bold`}>−{minus}</span>
          </div>

          <button
            className="neon shrink-0 px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 disabled:opacity-50"
            onClick={checkBoard}
            disabled={busy}
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            <span className="hidden sm:inline">Проверить решение</span>
            <span className="sm:hidden">Проверить</span>
          </button>
        </div>

        {taskOpen && (
          <div className={`px-4 pb-4 pt-3 border-t ${ui.border}`}>
            <p className={`text-sm whitespace-pre-wrap max-h-[34vh] overflow-y-auto ${ui.soft}`}>
              {task.description}
            </p>
          </div>
        )}
      </div>

      {/* ===================== СТРАНИЦЫ ===================== */}
      <div className="absolute right-3 top-[86px] z-40 flex flex-col items-end gap-2">
        <button
          className={`${panel} px-3 py-2 flex items-center gap-2 text-xs font-bold`}
          onClick={() => setShowPages(v => !v)}
        >
          <Layers size={16} className="text-[#ea580c]" />
          Стр. {pageIdx + 1}/{pages.length}
        </button>

        {showPages && (
          <div className={`${panel} w-56 p-3 space-y-3 max-h-[60vh] overflow-y-auto`}>
            <button
              onClick={addPage}
              className="neon w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Plus size={15} /> Создать страницу
            </button>

            <div className="space-y-2">
              {pages.map((p, i) => (
                <div
                  key={p.id}
                  onClick={() => switchPage(i)}
                  className={`group relative rounded-2xl border-2 p-1.5 cursor-pointer transition ${
                    pageIdx === i
                      ? 'border-[#ff8a3d] shadow-[0_0_16px_rgba(255,138,61,.3)]'
                      : `${ui.border} hover:border-[#ff8a3d]/50`
                  }`}
                >
                  <div
                    className="aspect-video rounded-xl overflow-hidden relative"
                    style={getBackgroundStyle(background, 10)}
                  >
                    {p.dataUrl && (
                      <img
                        src={p.dataUrl}
                        alt={`Страница ${i + 1}`}
                        className="absolute inset-0 w-full h-full object-contain"
                      />
                    )}
                    {!p.dataUrl && !p.texts.length && (
                      <div className={`absolute inset-0 grid place-items-center text-[10px] ${ui.thumbEmpty}`}>
                        Пусто
                      </div>
                    )}
                  </div>

                  <div className="absolute top-2 left-2 rounded-lg bg-black/60 text-white text-[10px] px-1.5 py-0.5 font-mono">
                    {i + 1}
                  </div>

                  {pages.length > 1 && (
                    <button
                      onClick={e => {
                        e.stopPropagation()
                        deletePage(i)
                      }}
                      className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 w-6 h-6 rounded-full bg-[#f43f5e] text-white text-xs grid place-items-center shadow"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ===================== ВЕРДИКТ ===================== */}
      {verdict && (
        <div
          className={`absolute right-3 bottom-24 z-40 w-[min(400px,calc(100%-24px))] rounded-2xl p-4 border backdrop-blur-xl shadow-xl ${
            verdict.ok ? ui.goodBox : ui.badBox
          }`}
        >
          <div className="flex items-center gap-2 font-bold mb-1">
            {verdict.ok ? (
              <CheckCircle2 size={18} className={ui.good} />
            ) : (
              <XCircle size={18} className={ui.bad} />
            )}
            <span className={`text-2xl font-extrabold ${verdict.ok ? ui.good : ui.bad}`}>
              {verdict.ok ? '+' : task.answerRevealed || task.failed ? '−' : '·'}
            </span>
            <span className={`text-sm ${ui.text}`}>
              {verdict.ok ? 'Верно!' : task.answerRevealed ? 'Ответ открыт' : 'Не засчитано'}
            </span>
          </div>

          <p className={`text-sm ${ui.soft}`}>{verdict.text}</p>

          {!verdict.ok && !task.answerRevealed && !task.done && (
            <button
              onClick={() => onRevealAnswer(selected)}
              className="mt-3 rounded-xl bg-[#e11d48] text-white px-4 py-2 text-xs font-bold hover:brightness-110"
            >
              Получить правильный ответ (−)
            </button>
          )}
        </div>
      )}

      {/* ===================== ПОПОВЕР ФИГУР (вне дока) ===================== */}
      {showShapeMenu && (
        <div
          className={`fixed z-[80] ${panel} p-1 flex gap-1`}
          style={{ left: shapeAnchor.x, top: shapeAnchor.y, transform: 'translate(-50%, -100%)' }}
        >
          {SHAPE_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => {
                setShape(opt.value)
                setTool('shape')
                setShowShapeMenu(false)
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                shape === opt.value ? 'bg-[#ff8a3d] text-[#0b1020]' : ui.idle
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* ===================== ПОПОВЕР ФОНОВ (вне дока) ===================== */}
      {showBgMenu && (
        <div
          className={`fixed z-[80] ${panel} p-3 w-72`}
          style={{ left: bgAnchor.x, top: bgAnchor.y, transform: 'translate(-50%, -100%)' }}
        >
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#ea580c] mb-2">
            Фон доски
          </div>

          <div className="grid grid-cols-2 gap-2">
            {BG_OPTIONS.map(opt => {
              const isG = isGreenBg(opt.value)
              return (
                <button
                  key={opt.value}
                  onClick={() => {
                    setBackground(opt.value)
                    setShowBgMenu(false)
                  }}
                  className={`h-12 rounded-xl border-2 text-[11px] font-bold ${
                    isG ? 'text-white' : 'text-slate-700'
                  } ${
                    background === opt.value
                      ? 'border-[#ff8a3d]'
                      : green
                        ? 'border-white/15'
                        : 'border-black/10'
                  }`}
                  style={getBackgroundStyle(opt.value, 9)}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {background !== 'plain' && background !== 'chalk' && (
            <label className="block mt-3">
              <div className={`flex justify-between text-[10px] font-mono mb-1 ${ui.muted}`}>
                <span>ШАГ СЕТКИ</span>
                <span>{gridSpacing}px</span>
              </div>
              <input
                type="range"
                min={18}
                max={64}
                value={gridSpacing}
                onChange={e => setGridSpacing(Number(e.target.value))}
                className="w-full accent-[#ff8a3d]"
              />
            </label>
          )}
        </div>
      )}

      {/* ===================== НИЖНИЙ ДОК — ПЛАШКА ПО ЦЕНТРУ ===================== */}
      <div className="absolute bottom-3 inset-x-0 z-50 px-3 flex justify-center pointer-events-none">
        <div
          className={`${panel} pointer-events-auto w-fit max-w-full px-2 py-1.5 flex flex-nowrap items-center gap-1 overflow-x-auto [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#ff8a3d]/40 [&::-webkit-scrollbar-track]:bg-transparent`}
        >
          {/* задания */}
          <div className={`shrink-0 flex items-center gap-0.5 rounded-xl ${ui.chip} px-1 py-0.5`}>
            <button onClick={() => changeTask(selected - 1)} disabled={selected === 0} className={chipBtn} title="Предыдущее задание">
              <ChevronLeft size={15} />
            </button>
            <span className={`text-[11px] font-mono font-bold px-1 tabular-nums ${ui.text}`}>
              {selected + 1}/{tasks.length}
            </span>
            <button onClick={() => changeTask(selected + 1)} disabled={selected === tasks.length - 1} className={chipBtn} title="Следующее задание">
              <ChevronRight size={15} />
            </button>
          </div>

          {divider}

          {/* страницы */}
          <div className={`shrink-0 flex items-center gap-0.5 rounded-xl ${ui.chip} px-1 py-0.5`}>
            <button onClick={() => switchPage(pageIdx - 1)} disabled={pageIdx === 0} className={chipBtn} title="Предыдущая страница">
              <ChevronLeft size={15} />
            </button>
            <span className={`text-[11px] font-mono font-bold px-1 tabular-nums ${ui.text}`}>
              {pageIdx + 1}/{pages.length}
            </span>
            <button onClick={() => switchPage(pageIdx + 1)} disabled={pageIdx === pages.length - 1} className={chipBtn} title="Следующая страница">
              <ChevronRight size={15} />
            </button>
            <button onClick={addPage} className={chipBtn} title="Создать страницу">
              <Plus size={15} />
            </button>
            <button className={btn(showPages)} onClick={() => setShowPages(v => !v)} title="Список страниц">
              <Layers size={17} />
            </button>
          </div>

          {divider}

          {/* инструменты */}
          <button className={btn(tool === 'pen')} onClick={() => setTool('pen')} title="Карандаш / мел">
            <Pencil size={17} />
          </button>
          <button className={btn(tool === 'eraser')} onClick={() => setTool('eraser')} title="Ластик">
            <Eraser size={17} />
          </button>
          <button className={btn(tool === 'highlighter')} onClick={() => setTool('highlighter')} title="Маркер">
            <Highlighter size={17} />
          </button>
          <button className={btn(tool === 'pointer')} onClick={() => setTool('pointer')} title="Указка">
            <MousePointer2 size={17} />
          </button>
          <button className={btn(tool === 'line')} onClick={() => setTool('line')} title="Прямая линия">
            <Minus size={17} className="rotate-45" />
          </button>

          <button
            ref={shapeBtnRef}
            className={btn(tool === 'shape')}
            onClick={openShapeMenu}
            title="Фигуры"
          >
            {shape === 'rect' ? <Square size={17} /> : <Circle size={17} />}
          </button>

          <button className={btn(tool === 'text')} onClick={() => setTool('text')} title="Текст">
            <Type size={17} />
          </button>

          {divider}

          {/* цвета */}
          <div className="shrink-0 flex items-center gap-1">
            {palette.map(c => (
              <button
                key={c}
                onClick={() => {
                  setColor(c)
                  if (tool === 'eraser' || tool === 'pointer') setTool('pen')
                }}
                className={`w-5 h-5 rounded-full border-2 transition ${
                  color === c ? 'border-[#ff8a3d] scale-110' : green ? 'border-white/25' : 'border-black/15'
                }`}
                style={{ backgroundColor: c }}
                title={`Цвет ${c}`}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={e => setColor(e.target.value)}
              className={`w-6 h-6 rounded-lg bg-transparent border cursor-pointer ${
                green ? 'border-white/25' : 'border-black/15'
              }`}
              title="Свой цвет"
            />
          </div>

          {divider}

          {/* толщина линии */}
          <div className="shrink-0 flex items-center gap-0.5">
            {LINE_WIDTHS.map(w => (
              <button
                key={w}
                onClick={() => {
                  setLineWidth(w)
                  if (tool === 'eraser') setTool('pen')
                }}
                className={`w-7 h-7 rounded-xl grid place-items-center ${
                  lineWidth === w && tool !== 'eraser' ? 'bg-[#ff8a3d]/25 text-[#ea580c]' : ui.idle
                }`}
                title={`Линия ${w}px`}
              >
                <span className="rounded-full bg-current" style={{ width: w + 3, height: w + 3 }} />
              </button>
            ))}
          </div>

          {divider}

          {/* размер ластика */}
          <div className="shrink-0 flex items-center gap-0.5">
            {ERASER_SIZES.map(size => (
              <button
                key={size}
                onClick={() => {
                  setEraserSize(size)
                  setTool('eraser')
                }}
                className={`w-7 h-7 rounded-xl grid place-items-center ${
                  eraserSize === size && tool === 'eraser' ? 'bg-[#ff8a3d]/25' : ui.idle
                }`}
                title={`Ластик ${size}px`}
              >
                <span
                  className={`rounded-full border ${green ? 'border-white/60' : 'border-slate-500'}`}
                  style={{ width: Math.min(18, size / 2.6), height: Math.min(18, size / 2.6) }}
                />
              </button>
            ))}
          </div>

          {divider}

          {/* фоны */}
          <button
            ref={bgBtnRef}
            className={btn(showBgMenu)}
            onClick={openBgMenu}
            title="Фоны доски"
          >
            <Grid3X3 size={17} />
          </button>

          {divider}

          {/* история */}
          <button className={`${btn(false)} disabled:opacity-25`} onClick={undo} disabled={!canUndo} title="Отменить (Ctrl+Z)">
            <Undo2 size={17} />
          </button>
          <button className={`${btn(false)} disabled:opacity-25`} onClick={redo} disabled={!canRedo} title="Повторить (Ctrl+Y)">
            <Redo2 size={17} />
          </button>
          <button
            className={`shrink-0 p-1.5 rounded-xl transition ${ui.bad} hover:bg-[#f43f5e]/15`}
            onClick={clearBoard}
            title="Очистить страницу"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
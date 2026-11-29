import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Loader2, Save, type LucideIcon } from 'lucide-react'

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ')

export const inputCls =
  'w-full rounded-xl border border-[#e0e6f2] bg-white px-3.5 py-2.5 text-sm text-[#1a1f2e] placeholder-[#a8b3c9] outline-none transition focus:border-[#ff7a00] focus:ring-4 focus:ring-[#ff7a00]/15'

export function Card({ icon: Icon, title, subtitle, tone = '#ff7a00', children }: {
  icon: LucideIcon; title: string; subtitle?: string; tone?: string; children: ReactNode
}) {
  return (
    <section className="admin-rise relative overflow-hidden rounded-3xl border border-[#e7ecf6] bg-white/85 backdrop-blur-xl shadow-[0_18px_50px_-20px_rgba(26,31,46,0.18)]">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${tone}, ${tone}00)` }} />
      <header className="flex items-start gap-4 px-6 pt-6 pb-4 sm:px-8">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white"
          style={{ background: `linear-gradient(135deg, ${tone}, ${tone}cc)`, boxShadow: `0 10px 24px -10px ${tone}99` }}>
          <Icon size={20} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold tracking-tight text-[#1a1f2e]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-[#6b7a99]">{subtitle}</p>}
        </div>
      </header>
      <div className="px-6 pb-6 sm:px-8 sm:pb-8">{children}</div>
    </section>
  )
}

export function Toggle({ checked, onChange, label, hint, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx('group flex w-full items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition',
        checked ? 'border-[#ffd9b8] bg-[#fff6ee]' : 'border-[#e7ecf6] bg-white hover:border-[#d5dcea]',
        disabled && 'pointer-events-none opacity-50')}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[#1a1f2e]">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-[#6b7a99]">{hint}</span>}
      </span>
      <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300',
        checked ? 'bg-gradient-to-r from-[#ff7a00] to-[#ff5400]' : 'bg-[#d7ddea]')}>
        <span className={cx('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300', checked && 'translate-x-5')} />
      </span>
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6b7a99]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#93a9d1]">{hint}</span>}
    </label>
  )
}

export function SaveButton({ busy, onClick, label = 'Сохранить' }: { busy: boolean; onClick: () => void; label?: string }) {
  const [flash, setFlash] = useState(false)
  const prev = useRef(busy)
  useEffect(() => {
    if (prev.current && !busy) {
      setFlash(true)
      const t = setTimeout(() => setFlash(false), 1800)
      prev.current = busy
      return () => clearTimeout(t)
    }
    prev.current = busy
  }, [busy])
  return (
    <button type="button" onClick={onClick} disabled={busy}
      className={cx('inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition',
        'bg-gradient-to-r from-[#ff7a00] to-[#ff5400] shadow-[0_12px_28px_-12px_rgba(255,122,0,0.8)]',
        'hover:brightness-110 active:scale-[0.97] disabled:opacity-60')}>
      {busy ? <Loader2 size={16} className="animate-spin" /> : flash ? <Check size={16} /> : <Save size={16} />}
      {busy ? 'Сохраняю…' : flash ? 'Сохранено' : label}
    </button>
  )
}

export function GhostButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="inline-flex items-center gap-2 rounded-xl border border-[#d5dcea] bg-transparent px-4 py-2.5 text-sm font-semibold text-[#6b7a99] transition hover:border-[#ff7a00] hover:text-[#ff7a00] active:scale-[0.97] disabled:opacity-50">
      {children}
    </button>
  )
}
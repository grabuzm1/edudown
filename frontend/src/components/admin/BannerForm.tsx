import { Link2, Megaphone } from 'lucide-react'
import type { AdminSettings } from '../../adminApi'
import { Card, Field, SaveButton, Toggle, cx, inputCls } from './ui'

const SWATCHES = ['#ff7a00', '#16a34a', '#4f7dff', '#ef4444']

export default function BannerForm({ value, onChange, onSave, busy }: {
  value: AdminSettings
  onChange: (patch: Partial<AdminSettings>) => void
  onSave: () => void
  busy: boolean
}) {
  const solid = !value.banner_transparent
  return (
    <Card icon={Megaphone} title="Баннер на главной" subtitle="Плашка, которую видят все на главной странице" tone="#4f7dff">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Toggle checked={value.banner_enabled} onChange={v => onChange({ banner_enabled: v })}
            label="Показывать баннер" hint="Выключено — плашка скрыта со всех страниц" />
          <Toggle checked={value.banner_transparent} onChange={v => onChange({ banner_transparent: v })}
            label="Прозрачный фон" hint="Стеклянный фон вместо выбранного цвета" disabled={!value.banner_enabled} />
          <Toggle checked={value.banner_clickable} onChange={v => onChange({ banner_clickable: v })}
            label="Кликабельный" hint="Баннер работает как ссылка" disabled={!value.banner_enabled} />
          <Field label="Ссылка" hint="Куда ведёт баннер, если он кликабельный">
            <div className="relative">
              <Link2 size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#a8b3c9]" />
              <input className={cx(inputCls, 'pl-9')} value={value.banner_link} disabled={!value.banner_clickable}
                onChange={e => onChange({ banner_link: e.target.value })} placeholder="/updates" />
            </div>
          </Field>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_92px] gap-3">
            <Field label="Заголовок">
              <input className={inputCls} value={value.banner_title} onChange={e => onChange({ banner_title: e.target.value })} placeholder="Плановые работы" />
            </Field>
            <Field label="Смайлик">
              <input className={cx(inputCls, 'text-center text-lg')} maxLength={2} value={value.banner_emoji}
                onChange={e => onChange({ banner_emoji: e.target.value })} placeholder="🛠️" />
            </Field>
          </div>
          <Field label="Текст">
            <textarea className={cx(inputCls, 'min-h-[84px] resize-y')} value={value.banner_text}
              onChange={e => onChange({ banner_text: e.target.value })} placeholder="Короткое объявление для учеников и учителей" />
          </Field>
          <Field label="Цвет фона" hint={solid ? 'Используется, когда прозрачный фон выключен' : 'Сейчас фон стеклянный — цвет не применяется'}>
            <div className={cx('flex items-center gap-2', !solid && 'opacity-40 pointer-events-none')}>
              <input type="color" value={value.banner_bg} onChange={e => onChange({ banner_bg: e.target.value })}
                className="h-10 w-14 cursor-pointer rounded-xl border border-[#e0e6f2] bg-white p-1" />
              <code className="rounded-lg bg-[#f4f6fb] px-2 py-1 text-xs font-bold text-[#6b7a99]">{value.banner_bg}</code>
              <div className="ml-auto flex gap-1.5">
                {SWATCHES.map(c => (
                  <button key={c} type="button" title={c} onClick={() => onChange({ banner_bg: c })}
                    className={cx('h-8 w-8 rounded-lg border-2 transition hover:scale-110',
                      value.banner_bg.toLowerCase() === c ? 'border-[#1a1f2e]' : 'border-white shadow')}
                    style={{ background: c }} />
                ))}
              </div>
            </div>
          </Field>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-[#e7ecf6] bg-[#f4f6fb] p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#6b7a99]">Предпросмотр на главной</p>
        {value.banner_enabled ? (
          <div className={cx('flex items-start gap-3 rounded-2xl p-4 transition', value.banner_clickable && 'cursor-pointer hover:brightness-105')}
            style={value.banner_transparent
              ? { background: 'rgba(255,255,255,0.65)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.9)', boxShadow: '0 10px 30px -12px rgba(26,31,46,0.18)' }
              : { background: value.banner_bg, boxShadow: `0 12px 30px -12px ${value.banner_bg}aa` }}>
            <span className="text-xl leading-none">{value.banner_emoji || '📣'}</span>
            <div className="min-w-0 text-sm">
              <div className="font-bold" style={{ color: value.banner_transparent ? '#1a1f2e' : '#ffffff' }}>
                {value.banner_title || 'Заголовок баннера'}
              </div>
              <p className="mt-1" style={{ color: value.banner_transparent ? '#6b7a99' : 'rgba(255,255,255,0.88)' }}>
                {value.banner_text || 'Текст баннера появится здесь.'}
              </p>
              {value.banner_clickable && (
                <span className="mt-1 inline-block text-xs font-semibold underline" style={{ color: value.banner_transparent ? '#ff7a00' : '#ffffff' }}>
                  {value.banner_link || '/updates'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#d5dcea] p-6 text-center text-sm text-[#93a9d1]">
            Баннер выключен — на главной ничего не показывается
          </div>
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <SaveButton busy={busy} onClick={onSave} />
      </div>
    </Card>
  )
}
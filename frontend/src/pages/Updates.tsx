import { Link } from 'react-router-dom'
import { Newspaper } from 'lucide-react'
import { getAllUpdates } from './UpdateDetail'

export default function Updates() {
  const items = getAllUpdates()

  return (
    <div className="rise max-w-3xl mx-auto space-y-6 py-6">
      {/* Заголовок */}
      <div className="border-b border-[#e2e8f0] pb-6 mb-8">
        <h2 className="text-3xl font-extrabold flex items-center gap-2 text-[#1a1f2e]">
          <Newspaper size={26} className="text-[#ff7a00]" /> Что нового
        </h2>
        <p className="text-sm text-[#6b7a99] mt-1">История обновлений платформы EduDown Pro. Нажми на карточку, чтобы подробнее.</p>
      </div>

      {/* Плашки обновлений — кликабельные */}
      <div className="space-y-5">
        {items.map(it => (
          <Link
            key={it.slug}
            to={`/updates/${it.slug}`}
            className="block bg-white rounded-2xl p-6 border border-[#e2e8f0] shadow-sm transition-all hover:border-[#ff7a00]/50 hover:shadow-lg hover:shadow-[#ff7a00]/5 hover:-translate-y-0.5"
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#ff7a00]/10 border border-[#ff7a00]/20 flex items-center justify-center flex-shrink-0 text-[#ff7a00]">
                  <it.icon size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-[#1a1f2e] leading-tight">{it.title}</h3>
                  <div className="text-xs font-mono text-[#6b7a99] mt-0.5">{it.date}</div>
                </div>
              </div>
              {it.badge && (
                <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-md border ${
                  it.badge === 'new' ? 'bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/30' :
                  'bg-[#f1f5f9] text-[#6b7a99] border-[#e2e8f0]'
                }`}>
                  {it.badge === 'new' ? 'New' : 'Tech'}
                </span>
              )}
            </div>
            <p className="text-sm text-[#4a5568] leading-relaxed pl-[52px]">{it.summary}</p>
            <span className="pl-[52px] mt-2 inline-block text-xs font-semibold text-[#ff7a00]">Подробнее →</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
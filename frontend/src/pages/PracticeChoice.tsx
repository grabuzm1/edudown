import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Calculator, Code2 } from 'lucide-react'

export default function PracticeChoice() {
  const nav = useNavigate()

  return (
    <div className="rise min-h-[70vh] flex items-center justify-center">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-extrabold">Тренировка</h2>
          <p className="text-sm text-[#93a9d1]">Выбери предмет — решай задачи без урока и оценок</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {/* Python */}
          <button
            onClick={() => nav('/practice/python')}
            className="glass rounded-2xl p-6 flex flex-col items-center gap-4 text-center transition hover:border-[#4f7dff] hover:shadow-lg hover:shadow-[#4f7dff]/10 group"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#4f7dff]/10 border border-[#4f7dff]/20 flex items-center justify-center text-[#4f7dff] group-hover:scale-110 transition">
              <Code2 size={28} />
            </div>
            <div>
              <h3 className="font-bold text-lg">Информатика</h3>
              <p className="text-xs text-[#93a9d1] mt-1">Python · песочница · AI-проверка кода</p>
            </div>
            <span className="neon px-4 py-2 rounded-xl text-xs font-semibold">Начать →</span>
          </button>

          {/* Математика */}
          <button
            onClick={() => nav('/practice/math')}
            className="glass rounded-2xl p-6 flex flex-col items-center gap-4 text-center transition hover:border-violet-500 hover:shadow-lg hover:shadow-violet-500/10 group"
          >
            <div className="w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-500 group-hover:scale-110 transition">
              <Calculator size={28} />
            </div>
            <div>
              <h3 className="font-bold text-lg">Математика</h3>
              <p className="text-xs text-[#93a9d1] mt-1">Алгебра · геометрия · доска OpenBoard</p>
            </div>
            <span className="px-4 py-2 rounded-xl text-xs font-semibold bg-violet-600 text-white hover:bg-violet-500 transition">Начать →</span>
          </button>
        </div>

        <button className="ghost w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-1" onClick={() => nav('/')}>
          <ArrowLeft size={12} /> На главную
        </button>
      </div>
    </div>
  )
}
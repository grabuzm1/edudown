import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Archive, BookOpen, Loader2, LogOut, Moon, Settings, Sun, Users } from 'lucide-react'
import { teacherApi, errText } from '../api'
import { useToast } from '../context/ToastContext'
import { useTheme } from '../context/ThemeContext'

export default function TeacherPanel() {
  const nav = useNavigate()
  const toast = useToast()
  const { theme, toggle } = useTheme()
  const [name, setName] = useState(localStorage.getItem('teacher_name') || 'Учитель')
  const [needsLogin, setNeedsLogin] = useState(false)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sName, setSName] = useState('')
  const [sLogin, setSLogin] = useState('')
  const [sPass, setSPass] = useState('')
  const [sPass2, setSPass2] = useState('')
  const [sBusy, setSBusy] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem('teacher_token')) { nav('/login'); return }
    teacherApi.me().then(me => {
      setName(me.full_name)
      localStorage.setItem('teacher_name', me.full_name)
      setSName(me.full_name)
      setSLogin(me.login || '')
      setNeedsLogin(me.needs_login)
    }).catch(() => {})
  }, [])

  const logout = () => {
    localStorage.removeItem('teacher_token')
    localStorage.removeItem('teacher_name')
    localStorage.removeItem('is_admin')
    nav('/')
  }

  const saveAccount = async () => {
    if (sPass && sPass !== sPass2) { toast('Пароли не совпадают', 'err'); return }
    if (sPass && sPass.length < 4) { toast('Пароль минимум 4 символа', 'err'); return }
    setSBusy(true)
    try {
      await teacherApi.updateAccount({ full_name: sName, login: sLogin || undefined, password: sPass || undefined })
      localStorage.setItem('teacher_name', sName)
      setName(sName)
      toast('Настройки сохранены')
      setSettingsOpen(false)
      setNeedsLogin(false)
      setSPass('')
      setSPass2('')
    } catch (e) { toast(errText(e), 'err') } finally { setSBusy(false) }
  }

  const tabCls = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition ${isActive ? 'bg-[rgba(79,125,255,.28)] text-white' : 'ghost'}`

  return (
    <div className="rise space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold">Панель учителя</h2>
          <p className="text-sm text-[#93a9d1]">{name}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="ghost p-2 rounded-xl" onClick={toggle} title={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}>
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
          <button className="ghost p-2 rounded-xl" onClick={() => setSettingsOpen(true)} title="Настройки аккаунта">
            <Settings size={15} />
          </button>
          <button className="ghost px-3 py-2 rounded-xl text-xs flex items-center gap-1" onClick={logout}>
            <LogOut size={13} /> Выйти
          </button>
        </div>
      </div>

      {needsLogin && (
        <div className="glass rounded-2xl p-4 flex items-center gap-3" style={{ borderLeft: '4px solid #fbbf24' }}>
          <span className="text-xl">⚠️</span>
          <div className="text-sm flex-1">У вас нет логина — задайте его в настройках аккаунта, чтобы входить без почты.</div>
          <button className="neon px-3 py-1.5 rounded-lg text-xs" onClick={() => setSettingsOpen(true)}>Задать логин</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <NavLink to="lessons" className={tabCls}><BookOpen size={15} /> Уроки</NavLink>
        <NavLink to="classes" className={tabCls}><Users size={15} /> Классы</NavLink>
        <NavLink to="archive" className={tabCls}><Archive size={15} /> Архив</NavLink>
      </div>

      <Outlet />

      {settingsOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setSettingsOpen(false)}>
          <div className="glass pop rounded-2xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
            <h4 className="text-lg font-bold">Настройки аккаунта</h4>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">ФИО</label>
              <input className="field" value={sName} onChange={e => setSName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Логин</label>
              <input className="field" value={sLogin} onChange={e => setSLogin(e.target.value)} placeholder="латиница, мин. 3 символа" />
            </div>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Новый пароль</label>
              <input className="field" type="password" value={sPass} onChange={e => setSPass(e.target.value)} placeholder="оставь пустым, если не меняешь" />
            </div>
            <div>
              <label className="text-xs text-[#93a9d1] mb-1 block">Повтори пароль</label>
              <input className="field" type="password" value={sPass2} onChange={e => setSPass2(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <button className="ghost flex-1 py-2.5 rounded-xl" onClick={() => setSettingsOpen(false)}>Отмена</button>
              <button className="neon flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2" onClick={saveAccount} disabled={sBusy}>
                {sBusy ? <Loader2 size={15} className="animate-spin" /> : null} {sBusy ? 'Сохраняю…' : 'Сохранить'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

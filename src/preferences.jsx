import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { all, groups } from './registry'
export const defaults = ['data', 'diff', 'mock']
const themes = { system: ['跟随系统', Monitor], light: ['浅色', Sun], dark: ['深色', Moon] }
const valid = {
  theme: (k) => Object.hasOwn(themes, k),
  shortcuts: (ids) =>
    Array.isArray(ids) && ids.length === 3 && new Set(ids).size === 3 && ids.every((k) => all.includes(k)),
  compact: (v) => typeof v === 'boolean',
  expanded: (n) => groups.some(([name]) => name === n) || n === '',
  stars: (ids) => Array.isArray(ids) && ids.every((k) => all.includes(k)),
}
export function usePreference(name, fallback) {
  const key = 'personal-' + name
  const [value, set] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (valid[name](saved)) return saved
    } catch {
      /* Private browsing can disable storage. */
    }
    return fallback
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* Keep this tab usable. */
    }
  }, [value])
  return [value, set]
}
export function useTheme() {
  const [theme, setTheme] = usePreference('theme', 'system')
  useEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.className = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
    }
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])
  return { theme, setTheme }
}
export function ThemePicker({ theme, setTheme }) {
  const [title, Icon] = themes[theme]
  return (
    <label className="theme-picker" title={'外观 · ' + title}>
      <Icon size={17} />
      <span>{title}</span>
      <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="外观">
        {Object.entries(themes).map(([key, [label]]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}

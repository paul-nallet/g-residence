import { Monitor, Moon, Sun } from 'lucide-react'
import { Selector } from '@astryxdesign/core/Selector'

export type ThemeMode = 'light' | 'dark' | 'system'

const themeIcons = { light: Sun, dark: Moon, system: Monitor }

export function ThemeSelector({ mode, onChange }: { mode: ThemeMode; onChange: (mode: ThemeMode) => void }) {
  return (
    <Selector
      label="Thème"
      isLabelHidden
      variant="ghost"
      presentation="adaptive"
      value={mode}
      startIcon={themeIcons[mode]}
      options={[
        { value: 'light', label: 'Clair', icon: Sun },
        { value: 'dark', label: 'Sombre', icon: Moon },
        { value: 'system', label: 'Système', icon: Monitor },
      ]}
      onChange={value => {
        if (value === 'light' || value === 'dark' || value === 'system') onChange(value)
      }}
    />
  )
}

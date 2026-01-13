import { useState, useEffect, useCallback } from 'react'
import { Settings, Keyboard, Lock, Plus, X, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Settings as SettingsType } from '@/types/clipboard'

type SettingsSection = 'general' | 'shortcuts' | 'secret'

const TIMEOUT_OPTIONS = [
  { value: 60000, label: '1 min' },
  { value: 300000, label: '5 min' },
  { value: 900000, label: '15 min' },
  { value: 1800000, label: '30 min' },
  { value: 3600000, label: '1 hour' },
]

const POLLING_OPTIONS = [
  { value: 500, label: '0.5s' },
  { value: 1000, label: '1s' },
  { value: 2000, label: '2s' },
]

export function SettingsPanel() {
  const [activeSection, setActiveSection] = useState<SettingsSection>('general')
  const [settings, setSettings] = useState<SettingsType | null>(null)
  const [newApp, setNewApp] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')

  useEffect(() => {
    const loadSettings = async () => {
      const [settingsData, themeData] = await Promise.all([
        window.ipcRenderer.invoke('settings:get'),
        window.ipcRenderer.invoke('app:get-theme'),
      ])
      setSettings(settingsData)
      setTheme(themeData)
    }
    loadSettings()
  }, [])

  const updateSettings = useCallback(
    async (updates: Partial<SettingsType>) => {
      if (!settings) return
      const newSettings = await window.ipcRenderer.invoke(
        'settings:update',
        updates
      )
      setSettings(newSettings)
    },
    [settings]
  )

  const addAutoDetectApp = useCallback(() => {
    if (!newApp.trim() || !settings) return
    const apps = [...settings.secretModeAutoDetectApps, newApp.trim()]
    updateSettings({ secretModeAutoDetectApps: apps })
    setNewApp('')
  }, [newApp, settings, updateSettings])

  const removeAutoDetectApp = useCallback(
    (app: string) => {
      if (!settings) return
      const apps = settings.secretModeAutoDetectApps.filter((a) => a !== app)
      updateSettings({ secretModeAutoDetectApps: apps })
    },
    [settings, updateSettings]
  )

  if (!settings) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    )
  }

  const sections = [
    { id: 'general' as const, label: 'General', icon: Settings },
    { id: 'shortcuts' as const, label: 'Shortcuts', icon: Keyboard },
    { id: 'secret' as const, label: 'Secret Mode', icon: Lock },
  ]

  const isDark = theme === 'dark'

  return (
    <div
      className={cn(
        'h-screen flex font-[-apple-system,BlinkMacSystemFont,sans-serif]',
        isDark ? 'dark bg-transparent' : 'bg-transparent'
      )}
    >
      {/* Sidebar */}
      <div
        className={cn(
          'w-[200px] flex-shrink-0 border-r',
          isDark ? 'bg-black/20 border-white/10' : 'bg-black/5 border-black/10'
        )}
      >
        {/* Traffic light area spacing */}
        <div className="h-[52px]" />

        <nav className="px-3 space-y-0.5">
          {sections.map((section) => {
            const Icon = section.icon
            const isActive = activeSection === section.id
            return (
              <button
                key={section.id}
                onClick={() => setActiveSection(section.id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] transition-colors',
                  isActive
                    ? isDark
                      ? 'bg-white/15 text-white'
                      : 'bg-black/10 text-black'
                    : isDark
                      ? 'text-white/80 hover:bg-white/10'
                      : 'text-black/80 hover:bg-black/5'
                )}
              >
                <Icon className="w-4 h-4 opacity-70" />
                {section.label}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Title bar drag area */}
        <div className="h-[52px] app-drag-region" />

        <div className="px-8 pb-8 max-w-[480px]">
          {activeSection === 'general' && (
            <GeneralSettings
              settings={settings}
              onUpdate={updateSettings}
              isDark={isDark}
            />
          )}
          {activeSection === 'shortcuts' && (
            <ShortcutSettings
              settings={settings}
              onUpdate={updateSettings}
              isDark={isDark}
            />
          )}
          {activeSection === 'secret' && (
            <SecretSettings
              settings={settings}
              onUpdate={updateSettings}
              newApp={newApp}
              setNewApp={setNewApp}
              onAddApp={addAutoDetectApp}
              onRemoveApp={removeAutoDetectApp}
              isDark={isDark}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function GeneralSettings({
  settings,
  onUpdate,
  isDark,
}: {
  settings: SettingsType
  onUpdate: (updates: Partial<SettingsType>) => void
  isDark: boolean
}) {
  return (
    <div className="space-y-6">
      <h1
        className={cn(
          'text-xl font-semibold',
          isDark ? 'text-white' : 'text-black'
        )}
      >
        General
      </h1>

      <div className="space-y-4">
        <SettingRow
          label="Polling Interval"
          description="How often to check clipboard"
          isDark={isDark}
        >
          <Select
            value={settings.pollingInterval}
            onChange={(v) => onUpdate({ pollingInterval: v })}
            options={POLLING_OPTIONS}
            isDark={isDark}
          />
        </SettingRow>

        <SettingRow
          label="History Limit"
          description="Maximum clipboard items to store"
          isDark={isDark}
        >
          <input
            type="number"
            min={50}
            max={1000}
            value={settings.maxHistoryItems}
            onChange={(e) =>
              onUpdate({ maxHistoryItems: Number(e.target.value) })
            }
            className={cn(
              'w-20 px-2.5 py-1 rounded-md text-[13px] text-right',
              'border outline-none transition-colors',
              isDark
                ? 'bg-white/10 border-white/10 text-white focus:border-white/30'
                : 'bg-white border-black/10 text-black focus:border-black/30'
            )}
          />
        </SettingRow>
      </div>
    </div>
  )
}

function ShortcutSettings({
  settings,
  onUpdate,
  isDark,
}: {
  settings: SettingsType
  onUpdate: (updates: Partial<SettingsType>) => void
  isDark: boolean
}) {
  return (
    <div className="space-y-6">
      <h1
        className={cn(
          'text-xl font-semibold',
          isDark ? 'text-white' : 'text-black'
        )}
      >
        Shortcuts
      </h1>

      <div className="space-y-4">
        <SettingRow
          label="Open Panel"
          description="Show clipboard history"
          isDark={isDark}
        >
          <input
            type="text"
            value={settings.globalShortcut}
            onChange={(e) => onUpdate({ globalShortcut: e.target.value })}
            placeholder="CommandOrControl+Shift+V"
            className={cn(
              'w-44 px-2.5 py-1 rounded-md text-[13px] font-mono',
              'border outline-none transition-colors',
              isDark
                ? 'bg-white/10 border-white/10 text-white placeholder-white/30 focus:border-white/30'
                : 'bg-white border-black/10 text-black placeholder-black/30 focus:border-black/30'
            )}
          />
        </SettingRow>
      </div>

      <div
        className={cn(
          'p-4 rounded-lg text-[13px]',
          isDark ? 'bg-white/5' : 'bg-black/5'
        )}
      >
        <p
          className={cn(
            'font-medium mb-3',
            isDark ? 'text-white/70' : 'text-black/70'
          )}
        >
          Panel Shortcuts
        </p>
        <div
          className={cn(
            'grid grid-cols-2 gap-x-6 gap-y-2 text-[12px]',
            isDark ? 'text-white/50' : 'text-black/50'
          )}
        >
          <ShortcutItem keys={['←', '→']} action="Navigate" isDark={isDark} />
          <ShortcutItem keys={['1-9']} action="Quick select" isDark={isDark} />
          <ShortcutItem keys={['Enter']} action="Paste" isDark={isDark} />
          <ShortcutItem keys={['⌘F']} action="Search" isDark={isDark} />
          <ShortcutItem keys={['P']} action="Pin" isDark={isDark} />
          <ShortcutItem keys={['S']} action="Secret" isDark={isDark} />
          <ShortcutItem keys={['↓']} action="Secret mode" isDark={isDark} />
          <ShortcutItem keys={['↑']} action="Normal mode" isDark={isDark} />
        </div>
      </div>
    </div>
  )
}

function ShortcutItem({
  keys,
  action,
  isDark,
}: {
  keys: string[]
  action: string
  isDark: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex gap-0.5">
        {keys.map((key) => (
          <kbd
            key={key}
            className={cn(
              'px-1.5 py-0.5 rounded text-[11px] font-medium',
              isDark ? 'bg-white/10' : 'bg-black/10'
            )}
          >
            {key}
          </kbd>
        ))}
      </span>
      <span>{action}</span>
    </div>
  )
}

function SecretSettings({
  settings,
  onUpdate,
  newApp,
  setNewApp,
  onAddApp,
  onRemoveApp,
  isDark,
}: {
  settings: SettingsType
  onUpdate: (updates: Partial<SettingsType>) => void
  newApp: string
  setNewApp: (value: string) => void
  onAddApp: () => void
  onRemoveApp: (app: string) => void
  isDark: boolean
}) {
  return (
    <div className="space-y-6">
      <h1
        className={cn(
          'text-xl font-semibold',
          isDark ? 'text-white' : 'text-black'
        )}
      >
        Secret Mode
      </h1>

      <div className="space-y-4">
        <SettingRow
          label="Session Timeout"
          description="Time before re-authentication required"
          isDark={isDark}
        >
          <Select
            value={settings.secretModeSessionTimeout}
            onChange={(v) => onUpdate({ secretModeSessionTimeout: v })}
            options={TIMEOUT_OPTIONS}
            isDark={isDark}
          />
        </SettingRow>
      </div>

      {/* Auto-detect apps */}
      <div className="space-y-3">
        <div>
          <p
            className={cn(
              'text-[13px] font-medium',
              isDark ? 'text-white' : 'text-black'
            )}
          >
            Auto-detect Apps
          </p>
          <p
            className={cn(
              'text-[12px] mt-0.5',
              isDark ? 'text-white/50' : 'text-black/50'
            )}
          >
            Content copied from these apps will be marked as secret
          </p>
        </div>

        <div
          className={cn(
            'rounded-lg border overflow-hidden',
            isDark ? 'border-white/10' : 'border-black/10'
          )}
        >
          {settings.secretModeAutoDetectApps.length === 0 && (
            <div
              className={cn(
                'px-3 py-4 text-center text-[13px]',
                isDark ? 'text-white/30' : 'text-black/30'
              )}
            >
              No apps configured
            </div>
          )}

          {settings.secretModeAutoDetectApps.map((app, index) => (
            <div
              key={app}
              className={cn(
                'flex items-center justify-between px-3 py-2',
                index !== 0 &&
                  (isDark
                    ? 'border-t border-white/5'
                    : 'border-t border-black/5'),
                isDark ? 'bg-white/5' : 'bg-white'
              )}
            >
              <span
                className={cn(
                  'text-[13px]',
                  isDark ? 'text-white' : 'text-black'
                )}
              >
                {app}
              </span>
              <button
                onClick={() => onRemoveApp(app)}
                className={cn(
                  'p-1 rounded transition-colors',
                  isDark
                    ? 'hover:bg-white/10 text-white/40 hover:text-red-400'
                    : 'hover:bg-black/5 text-black/40 hover:text-red-500'
                )}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {/* Add new app */}
          <div
            className={cn(
              'flex items-center gap-2 px-3 py-2',
              settings.secretModeAutoDetectApps.length > 0 &&
                (isDark ? 'border-t border-white/5' : 'border-t border-black/5')
            )}
          >
            <input
              type="text"
              value={newApp}
              onChange={(e) => setNewApp(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onAddApp()}
              placeholder="App name..."
              className={cn(
                'flex-1 px-2.5 py-1 rounded-md text-[13px]',
                'border outline-none transition-colors',
                isDark
                  ? 'bg-white/5 border-white/10 text-white placeholder-white/30 focus:border-white/20'
                  : 'bg-black/5 border-black/10 text-black placeholder-black/30 focus:border-black/20'
              )}
            />
            <button
              onClick={onAddApp}
              disabled={!newApp.trim()}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                newApp.trim()
                  ? 'bg-blue-500 text-white hover:bg-blue-600'
                  : isDark
                    ? 'bg-white/5 text-white/20 cursor-not-allowed'
                    : 'bg-black/5 text-black/20 cursor-not-allowed'
              )}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function SettingRow({
  label,
  description,
  children,
  isDark,
}: {
  label: string
  description: string
  children: React.ReactNode
  isDark: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            'text-[13px] font-medium',
            isDark ? 'text-white' : 'text-black'
          )}
        >
          {label}
        </p>
        <p
          className={cn(
            'text-[12px]',
            isDark ? 'text-white/50' : 'text-black/50'
          )}
        >
          {description}
        </p>
      </div>
      {children}
    </div>
  )
}

function Select({
  value,
  onChange,
  options,
  isDark,
}: {
  value: number
  onChange: (value: number) => void
  options: { value: number; label: string }[]
  isDark: boolean
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn(
          'pl-2.5 pr-7 py-1 rounded-md text-[13px] cursor-pointer appearance-none',
          'border outline-none transition-colors',
          isDark
            ? 'bg-white/10 border-white/10 text-white focus:border-white/30'
            : 'bg-white border-black/10 text-black focus:border-black/30'
        )}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className={cn(
          'absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none',
          isDark ? 'text-white/50' : 'text-black/50'
        )}
      />
    </div>
  )
}

import { BrowserWindow, screen, app } from 'electron'
import path from 'node:path'
import {
  UiohookKey,
  uIOhook,
  type UiohookKeyboardEvent,
  type UiohookMouseEvent,
} from 'uiohook-napi'
import liquidGlass from 'electron-liquid-glass'

let panelWindow: BrowserWindow | null = null
let glassId: number | null = null
let inputHookStarted = false
let inputHookListening = false
let onBlurCallback: (() => void) | null = null

const PANEL_KEYCODES = new Set<number>([
  UiohookKey.ArrowLeft,
  UiohookKey.ArrowRight,
  UiohookKey.ArrowUp,
  UiohookKey.ArrowDown,
  UiohookKey.Enter,
  UiohookKey.Escape,
  UiohookKey.Ctrl,
  UiohookKey.CtrlRight,
  UiohookKey.Alt,
  UiohookKey.AltRight,
  UiohookKey.Shift,
  UiohookKey.ShiftRight,
  UiohookKey.Meta,
  UiohookKey.MetaRight,
  UiohookKey['1'],
  UiohookKey['2'],
  UiohookKey['3'],
  UiohookKey['4'],
  UiohookKey['5'],
  UiohookKey['6'],
  UiohookKey['7'],
  UiohookKey['8'],
  UiohookKey['9'],
  // パネル操作用キー
  UiohookKey.P, // ピン留め
  UiohookKey.S, // シークレット
  UiohookKey.Space, // コピー
  // グローバルショートカット (F1がデフォルト)
  UiohookKey.F1,
  UiohookKey.F2,
  UiohookKey.F3,
  UiohookKey.F4,
  UiohookKey.F5,
  UiohookKey.F6,
  UiohookKey.F7,
  UiohookKey.F8,
  UiohookKey.F9,
  UiohookKey.F10,
  UiohookKey.F11,
  UiohookKey.F12,
])

function isPanelShortcutKey(event: UiohookKeyboardEvent): boolean {
  if (PANEL_KEYCODES.has(event.keycode)) {
    return true
  }

  if ((event.metaKey || event.ctrlKey) && event.keycode === UiohookKey.F) {
    return true
  }

  return false
}

const handleGlobalKey = (event: UiohookKeyboardEvent): void => {
  if (!inputHookListening) return
  if (!panelWindow || panelWindow.isDestroyed() || !panelWindow.isVisible()) return

  // 任意のキーが押された時、Cmdキー（Meta/Ctrl）の状態をReactアプリに送信
  const isCmdPressed = event.metaKey || event.ctrlKey
  try {
    panelWindow.webContents.send('cmd-state-changed', isCmdPressed)
  } catch {
    // ウィンドウが閉じられた場合は無視
  }

  if (panelWindow.isFocused() || panelWindow.webContents.isFocused()) return
  if (isPanelShortcutKey(event)) return
  if (onBlurCallback) {
    onBlurCallback()
  }
}

const handleGlobalMouse = (event: UiohookMouseEvent): void => {
  if (!inputHookListening) return
  if (!panelWindow || panelWindow.isDestroyed() || !panelWindow.isVisible()) return

  const bounds = panelWindow.getBounds()
  const withinX = event.x >= bounds.x && event.x <= bounds.x + bounds.width
  const withinY = event.y >= bounds.y && event.y <= bounds.y + bounds.height

  if (withinX && withinY) {
    return
  }

  if (onBlurCallback) {
    onBlurCallback()
  }
}

// keyupハンドラを追加（Cmdキーの解放を検知）
const handleGlobalKeyUp = (event: UiohookKeyboardEvent): void => {
  if (!inputHookListening) return
  if (!panelWindow || panelWindow.isDestroyed() || !panelWindow.isVisible()) return

  // 任意のキーが離された時、Cmdキー（Meta/Ctrl）の状態をReactアプリに送信
  const isCmdPressed = event.metaKey || event.ctrlKey
  try {
    panelWindow.webContents.send('cmd-state-changed', isCmdPressed)
  } catch {
    // ウィンドウが閉じられた場合は無視
  }
}

function ensureInputHookStarted(): void {
  if (inputHookStarted) return

  try {
    uIOhook.on('keydown', handleGlobalKey)
    uIOhook.on('keyup', handleGlobalKeyUp)
    uIOhook.on('mousedown', handleGlobalMouse)
    uIOhook.start()
    inputHookStarted = true
  } catch {
    // Failed to start input hook
  }
}

function startInputHook(): void {
  ensureInputHookStarted()
  inputHookListening = true
}

function stopInputHook(): void {
  inputHookListening = false
}

interface PanelConfig {
  preloadPath: string
  devServerUrl?: string
  rendererDist: string
  onBlur?: () => void
}

export function createPanelWindow(config: PanelConfig): BrowserWindow {
  if (panelWindow && !panelWindow.isDestroyed()) {
    return panelWindow
  }

  const display = screen.getPrimaryDisplay()
  const { width, height } = display.bounds
  const panelHeight = Math.round(height / 2.75)
  const padding = 6 // 上下左右の余白
  const panelWidth = width - padding * 2
  const panelX = padding

  panelWindow = new BrowserWindow({
    width: panelWidth,
    height: panelHeight,
    x: panelX,
    y: height - panelHeight - padding,
    frame: false,
    transparent: true,
    vibrancy: undefined, // Liquid Glass使用時はvibrancyを無効化
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    show: false,
    hasShadow: true,
    focusable: true,
    webPreferences: {
      preload: config.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // ローカルファイル読み込み許可
    },
  })

  // コールバックを保存（入力監視で使う）
  onBlurCallback = config.onBlur || null

  // blurイベントでパネルを閉じる（他のアプリをクリックした時）
  panelWindow.on('blur', () => {
    if (config.onBlur) {
      config.onBlur()
    }
  })

  // ウィンドウが閉じられたらnullに
  panelWindow.on('closed', () => {
    stopInputHook()
    panelWindow = null
    glassId = null
  })

  // URLをロード
  if (config.devServerUrl) {
    panelWindow.loadURL(config.devServerUrl)
  } else {
    panelWindow.loadFile(path.join(config.rendererDist, 'index.html'))
  }

  // DevToolsを開く（環境変数 OPEN_DEVTOOLS=1 で有効化）
  if (process.env.OPEN_DEVTOOLS === '1') {
    panelWindow.webContents.openDevTools({ mode: 'detach' })
  }

  // Liquid Glass効果を適用（ウィンドウ表示時）
  panelWindow.on('show', () => {
    if (panelWindow && !panelWindow.isDestroyed() && glassId === null) {
      try {
        glassId = liquidGlass.addView(panelWindow.getNativeWindowHandle(), {
          cornerRadius: 25.5,
        })
        // バリアント2を試す（よりガラスっぽい）
        if (glassId !== null) {
          liquidGlass.unstable_setVariant(glassId, 1)
        }
      } catch {
        // Failed to apply Liquid Glass
      }
    }
  })

  return panelWindow
}

export function getPanelWindow(): BrowserWindow | null {
  return panelWindow
}

export function isPanelVisible(): boolean {
  return panelWindow !== null && !panelWindow.isDestroyed() && panelWindow.isVisible()
}

export function togglePanel(): void {
  if (!panelWindow || panelWindow.isDestroyed()) {
    return
  }

  if (panelWindow.isVisible()) {
    // スライドダウンアニメーションで非表示
    animateHide()
  } else {
    // スライドアップアニメーションで表示
    animateShow()
  }
}

// スライドアップアニメーション
function animateShow(): void {
  if (!panelWindow || panelWindow.isDestroyed()) return

  const display = screen.getPrimaryDisplay()
  const { width, height } = display.bounds
  const panelHeight = Math.round(height / 2.75)
  const padding = 6
  const panelWidth = width - padding * 2
  const panelX = padding

  // サイズを先に設定
  panelWindow.setSize(panelWidth, panelHeight)

  // 画面外からスタート
  panelWindow.setPosition(panelX, height)

  panelWindow.showInactive()

  // アニメーション（下に余白あり）
  const targetY = height - panelHeight - padding
  const startY = height
  const duration = 100 // ms
  const startTime = Date.now()

  const animate = () => {
    try {
      if (!panelWindow || panelWindow.isDestroyed() || !panelWindow.isVisible()) return

      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)

      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const currentY = Math.round(startY + (targetY - startY) * eased)

      // 位置だけ変更（サイズは変えない）
      panelWindow.setPosition(panelX, currentY)

      if (progress < 1) {
        setImmediate(animate)
      } else {
        // アニメーション完了後にイベント送信（ウィンドウが有効な場合のみ）
        if (panelWindow && !panelWindow.isDestroyed() && panelWindow.isVisible()) {
          panelWindow.webContents.send('panel:shown')
          // 入力監視開始
          startInputHook()
        }
      }
    } catch {
      // ウィンドウが閉じられた場合は無視
    }
  }

  animate()
}

// スライドダウンアニメーション
function animateHide(): void {
  if (!panelWindow || panelWindow.isDestroyed()) return
  stopInputHook()

  const display = screen.getPrimaryDisplay()
  const { height } = display.bounds
  const panelHeight = Math.round(height / 2.75)
  const padding = 6
  const panelX = padding

  const startY = height - panelHeight - padding
  const targetY = height // 画面外（下）
  const duration = 80 // ms
  const startTime = Date.now()

  const animate = () => {
    try {
      if (!panelWindow || panelWindow.isDestroyed()) return

      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)

      // easeInCubic
      const eased = Math.pow(progress, 3)
      const currentY = Math.round(startY + (targetY - startY) * eased)

      // 位置だけ変更（サイズは変えない）
      panelWindow.setPosition(panelX, currentY)

      if (progress < 1) {
        setImmediate(animate)
      } else {
        if (panelWindow && !panelWindow.isDestroyed()) {
          panelWindow.hide()
        }
      }
    } catch {
      // ウィンドウが閉じられた場合は無視
    }
  }

  animate()
}

export function hidePanel(immediate = false): void {
  stopInputHook() // 入力監視停止
  if (panelWindow && !panelWindow.isDestroyed() && panelWindow.isVisible()) {
    if (immediate) {
      // 即座に非表示（アニメーションなし）
      panelWindow.hide()
    } else {
      animateHide()
    }
  }
}

export function showPanel(): void {
  if (panelWindow && !panelWindow.isDestroyed()) {
    togglePanel()
  }
}

export function cleanupInputHook(): void {
  if (inputHookStarted) {
    try {
      uIOhook.stop()
      inputHookStarted = false
      inputHookListening = false
    } catch {
      // Failed to cleanup input hook
    }
  }
}

// 検索モード用：パネルをアクティブ化してフォーカスを奪う
export function activatePanel(): void {
  if (!panelWindow || panelWindow.isDestroyed() || !panelWindow.isVisible()) return

  // アプリ全体にフォーカスを奪わせる
  app.focus({ steal: true })
  // パネルをアクティブウィンドウにする
  panelWindow.show()
  panelWindow.focus()
  // webContentsにもフォーカスを当てる
  panelWindow.webContents.focus()
}

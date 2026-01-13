import { useState, useEffect } from 'react'

// アイコンキャッシュ（コンポーネント間で共有）
const iconCache = new Map<string, string | null>()
const pendingRequests = new Map<string, Promise<string | null>>()

export function useAppIcon(appName?: string): string | null {
  const [icon, setIcon] = useState<string | null>(() => {
    if (!appName) return null
    return iconCache.get(appName) ?? null
  })

  useEffect(() => {
    if (!appName) {
      setIcon(null)
      return
    }

    // キャッシュにあればそれを使う
    if (iconCache.has(appName)) {
      setIcon(iconCache.get(appName) ?? null)
      return
    }

    // 既にリクエスト中ならそれを待つ
    const pending = pendingRequests.get(appName)
    if (pending) {
      pending.then(result => setIcon(result))
      return
    }

    // 新規リクエスト
    const request = window.ipcRenderer
      .invoke('app:get-icon', { appName })
      .then((result: string | null) => {
        iconCache.set(appName, result)
        pendingRequests.delete(appName)
        return result
      })
      .catch(() => {
        iconCache.set(appName, null)
        pendingRequests.delete(appName)
        return null
      })

    pendingRequests.set(appName, request)
    request.then(result => setIcon(result))
  }, [appName])

  return icon
}

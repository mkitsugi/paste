import { useState, useEffect } from 'react'

// URLかどうかを判定する正規表現
const URL_REGEX = /^https?:\/\/[^\s]+$/

export type OgpData = {
  image: string | null
  title: string | null
}

// OGPキャッシュ（コンポーネント間で共有）
const ogpCache = new Map<string, OgpData>()

export function isUrl(text: string): boolean {
  return URL_REGEX.test(text.trim())
}

export function getUrlPath(url: string): string {
  try {
    const urlObj = new URL(url)
    return urlObj.host + urlObj.pathname
  } catch {
    return url
  }
}

export function useOgpData(url?: string): OgpData {
  const emptyData: OgpData = { image: null, title: null }

  const [data, setData] = useState<OgpData>(() => {
    if (!url || !isUrl(url)) return emptyData
    return ogpCache.get(url) ?? emptyData
  })

  useEffect(() => {
    if (!url || !isUrl(url)) {
      setData(emptyData)
      return
    }

    // キャッシュにあればそれを使う
    if (ogpCache.has(url)) {
      const cached = ogpCache.get(url) ?? emptyData
      setData(cached)
      return
    }

    // IPC でOGP情報を取得
    let cancelled = false

    window.ipcRenderer
      .invoke('ogp:get-data', { url })
      .then((result: OgpData) => {
        ogpCache.set(url, result)
        if (!cancelled) {
          setData(result)
        }
      })
      .catch(() => {
        ogpCache.set(url, emptyData)
        if (!cancelled) {
          setData(emptyData)
        }
      })

    return () => {
      cancelled = true
    }
  }, [url])

  return data
}

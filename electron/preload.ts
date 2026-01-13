import { ipcRenderer, contextBridge } from 'electron'

// チャンネルごとにリスナーを管理（各チャンネル1つのリスナーのみ）
const channelListeners = new Map<string, Function>()

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  on(channel: string, listener: Function) {
    // 既存のリスナーがあれば先に解除
    const existingListener = channelListeners.get(channel)
    if (existingListener) {
      ipcRenderer.off(channel, existingListener as any)
    }

    // 新しいリスナーを登録
    const wrappedListener = (event: any, ...args: any[]) => listener(event, ...args)
    channelListeners.set(channel, wrappedListener)
    ipcRenderer.on(channel, wrappedListener as any)
    return this
  },
  off(channel: string, _listener: Function) {
    // チャンネルのリスナーを解除
    const wrappedListener = channelListeners.get(channel)
    if (wrappedListener) {
      ipcRenderer.off(channel, wrappedListener as any)
      channelListeners.delete(channel)
    }
    return this
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },
})

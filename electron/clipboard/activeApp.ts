import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

// 自分のアプリを除外するリスト
const EXCLUDED_APPS = ['electron', 'pastit'];

// 前回取得したアプリ名を保持
let lastKnownApp: string | undefined;

async function fetchActiveApp(): Promise<void> {
  if (process.platform !== 'darwin') return;

  try {
    const { stdout } = await execAsync(
      `osascript -e 'tell application "System Events" to name of first application process whose frontmost is true'`
    );
    const appName = stdout.trim();

    // 自分のアプリは除外
    if (!EXCLUDED_APPS.some(ex => appName.toLowerCase().includes(ex))) {
      lastKnownApp = appName;
    }
  } catch {
    // エラーは無視
  }
}

export function startAppTracking(): void {
  // 1500msごとにアクティブアプリを更新（300msだとプロセス生成オーバーヘッドで重い）
  fetchActiveApp();
  setInterval(fetchActiveApp, 1500);
}

export function getLastKnownApp(): string | undefined {
  return lastKnownApp;
}

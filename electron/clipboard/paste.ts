import { clipboard } from 'electron';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { clipboardRepository, type ClipboardItem } from '../database/repository';
import { loadImage } from '../storage/images';

const execAsync = promisify(exec);

export async function pasteItem(item: ClipboardItem): Promise<void> {
  // クリップボードに内容を設定
  await setClipboardContent(item);

  // 最終使用日時を更新
  clipboardRepository.updateLastUsed(item.id);

  // Cmd+V をシミュレート
  await simulatePaste();
}

export async function pasteItemById(id: string): Promise<boolean> {
  const item = clipboardRepository.getById(id);
  if (!item) {
    console.error(`Item not found: ${id}`);
    return false;
  }

  try {
    await pasteItem(item);
    return true;
  } catch (error) {
    console.error('Failed to paste item:', error);
    return false;
  }
}

async function setClipboardContent(item: ClipboardItem): Promise<void> {
  switch (item.contentType) {
    case 'text':
      clipboard.writeText(item.textContent || '');
      break;

    case 'html':
      clipboard.write({
        text: item.textContent || '',
        html: item.htmlContent || '',
      });
      break;

    case 'rtf':
      if (item.rtfContent) {
        clipboard.writeRTF(item.rtfContent.toString());
      } else if (item.textContent) {
        clipboard.writeText(item.textContent);
      }
      break;

    case 'image':
      if (item.imagePath) {
        const image = loadImage(item.imagePath);
        if (image) {
          clipboard.writeImage(image);
        }
      }
      break;

    case 'file':
      if (item.filePaths && item.filePaths.length > 0) {
        // macOSのファイルコピー形式で書き込み
        const fileUrls = item.filePaths
          .map(p => `file://${encodeURIComponent(p).replace(/%2F/g, '/')}`)
          .join('\n');
        clipboard.writeText(fileUrls);
      }
      break;

    default:
      if (item.textContent) {
        clipboard.writeText(item.textContent);
      }
  }
}

async function simulatePaste(): Promise<void> {
  // AppleScriptでCmd+Vを送信
  const script = `
    tell application "System Events"
      keystroke "v" using command down
    end tell
  `;

  try {
    await execAsync(`osascript -e '${script}'`);
  } catch (error) {
    console.error('Failed to simulate paste:', error);
    throw error;
  }
}

export function copyToClipboard(item: ClipboardItem): void {
  setClipboardContent(item);
}

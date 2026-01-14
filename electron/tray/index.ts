import { Tray, Menu, nativeImage, app } from 'electron';
import { t } from '../i18n/index';

let tray: Tray | null = null;

interface TrayOptions {
  onShowPanel: () => void;
  onShowSettings: () => void;
}

function buildContextMenu(options: TrayOptions): Menu {
  const { onShowPanel, onShowSettings } = options;
  return Menu.buildFromTemplate([
    {
      label: t('tray.showClipboard'),
      accelerator: 'CommandOrControl+Shift+V',
      click: onShowPanel,
    },
    { type: 'separator' },
    {
      label: t('tray.settings'),
      accelerator: 'CommandOrControl+,',
      click: onShowSettings,
    },
    { type: 'separator' },
    {
      label: t('tray.quit'),
      accelerator: 'CommandOrControl+Q',
      click: () => app.quit(),
    },
  ]);
}

export function createTray(options: TrayOptions): Tray {
  const { onShowPanel } = options;

  console.log('[Tray] Creating tray icon...');

  // フォールバックアイコンを使用（確実に表示される）
  const icon = createDefaultIcon();
  console.log('[Tray] Icon created, isEmpty:', icon.isEmpty());

  // テンプレートイメージとしてマーク（macOSでダーク/ライトモード対応）
  icon.setTemplateImage(true);

  tray = new Tray(icon);
  console.log('[Tray] Tray created successfully');
  tray.setToolTip(t('tray.tooltip'));

  const contextMenu = buildContextMenu(options);
  tray.setContextMenu(contextMenu);

  // トレイアイコンクリックでパネル表示
  tray.on('click', onShowPanel);

  return tray;
}

export function rebuildTrayMenu(options: TrayOptions): void {
  if (!tray) return;
  tray.setToolTip(t('tray.tooltip'));
  const contextMenu = buildContextMenu(options);
  tray.setContextMenu(contextMenu);
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

// デフォルトのクリップボードアイコンを作成（18x18 PNG - macOS推奨サイズ）
function createDefaultIcon(): Electron.NativeImage {
  // 18x18のシンプルな黒い丸（テンプレートイメージ用）
  // macOSのテンプレートイメージは黒+アルファで、システムが自動的に色を調整する
  const width = 18;
  const height = 18;
  const canvas = Buffer.alloc(width * height * 4);

  // クリップボード風のアイコンを描画
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // 外枠（角丸の四角形）
      const inBorder =
        (x >= 2 && x < 16 && y >= 4 && y < 16) && // 本体
        !(x >= 4 && x < 14 && y >= 6 && y < 14);  // 内側を除く
      // クリップ部分（上部の突起）
      const inClip = x >= 6 && x < 12 && y >= 1 && y < 6;

      if (inBorder || inClip) {
        canvas[idx] = 0;     // R
        canvas[idx + 1] = 0; // G
        canvas[idx + 2] = 0; // B
        canvas[idx + 3] = 255; // A (不透明)
      } else {
        canvas[idx] = 0;
        canvas[idx + 1] = 0;
        canvas[idx + 2] = 0;
        canvas[idx + 3] = 0; // 透明
      }
    }
  }

  const icon = nativeImage.createFromBuffer(canvas, {
    width,
    height,
  });

  console.log('[Tray] Icon size:', icon.getSize());
  return icon;
}

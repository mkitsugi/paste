# パネル自動クローズ機能の調査記録

## 要件

F1でpastitパネルを開いている時に、別のアプリ（ターミナルのパネル等）をショートカットキーで開いた際、pastitパネルを自動的に閉じたい。

## 現状の問題

`alwaysOnTop: true`のElectronウィンドウは、別のアプリがアクティブになっても以下のイベントが発火しない：
- `blur`イベント
- `app.on('did-resign-active')`

## 試した対応策と結果

### 1. blurイベント
**ファイル:** `electron/window/panel.ts`

```typescript
panelWindow.on('blur', () => {
  if (config.onBlur) {
    config.onBlur()
  }
})
```

**結果:** `alwaysOnTop: true`のウィンドウではblurイベントが発火しない

---

### 2. app.on('did-resign-active')
**ファイル:** `electron/main.ts`

```typescript
app.on('did-resign-active', () => {
  hidePanel(true);
  unregisterPanelShortcuts();
});
```

**結果:** `alwaysOnTop`ウィンドウがある状態では発火しない

---

### 3. BrowserWindow.getFocusedWindow()でポーリング
**ファイル:** `electron/window/panel.ts`

```typescript
focusCheckInterval = setInterval(() => {
  const focused = BrowserWindow.getFocusedWindow()
  if (!focused && panelWindow?.isVisible()) {
    // 閉じる処理
  }
}, 50)
```

**結果:** `alwaysOnTop`ウィンドウは常にフォーカスを持っているため、`getFocusedWindow()`がnullにならない

---

### 4. AppleScript (frontmost process name)
**ファイル:** `electron/window/panel.ts`

```typescript
exec(`osascript -e 'tell application "System Events" to get name of first process whose frontmost is true'`)
```

**ログ結果:**
```
[FocusCheck] Frontmost app: "Electron", our app: "pastit"
```

**結果:**
- 開発モードではアプリ名が「Electron」として認識される
- `alwaysOnTop`ウィンドウがあると、別アプリを開いてもfrontmostが変わらない

---

### 5. AppleScript (bundle identifier)
**ファイル:** `electron/window/panel.ts`

```typescript
exec(`osascript -e 'tell application "System Events" to get bundle identifier of first process whose frontmost is true'`)
```

**ログ結果:**
```
[FocusCheck] Frontmost: "com.github.Electron", initial: "com.github.Electron"
```

**結果:** Bundle IDも変わらない。`alwaysOnTop`ウィンドウが原因で、別アプリが最前面になってもfrontmostプロセスが変わらない

---

### 6. alwaysOnTop: false に変更
**ファイル:** `electron/window/panel.ts`

```typescript
panelWindow = new BrowserWindow({
  // ...
  alwaysOnTop: false,
})
```

**結果:** パネルが他のウィンドウの背面に常に表示されるようになってしまう（使い勝手が悪化）

---

### 7. 特定のショートカットを監視
**ファイル:** `electron/shortcuts/index.ts`

パネル表示中に`Cmd+;`（ターミナルパネルのショートカット）を監視して、押されたらパネルを閉じる方式。

**結果:** 採用せず（ユーザー側でやめてほしいとのこと）

---

## 根本的な問題

macOSの仕様として、`alwaysOnTop`（NSWindowレベルが高い）ウィンドウは：
1. 常に最前面に表示される
2. 他のアプリがアクティブになっても、OSレベルでは「frontmost」として認識され続ける
3. blurイベントが発火しない

これにより、AppleScriptやElectronのAPIでは「別のアプリがアクティブになった」ことを検知できない。

## 考えられる解決策

### A. ネイティブモジュールを使用
- `uiohook-napi`: グローバルなキーボードイベントを監視（消費せずに）
- `node-mac-windows`: CGWindowListCopyWindowInfoを使用してウィンドウのz-orderを監視
- カスタムネイティブモジュール: NSWorkspaceのdidActivateApplicationNotificationを監視

### B. alwaysOnTopのレベルを動的に変更
パネル表示時にレベルを調整して、他のフローティングウィンドウと同じレベルにする。

```typescript
panelWindow.setAlwaysOnTop(true, 'floating')
// または
panelWindow.setAlwaysOnTop(true, 'normal')
```

### C. 設定で「閉じるショートカット」を追加
ユーザーが任意のショートカットを設定できるようにして、そのショートカットでパネルを閉じる。

### D. electron-active-win / active-win パッケージ
CGWindowListCopyWindowInfoを使用したパッケージで、現在アクティブなウィンドウを監視。

```bash
pnpm add active-win@8.2.1  # v9以降はESMのみ
```

## 現在のコード状態

`electron/window/panel.ts`にはデバッグ用のログが残っている状態：
- `startFocusCheck()`: Bundle IDベースのフォーカスチェック（100msポーリング）
- ログ出力: `[FocusCheck] ...`

本番環境ではこれらのログを削除するか、条件付きで出力するようにする必要がある。

## 参考情報

- ターミナルのパネルショートカット: `Cmd+;`
- pastitのショートカット: `F1`
- 開発モードでのBundle ID: `com.github.Electron`
- 開発モードでのアプリ名: `Electron` (AppleScript) / `pastit` (app.getName())

## 対応メモ

- `uiohook-napi`でグローバル入力を監視し、パネル外クリック/パネル用ショートカット以外のキー入力でパネルを閉じる方式に変更。
- パネル表示時は`showInactive()`でフォーカスを奪わないようにして、ペースト先の入力フォーカスを維持する。
- macOSでは`uiohook-napi`にInput Monitoring権限が必要。

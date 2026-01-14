import hljs from 'highlight.js'

// コードを書くアプリのリスト
const codeEditorApps = [
  'visual studio code',
  'code',
  'cursor',
  'xcode',
  'terminal',
  'iterm',
  'warp',
  'sublime text',
  'atom',
  'vim',
  'neovim',
  'emacs',
  'intellij',
  'webstorm',
  'phpstorm',
  'pycharm',
  'android studio',
  'fleet',
  'nova',
  'bbedit',
  'textmate',
  'kitty',
  'alacritty',
  'hyper',
]

// コードっぽいパターンを検出
const codePatterns = [
  // 関数定義
  /\b(function|const|let|var|def|fn|func|pub|async)\s+\w+/,
  // アロー関数
  /=>\s*[{(]/,
  // クラス定義
  /\b(class|interface|struct|enum|type)\s+\w+/,
  // import/export
  /\b(import|export|from|require)\b/,
  // 条件分岐
  /\b(if|else|switch|case|match)\s*[({]/,
  // ループ
  /\b(for|while|loop)\s*[({]/,
  // コメント
  /^\s*(\/\/|#|\/\*|\*|<!--)/m,
  // オブジェクト/配列リテラル
  /[{}[\]];?\s*$/m,
  // セミコロン終端
  /;\s*$/m,
  // プロパティアクセス
  /\.\w+\(/,
  // テンプレートリテラル
  /`[^`]*\${/,
  // JSX/HTML タグ
  /<\w+[^>]*>/,
  // 型注釈
  /:\s*(string|number|boolean|any|void|null|undefined|\w+\[\]|Array<|Map<|Set<)/,
  // JSX属性 (className, onClick, etc.)
  /\b(className|onClick|onChange|onSubmit|href|src|alt|style)=/,
  // 三項演算子
  /\?\s*["'`<{\w].*:/,
  // JSX Fragment
  /<>|<\/>/,
  // React hooks
  /\b(useState|useEffect|useMemo|useCallback|useRef|useContext)\b/,
  // cn/clsx/classnames呼び出し
  /\b(cn|clsx|classnames)\s*\(/,
  // Tailwind CSSクラス
  /\b(flex|grid|block|inline|hidden|w-|h-|p-|m-|bg-|text-|border-|rounded)/,
]

// コードブロック判定の信頼度を計算
function calculateCodeScore(text: string, appName?: string): number {
  let score = 0

  // アプリ名による判定（大きなウェイト）
  if (appName) {
    const lowerApp = appName.toLowerCase()
    if (codeEditorApps.some(app => lowerApp.includes(app))) {
      score += 50
    }
  }

  // パターンマッチング（各パターンで加点）
  for (const pattern of codePatterns) {
    if (pattern.test(text)) {
      score += 8
    }
  }

  // インデントの一貫性（コードっぽさの指標）
  const lines = text.split('\n')
  const indentedLines = lines.filter(line => /^\s{2,}/.test(line))
  if (lines.length > 2 && indentedLines.length / lines.length > 0.3) {
    score += 15
  }

  // 短すぎるテキストはコードと判定しない
  if (text.length < 20 || lines.length < 2) {
    score -= 30
  }

  // 長い行が少ない場合はコードっぽくない（普通の文章は折り返される）
  const longLines = lines.filter(line => line.length > 80)
  if (lines.length > 3 && longLines.length / lines.length < 0.1) {
    score += 5
  }

  return score
}

// コードかどうかを判定
export function isCode(text: string, appName?: string): boolean {
  const score = calculateCodeScore(text, appName)
  return score >= 35
}

// JSX/TSXパターンを検出
function detectJsxPattern(code: string): boolean {
  const jsxPatterns = [
    /className\s*=/,
    /<\w+\s+[\w-]+=/,  // <div className= など
    /\bcn\s*\(/,
    /\bclsx\s*\(/,
    /<>\s*|<\/>/,  // Fragment
    /\{[\s\S]*\?\s*["'`<][\s\S]*:\s*["'`<]/,  // JSX内の三項演算子
  ]
  return jsxPatterns.some(pattern => pattern.test(code))
}

// highlight.jsで言語を自動検出してハイライト
export function highlightCode(code: string): { html: string; language: string } {
  try {
    // JSXパターンが含まれていたらTypeScriptとしてハイライト
    if (detectJsxPattern(code)) {
      const result = hljs.highlight(code, { language: 'typescript' })
      return {
        html: result.value,
        language: 'tsx',
      }
    }

    const result = hljs.highlightAuto(code)
    return {
      html: result.value,
      language: result.language || 'plaintext',
    }
  } catch {
    return {
      html: escapeHtml(code),
      language: 'plaintext',
    }
  }
}

// HTMLエスケープ
function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// 言語名を表示用に変換
export function getLanguageDisplayName(language: string): string {
  const displayNames: Record<string, string> = {
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    python: 'Python',
    java: 'Java',
    cpp: 'C++',
    c: 'C',
    csharp: 'C#',
    go: 'Go',
    rust: 'Rust',
    ruby: 'Ruby',
    php: 'PHP',
    swift: 'Swift',
    kotlin: 'Kotlin',
    scala: 'Scala',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    less: 'Less',
    json: 'JSON',
    yaml: 'YAML',
    xml: 'XML',
    markdown: 'Markdown',
    sql: 'SQL',
    bash: 'Bash',
    shell: 'Shell',
    powershell: 'PowerShell',
    dockerfile: 'Dockerfile',
    plaintext: 'Code',
    jsx: 'JSX',
    tsx: 'TSX',
    vue: 'Vue',
    svelte: 'Svelte',
    graphql: 'GraphQL',
    lua: 'Lua',
    perl: 'Perl',
    r: 'R',
    dart: 'Dart',
    elixir: 'Elixir',
    haskell: 'Haskell',
    clojure: 'Clojure',
    erlang: 'Erlang',
    ocaml: 'OCaml',
    fsharp: 'F#',
    zig: 'Zig',
    nim: 'Nim',
    julia: 'Julia',
    makefile: 'Makefile',
    nginx: 'Nginx',
    apache: 'Apache',
    ini: 'INI',
    toml: 'TOML',
    diff: 'Diff',
    http: 'HTTP',
  }
  // 知らない言語は「Code」として表示
  return displayNames[language] || 'Code'
}

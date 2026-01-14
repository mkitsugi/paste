/**
 * 環境変数っぽい値を検出してマスクするユーティリティ
 */

// マスク対象のキーワードパターン（大文字小文字区別なし）
const SENSITIVE_KEY_PATTERNS = [
  // API Keys
  /(?:^|_)API_?KEY$/i,
  /(?:^|_)APIKEY$/i,
  // Secrets
  /(?:^|_)SECRET(?:_KEY)?$/i,
  // Tokens
  /(?:^|_)TOKEN$/i,
  /(?:^|_)ACCESS_TOKEN$/i,
  /(?:^|_)REFRESH_TOKEN$/i,
  /(?:^|_)AUTH_TOKEN$/i,
  // Passwords
  /(?:^|_)PASSWORD$/i,
  /(?:^|_)PASSWD$/i,
  /(?:^|_)PWD$/i,
  // Credentials
  /(?:^|_)CREDENTIAL(?:S)?$/i,
  // Private keys
  /(?:^|_)PRIVATE_KEY$/i,
  // Database
  /(?:^|_)DATABASE_URL$/i,
  /(?:^|_)DB_PASSWORD$/i,
  /(?:^|_)DB_URL$/i,
  // Common service patterns
  /(?:^|_)(?:AWS|AZURE|GCP|GOOGLE|GITHUB|GITLAB|OPENAI|ANTHROPIC|STRIPE|SLACK|DISCORD|SENDGRID|TWILIO)_/i,
];

// 値がセンシティブかどうかを判定するパターン
const SENSITIVE_VALUE_PATTERNS = [
  /^sk-[a-zA-Z0-9]+/, // OpenAI API key
  /^ghp_[a-zA-Z0-9]+/, // GitHub personal access token
  /^gho_[a-zA-Z0-9]+/, // GitHub OAuth token
  /^github_pat_[a-zA-Z0-9]+/, // GitHub PAT
  /^xox[baprs]-[a-zA-Z0-9-]+/, // Slack tokens
  /^AKIA[A-Z0-9]{16}/, // AWS Access Key ID
  /^sk_live_[a-zA-Z0-9]+/, // Stripe live key
  /^sk_test_[a-zA-Z0-9]+/, // Stripe test key
  /^pk_live_[a-zA-Z0-9]+/, // Stripe publishable live key
  /^pk_test_[a-zA-Z0-9]+/, // Stripe publishable test key
];

/**
 * キー名がセンシティブかどうかを判定
 */
const isSensitiveKey = (key: string): boolean => {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
};

/**
 * 値がセンシティブなパターンかどうかを判定
 */
const isSensitiveValue = (value: string): boolean => {
  return SENSITIVE_VALUE_PATTERNS.some((pattern) => pattern.test(value));
};

/**
 * 値をマスクする
 * プレフィックスを見せて残りを***にする
 */
const maskValue = (value: string): string => {
  if (value.length <= 12) {
    return "***";
  }
  // 最初の14文字を見せる (例: sk-proj-abcdkl***)
  return value.slice(0, 12) + "***";
};

/**
 * 環境変数形式（KEY=value）の行をマスクする
 */
const maskEnvLine = (line: string): string => {
  // export KEY=value 形式
  const exportMatch = line.match(
    /^(\s*export\s+)([A-Z_][A-Z0-9_]*)(\s*=\s*)(.+)$/i,
  );
  if (exportMatch) {
    const [, prefix, key, equals, value] = exportMatch;
    if (isSensitiveKey(key) || isSensitiveValue(value)) {
      return `${prefix}${key}${equals}${maskValue(value)}`;
    }
    return line;
  }

  // KEY=value 形式
  const envMatch = line.match(/^(\s*)([A-Z_][A-Z0-9_]*)(\s*=\s*)(.+)$/i);
  if (envMatch) {
    const [, prefix, key, equals, value] = envMatch;
    if (isSensitiveKey(key) || isSensitiveValue(value)) {
      return `${prefix}${key}${equals}${maskValue(value)}`;
    }
  }

  return line;
};

/**
 * テキスト全体をマスク処理する
 */
export const maskSensitiveEnvVars = (text: string): string => {
  if (!text) return text;

  // 複数行の場合は行ごとに処理
  const lines = text.split("\n");
  const maskedLines = lines.map(maskEnvLine);
  return maskedLines.join("\n");
};

/**
 * テキストにセンシティブな環境変数が含まれているかチェック
 */
/**
 * 環境変数の行をパースして構造化データとして返す
 */
export interface EnvVarLine {
  key: string;
  value: string;
  maskedValue: string;
  isSensitive: boolean;
  hasExport: boolean;
}

export interface ParsedEnvVars {
  comments: string[];
  vars: EnvVarLine[];
}

export const parseEnvVars = (text: string): ParsedEnvVars | null => {
  if (!text) return null;

  const lines = text.split("\n").filter((line) => line.trim());
  const comments: string[] = [];
  const vars: EnvVarLine[] = [];

  for (const line of lines) {
    // コメント行
    const commentMatch = line.match(/^\s*#\s*(.*)$/);
    if (commentMatch) {
      comments.push(commentMatch[1]);
      continue;
    }

    // export KEY=value 形式
    const exportMatch = line.match(
      /^\s*export\s+([A-Z_][A-Z0-9_]*)\s*=\s*(.+)$/i,
    );
    if (exportMatch) {
      const [, key, value] = exportMatch;
      const isSensitive = isSensitiveKey(key) || isSensitiveValue(value);
      vars.push({
        key,
        value,
        maskedValue: isSensitive ? maskValue(value) : value,
        isSensitive,
        hasExport: true,
      });
      continue;
    }

    // KEY=value 形式
    const envMatch = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.+)$/i);
    if (envMatch) {
      const [, key, value] = envMatch;
      const isSensitive = isSensitiveKey(key) || isSensitiveValue(value);
      vars.push({
        key,
        value,
        maskedValue: isSensitive ? maskValue(value) : value,
        isSensitive,
        hasExport: false,
      });
      continue;
    }

    // 環境変数形式じゃない行がある場合はnullを返す
    return null;
  }

  return vars.length > 0 ? { comments, vars } : null;
};

export const containsSensitiveEnvVars = (text: string): boolean => {
  if (!text) return false;

  const lines = text.split("\n");
  return lines.some((line) => {
    // export KEY=value 形式
    const exportMatch = line.match(
      /^(\s*export\s+)([A-Z_][A-Z0-9_]*)(\s*=\s*)(.+)$/i,
    );
    if (exportMatch) {
      const [, , key, , value] = exportMatch;
      return isSensitiveKey(key) || isSensitiveValue(value);
    }

    // KEY=value 形式
    const envMatch = line.match(/^(\s*)([A-Z_][A-Z0-9_]*)(\s*=\s*)(.+)$/i);
    if (envMatch) {
      const [, , key, , value] = envMatch;
      return isSensitiveKey(key) || isSensitiveValue(value);
    }

    return false;
  });
};

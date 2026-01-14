import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Pin,
  Trash2,
  AppWindow,
  Lock,
  ExternalLink,
  Code,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ClipboardItem } from "@/types/clipboard";
import { useAppIcon } from "@/hooks/useAppIcon";
import { useDominantColor } from "@/hooks/useDominantColor";
import { useImageBase64 } from "@/hooks/useImageBase64";
import { useOgpData, isUrl, getUrlPath } from "@/hooks/useOgpImage";
import {
  isCode,
  highlightCode,
  getLanguageDisplayName,
} from "@/lib/codeDetection";
import { maskSensitiveEnvVars, parseEnvVars } from "@/lib/envMasking";
import { KeyRound } from "lucide-react";

const shortenPath = (filePath: string): string => {
  // /Users/username/... を省略
  const match = filePath.match(/^\/Users\/[^/]+(\/.+)$/);
  if (match) {
    return match[1];
  }
  return filePath;
};

const getRelativeTime = (
  dateString: string,
  t: (key: string, options?: Record<string, unknown>) => string,
): string => {
  const now = Date.now();
  const date = new Date(dateString).getTime();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return t("time.now");
  if (minutes < 60) return t("time.minutesAgo", { count: minutes });
  if (hours < 24) return t("time.hoursAgo", { count: hours });
  return t("time.daysAgo", { count: days });
};

// アプリごとのカラープリセット
const appColorPresets: Record<string, { bg: string; text: string }> = {
  // ブラウザ
  chrome: { bg: "bg-blue-500/20", text: "text-blue-400" },
  safari: { bg: "bg-sky-500/20", text: "text-sky-400" },
  firefox: { bg: "bg-orange-500/20", text: "text-orange-400" },
  edge: { bg: "bg-cyan-500/20", text: "text-cyan-400" },
  arc: { bg: "bg-pink-500/20", text: "text-pink-400" },
  brave: { bg: "bg-orange-600/20", text: "text-orange-500" },
  // エディタ・IDE
  "visual studio code": { bg: "bg-blue-600/20", text: "text-blue-400" },
  code: { bg: "bg-blue-600/20", text: "text-blue-400" },
  cursor: { bg: "bg-violet-500/20", text: "text-violet-400" },
  xcode: { bg: "bg-blue-500/20", text: "text-blue-400" },
  // ターミナル
  terminal: { bg: "bg-neutral-500/20", text: "text-neutral-300" },
  iterm: { bg: "bg-green-500/20", text: "text-green-400" },
  warp: { bg: "bg-indigo-500/20", text: "text-indigo-400" },
  // コミュニケーション
  slack: { bg: "bg-purple-500/20", text: "text-purple-400" },
  discord: { bg: "bg-indigo-500/20", text: "text-indigo-400" },
  zoom: { bg: "bg-blue-500/20", text: "text-blue-400" },
  messages: { bg: "bg-green-500/20", text: "text-green-400" },
  mail: { bg: "bg-blue-500/20", text: "text-blue-400" },
  // 生産性
  notion: { bg: "bg-neutral-500/20", text: "text-neutral-300" },
  obsidian: { bg: "bg-purple-600/20", text: "text-purple-400" },
  figma: { bg: "bg-pink-500/20", text: "text-pink-400" },
  notes: { bg: "bg-yellow-500/20", text: "text-yellow-500" },
  finder: { bg: "bg-blue-500/20", text: "text-blue-400" },
  // その他
  spotify: { bg: "bg-green-600/20", text: "text-green-400" },
  "1password": { bg: "bg-blue-600/20", text: "text-blue-400" },
};

// コピー種別を判定
const getContentTypeLabel = (
  contentType: ClipboardItem["contentType"],
  textContent: string | undefined,
  isCodeContent: boolean,
  t: (key: string) => string,
): string => {
  if (contentType === "image") return t("contentType.file");
  if (textContent && isUrl(textContent)) return t("contentType.link");
  if (isCodeContent) return t("contentType.code");
  return t("contentType.text");
};

const getAppColor = (appName?: string): { bg: string; text: string } | null => {
  if (!appName) return null;
  const lower = appName.toLowerCase();

  for (const [key, colors] of Object.entries(appColorPresets)) {
    if (lower.includes(key)) {
      return colors;
    }
  }
  return null;
};

interface ClipboardCardProps {
  item: ClipboardItem;
  isSelected: boolean;
  showSelectionRing?: boolean;
  onSelect: () => void;
  onPaste: () => void;
  onTogglePin: () => void;
  onToggleSecret?: () => void;
  onDelete: () => void;
  isSecretMode?: boolean;
  isCmdPressed?: boolean;
  isCopied?: boolean;
}

export const ClipboardCard = memo(function ClipboardCard({
  item,
  isSelected,
  showSelectionRing = isSelected,
  onSelect,
  onPaste,
  onTogglePin,
  onToggleSecret,
  onDelete,
  isSecretMode = false,
  isCmdPressed = false,
  isCopied = false,
}: ClipboardCardProps) {
  const { t } = useTranslation(["common", "panel"]);
  const appIcon = useAppIcon(item.copiedFromApp);
  const dominantColor = useDominantColor(appIcon, item.copiedFromApp);
  // アイコンから色抽出できなかった場合のフォールバック
  const appColor = dominantColor ? null : getAppColor(item.copiedFromApp);

  const imageData = useImageBase64(
    item.contentType === "image" ? item.imagePath : undefined,
  );

  // URLの場合はOGP情報を取得
  const textUrl =
    item.contentType === "text" && item.textContent && isUrl(item.textContent)
      ? item.textContent
      : undefined;
  const ogpData = useOgpData(textUrl);

  // URLカードかどうか
  const isUrlCard = textUrl !== undefined;

  // コード判定とハイライト
  const codeInfo = useMemo(() => {
    if (item.contentType !== "text" || !item.textContent || isUrlCard) {
      return null;
    }
    const isCodeContent = isCode(item.textContent, item.copiedFromApp);
    if (!isCodeContent) return null;
    const highlighted = highlightCode(item.textContent);
    return {
      html: highlighted.html,
      language: highlighted.language,
      displayName: getLanguageDisplayName(highlighted.language),
    };
  }, [item.contentType, item.textContent, item.copiedFromApp, isUrlCard]);

  const isCodeCard = codeInfo !== null;

  // 環境変数形式の判定
  const envVars = useMemo(() => {
    if (
      item.contentType !== "text" ||
      !item.textContent ||
      isUrlCard ||
      isCodeCard
    ) {
      return null;
    }
    return parseEnvVars(item.textContent);
  }, [item.contentType, item.textContent, isUrlCard, isCodeCard]);

  const isEnvCard = envVars !== null;

  // 選択時のスタイル（dominantColorがあれば動的に）
  const selectedStyle =
    showSelectionRing && dominantColor
      ? {
          borderColor: dominantColor.text,
          boxShadow: `0 0 0 2px ${dominantColor.bg}`,
        }
      : undefined;

  return (
    <div
      className={cn(
        "relative flex-shrink-0 w-58 h-full flex flex-col rounded-2xl border transition-all duration-150 smooth-corners-system",
        isSecretMode
          ? "bg-gray-900/80 hover:bg-gray-800/80 border-purple-500/30 hover:border-purple-400/50"
          : "bg-card hover:bg-accent/50",
        showSelectionRing
          ? isSecretMode
            ? "border-purple-400 ring-2 ring-purple-500/50 scale-105 -rotate-2"
            : dominantColor
              ? "scale-105 -rotate-2 rounded-3xl"
              : "border-primary ring-2 ring-primary/50 scale-105 -rotate-2"
          : isSecretMode
            ? "border-purple-500/30 hover:border-purple-400/50"
            : "border-border",
        // Cmd押下時のURLカードスタイル（ホバー風）
        isUrlCard &&
          isCmdPressed &&
          !isSecretMode &&
          "bg-accent/50 shadow-lg cursor-pointer",
      )}
      style={isSecretMode ? undefined : selectedStyle}
      onClick={onSelect}
      onDoubleClick={onPaste}
    >
      {/* ピンアイコン（カード外側右上） */}
      {item.isPinned && (
        <div className="absolute -top-1.5 -right-1.5 z-10 bg-rose-400 rounded-full p-1 shadow-md">
          <Pin className="w-3 h-3 text-white rotate-45" />
        </div>
      )}

      {/* ヘッダー */}
      <div
        className={cn(
          "flex-shrink-0 flex items-center justify-between p-2 pr-3 border-b border-border/50 rounded-t-2xl",
          appColor?.bg,
        )}
        style={
          dominantColor ? { backgroundColor: dominantColor.bg } : undefined
        }
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {appIcon ? (
            <img
              src={appIcon}
              alt={item.copiedFromApp}
              className="w-8 h-8 flex-shrink-0"
              title={item.copiedFromApp}
            />
          ) : (
            <span title={item.copiedFromApp || "Unknown"}>
              <AppWindow className="w-8 h-8 flex-shrink-0 text-muted-foreground" />
            </span>
          )}
          <span className="text-xs text-white/80 font-medium flex items-center gap-1">
            {isCodeCard && <Code className="w-3 h-3" />}
            {getContentTypeLabel(
              item.contentType,
              item.textContent,
              isCodeCard,
              t,
            )}
          </span>
        </div>
        <span className="text-sm text-white">
          {getRelativeTime(item.createdAt, t)}
        </span>
      </div>

      {/* コンテンツプレビュー */}
      <div className="flex-1 overflow-hidden min-h-0">
        {item.contentType === "image" && imageData ? (
          <div className="w-full h-full flex items-center justify-center p-2">
            <img
              src={imageData}
              alt="Clipboard image"
              className="max-w-full max-h-full object-contain rounded-sm smooth-corners-system border shadow-md"
            />
          </div>
        ) : item.contentType === "image" ? (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">
            {t("loading")}
          </div>
        ) : textUrl && ogpData.image ? (
          <div className="w-full h-full">
            <img
              src={ogpData.image}
              alt="OGP preview"
              className="w-full h-full object-cover"
            />
          </div>
        ) : isCodeCard && codeInfo ? (
          <div className="w-full h-full overflow-hidden">
            <pre className="text-[10px] leading-[1.2] p-1.5 h-full overflow-hidden bg-[#0d1117] rounded-sm m-1">
              <code
                className="hljs"
                dangerouslySetInnerHTML={{ __html: codeInfo.html }}
              />
            </pre>
          </div>
        ) : isEnvCard && envVars ? (
          <div className="w-full h-full overflow-y-auto p-2 px-3 flex flex-col">
            {envVars.comments.length > 0 && (
              <div className="mb-2 pb-2 border-b border-border/30">
                <p className="text-[10px] text-muted-foreground/80 italic">
                  {envVars.comments.join(" / ")}
                </p>
              </div>
            )}
            <div className="space-y-2 flex-1">
              {envVars.vars.map((env, idx) => (
                <div key={idx} className="text-[11px]">
                  <div className="flex items-center gap-1 mb-1">
                    {env.isSensitive && (
                      <KeyRound className="w-3 h-3 text-amber-500 flex-shrink-0" />
                    )}
                    <span className="text-cyan-400 font-medium">{env.key}</span>
                  </div>
                  <div
                    className={cn(
                      "break-all pl-0.5",
                      env.isSensitive
                        ? "text-amber-400/80"
                        : "text-foreground/70",
                    )}
                  >
                    ={env.maskedValue}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 pt-2 border-t border-border/30">
              <p className="text-[9px] text-muted-foreground break-all line-clamp-2">
                {maskSensitiveEnvVars(item.textContent || "")}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-foreground/80 break-all overflow-hidden h-full p-2 px-3 whitespace-pre-wrap">
            {maskSensitiveEnvVars(item.previewText || "") || t("empty")}
          </p>
        )}
      </div>

      {/* フッター：文字数 or パス名 or OGPタイトル+URL or 言語名 */}
      <div className="flex-shrink-0 p-2">
        {textUrl && ogpData.image ? (
          <div className="text-left">
            <span className="text-xs text-foreground block truncate">
              {ogpData.title || t("noTitle")}
            </span>
            <span className="text-xs text-muted-foreground block truncate pl-0.5">
              {getUrlPath(textUrl)}
            </span>
          </div>
        ) : isCodeCard && codeInfo ? (
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground px-1.5 py-0.5 bg-muted/50 rounded">
              {codeInfo.displayName}
            </span>
            <span className="text-xs text-muted-foreground">
              {item.textContent?.split("\n").length || 0} {t("lines")}
            </span>
          </div>
        ) : isEnvCard && envVars ? (
          <div className="flex items-center justify-between">
            {envVars.vars.some((env) => env.isSensitive) ? (
              <span className="text-xs px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded-full flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                ENV
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                {envVars.vars.length}{" "}
                {envVars.vars.length === 1 ? "var" : "vars"}
              </span>
            )}
            {envVars.vars.some((env) => env.isSensitive) && (
              <span className="text-xs text-muted-foreground">
                {envVars.vars.length}{" "}
                {envVars.vars.length === 1 ? "var" : "vars"}
              </span>
            )}
          </div>
        ) : (
          <span
            className={cn(
              "text-xs text-muted-foreground block text-center",
              item.contentType === "image"
                ? "line-clamp-2 break-all"
                : "truncate",
            )}
          >
            {item.contentType === "image"
              ? shortenPath(item.originalFilePath || item.imagePath || "")
              : t("characters", { count: item.textContent?.length ?? 0 })}
          </span>
        )}
      </div>

      {/* Cmd押下時のURLオーバーレイ */}
      {isUrlCard && isCmdPressed && (
        <div
          className={cn(
            "absolute inset-0 rounded-2xl smooth-corners",
            "flex flex-col items-center justify-center gap-2 transition-opacity",
            "bg-background/30 pointer-events-none",
          )}
        >
          <ExternalLink className="w-8 h-8 text-primary" />
          <span className="text-sm font-medium text-foreground">
            Press Enter to open URL
          </span>
        </div>
      )}

      {/* コピー完了オーバーレイ */}
      {isCopied && (
        <div
          className={cn(
            "absolute inset-0 rounded-2xl smooth-corners",
            "flex flex-col items-center justify-center gap-2",
            "bg-green-500/90 pointer-events-none",
            "animate-in fade-in zoom-in-95 duration-200",
          )}
        >
          <Check className="w-10 h-10 text-white" />
          <span className="text-sm font-bold text-white">{t("copied")}</span>
        </div>
      )}

      {/* ホバー時のアクションボタン */}
      <div
        className={cn(
          "absolute inset-0 rounded-2xl smooth-corners",
          "flex items-center justify-center gap-2 opacity-0 hover:opacity-100 transition-opacity",
          isSecretMode ? "bg-gray-900/80" : "bg-background/50",
        )}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin();
          }}
          className={cn(
            "p-2 rounded-full transition-colors cursor-pointer",
            item.isPinned
              ? "bg-primary text-primary-foreground"
              : "bg-muted hover:bg-muted/80 text-foreground",
          )}
          title={item.isPinned ? t("panel:card.unpin") : t("panel:card.pin")}
        >
          <Pin className="w-4 h-4" />
        </button>
        {onToggleSecret && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleSecret();
            }}
            className={cn(
              "p-2 rounded-full transition-colors cursor-pointer",
              item.isSecret
                ? "bg-purple-500 text-white"
                : "bg-muted hover:bg-muted/80 text-foreground",
            )}
            title={
              item.isSecret
                ? t("panel:card.removeSecret")
                : t("panel:card.markSecret")
            }
          >
            <Lock className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="p-2 rounded-full bg-destructive/10 hover:bg-destructive/20 text-destructive transition-colors cursor-pointer"
          title={t("panel:card.delete")}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
});

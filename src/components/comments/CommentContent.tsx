"use client";

import type { ReactNode } from "react";
import { memo, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { getCommentEmojiSrc } from "@/lib/comments/emoji";
import LoadingImage from "@/components/LoadingImage";
import { ImageOff } from "lucide-react";
import { LinkifyIt, REBuilder } from "linkify-it";
import {
  isCommentStampRegion,
  type CommentStamp,
} from "@/lib/comments/stamps";
import {
  resolveCommentStamp,
  type CommentStampLookup,
} from "@/lib/comments/comment-content";
import { cn } from "@/lib/utils";

const BandoriStampView = dynamic(() => import("@/components/bandori/BandoriStampView"), {
  // Keep a deferred stamp from suspending the already-visible page.
  loading: () => null,
});
const NO_STAMPS: CommentStampLookup = new Map();

type CommentContentTextToken = {
  type: "text";
  value: string;
};

type CommentContentLinkToken = {
  type: "link";
  value: string;
  href: string;
  index: number;
};

type CommentContentEmojiToken = {
  type: "emoji";
  raw: string;
  name: string;
  src: string;
  index: number;
};

type CommentContentStampToken = {
  type: "stamp";
  raw: string;
  stamp: CommentStamp;
  index: number;
};

type CommentContentToken =
  | CommentContentTextToken
  | CommentContentLinkToken
  | CommentContentEmojiToken
  | CommentContentStampToken;

// Use linkify-it's paired-scope extension for CJK titles inside URL paths.
class CommentLinkREBuilder extends REBuilder {
  override get_path_extra(): RegExp {
    return this.cache.commentBrackets ??= new RegExp(
      ["（）", "［］", "｛｝", "｟｠", "｢｣", "〈〉", "《》", "「」", "『』", "【】", "〔〕", "〖〗", "〘〙", "〚〛"]
        .map(([open, close]) => this.nestedPairRE(open, close)).join("|") + "|",
    );
  }
}

const commentLinks = new LinkifyIt({
  fuzzyLink: false,
  fuzzyEmail: false,
  rebuilder: new CommentLinkREBuilder(),
}).add("ftp:", null).add("mailto:", null).add("//", null);

const COMMENT_CONTENT_TOKEN_PATTERN = /:stamp-([a-z]{2})-(\d+)(?:-(changed))?:|:([A-Za-z0-9_+-]+):/g;

function parseCommentContent(content: string, stampLookup: CommentStampLookup): CommentContentToken[] {
  const tokens: CommentContentToken[] = [];
  let cursor = 0;
  for (const match of commentLinks.match(content) ?? []) {
    // A path apostrophe can make the library include the surrounding closing quote.
    const quote = content[match.index - 1];
    const value = (quote === "'" || quote === '"') && match.raw.endsWith(quote)
      ? match.raw.slice(0, -1) : match.raw;
    let url: URL;
    try { url = new URL(value); } catch { continue; }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    tokens.push(...parseCommentText(content.slice(cursor, match.index), stampLookup, cursor));
    tokens.push({ type: "link", value, href: url.href, index: match.index });
    cursor = match.index + value.length;
  }
  tokens.push(...parseCommentText(content.slice(cursor), stampLookup, cursor));
  return tokens;
}

function parseCommentText(content: string, stampLookup: CommentStampLookup, offset: number): CommentContentToken[] {
  const tokens: CommentContentToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  COMMENT_CONTENT_TOKEN_PATTERN.lastIndex = 0;

  while ((match = COMMENT_CONTENT_TOKEN_PATTERN.exec(content)) !== null) {
    const [raw, stampRegion, stampId, changedMarker, emojiName] = match;
    let token: CommentContentToken | null = null;

    if (stampRegion && stampId) {
      if (isCommentStampRegion(stampRegion)) {
        const id = Number.parseInt(stampId, 10);
        const stamp = Number.isSafeInteger(id)
          ? resolveCommentStamp(
            stampLookup,
            stampRegion,
            id,
            changedMarker ? "changed" : "normal",
          )
          : null;
        token = stamp ? { type: "stamp", raw, stamp, index: offset + match.index } : null;
      }
    } else if (emojiName) {
      const src = getCommentEmojiSrc(emojiName);
      token = src ? { type: "emoji", raw, name: emojiName, src, index: offset + match.index } : null;
    }

    if (!token) continue;

    if (match.index > cursor) {
      tokens.push({ type: "text", value: content.slice(cursor, match.index) });
    }

    tokens.push(token);
    cursor = match.index + raw.length;
  }

  if (cursor < content.length) {
    tokens.push({ type: "text", value: content.slice(cursor) });
  }

  return tokens;
}

function isJumboEmojiContent(tokens: readonly CommentContentToken[]): boolean {
  let hasEmoji = false;

  for (const token of tokens) {
    if (token.type === "emoji") {
      hasEmoji = true;
      continue;
    }

    if (token.type === "stamp") {
      continue;
    }

    if (/\S/u.test(token.value)) {
      return false;
    }
  }

  return hasEmoji;
}

function CommentContentEmoji({ token, variant }: { token: CommentContentEmojiToken; variant: "inline" | "jumbo" }) {
  const common = useTranslations("common");
  const [failed, setFailed] = useState(false);
  const isJumbo = variant === "jumbo";
  const size = isJumbo ? 48 : 24;

  return (
    <span
      title={token.raw}
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-block shrink-0 cursor-default overflow-hidden",
        isJumbo ? "align-middle" : "mx-0.5 align-[-0.25em]",
      )}
    >
      {failed ? (
        <span role="img" aria-label={`${token.raw} ${common("states.imageUnavailable")}`}
          className="absolute inset-0 flex items-center justify-center bg-[var(--theme-color-control-background-muted)] text-[var(--theme-color-text-muted)]">
          <ImageOff size={isJumbo ? 20 : 12} aria-hidden="true" />
        </span>
      ) : (
        <LoadingImage src={token.src} alt={token.raw} loadingLabel={common("states.loading")}
          width={size} height={size} loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-contain" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

function renderCommentEmojiToken(token: CommentContentEmojiToken, variant: "inline" | "jumbo") {
  return <CommentContentEmoji key={`${token.src}-${token.index}`} token={token} variant={variant} />;
}

function renderCommentStampToken(token: CommentContentStampToken) {
  return <BandoriStampView key={`${token.raw}-${token.index}`} stamp={token.stamp} label={token.raw} />;
}

function renderCommentContentTokens(tokens: readonly CommentContentToken[]) {
  return tokens.map((token) => {
    if (token.type === "text") return token.value;
    if (token.type === "link") return <a key={`link-${token.index}`} href={token.href} target="_blank" rel="noopener noreferrer"
      className="hhwx-text-link underline" onPointerDown={event => event.stopPropagation()} onContextMenu={event => event.stopPropagation()}
      onKeyDown={event => { if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) event.stopPropagation(); }}>{token.value}</a>;

    if (token.type === "stamp") {
      return renderCommentStampToken(token);
    }

    return renderCommentEmojiToken(token, "inline");
  });
}

function renderJumboEmojiRows(tokens: readonly CommentContentToken[]) {
  const rows: ReactNode[][] = [[]];

  for (const token of tokens) {
    if (token.type === "emoji") {
      rows[rows.length - 1].push(renderCommentEmojiToken(token, "jumbo"));
    } else if (token.type === "stamp") {
      rows[rows.length - 1].push(renderCommentStampToken(token));
    } else if (token.type === "text") {
      const lineBreaks = token.value.match(/\r\n|\r|\n/g)?.length ?? 0;
      for (let index = 0; index < lineBreaks; index += 1) {
        rows.push([]);
      }
    }
  }

  return rows
    .filter((row) => row.length > 0)
    .map((row, index) => (
      <span key={`emoji-row-${index}`} className="flex flex-wrap items-center gap-1.5">
        {row}
      </span>
    ));
}

export const CommentContent = memo(function CommentContent({
  content,
  isDeleted,
  stampLookup = NO_STAMPS,
  className,
  inline = false,
}: {
  content: string;
  isDeleted: boolean;
  stampLookup?: CommentStampLookup;
  className?: string;
  inline?: boolean;
}) {
  const t = useTranslations("comments");
  const contentClassName = isDeleted ? "text-[var(--theme-color-text-muted)] opacity-70" : "text-[var(--theme-color-text-default)]";
  const tokens = useMemo(
    () => (isDeleted ? [] : parseCommentContent(content, stampLookup)),
    [content, isDeleted, stampLookup],
  );

  if (isDeleted) {
    return (
      <p className={cn("mt-2 whitespace-pre-wrap wrap-break-word text-[15px] leading-[26px] wrap-anywhere", contentClassName, className)}>
        {t("states.deleted")}
      </p>
    );
  }

  if (inline) return <span className={className}>{renderCommentContentTokens(tokens)}</span>;

  if (isJumboEmojiContent(tokens)) {
    return (
      <div className={cn("mt-2 flex flex-col items-start gap-1 wrap-anywhere", contentClassName, className)}>
        {renderJumboEmojiRows(tokens)}
      </div>
    );
  }

  return (
    <p className={cn("mt-2 whitespace-pre-wrap wrap-break-word text-[15px] leading-[26px] wrap-anywhere", contentClassName, className)}>
      {renderCommentContentTokens(tokens)}
    </p>
  );
});

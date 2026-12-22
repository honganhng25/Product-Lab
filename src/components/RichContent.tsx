import { useMemo } from 'react';
import { Markdown } from '../lib';
import { hasRichMarkup, sanitizeRichHtml } from '../richText';

/**
 * Safely renders rich HTML captured from RichTextEditor, or gracefully falls back
 * to Markdown / plain text for legacy records.
 */
export function RichContent({
  html,
  fallbackText,
  fallback,
  className = '',
  inline = false,
}: {
  html?: string;
  fallbackText?: string;
  fallback?: string;
  className?: string;
  inline?: boolean;
}) {
  const text = fallbackText ?? fallback;
  const cls = className ? `rte-rendered ${className}` : 'rte-rendered';
  const sourceHtml = html && html.trim()
    ? html
    : text && hasRichMarkup(text)
      ? text
      : '';

  const safeHtml = useMemo(() => (sourceHtml ? sanitizeRichHtml(sourceHtml) : ''), [sourceHtml]);

  if (safeHtml) {
    if (inline) {
      return <span className={cls} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
    }
    return <div className={cls} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
  }

  if (!text) return null;
  return <Markdown src={text} className={cls} />;
}

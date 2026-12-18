'use client';

import { useId, useRef, useState } from 'react';

const AI_CHATS = [
  { name: 'Claude', href: 'https://claude.ai/new' },
  { name: 'Gemini', href: 'https://gemini.google.com/app' },
  { name: 'ChatGPT', href: 'https://chatgpt.com/' },
] as const;

export function AiPromptCard({
  heading,
  description,
  text,
  dataText,
}: {
  heading: string;
  description: string;
  /** Full prompt: the ask, rules and output format plus the chart data. */
  text: string;
  /** Chart data only, without the ask. */
  dataText: string;
}) {
  const headingId = useId();
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [includeTask, setIncludeTask] = useState(true);
  const current = includeTask ? text : dataText;

  async function copy(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(current);
      setCopied(true);
    } catch {
      const el = areaRef.current;
      if (!el) return false;
      el.focus();
      el.select();
      setCopied(document.execCommand('copy'));
    }
    window.setTimeout(() => setCopied(false), 2000);
    return true;
  }

  function copyAndOpen(href: string) {
    // Open in the same click so the new tab is not blocked, then copy for paste.
    window.open(href, '_blank', 'noopener,noreferrer');
    void copy();
  }

  return (
    <section
      aria-labelledby={headingId}
      className="surface-card flex flex-col gap-4 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={headingId} className="font-serif text-xl font-medium">
            {heading}
          </h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className="btn-primary cursor-pointer shrink-0 px-4 py-2 text-sm"
        >
          {copied ? '已複製' : includeTask ? '複製提示詞' : '複製資料'}
        </button>
      </div>
      <div className="flex flex-col gap-1">
        <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={includeTask}
            onChange={e => {
              setIncludeTask(e.target.checked);
              setCopied(false);
            }}
          />
          包含題目
        </label>
        <p className="text-sm text-muted">
          {includeTask
            ? '含解讀題目與寫作要求，貼上後 AI 會直接開始解讀。'
            : '只複製命盤資料，不含解讀題目。'}
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? (includeTask ? '提示詞已複製到剪貼簿' : '資料已複製到剪貼簿') : ''}
      </p>
      <textarea
        ref={areaRef}
        readOnly
        value={current}
        rows={16}
        spellCheck={false}
        aria-label={heading}
        className="surface-inset w-full resize-y rounded-[1.25rem] p-3 font-mono text-xs leading-relaxed text-fg"
      />
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">
          複製後開啟新分頁，再於對話框貼上{includeTask ? '提示詞' : '資料'}。
        </p>
        <div className="flex flex-wrap gap-2">
          {AI_CHATS.map(chat => (
            <button
              key={chat.name}
              type="button"
              onClick={() => copyAndOpen(chat.href)}
              aria-label={`複製${includeTask ? '提示詞' : '資料'}並開啟 ${chat.name}（新分頁）`}
              className="btn-secondary cursor-pointer gap-1.5 px-4 py-2 text-sm"
            >
              {chat.name}
              <span aria-hidden="true" className="text-muted">
                ↗
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

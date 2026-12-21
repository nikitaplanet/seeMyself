'use client';

import { TAG_NAMES } from '@/lib/iching/kb';

// 問事分類的複選標籤（易經卜卦與塔羅占卜共用同一組分類）。
export function TagPicker({ tags, onChange }: { tags: string[]; onChange: (next: string[]) => void }) {
    return (
        <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className="mb-2 p-0 font-medium">
                分類<span className="font-normal text-muted">（選填，可複選）</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
                {TAG_NAMES.map((tag) => {
                    const on = tags.includes(tag);
                    return (
                        <button
                            key={tag}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                                onChange(on ? tags.filter((t) => t !== tag) : [...tags, tag])
                            }
                            className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${
                                on
                                    ? 'border-accent bg-surface-2 text-accent'
                                    : 'border-border bg-surface hover:border-accent'
                            }`}
                        >
                            {tag}
                        </button>
                    );
                })}
            </div>
        </fieldset>
    );
}

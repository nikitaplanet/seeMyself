'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { analyzeLifeNumber, personalYears, type LifeNumberAnalysis } from '@/lib/lifenum/compute';
import { MASTER_PROFILE, NUMBER_PROFILE, SOURCES, YEAR_THEME } from '@/lib/lifenum/kb';
import { buildLifeNumberAiPrompt } from '@/lib/lifenum/prompt';
import { formulaText, lifeNumberItems } from '@/lib/lifenum/report';
import { AiPromptCard } from '../AiPromptCard';
import { ChartMeaningCard } from '../ChartMeaningCard';

// 生命靈數分頁（個人盤）。只用出生日期，計算全在瀏覽器端，不需要 API。

function Card({ title, children }: { title: ReactNode; children: ReactNode }) {
    const id = useId();
    return (
        <section
            aria-labelledby={id}
            className="surface-card flex min-w-0 flex-col gap-4 p-4 sm:p-5"
        >
            <h2 id={id} className="text-lg font-semibold">
                {title}
            </h2>
            {children}
        </section>
    );
}

function Summary({ a, thisYear }: { a: LifeNumberAnalysis; thisYear: number }) {
    const prof = NUMBER_PROFILE[a.lifeNumber];
    const { current } = personalYears(a, thisYear);
    const rows: Array<[string, ReactNode]> = [
        ['卓越數', a.master ? `${a.master}（${MASTER_PROFILE[a.master].role}）` : '無'],
        ['天賦數', a.talent === null ? '無' : [...String(a.talent)].join('、')],
        ['生日數', `${a.birthdayNumber}（${NUMBER_PROFILE[a.birthdayNumber].energy}）`],
        ['星座數', `${a.zodiacNumber}（${a.zodiacSign}座）`],
        ['空缺數', a.missing.length ? a.missing.join('、') : '無'],
        [`${current.year} 流年`, `${current.number}（${YEAR_THEME[current.number].stage}）`],
    ];
    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
                <span
                    aria-hidden="true"
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-surface-2 font-serif text-5xl text-accent"
                >
                    {a.lifeNumber}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-lg font-medium">
                        命數 {a.lifeNumber}：{prof.role}
                    </p>
                    <p className="text-sm text-muted">{prof.traits}</p>
                </div>
            </div>
            <p className="rounded-md bg-surface-2 px-3 py-2 text-sm break-all tabular-nums">
                <span className="text-muted">出生日期 {a.date}：</span>
                {formulaText(a)}
            </p>
            <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="m-0">{v}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function Grid({ a }: { a: LifeNumberAnalysis }) {
    return (
        <div className="flex flex-col gap-4">
            <ol
                aria-label="九宮格，1 到 9 各自的圈數"
                className="mx-auto grid w-full max-w-xs list-none grid-cols-3 gap-2 p-0"
            >
                {a.grid.map((c) => (
                    <li
                        key={c.n}
                        className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-md border ${
                            c.count === 0
                                ? 'border-dashed border-border text-muted'
                                : c.count >= 2
                                  ? 'border-accent bg-surface-2'
                                  : 'border-border bg-surface-2'
                        }`}
                    >
                        <span className="font-serif text-2xl">{c.n}</span>
                        <span className="text-xs tabular-nums text-muted">
                            {c.count === 0 ? '空缺' : `${c.count} 個圈`}
                        </span>
                        <span
                            aria-hidden="true"
                            className="flex h-2 flex-wrap justify-center gap-0.5"
                        >
                            {Array.from({ length: Math.min(c.count, 8) }, (_, i) => (
                                <span
                                    key={i}
                                    className="inline-block h-1.5 w-1.5 rounded-full bg-accent"
                                />
                            ))}
                        </span>
                    </li>
                ))}
            </ol>
            <div className="flex flex-col gap-1.5 text-sm">
                <p className="text-muted">已連成的線</p>
                {a.lines.length ? (
                    <ul className="flex list-none flex-wrap gap-1.5 p-0">
                        {a.lines.map((l) => (
                            <li
                                key={l.id}
                                className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs"
                            >
                                {l.numbers.join('-')} {l.name}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>沒有連成線的組合。</p>
                )}
            </div>
            <p className="text-sm text-muted">
                出生年月日的數字、加總過程出現的數字、星座數，各畫一個圈；0 不畫。
            </p>
        </div>
    );
}

export function LifeNumberTab({
    date,
    sunSign,
    year,
}: {
    /** 出生日期 'YYYY-MM-DD' from the chart's stored birth input. */
    date: string;
    /** 星盤已算出時的太陽星座（0 = 牡羊）；沒有就依日期表推算。 */
    sunSign?: number | null;
    /** 算流年用的西元年；預設是今天的年份（測試時固定）。 */
    year?: number;
}) {
    const [currentYear] = useState(() => new Date().getFullYear());
    const thisYear = year ?? currentYear;
    const analysis = useMemo(() => analyzeLifeNumber(date, sunSign), [date, sunSign]);

    if (!analysis) {
        return (
            <p role="alert" className="rounded-md border border-danger px-3 py-2 text-danger">
                出生日期無法判讀，暫時無法計算生命靈數。
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
                <Card title="生命靈數">
                    <Summary a={analysis} thisYear={thisYear} />
                </Card>
                <Card title="九宮格">
                    <Grid a={analysis} />
                </Card>
            </div>
            <ChartMeaningCard
                heading="生命靈數說明"
                lead="標題旁是欄位含義；意思說明依這個出生日期算出的數字解說。每張卡片下方的標籤是判讀依據。"
                items={lifeNumberItems(analysis, thisYear)}
            />
            <AiPromptCard
                heading="提供給 AI 的提示詞"
                description="複製後可貼到 ChatGPT、Claude 等，請它依這份生命靈數資料做解讀。內容含出生日期。"
                text={buildLifeNumberAiPrompt(analysis, thisYear)}
                dataText={buildLifeNumberAiPrompt(analysis, thisYear, { includeTask: false })}
            />
            <Card title="參考資料">
                <p className="text-sm text-muted">
                    這一頁的算法與說明統整自下列公開文章；各家說法不同的地方，寫在上方「算法與流派差異」。
                </p>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                    {SOURCES.map((s) => (
                        <li key={s.href}>
                            <a
                                href={s.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline hover:text-accent"
                            >
                                {s.title}
                                <span className="sr-only">（另開新視窗）</span>
                            </a>
                        </li>
                    ))}
                </ul>
            </Card>
        </div>
    );
}

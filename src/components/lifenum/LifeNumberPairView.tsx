'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { analyzeLifeNumber } from '@/lib/lifenum/compute';
import { MASTER_PROFILE, NUMBER_PROFILE, YEAR_THEME } from '@/lib/lifenum/kb';
import {
    analyzeLifeNumberSynastry,
    buildLifeNumberSynastryAiPrompt,
    lifeNumberSynastryItems,
    pairYears,
    relationLabel,
    type LifeNumberPartner,
    type LifeNumberSynastry,
} from '@/lib/lifenum/synastry';
import { AiPromptCard } from '../AiPromptCard';
import { ChartMeaningCard } from '../ChartMeaningCard';

// 生命靈數分頁（雙人合盤）。只用兩人的出生日期，計算全在瀏覽器端，不需要 API。
// 兩人的顏色沿用合盤頁的慣例：第一位 personality、第二位 design。

export interface LifeNumberPairSubject {
    name: string;
    /** 出生日期 'YYYY-MM-DD' */
    date: string;
    /** 星盤已算出時的太陽星座（0 = 牡羊）；沒有就依日期表推算。 */
    sunSign?: number | null;
}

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

function PairTable({
    a,
    b,
    syn,
    thisYear,
}: {
    a: LifeNumberPartner;
    b: LifeNumberPartner;
    syn: LifeNumberSynastry;
    thisYear: number;
}) {
    const y = pairYears(a.analysis, b.analysis, thisYear);
    const cell = (x: LifeNumberPartner, year: number) => {
        const n = x.analysis;
        return {
            life: `${n.lifeNumber}（${NUMBER_PROFILE[n.lifeNumber].role}）`,
            master: n.master ? `${n.master}（${MASTER_PROFILE[n.master].role}）` : '無',
            talent: n.talent === null ? '無' : [...String(n.talent)].join('、'),
            birthday: `${n.birthdayNumber}（${NUMBER_PROFILE[n.birthdayNumber].energy}）`,
            zodiac: `${n.zodiacNumber}（${n.zodiacSign}座）`,
            missing: n.missing.length ? n.missing.join('、') : '無',
            year: `${year}（${YEAR_THEME[year].stage}）`,
        };
    };
    const ca = cell(a, y.current.a);
    const cb = cell(b, y.current.b);
    const rows: Array<[string, string, string]> = [
        ['命數', ca.life, cb.life],
        ['卓越數', ca.master, cb.master],
        ['天賦數', ca.talent, cb.talent],
        ['生日數', ca.birthday, cb.birthday],
        ['星座數', ca.zodiac, cb.zodiac],
        ['空缺數', ca.missing, cb.missing],
        [`${y.current.year} 流年`, ca.year, cb.year],
    ];
    return (
        <Card title="兩人的生命靈數">
            <div className="flex items-center gap-3">
                <span
                    aria-hidden="true"
                    className="flex shrink-0 items-center gap-2 font-serif text-4xl"
                >
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-personality">
                        {syn.life.a}
                    </span>
                    <span className="text-2xl text-muted">×</span>
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-design">
                        {syn.life.b}
                    </span>
                </span>
                <p className="min-w-0 text-lg font-medium">
                    命數 {syn.life.a} × {syn.life.b}：{relationLabel(syn.life)}
                </p>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[20rem] border-collapse text-sm">
                    <thead>
                        <tr className="border-b border-border text-left">
                            <th scope="col" className="py-2 pr-3 font-medium text-muted">
                                <span className="sr-only">項目</span>
                            </th>
                            <th
                                scope="col"
                                className="break-all py-2 pr-3 font-semibold text-personality"
                            >
                                {a.name}
                            </th>
                            <th scope="col" className="break-all py-2 font-semibold text-design">
                                {b.name}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rows.map(([label, x, z]) => (
                            <tr key={label}>
                                <th
                                    scope="row"
                                    className="whitespace-nowrap py-2 pr-3 text-left font-normal text-muted"
                                >
                                    {label}
                                </th>
                                <td className="py-2 pr-3">{x}</td>
                                <td className="py-2">{z}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}

function Dots({ count, className }: { count: number; className: string }) {
    return (
        <span aria-hidden="true" className="flex h-1.5 justify-center gap-0.5">
            {Array.from({ length: Math.min(count, 6) }, (_, i) => (
                <span key={i} className={`inline-block h-1.5 w-1.5 rounded-full ${className}`} />
            ))}
        </span>
    );
}

function PairGrid({
    a,
    b,
    syn,
}: {
    a: LifeNumberPartner;
    b: LifeNumberPartner;
    syn: LifeNumberSynastry;
}) {
    return (
        <Card title="合併九宮格">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted" aria-label="圖例">
                <li className="flex items-center gap-1.5">
                    <span
                        aria-hidden="true"
                        className="inline-block h-2.5 w-2.5 rounded-full bg-personality"
                    />
                    <span className="break-all">{a.name}</span>
                </li>
                <li className="flex items-center gap-1.5">
                    <span
                        aria-hidden="true"
                        className="inline-block h-2.5 w-2.5 rounded-full bg-design"
                    />
                    <span className="break-all">{b.name}</span>
                </li>
            </ul>
            <ol
                aria-label="合併九宮格，1 到 9 兩人各自的圈數"
                className="mx-auto grid w-full max-w-xs list-none grid-cols-3 gap-2 p-0"
            >
                {syn.grid.map((c) => {
                    const empty = c.a === 0 && c.b === 0;
                    const filled = (c.a === 0) !== (c.b === 0);
                    return (
                        <li
                            key={c.n}
                            className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-md border ${
                                empty
                                    ? 'border-dashed border-border text-muted'
                                    : filled
                                      ? 'border-accent bg-surface-2'
                                      : 'border-border bg-surface-2'
                            }`}
                        >
                            <span className="font-serif text-2xl">{c.n}</span>
                            {empty ? (
                                <span className="text-xs text-muted">都空缺</span>
                            ) : (
                                <>
                                    <span className="text-xs tabular-nums text-muted">
                                        <span className="sr-only">{a.name} </span>
                                        <span className="text-personality">{c.a}</span>
                                        <span aria-hidden="true"> ・ </span>
                                        <span className="sr-only">個圈，{b.name} </span>
                                        <span className="text-design">{c.b}</span>
                                        <span className="sr-only">
                                            個圈{filled ? '，由一方補上' : ''}
                                        </span>
                                    </span>
                                    <Dots count={c.a} className="bg-personality" />
                                    <Dots count={c.b} className="bg-design" />
                                </>
                            )}
                        </li>
                    );
                })}
            </ol>
            <div className="flex flex-col gap-1.5 text-sm">
                <p className="text-muted">合在一起才連成的線</p>
                {syn.newLines.length ? (
                    <ul className="flex list-none flex-wrap gap-1.5 p-0">
                        {syn.newLines.map((l) => (
                            <li
                                key={l.id}
                                className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs"
                            >
                                {l.numbers.join('-')} {l.name}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>沒有多連出新的線。</p>
                )}
            </div>
            <p className="text-sm text-muted">
                每一格是兩人各自的圈數；框線加深的格子是一方空缺、由另一方補上的數字。
            </p>
        </Card>
    );
}

export function LifeNumberPairTab({
    a,
    b,
    year,
}: {
    a: LifeNumberPairSubject;
    b: LifeNumberPairSubject;
    /** 算流年用的西元年；預設是今天的年份（測試時固定）。 */
    year?: number;
}) {
    const [currentYear] = useState(() => new Date().getFullYear());
    const thisYear = year ?? currentYear;
    const analysisA = useMemo(() => analyzeLifeNumber(a.date, a.sunSign), [a.date, a.sunSign]);
    const analysisB = useMemo(() => analyzeLifeNumber(b.date, b.sunSign), [b.date, b.sunSign]);
    const syn = useMemo(
        () => (analysisA && analysisB ? analyzeLifeNumberSynastry(analysisA, analysisB) : null),
        [analysisA, analysisB],
    );

    if (!analysisA || !analysisB || !syn) {
        const bad = [
            [a, analysisA],
            [b, analysisB],
        ] as const;
        return (
            <p role="alert" className="rounded-md border border-danger px-3 py-2 text-danger">
                {bad
                    .filter(([, x]) => !x)
                    .map(([s]) => s.name)
                    .join('、')}
                的出生日期無法判讀，暫時無法計算生命靈數合盤。
            </p>
        );
    }

    const pa: LifeNumberPartner = { name: a.name, analysis: analysisA };
    const pb: LifeNumberPartner = { name: b.name, analysis: analysisB };

    return (
        <div className="flex flex-col gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
                <PairTable a={pa} b={pb} syn={syn} thisYear={thisYear} />
                <PairGrid a={pa} b={pb} syn={syn} />
            </div>
            <ChartMeaningCard
                heading="合盤報告書"
                lead="依兩人的出生日期比對而成；標題旁是欄位含義，每張卡片下方的標籤是判讀依據。這是互動傾向的說明，不是合不合的判決。"
                items={lifeNumberSynastryItems(pa, pb, syn, thisYear)}
            />
            <AiPromptCard
                heading="提供給 AI 的提示詞"
                description="複製後可貼到 ChatGPT、Claude 等，請它依兩人的生命靈數做合盤解讀。內容含兩人的出生日期。"
                text={buildLifeNumberSynastryAiPrompt(pa, pb, syn, thisYear)}
                dataText={buildLifeNumberSynastryAiPrompt(pa, pb, syn, thisYear, {
                    includeTask: false,
                })}
            />
        </div>
    );
}

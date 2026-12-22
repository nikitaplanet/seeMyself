'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CENTER_NAMES_ZH } from '@/lib/hd/constants';
import { CHANNEL_TRAIT } from '@/lib/hd/meaningReference';
import { buildHdAiPrompt } from '@/lib/hd/prompt';
import type { BirthInput, ChartResult, NodeMode } from '@/lib/hd/types';
import { buildAllAiPrompt } from '@/lib/ui/allPrompt';
import {
    parseStoredChart,
    postAstro,
    postBazi,
    postChart,
    readStoredChartRaw,
    saveStoredChart,
    subscribeStoredChart,
} from '@/lib/ui/chartClient';
import { ActivationTable } from './ActivationTable';
import { AiPromptCard } from './AiPromptCard';
import { AstroView } from './astro/AstroView';
import { HdMeaningCard } from './ChartMeaningCard';
import { LifeNumberTab } from './lifenum/LifeNumberView';
import { BaziView } from './bazi/BaziView';
import { BodyGraph } from './BodyGraph/BodyGraph';
import { ChartSummary } from './ChartSummary';
import { SaveChartButton } from './charts/SaveChartButton';
import { SensitivityPanel } from './SensitivityPanel';
import { TabButton } from './TabButton';
import { ZiweiView } from './ziwei/ZiweiView';

// Spec §11.2 — the result page. The chart arrives through sessionStorage (never the URL). During
// prerender / SSR there is no sessionStorage, so the server snapshot is `undefined` and a skeleton
// is shown; the client then reads the stored chart (or shows the empty state).

const serverSnapshot = (): string | null | undefined => undefined;

// 姓名學 runs in the browser; its engine and the 康熙 dictionary are a separate chunk that is only
// downloaded when the tab is first opened.
const NamePersonalTab = dynamic(() => import('./name/NameView').then((m) => m.NamePersonalTab), {
    ssr: false,
    loading: () => (
        <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
            正在載入姓名學字典…
        </p>
    ),
});

// 易經卜卦同樣在瀏覽器端計算；64 卦的經文與曆法換算放在獨立的 chunk，打開分頁才下載。
const IchingTab = dynamic(() => import('./iching/IchingView').then((m) => m.IchingTab), {
    ssr: false,
    loading: () => (
        <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
            正在載入易經卜卦…
        </p>
    ),
});

// 塔羅占卜同樣在瀏覽器端計算；78 張牌的牌義放在獨立的 chunk，打開分頁才下載。
const TarotTab = dynamic(() => import('./tarot/TarotView').then((m) => m.TarotTab), {
    ssr: false,
    loading: () => (
        <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
            正在載入塔羅占卜…
        </p>
    ),
});

export function ChartView() {
    const raw = useSyncExternalStore<string | null | undefined>(
        subscribeStoredChart,
        readStoredChartRaw,
        serverSnapshot,
    );
    const stored = useMemo(() => (raw === undefined ? undefined : parseStoredChart(raw)), [raw]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<
        'hd' | 'ziwei' | 'bazi' | 'astro' | 'name' | 'lifenum' | 'iching' | 'tarot' | 'all'
    >('hd');

    if (stored === undefined) return <ChartSkeleton />;
    if (stored === null) return <EmptyState />;

    const chart = stored.result;

    async function toggleNodeMode() {
        if (!stored || busy) return;
        const next: NodeMode = chart.meta.nodeMode === 'true' ? 'mean' : 'true';
        const input: BirthInput = {
            ...stored.input,
            options: { ...stored.input.options, nodeMode: next },
        };
        setBusy(true);
        setError(null);
        const res = await postChart(input);
        setBusy(false);
        // The 星盤 north node follows nodeMode, so drop it and let the tab refetch.
        if (res.ok)
            saveStoredChart({ ...stored, input, result: res.chart, astro: null, astroError: null });
        else setError(res.error.message);
    }

    return (
        <div aria-busy={busy} className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h1 className="font-serif text-3xl font-medium tracking-wide">
                    {stored.saved?.name ?? '排盤結果'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {tab === 'astro' ? (
                        <a
                            href="https://astrolabe.astroinfo.com.tw/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-accent hover:text-accent"
                        >
                            前往唐老師星盤
                            <span className="sr-only">（另開新視窗）</span>
                        </a>
                    ) : null}
                    <SaveChartButton stored={stored} />
                    <Link href="/" className="text-sm underline hover:text-accent">
                        重新輸入出生資料
                    </Link>
                </div>
            </div>
            {error ? (
                <p role="alert" className="rounded-md border border-danger px-3 py-2 text-danger">
                    {error}
                </p>
            ) : null}

            <div
                role="tablist"
                aria-label="命盤種類"
                className="tab-pill w-fit max-w-full flex-wrap"
            >
                <TabButton selected={tab === 'hd'} onClick={() => setTab('hd')}>
                    人類圖
                </TabButton>
                <TabButton selected={tab === 'ziwei'} onClick={() => setTab('ziwei')}>
                    紫微斗數
                </TabButton>
                <TabButton selected={tab === 'bazi'} onClick={() => setTab('bazi')}>
                    八字
                </TabButton>
                <TabButton selected={tab === 'astro'} onClick={() => setTab('astro')}>
                    星盤
                </TabButton>
                <TabButton selected={tab === 'name'} onClick={() => setTab('name')}>
                    姓名學
                </TabButton>
                <TabButton selected={tab === 'lifenum'} onClick={() => setTab('lifenum')}>
                    生命靈數
                </TabButton>
                <TabButton selected={tab === 'iching'} onClick={() => setTab('iching')}>
                    易經卜卦
                </TabButton>
                <TabButton selected={tab === 'tarot'} onClick={() => setTab('tarot')}>
                    塔羅占卜
                </TabButton>
                <TabButton selected={tab === 'all'} onClick={() => setTab('all')}>
                    全部提示詞
                </TabButton>
            </div>

            {tab === 'ziwei' ? (
                <ZiweiView
                    chart={stored.ziwei}
                    timeUnknown={stored.timeUnknown}
                    error={stored.ziweiError}
                    input={stored.input}
                />
            ) : tab === 'bazi' ? (
                <BaziTab stored={stored} />
            ) : tab === 'astro' ? (
                <AstroTab stored={stored} />
            ) : tab === 'name' ? (
                <NamePersonalTab
                    subject={{
                        savedId: stored.saved?.id ?? null,
                        chartName: stored.saved?.name ?? null,
                        date: stored.input.date,
                        time: stored.input.time,
                    }}
                />
            ) : tab === 'iching' ? (
                <IchingTab />
            ) : tab === 'tarot' ? (
                <TarotTab />
            ) : tab === 'all' ? (
                <AllPromptTab stored={stored} />
            ) : tab === 'lifenum' ? (
                <LifeNumberTab
                    date={stored.input.date}
                    sunSign={stored.astro?.bodies.find((b) => b.key === 'sun')?.sign ?? null}
                />
            ) : (
                <div
                    className={`flex flex-col gap-6 ${busy ? 'opacity-60 transition-opacity' : ''}`}
                >
                    <div className="grid gap-6 lg:grid-cols-2">
                        <div className="flex flex-col gap-6">
                            <ChartSummary
                                stored={stored}
                                busy={busy}
                                onToggleNodeMode={toggleNodeMode}
                            />
                            <section
                                aria-labelledby="graph-title"
                                className="surface-card flex flex-col gap-2 p-4 sm:p-5"
                            >
                                <h2 id="graph-title" className="text-lg font-semibold">
                                    人體圖
                                </h2>
                                <GraphLegend />
                                <BodyGraph chart={chart} />
                            </section>
                        </div>
                        <div className="flex flex-col gap-6">
                            <ActivationTable activations={chart.activations} />
                            <SensitivityPanel chart={chart} timeUnknown={stored.timeUnknown} />
                            <ChannelList chart={chart} />
                        </div>
                    </div>
                    <HdMeaningCard chart={chart} />
                    <AiPromptCard
                        heading="提供給 AI 的提示詞"
                        description="複製後可貼到 ChatGPT、Claude 等，請它依這份人類圖做解讀。內容含出生資料。"
                        text={buildHdAiPrompt({
                            input: stored.input,
                            result: stored.result,
                            timeUnknown: stored.timeUnknown,
                            placeLabel: stored.placeLabel,
                        })}
                        dataText={buildHdAiPrompt(
                            {
                                input: stored.input,
                                result: stored.result,
                                timeUnknown: stored.timeUnknown,
                                placeLabel: stored.placeLabel,
                            },
                            { includeTask: false },
                        )}
                    />
                </div>
            )}
        </div>
    );
}

function BaziTab({ stored }: { stored: NonNullable<ReturnType<typeof parseStoredChart>> }) {
    useEffect(() => {
        if (stored.bazi || stored.baziError || !stored.input.gender) return;
        let cancelled = false;
        void postBazi(stored.input, stored.timeUnknown).then((res) => {
            if (cancelled) return;
            if (res.ok) saveStoredChart({ ...stored, bazi: res.chart, baziError: null });
            else
                saveStoredChart({
                    ...stored,
                    bazi: null,
                    baziError: res.error.message,
                });
        });
        return () => {
            cancelled = true;
        };
    }, [stored]);
    if (!stored.bazi && !stored.baziError && stored.input.gender) {
        return (
            <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
                正在排出八字命盤…
            </p>
        );
    }
    return (
        <BaziView chart={stored.bazi} timeUnknown={stored.timeUnknown} error={stored.baziError} />
    );
}

function AstroTab({ stored }: { stored: NonNullable<ReturnType<typeof parseStoredChart>> }) {
    useEffect(() => {
        if (stored.astro || stored.astroError) return;
        let cancelled = false;
        void postAstro(stored.input, stored.timeUnknown).then((res) => {
            if (cancelled) return;
            if (res.ok) saveStoredChart({ ...stored, astro: res.chart, astroError: null });
            else
                saveStoredChart({
                    ...stored,
                    astro: null,
                    astroError: res.error.message,
                });
        });
        return () => {
            cancelled = true;
        };
    }, [stored]);
    if (!stored.astro && !stored.astroError) {
        return (
            <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
                正在排出星盤…
            </p>
        );
    }
    return (
        <AstroView
            chart={stored.astro}
            timeUnknown={stored.timeUnknown}
            error={stored.astroError}
        />
    );
}

// 全部提示詞：人類圖、紫微斗數、八字、星盤、生命靈數合成一份。八字與星盤可能還沒排過，先補齊再顯示。
function AllPromptTab({ stored }: { stored: NonNullable<ReturnType<typeof parseStoredChart>> }) {
    const [thisYear] = useState(() => new Date().getFullYear());
    const baziPending = !stored.bazi && !stored.baziError && Boolean(stored.input.gender);
    const astroPending = !stored.astro && !stored.astroError;
    // One fetch at a time: each save spreads `stored`, so two in flight would overwrite each other.
    useEffect(() => {
        if (!baziPending && !astroPending) return;
        let cancelled = false;
        if (baziPending) {
            void postBazi(stored.input, stored.timeUnknown).then((res) => {
                if (cancelled) return;
                if (res.ok) saveStoredChart({ ...stored, bazi: res.chart, baziError: null });
                else
                    saveStoredChart({
                        ...stored,
                        bazi: null,
                        baziError: res.error.message,
                    });
            });
        } else {
            void postAstro(stored.input, stored.timeUnknown).then((res) => {
                if (cancelled) return;
                if (res.ok) saveStoredChart({ ...stored, astro: res.chart, astroError: null });
                else
                    saveStoredChart({
                        ...stored,
                        astro: null,
                        astroError: res.error.message,
                    });
            });
        }
        return () => {
            cancelled = true;
        };
    }, [stored, baziPending, astroPending]);
    const all = useMemo(() => buildAllAiPrompt(stored, thisYear), [stored, thisYear]);
    if (baziPending || astroPending) {
        return (
            <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
                正在準備全部提示詞…
            </p>
        );
    }
    const description =
        `一次複製${all.included.join('、')}的提示詞，可貼到 ChatGPT、Claude 等。內容含出生資料。` +
        (all.missing.length ? `未包含：${all.missing.join('、')}（缺少性別或排盤失敗）。` : '');
    return (
        <AiPromptCard
            heading="全部提示詞"
            description={description}
            text={all.text}
            dataText={all.dataText}
        />
    );
}

function GraphLegend() {
    return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted" aria-label="圖例">
            <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-1.5 w-6 bg-personality" />
                個性
            </li>
            <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-1.5 w-6 bg-design" />
                設計
            </li>
            <li className="flex items-center gap-1.5">
                <svg aria-hidden="true" width="24" height="6" className="inline-block">
                    <defs>
                        <pattern
                            id="legend-both"
                            patternUnits="userSpaceOnUse"
                            width="6"
                            height="6"
                            patternTransform="rotate(45)"
                        >
                            <rect width="3" height="6" style={{ fill: 'var(--hd-personality)' }} />
                            <rect x="3" width="3" height="6" style={{ fill: 'var(--hd-design)' }} />
                        </pattern>
                    </defs>
                    <rect width="24" height="6" fill="url(#legend-both)" />
                </svg>
                兩側皆有
            </li>
            <li className="flex items-center gap-1.5">
                <span
                    aria-hidden="true"
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold"
                    style={{
                        background: 'var(--hd-gate-on)',
                        color: 'var(--hd-gate-on-text)',
                    }}
                >
                    1
                </span>
                已啟動閘門（可點選或用 Tab 檢視）
            </li>
        </ul>
    );
}

function ChannelList({ chart }: { chart: ChartResult }) {
    return (
        <section aria-labelledby="channels-title" className="surface-card flex flex-col gap-2 p-5">
            <h2 id="channels-title" className="text-lg font-semibold">
                已成立的通道
            </h2>
            {chart.channels.length === 0 ? (
                <p className="text-muted">
                    目前沒有已成立的通道，個人特色較分散在閘門與開放中心的學習上。這代表你很有彈性，能在不同人與環境中學到很多；選擇身邊的人時多用點心，他們會大大影響你的狀態。
                </p>
            ) : (
                <ul className="flex flex-col divide-y divide-border">
                    {chart.channels.map((c) => (
                        <li key={c.id} className="flex flex-col gap-1 py-2">
                            <div className="flex flex-wrap items-baseline gap-x-3">
                                <span className="w-14 font-semibold tabular-nums">{c.id}</span>
                                <span>
                                    {CENTER_NAMES_ZH[c.centers[0]]} —{' '}
                                    {CENTER_NAMES_ZH[c.centers[1]]}
                                </span>
                            </div>
                            {CHANNEL_TRAIT[c.id] ? (
                                <p className="text-sm text-muted">{CHANNEL_TRAIT[c.id]}</p>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function EmptyState() {
    return (
        <div className="surface-card mx-auto flex max-w-xl flex-col items-center gap-6 p-8 text-center">
            <div className="flex flex-col items-center gap-3">
                <h1 className="font-serif text-2xl font-medium">目前沒有排盤資料</h1>
                <p className="text-muted">
                    為了保護隱私，排盤結果只暫存在原本的瀏覽器分頁中；關閉分頁或直接開啟這個網址時，就不會有資料。
                </p>
            </div>
            <Link href="/" className="btn-primary px-6 py-2.5 text-sm">
                輸入出生資料
            </Link>
        </div>
    );
}

function ChartSkeleton() {
    const block = 'hd-skeleton rounded-lg bg-surface-2';
    return (
        <div aria-busy="true" aria-live="polite" className="flex flex-col gap-6">
            <p className="sr-only">正在載入排盤結果…</p>
            <div className={`${block} h-8 w-40`} />
            <div className="grid gap-6 lg:grid-cols-2">
                <div className="flex flex-col gap-6">
                    <div className={`${block} h-64`} />
                    <div className={`${block} mx-auto aspect-[400/640] w-full max-w-[480px]`} />
                </div>
                <div className="flex flex-col gap-6">
                    <div className={`${block} h-96`} />
                    <div className={`${block} h-40`} />
                </div>
            </div>
        </div>
    );
}

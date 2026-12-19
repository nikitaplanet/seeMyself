'use client';

import { useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { calendarOf } from '@/lib/iching/calendar';
import { castByTime, tossHexagram, tossLine } from '@/lib/iching/cast';
import { buildChart } from '@/lib/iching/chart';
import { TRIGRAMS } from '@/lib/iching/data/trigrams';
import { EFFECT_NAME, TAG_NAMES } from '@/lib/iching/kb';
import { buildIchingAiPrompt } from '@/lib/iching/prompt';
import { ichingItems, METHOD_NAMES, POSITION_NAMES } from '@/lib/iching/report';
import type { CastMethod, Hexagram, IchingChart, LineValue } from '@/lib/iching/types';
import {
    addDivination,
    NOTE_MAX,
    parseIchingHistory,
    QUESTION_MAX,
    readIchingHistoryRaw,
    removeDivination,
    subscribeIchingHistory,
    updateDivinationNote,
    type DivinationRecord,
} from '@/lib/ui/ichingHistoryStore';
import { AiPromptCard } from '../AiPromptCard';
import { ChartMeaningCard } from '../ChartMeaningCard';
import { TabButton } from '../TabButton';

// 易經卜卦分頁：起卦／歷史占卜兩個檢視。排盤與解讀全在瀏覽器端（src/lib/iching），紀錄存在
// localStorage。這個檔案由 ChartView 以 next/dynamic 載入（含 lunar-javascript 的曆法換算）。

type Draft = Array<LineValue | null>;
const EMPTY_DRAFT: Draft = [null, null, null, null, null, null];

const LINE_OPTIONS: Array<{ value: LineValue; name: string; coins: string }> = [
    { value: 7, name: '少陽', coins: '一背兩字' },
    { value: 8, name: '少陰', coins: '兩背一字' },
    { value: 9, name: '老陽（動）', coins: '三背' },
    { value: 6, name: '老陰（動）', coins: '三字' },
];

const serverSnapshot = (): string | null => null;

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:mm'，依這台裝置的當地時間。 */
export function formatCastAt(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Value for <input type="datetime-local">. */
const toLocalInput = (d: Date) => formatCastAt(d.toISOString()).replace(' ', 'T');

export function chartOfRecord(record: DivinationRecord): IchingChart {
    const moment = calendarOf(new Date(record.castAt));
    return buildChart({
        values: record.values,
        method: record.method,
        castAt: formatCastAt(record.castAt),
        dayPillar: moment.dayPillar,
        monthBranch: moment.monthBranch,
    });
}

function newId(): string {
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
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

/** 一爻的圖形：陽爻一條長橫，陰爻兩條短橫；動爻用強調色。 */
function LineGlyph({ yang, moving }: { yang: boolean; moving: boolean }) {
    const color = moving ? 'bg-accent' : 'bg-fg';
    return (
        <span aria-hidden="true" className="inline-flex h-2.5 w-16 shrink-0 items-stretch gap-2">
            {yang ? (
                <span className={`flex-1 rounded-sm ${color}`} />
            ) : (
                <>
                    <span className={`flex-1 rounded-sm ${color}`} />
                    <span className={`flex-1 rounded-sm ${color}`} />
                </>
            )}
        </span>
    );
}

// ---------------------------------------------------------------------------
// 起卦
// ---------------------------------------------------------------------------

function TagPicker({ tags, onChange }: { tags: string[]; onChange: (next: string[]) => void }) {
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

function CoinRows({ draft, onChange }: { draft: Draft; onChange: (next: Draft) => void }) {
    const set = (index: number, value: LineValue) =>
        onChange(draft.map((v, i) => (i === index ? value : v)));
    // 畫面由上爻排到初爻（卦由下往上長），輸入順序仍是初爻先。
    const order = [5, 4, 3, 2, 1, 0];
    const next = draft.findIndex((v) => v === null);
    return (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {order.map((i) => {
                const value = draft[i];
                return (
                    <li
                        key={i}
                        className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-3 py-2 ${
                            i === next ? 'border-accent' : 'border-border'
                        }`}
                    >
                        <span className="w-10 shrink-0 text-sm font-medium">
                            {POSITION_NAMES[i]}
                        </span>
                        {value === null ? (
                            <span aria-hidden="true" className="inline-block h-2.5 w-16 shrink-0" />
                        ) : (
                            <LineGlyph
                                yang={value === 7 || value === 9}
                                moving={value === 6 || value === 9}
                            />
                        )}
                        <div
                            role="group"
                            aria-label={`${POSITION_NAMES[i]}的結果`}
                            className="flex flex-wrap gap-1.5"
                        >
                            {LINE_OPTIONS.map((o) => (
                                <button
                                    key={o.value}
                                    type="button"
                                    aria-pressed={value === o.value}
                                    title={`${o.coins}（${o.value}）`}
                                    onClick={() => set(i, o.value)}
                                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${
                                        value === o.value
                                            ? 'border-accent bg-surface-2 text-accent'
                                            : 'border-border bg-surface hover:border-accent'
                                    }`}
                                >
                                    {o.name}
                                </button>
                            ))}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

function CastForm({ onCast }: { onCast: (record: DivinationRecord) => void }) {
    const questionId = useId();
    const timeId = useId();
    const [method, setMethod] = useState<CastMethod>('coins');
    const [question, setQuestion] = useState('');
    const [tags, setTags] = useState<string[]>([]);
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    const [timeText, setTimeText] = useState('');
    const [timeError, setTimeError] = useState<string | null>(null);

    const filled = draft.filter((v) => v !== null).length;
    const ready = filled === 6;

    function finish(values: LineValue[], castAt: Date, used: CastMethod) {
        onCast({
            id: newId(),
            question: question.trim().slice(0, QUESTION_MAX),
            tags,
            castAt: castAt.toISOString(),
            method: used,
            values,
            note: '',
        });
        setDraft(EMPTY_DRAFT);
        setQuestion('');
        setTags([]);
    }

    function tossNext() {
        const i = draft.findIndex((v) => v === null);
        if (i < 0) return;
        const value = tossLine();
        setDraft(draft.map((v, k) => (k === i ? value : v)));
    }

    function castCoins() {
        if (!ready) return;
        finish(draft as LineValue[], new Date(), 'coins');
    }

    function castTime() {
        const at = timeText ? new Date(timeText) : new Date();
        if (Number.isNaN(at.getTime())) {
            setTimeError('時間格式無法判讀，請重新選擇。');
            return;
        }
        setTimeError(null);
        try {
            finish(castByTime(calendarOf(at)), at, 'time');
        } catch {
            setTimeError('這個時間無法換算成農曆，請換一個時間。');
        }
    }

    return (
        <Card title="起卦">
            <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={questionId} className="font-medium mb-2">
                    想問的事<span className="font-normal text-muted">（選填）</span>
                </label>
                <input
                    id={questionId}
                    type="text"
                    autoComplete="off"
                    maxLength={QUESTION_MAX}
                    placeholder="可以留白，直接起卦"
                    value={question}
                    onChange={(e) => setQuestion(e.currentTarget.value)}
                    className="surface-inset w-full min-w-0 px-3 py-2 text-base text-fg placeholder:text-muted"
                />
                <p className="text-sm text-muted">
                    沒有填問題時，解讀會以卦象的基調與動爻的方向為主，不預設問事主題。
                </p>
            </div>
            <TagPicker tags={tags} onChange={setTags} />

            <div
                role="tablist"
                aria-label="起卦方式"
                className="tab-pill w-fit max-w-full flex-wrap"
            >
                <TabButton selected={method === 'coins'} onClick={() => setMethod('coins')}>
                    三枚銅錢
                </TabButton>
                <TabButton selected={method === 'time'} onClick={() => setMethod('time')}>
                    時間起卦
                </TabButton>
            </div>

            {method === 'coins' ? (
                <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted">
                        擲三枚銅錢六次，由初爻往上記。可以自己擲完照結果點選，也可以讓這裡替你搖。背面（沒有字的一面）記
                        3、字面記
                        2：一背兩字是少陽，兩背一字是少陰，三背是老陽，三字是老陰；老陽、老陰是動爻。
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={tossNext}
                            disabled={ready}
                            className="btn-secondary cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {ready ? '六爻已齊' : `搖${POSITION_NAMES[filled]}`}
                        </button>
                        <button
                            type="button"
                            onClick={() => setDraft(tossHexagram())}
                            className="btn-secondary cursor-pointer px-4 py-2 text-sm"
                        >
                            {filled ? '重搖六爻' : '一次搖完六爻'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setDraft(EMPTY_DRAFT)}
                            disabled={filled === 0}
                            className="btn-secondary cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            清除
                        </button>
                    </div>
                    <CoinRows draft={draft} onChange={setDraft} />
                    <p className="sr-only" aria-live="polite">
                        已完成 {filled} 爻，共 6 爻。
                    </p>
                    <button
                        type="button"
                        onClick={castCoins}
                        disabled={!ready}
                        className="btn-primary w-fit cursor-pointer px-6 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {ready ? '排盤解卦' : `還差 ${6 - filled} 爻`}
                    </button>
                </div>
            ) : (
                <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted">
                        依梅花易數的年月日時起卦法，把時間換成農曆後算出本卦與一個動爻。同一個時辰起的卦都相同，適合手邊沒有銅錢的時候。
                    </p>
                    <div className="flex min-w-0 flex-col gap-1">
                        <label htmlFor={timeId} className="font-medium">
                            起卦時間<span className="font-normal text-muted">（留白就用現在）</span>
                        </label>
                        <input
                            id={timeId}
                            type="datetime-local"
                            value={timeText}
                            onChange={(e) => setTimeText(e.currentTarget.value)}
                            className="surface-inset w-fit max-w-full px-3 py-2 text-base text-fg"
                        />
                    </div>
                    {timeError ? (
                        <p
                            role="alert"
                            className="rounded-md border border-danger px-3 py-2 text-sm text-danger"
                        >
                            {timeError}
                        </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={castTime}
                            className="btn-primary cursor-pointer px-6 py-2.5 text-sm"
                        >
                            依時間起卦
                        </button>
                        <button
                            type="button"
                            onClick={() => setTimeText(toLocalInput(new Date()))}
                            className="btn-secondary cursor-pointer px-4 py-2 text-sm"
                        >
                            填入現在時間
                        </button>
                    </div>
                </div>
            )}
        </Card>
    );
}

// ---------------------------------------------------------------------------
// 卦盤
// ---------------------------------------------------------------------------

function HexagramName({ label, hex }: { label: string; hex: Hexagram | null }) {
    return (
        <div className="flex min-w-0 flex-col gap-0.5 rounded-md bg-surface-2 px-3 py-2">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="m-0 font-serif text-lg">{hex ? hex.fullName : '無'}</dd>
            <dd className="m-0 text-xs text-muted">
                {hex ? `${TRIGRAMS[hex.palace].name}宮${hex.stage}` : '靜卦，沒有動爻'}
            </dd>
        </div>
    );
}

export function HexagramBoard({ chart }: { chart: IchingChart }) {
    const rows = [...chart.lines].reverse();
    return (
        <div className="flex flex-col gap-4">
            <dl className="m-0 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <HexagramName label="本卦" hex={chart.primary} />
                <HexagramName label="互卦" hex={chart.mutual} />
                <HexagramName label="變卦" hex={chart.changed} />
            </dl>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] border-collapse text-sm">
                    <caption className="sr-only">
                        {chart.primary.fullName}的六爻，由上爻排到初爻
                    </caption>
                    <thead>
                        <tr className="border-b border-border text-left text-muted">
                            <th scope="col" className="py-2 pr-3 font-medium">
                                爻位
                            </th>
                            <th scope="col" className="py-2 pr-3 font-medium">
                                六親
                            </th>
                            <th scope="col" className="py-2 pr-3 font-medium">
                                干支
                            </th>
                            <th scope="col" className="py-2 pr-3 font-medium">
                                爻象
                            </th>
                            <th scope="col" className="py-2 pr-3 font-medium">
                                變爻
                            </th>
                            <th scope="col" className="py-2 font-medium">
                                伏神
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rows.map((l) => (
                            <tr key={l.position}>
                                <th scope="row" className="py-2 pr-3 text-left font-normal">
                                    {l.title}
                                </th>
                                <td className="py-2 pr-3">{l.relative}</td>
                                <td className="py-2 pr-3 whitespace-nowrap">
                                    {l.stem}
                                    {l.branch}
                                    {l.wuxing}
                                    {l.void ? <Badge>空</Badge> : null}
                                    {l.monthBreak ? <Badge>破</Badge> : null}
                                </td>
                                <td className="py-2 pr-3">
                                    <span className="flex items-center gap-2 whitespace-nowrap">
                                        <LineGlyph yang={l.yang} moving={l.moving} />
                                        <span className="sr-only">
                                            {l.yang ? '陽爻' : '陰爻'}
                                            {l.moving ? '，動爻' : ''}
                                        </span>
                                        {l.moving ? (
                                            <span aria-hidden="true" className="text-accent">
                                                {l.yang ? '○' : '✕'}
                                            </span>
                                        ) : null}
                                        {l.isShi ? <Badge strong>世</Badge> : null}
                                        {l.isYing ? <Badge strong>應</Badge> : null}
                                    </span>
                                </td>
                                <td className="py-2 pr-3 whitespace-nowrap">
                                    {l.changed ? (
                                        <>
                                            {l.changed.relative} {l.changed.stem}
                                            {l.changed.branch}
                                            {l.changed.wuxing}
                                            <span className="text-muted">
                                                （{EFFECT_NAME[l.changed.effect]}）
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-muted">—</span>
                                    )}
                                </td>
                                <td className="py-2 whitespace-nowrap">
                                    {l.hidden ? (
                                        <>
                                            {l.hidden.relative} {l.hidden.stem}
                                            {l.hidden.branch}
                                            {l.hidden.wuxing}
                                        </>
                                    ) : (
                                        <span className="text-muted">—</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <dl className="m-0 grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted">起卦方式</dt>
                <dd className="m-0">{METHOD_NAMES[chart.method]}</dd>
                <dt className="text-muted">起卦時間</dt>
                <dd className="m-0 tabular-nums">{chart.castAt}</dd>
                <dt className="text-muted">日辰／月建</dt>
                <dd className="m-0">
                    {chart.dayPillar}日／{chart.monthBranch}月
                    <span className="text-muted">（旬空 {chart.voidBranches.join('、')}）</span>
                </dd>
                <dt className="text-muted">五行分布</dt>
                <dd className="m-0">
                    {(['木', '火', '土', '金', '水'] as const)
                        .map((w) => `${w} ${chart.elementSummary[w]}`)
                        .join('　')}
                </dd>
            </dl>
            <p className="text-sm text-muted">
                ○ 是老陽（陽動變陰），✕ 是老陰（陰動變陽）；「空」是旬空，「破」是月破。
            </p>
        </div>
    );
}

function Badge({ children, strong }: { children: ReactNode; strong?: boolean }) {
    return (
        <span
            className={`ml-1 inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs ${
                strong ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted'
            }`}
        >
            {children}
        </span>
    );
}

// ---------------------------------------------------------------------------
// 一次占卜的結果
// ---------------------------------------------------------------------------

function Reading({ record, onDelete }: { record: DivinationRecord; onDelete: () => void }) {
    const noteId = useId();
    const { chart, error } = useMemo(() => {
        try {
            return { chart: chartOfRecord(record), error: false };
        } catch {
            return { chart: null, error: true };
        }
    }, [record]);

    if (error || !chart) {
        return (
            <p role="alert" className="rounded-md border border-danger px-3 py-2 text-danger">
                這筆紀錄無法重新排盤，可以從歷史占卜裡刪除它。
            </p>
        );
    }
    const ctx = { question: record.question, tags: record.tags };

    return (
        <div className="flex flex-col gap-6">
            <Card title={record.question || '這一卦（沒有填問題）'}>
                {record.tags.length ? (
                    <ul aria-label="分類" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                        {record.tags.map((tag) => (
                            <li
                                key={tag}
                                className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-muted"
                            >
                                {tag}
                            </li>
                        ))}
                    </ul>
                ) : null}
                <HexagramBoard chart={chart} />
            </Card>
            <ChartMeaningCard
                heading="卦象解讀"
                lead={
                    record.question
                        ? '依本卦、動爻、變卦、世應的次序說明。標示「原文」的是《周易》的卦辭與爻辭，其餘是白話說明；每張卡片下方的標籤是判讀依據。'
                        : '這次沒有填問題，以卦象的基調與動爻的方向為主。標示「原文」的是《周易》的卦辭與爻辭，其餘是白話說明；每張卡片下方的標籤是判讀依據。'
                }
                items={ichingItems(chart, ctx)}
            />
            <Card title="筆記">
                <label htmlFor={noteId} className="text-sm text-muted">
                    記下當時的想法或後來的結果，只存在這台瀏覽器。
                </label>
                <textarea
                    id={noteId}
                    rows={4}
                    maxLength={NOTE_MAX}
                    value={record.note}
                    onChange={(e) => updateDivinationNote(record.id, e.currentTarget.value)}
                    className="surface-inset w-full resize-y p-3 text-base text-fg"
                />
                <button
                    type="button"
                    onClick={onDelete}
                    className="w-fit cursor-pointer text-sm text-danger underline hover:opacity-80"
                >
                    刪除這筆紀錄
                </button>
            </Card>
            <AiPromptCard
                heading="提供給 AI 的提示詞"
                description="複製後可貼到 ChatGPT、Claude 等，請它依這個卦象做解讀。內容含你填的問題與起卦時間。"
                text={buildIchingAiPrompt(chart, ctx)}
                dataText={buildIchingAiPrompt(chart, ctx, { includeTask: false })}
            />
        </div>
    );
}

// ---------------------------------------------------------------------------
// 歷史占卜
// ---------------------------------------------------------------------------

function HistoryList({
    records,
    onOpen,
}: {
    records: DivinationRecord[];
    onOpen: (id: string) => void;
}) {
    if (records.length === 0) {
        return (
            <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
                還沒有占卜紀錄。起卦之後會自動存在這台瀏覽器，不會上傳。
            </p>
        );
    }
    return (
        <Card title={`歷史占卜（${records.length}）`}>
            <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
                {records.map((r) => {
                    let title = '無法排盤的紀錄';
                    try {
                        const c = chartOfRecord(r);
                        title = c.changed
                            ? `${c.primary.fullName} → ${c.changed.fullName}`
                            : `${c.primary.fullName}（靜卦）`;
                    } catch {
                        // keep the fallback title
                    }
                    return (
                        <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                            <button
                                type="button"
                                onClick={() => onOpen(r.id)}
                                className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 text-left hover:text-accent"
                            >
                                <span className="font-medium">{title}</span>
                                <span className="break-all text-sm text-muted">
                                    {r.question || '沒有填問題'}
                                    {r.tags.length ? `・${r.tags.join('、')}` : ''}
                                </span>
                                <span className="text-xs text-muted tabular-nums">
                                    {formatCastAt(r.castAt)}・{METHOD_NAMES[r.method]}
                                    {r.note ? '・有筆記' : ''}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => removeDivination(r.id)}
                                aria-label={`刪除 ${formatCastAt(r.castAt)} 的紀錄`}
                                className="cursor-pointer text-sm text-muted underline hover:text-danger"
                            >
                                刪除
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

export function IchingTab() {
    const raw = useSyncExternalStore(subscribeIchingHistory, readIchingHistoryRaw, serverSnapshot);
    const records = useMemo(() => parseIchingHistory(raw), [raw]);
    const [view, setView] = useState<'cast' | 'history'>('cast');
    const [openId, setOpenId] = useState<string | null>(null);
    const open = openId ? (records.find((r) => r.id === openId) ?? null) : null;

    function show(next: 'cast' | 'history') {
        setView(next);
        setOpenId(null);
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="tablist" aria-label="易經卜卦檢視" className="tab-pill w-fit">
                    <TabButton selected={view === 'cast'} onClick={() => show('cast')}>
                        起卦
                    </TabButton>
                    <TabButton selected={view === 'history'} onClick={() => show('history')}>
                        歷史占卜
                    </TabButton>
                </div>
                {open ? (
                    <button
                        type="button"
                        onClick={() => setOpenId(null)}
                        className="cursor-pointer text-sm underline hover:text-accent"
                    >
                        {view === 'cast' ? '再起一卦' : '回到列表'}
                    </button>
                ) : null}
            </div>

            {open ? (
                <Reading
                    record={open}
                    onDelete={() => {
                        removeDivination(open.id);
                        setOpenId(null);
                    }}
                />
            ) : view === 'cast' ? (
                <CastForm
                    onCast={(record) => {
                        addDivination(record);
                        setOpenId(record.id);
                    }}
                />
            ) : (
                <HistoryList records={records} onOpen={setOpenId} />
            )}
        </div>
    );
}

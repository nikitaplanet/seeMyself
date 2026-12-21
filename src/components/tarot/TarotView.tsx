'use client';

import { useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cardById, dealDeck, pickFromDeck } from '@/lib/tarot/draw';
import { buildTarotAiPrompt } from '@/lib/tarot/prompt';
import { ORIENTATION_NAMES, tarotItems } from '@/lib/tarot/report';
import { SPREADS, spreadById } from '@/lib/tarot/spreads';
import type { DealtCard, Spread, SpreadId } from '@/lib/tarot/types';
import {
    addTarotReading,
    NOTE_MAX,
    parseTarotHistory,
    QUESTION_MAX,
    readTarotHistoryRaw,
    removeTarotReading,
    subscribeTarotHistory,
    updateTarotNote,
    type TarotRecord,
} from '@/lib/ui/tarotHistoryStore';
import { AiPromptCard } from '../AiPromptCard';
import { ChartMeaningCard } from '../ChartMeaningCard';
import { TabButton } from '../TabButton';
import { TagPicker } from '../TagPicker';
import { TarotCardView } from './TarotCardView';

// 塔羅占卜分頁：抽牌／歷史占卜兩個檢視。洗牌、解讀全在瀏覽器端（src/lib/tarot），紀錄存在
// localStorage。這個檔案由 ChartView 以 next/dynamic 載入；洗牌只在使用者按下「洗牌」之後才執行。

/** 牌背扇形一次擺出的張數（窄螢幕也放得下）；點選的位置對應洗好牌堆的同一個索引。 */
const FAN_SIZE = 24;

const serverSnapshot = (): string | null => null;

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:mm'，依這台裝置的當地時間。 */
function formatDrawnAt(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function newId(): string {
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
}

/** 紀錄 → 牌陣與抽到的牌；資料對不上（例如牌表改版）時回傳 null。 */
function resolveRecord(record: TarotRecord): { spread: Spread; drawn: DealtCard[] } | null {
    const spread = spreadById(record.spreadId);
    if (!spread) return null;
    const drawn: DealtCard[] = [];
    for (const c of record.cards) {
        const card = cardById(c.cardId);
        if (!card) return null;
        drawn.push({ card, orientation: c.orientation });
    }
    return { spread, drawn };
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

// ---------------------------------------------------------------------------
// 抽牌
// ---------------------------------------------------------------------------

function SpreadPicker({
    value,
    onChange,
}: {
    value: SpreadId;
    onChange: (next: SpreadId) => void;
}) {
    const current = spreadById(value);
    return (
        <div className="flex flex-col gap-2">
            <span className="font-medium">牌陣</span>
            <div role="tablist" aria-label="牌陣" className="tab-pill w-fit max-w-full flex-wrap">
                {SPREADS.map((s) => (
                    <TabButton key={s.id} selected={value === s.id} onClick={() => onChange(s.id)}>
                        {s.name}
                    </TabButton>
                ))}
            </div>
            {current ? <p className="text-sm text-muted">{current.description}</p> : null}
        </div>
    );
}

/** 選牌：從牌背裡自己點出 n 張，依序翻開，全部翻開後才能看解讀。 */
function PickStage({
    spread,
    deck,
    onReshuffle,
    onBack,
    onFinish,
}: {
    spread: Spread;
    deck: DealtCard[];
    onReshuffle: () => void;
    onBack: () => void;
    onFinish: (drawn: DealtCard[]) => void;
}) {
    const need = spread.positions.length;
    const [picks, setPicks] = useState<number[]>([]);
    const [revealed, setRevealed] = useState(0);
    const full = picks.length === need;
    const drawn = useMemo(() => (full ? pickFromDeck(deck, picks) : []), [full, deck, picks]);
    const left = need - picks.length;

    function toggle(index: number) {
        if (revealed > 0) return;
        setPicks((cur) =>
            cur.includes(index)
                ? cur.filter((i) => i !== index)
                : cur.length < need
                  ? [...cur, index]
                  : cur,
        );
    }

    return (
        <Card title="選牌">
            <p className="text-sm text-muted">
                牌已經洗好了。靜下來想著你的問題，憑直覺從下面的牌背點出 {need} 張；
                點一下已選的牌可以取消，翻牌之後就不能改了。
            </p>
            <p className="font-medium" aria-live="polite">
                {full ? `已選滿 ${need} 張，依序翻牌吧。` : `還要選 ${left} 張`}
            </p>

            <ul
                aria-label="牌背"
                className="m-0 grid list-none grid-cols-6 gap-1.5 p-0 sm:grid-cols-8 sm:gap-2 md:grid-cols-12"
            >
                {deck.slice(0, FAN_SIZE).map((_, i) => {
                    const order = picks.indexOf(i);
                    const picked = order >= 0;
                    const disabled = (!picked && full) || (picked && revealed > 0);
                    return (
                        <li key={i} className="min-w-0">
                            <button
                                type="button"
                                aria-pressed={picked}
                                aria-label={
                                    picked
                                        ? `第 ${i + 1} 張牌背，已選為${spread.positions[order].name}，點一下取消`
                                        : `第 ${i + 1} 張牌背，點選抽牌`
                                }
                                disabled={disabled}
                                onClick={() => toggle(i)}
                                className={`relative block w-full cursor-pointer rounded-lg transition-transform motion-reduce:transition-none enabled:hover:-translate-y-1 disabled:cursor-not-allowed ${
                                    picked
                                        ? '-translate-y-1.5 ring-2 ring-accent ring-offset-2 ring-offset-bg'
                                        : full
                                          ? 'opacity-40'
                                          : ''
                                }`}
                            >
                                <TarotCardView faceUp={false} />
                                {picked ? (
                                    <span
                                        aria-hidden="true"
                                        className="absolute inset-0 flex items-center justify-center text-lg font-semibold text-accent-fg"
                                    >
                                        {order + 1}
                                    </span>
                                ) : null}
                            </button>
                        </li>
                    );
                })}
            </ul>

            <ol
                aria-label="牌陣位置"
                className="m-0 grid list-none justify-center gap-3 p-0"
                style={{ gridTemplateColumns: `repeat(${need}, minmax(0, 8rem))` }}
            >
                {spread.positions.map((pos, i) => {
                    const slot = picks[i] !== undefined ? deck[picks[i]] : null;
                    const up = i < revealed;
                    return (
                        <li key={pos.name} className="flex min-w-0 flex-col items-center gap-1.5">
                            {slot ? (
                                <TarotCardView
                                    card={slot.card}
                                    orientation={slot.orientation}
                                    faceUp={up}
                                />
                            ) : (
                                <div
                                    aria-label={`${pos.name}還沒有牌`}
                                    role="img"
                                    className="aspect-[2/3] w-full rounded-lg border border-dashed border-border"
                                />
                            )}
                            <span className="text-sm font-medium">{pos.name}</span>
                            <span className="min-h-5 text-center text-xs text-muted">
                                {slot && up
                                    ? `${slot.card.name}（${ORIENTATION_NAMES[slot.orientation]}）`
                                    : slot
                                      ? '尚未翻開'
                                      : '等待選牌'}
                            </span>
                        </li>
                    );
                })}
            </ol>

            <div className="flex flex-wrap gap-2">
                {revealed < need ? (
                    <>
                        <button
                            type="button"
                            onClick={() => setRevealed((n) => n + 1)}
                            disabled={!full}
                            className="btn-primary cursor-pointer px-6 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {full ? `翻開${spread.positions[revealed].name}` : `還差 ${left} 張`}
                        </button>
                        {need > 1 ? (
                            <button
                                type="button"
                                onClick={() => setRevealed(need)}
                                disabled={!full}
                                className="btn-secondary cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                全部翻開
                            </button>
                        ) : null}
                    </>
                ) : (
                    <button
                        type="button"
                        onClick={() => onFinish(drawn)}
                        className="btn-primary cursor-pointer px-6 py-2.5 text-sm"
                    >
                        查看解讀
                    </button>
                )}
                <button
                    type="button"
                    onClick={onReshuffle}
                    className="btn-secondary cursor-pointer px-4 py-2 text-sm"
                >
                    重新抽牌
                </button>
                <button
                    type="button"
                    onClick={onBack}
                    className="cursor-pointer px-2 py-2 text-sm underline hover:text-accent"
                >
                    改問題或牌陣
                </button>
            </div>
        </Card>
    );
}

function DrawForm({ onDone }: { onDone: (record: TarotRecord) => void }) {
    const questionId = useId();
    const [question, setQuestion] = useState('');
    const [tags, setTags] = useState<string[]>([]);
    const [spreadId, setSpreadId] = useState<SpreadId>('three');
    // 牌堆只在使用者按下「洗牌」之後才產生（隨機只發生在客戶端的互動裡）。
    const [deck, setDeck] = useState<DealtCard[] | null>(null);
    // 每次重新洗牌換一個 key，讓選牌的狀態一起重置。
    const [round, setRound] = useState(0);
    const spread = spreadById(spreadId) ?? SPREADS[0];

    function shuffle() {
        setDeck(dealDeck());
        setRound((n) => n + 1);
    }

    if (deck) {
        return (
            <PickStage
                key={round}
                spread={spread}
                deck={deck}
                onReshuffle={shuffle}
                onBack={() => setDeck(null)}
                onFinish={(drawn) =>
                    onDone({
                        id: newId(),
                        question: question.trim().slice(0, QUESTION_MAX),
                        tags,
                        drawnAt: new Date().toISOString(),
                        spreadId: spread.id,
                        cards: drawn.map((d) => ({ cardId: d.card.id, orientation: d.orientation })),
                        note: '',
                    })
                }
            />
        );
    }

    return (
        <Card title="抽牌">
            <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={questionId} className="mb-2 font-medium">
                    想問的事<span className="font-normal text-muted">（選填）</span>
                </label>
                <input
                    id={questionId}
                    type="text"
                    autoComplete="off"
                    maxLength={QUESTION_MAX}
                    placeholder="可以留白，直接抽牌"
                    value={question}
                    onChange={(e) => setQuestion(e.currentTarget.value)}
                    className="surface-inset w-full min-w-0 px-3 py-2 text-base text-fg placeholder:text-muted"
                />
                <p className="text-sm text-muted">
                    沒有填問題時，解讀會以牌面本身的基調為主，不預設問事主題。
                </p>
            </div>
            <TagPicker tags={tags} onChange={setTags} />
            <SpreadPicker value={spreadId} onChange={setSpreadId} />
            <button
                type="button"
                onClick={shuffle}
                className="btn-primary w-fit cursor-pointer px-6 py-2.5 text-sm"
            >
                洗牌，開始選牌
            </button>
        </Card>
    );
}

// ---------------------------------------------------------------------------
// 一次占卜的結果
// ---------------------------------------------------------------------------

function Reading({ record, onDelete }: { record: TarotRecord; onDelete: () => void }) {
    const noteId = useId();
    const resolved = useMemo(() => resolveRecord(record), [record]);

    if (!resolved) {
        return (
            <p role="alert" className="rounded-md border border-danger px-3 py-2 text-danger">
                這筆紀錄無法重新解讀，可以從歷史占卜裡刪除它。
            </p>
        );
    }
    const { spread, drawn } = resolved;
    const ctx = { question: record.question, tags: record.tags };

    return (
        <div className="flex flex-col gap-6">
            <Card title={record.question || '這次抽牌（沒有填問題）'}>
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
                <ol
                    aria-label={`${spread.name}牌陣`}
                    className="m-0 grid list-none justify-center gap-3 p-0"
                    style={{ gridTemplateColumns: `repeat(${drawn.length}, minmax(0, 8rem))` }}
                >
                    {drawn.map((d, i) => (
                        <li key={d.card.id} className="flex min-w-0 flex-col items-center gap-1">
                            <TarotCardView card={d.card} orientation={d.orientation} faceUp />
                            <span className="text-sm font-medium">{spread.positions[i].name}</span>
                            <span className="text-center text-xs text-muted">
                                {d.card.name}（{ORIENTATION_NAMES[d.orientation]}）
                            </span>
                        </li>
                    ))}
                </ol>
                <p className="text-sm text-muted tabular-nums">
                    {spread.name}・{formatDrawnAt(record.drawnAt)}
                </p>
            </Card>
            <ChartMeaningCard
                heading="牌面解讀"
                lead={
                    record.question
                        ? '依牌陣位置的次序說明；每張牌下方的標籤是該方向的關鍵詞。牌面是一個參考的角度，不是定論。'
                        : '這次沒有填問題，以牌面本身的基調為主。每張牌下方的標籤是該方向的關鍵詞，牌面是一個參考的角度，不是定論。'
                }
                items={tarotItems(drawn, spread, ctx)}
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
                    onChange={(e) => updateTarotNote(record.id, e.currentTarget.value)}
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
                description="複製後可貼到 ChatGPT、Claude 等，請它依這組牌做解讀。內容含你填的問題與抽到的牌。"
                text={buildTarotAiPrompt(drawn, spread, ctx)}
                dataText={buildTarotAiPrompt(drawn, spread, ctx, { includeTask: false })}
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
    records: TarotRecord[];
    onOpen: (id: string) => void;
}) {
    if (records.length === 0) {
        return (
            <p className="rounded-md border border-border bg-surface px-4 py-6 text-muted">
                還沒有占卜紀錄。抽牌之後會自動存在這台瀏覽器，不會上傳。
            </p>
        );
    }
    return (
        <Card title={`歷史占卜（${records.length}）`}>
            <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
                {records.map((r) => {
                    const resolved = resolveRecord(r);
                    const title = resolved
                        ? resolved.drawn
                              .map((d) => `${d.card.name}${d.orientation === 'reversed' ? '（逆）' : ''}`)
                              .join('／')
                        : '無法解讀的紀錄';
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
                                    {formatDrawnAt(r.drawnAt)}・{resolved?.spread.name ?? '未知牌陣'}
                                    {r.note ? '・有筆記' : ''}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => removeTarotReading(r.id)}
                                aria-label={`刪除 ${formatDrawnAt(r.drawnAt)} 的紀錄`}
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

export function TarotTab() {
    const raw = useSyncExternalStore(subscribeTarotHistory, readTarotHistoryRaw, serverSnapshot);
    const records = useMemo(() => parseTarotHistory(raw), [raw]);
    const [view, setView] = useState<'draw' | 'history'>('draw');
    const [openId, setOpenId] = useState<string | null>(null);
    const open = openId ? (records.find((r) => r.id === openId) ?? null) : null;

    function show(next: 'draw' | 'history') {
        setView(next);
        setOpenId(null);
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="tablist" aria-label="塔羅占卜檢視" className="tab-pill w-fit">
                    <TabButton selected={view === 'draw'} onClick={() => show('draw')}>
                        抽牌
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
                        {view === 'draw' ? '再抽一次' : '回到列表'}
                    </button>
                ) : null}
            </div>

            {open ? (
                <Reading
                    record={open}
                    onDelete={() => {
                        removeTarotReading(open.id);
                        setOpenId(null);
                    }}
                />
            ) : view === 'draw' ? (
                <DrawForm
                    onDone={(record) => {
                        addTarotReading(record);
                        setOpenId(record.id);
                    }}
                />
            ) : (
                <HistoryList records={records} onOpen={setOpenId} />
            )}
        </div>
    );
}

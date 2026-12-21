import { cardById } from '@/lib/tarot/draw';
import { spreadById } from '@/lib/tarot/spreads';
import type { Orientation, SpreadId } from '@/lib/tarot/types';

// 塔羅占卜的歷史紀錄：只存在這台瀏覽器的 localStorage，不寫入 Supabase。
// 每筆只記牌陣、抽到的牌 ID 與正逆位，解讀由這些重算。
// Read it with useSyncExternalStore(subscribeTarotHistory, readTarotHistoryRaw, () => null).

export interface TarotPick {
    cardId: string;
    orientation: Orientation;
}

export interface TarotRecord {
    id: string;
    /** 選填的問題；沒填是空字串。 */
    question: string;
    tags: string[];
    /** 抽牌時間，ISO 8601。 */
    drawnAt: string;
    spreadId: SpreadId;
    /** 依牌陣位置順序。 */
    cards: TarotPick[];
    note: string;
}

export const TAROT_HISTORY_STORAGE_KEY = 'tarot-history:v1';
export const TAROT_HISTORY_MAX = 200;
export const QUESTION_MAX = 200;
export const NOTE_MAX = 2000;

const listeners = new Set<() => void>();
// Fallback copy when localStorage is unavailable (private mode / blocked storage).
let memoryCopy: string | null = null;

/** Raw snapshot for useSyncExternalStore (a string, so it is referentially stable). */
export function readTarotHistoryRaw(): string | null {
    try {
        return localStorage.getItem(TAROT_HISTORY_STORAGE_KEY) ?? memoryCopy;
    } catch {
        return memoryCopy;
    }
}

function parseRecord(v: unknown): TarotRecord | null {
    if (!v || typeof v !== 'object') return null;
    const r = v as Partial<TarotRecord>;
    if (typeof r.id !== 'string' || !r.id) return null;
    if (typeof r.drawnAt !== 'string' || Number.isNaN(Date.parse(r.drawnAt))) return null;
    const spread = typeof r.spreadId === 'string' ? spreadById(r.spreadId) : undefined;
    if (!spread) return null;
    if (!Array.isArray(r.cards) || r.cards.length !== spread.positions.length) return null;
    const cards: TarotPick[] = [];
    for (const c of r.cards as unknown[]) {
        if (!c || typeof c !== 'object') return null;
        const { cardId, orientation } = c as Partial<TarotPick>;
        if (typeof cardId !== 'string' || !cardById(cardId)) return null;
        if (orientation !== 'upright' && orientation !== 'reversed') return null;
        if (cards.some((x) => x.cardId === cardId)) return null;
        cards.push({ cardId, orientation });
    }
    return {
        id: r.id,
        question: typeof r.question === 'string' ? r.question.slice(0, QUESTION_MAX) : '',
        tags: Array.isArray(r.tags) ? r.tags.filter((t) => typeof t === 'string').slice(0, 12) : [],
        drawnAt: r.drawnAt,
        spreadId: spread.id,
        cards,
        note: typeof r.note === 'string' ? r.note.slice(0, NOTE_MAX) : '',
    };
}

/** 最新的在最前面；格式不對的紀錄直接略過。 */
export function parseTarotHistory(raw: string | null): TarotRecord[] {
    if (!raw) return [];
    try {
        const v: unknown = JSON.parse(raw);
        if (!Array.isArray(v)) return [];
        return v.map(parseRecord).filter((r): r is TarotRecord => r !== null);
    } catch {
        return [];
    }
}

function write(records: TarotRecord[]): void {
    const raw = JSON.stringify(records.slice(0, TAROT_HISTORY_MAX));
    memoryCopy = raw;
    try {
        localStorage.setItem(TAROT_HISTORY_STORAGE_KEY, raw);
    } catch {
        // ignore — memoryCopy is used instead
    }
    listeners.forEach((l) => l());
}

/** 新的一筆放最前面；超過上限時丟掉最舊的。 */
export function addTarotReading(record: TarotRecord): void {
    const all = parseTarotHistory(readTarotHistoryRaw()).filter((r) => r.id !== record.id);
    write([record, ...all]);
}

export function updateTarotNote(id: string, note: string): void {
    write(
        parseTarotHistory(readTarotHistoryRaw()).map((r) =>
            r.id === id ? { ...r, note: note.slice(0, NOTE_MAX) } : r,
        ),
    );
}

export function removeTarotReading(id: string): void {
    write(parseTarotHistory(readTarotHistoryRaw()).filter((r) => r.id !== id));
}

export function subscribeTarotHistory(cb: () => void): () => void {
    listeners.add(cb);
    // Another browser tab adding or deleting a record.
    const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === TAROT_HISTORY_STORAGE_KEY) cb();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
    };
}

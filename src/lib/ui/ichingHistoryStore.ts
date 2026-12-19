import type { CastMethod, LineValue } from '@/lib/iching/types';

// 易經卜卦的歷史紀錄：只存在這台瀏覽器的 localStorage，不寫入 Supabase，也和命盤的
// sessionStorage 快取（chartClient）分開。每筆只記六個爻值與起卦時間，卦盤由這些重算。
// Read it with useSyncExternalStore(subscribeIchingHistory, readIchingHistoryRaw, () => null).

export interface DivinationRecord {
    id: string;
    /** 選填的問題；沒填是空字串。 */
    question: string;
    tags: string[];
    /** 起卦時間，ISO 8601。 */
    castAt: string;
    method: CastMethod;
    /** 卦象快照：六個爻值，初爻 → 上爻。 */
    values: LineValue[];
    note: string;
}

export const ICHING_HISTORY_STORAGE_KEY = 'iching-history:v1';
export const ICHING_HISTORY_MAX = 200;
export const QUESTION_MAX = 200;
export const NOTE_MAX = 2000;

const listeners = new Set<() => void>();
// Fallback copy when localStorage is unavailable (private mode / blocked storage).
let memoryCopy: string | null = null;

/** Raw snapshot for useSyncExternalStore (a string, so it is referentially stable). */
export function readIchingHistoryRaw(): string | null {
    try {
        return localStorage.getItem(ICHING_HISTORY_STORAGE_KEY) ?? memoryCopy;
    } catch {
        return memoryCopy;
    }
}

function parseRecord(v: unknown): DivinationRecord | null {
    if (!v || typeof v !== 'object') return null;
    const r = v as Partial<DivinationRecord>;
    if (typeof r.id !== 'string' || !r.id) return null;
    if (typeof r.castAt !== 'string' || Number.isNaN(Date.parse(r.castAt))) return null;
    if (r.method !== 'coins' && r.method !== 'time') return null;
    if (
        !Array.isArray(r.values) ||
        r.values.length !== 6 ||
        r.values.some((x) => x !== 6 && x !== 7 && x !== 8 && x !== 9)
    )
        return null;
    return {
        id: r.id,
        question: typeof r.question === 'string' ? r.question.slice(0, QUESTION_MAX) : '',
        tags: Array.isArray(r.tags) ? r.tags.filter((t) => typeof t === 'string').slice(0, 12) : [],
        castAt: r.castAt,
        method: r.method,
        values: [...r.values],
        note: typeof r.note === 'string' ? r.note.slice(0, NOTE_MAX) : '',
    };
}

/** 最新的在最前面；格式不對的紀錄直接略過。 */
export function parseIchingHistory(raw: string | null): DivinationRecord[] {
    if (!raw) return [];
    try {
        const v: unknown = JSON.parse(raw);
        if (!Array.isArray(v)) return [];
        return v.map(parseRecord).filter((r): r is DivinationRecord => r !== null);
    } catch {
        return [];
    }
}

function write(records: DivinationRecord[]): void {
    const raw = JSON.stringify(records.slice(0, ICHING_HISTORY_MAX));
    memoryCopy = raw;
    try {
        localStorage.setItem(ICHING_HISTORY_STORAGE_KEY, raw);
    } catch {
        // ignore — memoryCopy is used instead
    }
    listeners.forEach((l) => l());
}

/** 新的一筆放最前面；超過上限時丟掉最舊的。 */
export function addDivination(record: DivinationRecord): void {
    const all = parseIchingHistory(readIchingHistoryRaw()).filter((r) => r.id !== record.id);
    write([record, ...all]);
}

export function updateDivinationNote(id: string, note: string): void {
    write(
        parseIchingHistory(readIchingHistoryRaw()).map((r) =>
            r.id === id ? { ...r, note: note.slice(0, NOTE_MAX) } : r,
        ),
    );
}

export function removeDivination(id: string): void {
    write(parseIchingHistory(readIchingHistoryRaw()).filter((r) => r.id !== id));
}

export function subscribeIchingHistory(cb: () => void): () => void {
    listeners.add(cb);
    // Another browser tab adding or deleting a record.
    const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === ICHING_HISTORY_STORAGE_KEY) cb();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('storage', onStorage);
    };
}

import { BRANCHES, TRIGRAMS, trigramByOrder } from './data/trigrams';
import type { LineValue } from './types';

// 起卦 — pure functions. 隨機來源由呼叫端傳入（畫面用 Math.random，測試用固定序列）。

/** 一枚銅錢：back 背面（無字，記 3）、face 字面（記 2）。 */
export type Coin = 'back' | 'face';

/**
 * 三枚銅錢 → 爻值：背面 3、字面 2，三枚相加。
 * 一背兩字 7 少陽、兩背一字 8 少陰、三背 9 老陽（動）、三字 6 老陰（動）。
 */
export function coinsToValue(coins: [Coin, Coin, Coin]): LineValue {
    return coins.reduce<number>((sum, c) => sum + (c === 'back' ? 3 : 2), 0) as LineValue;
}

/** 搖一爻：三枚銅錢各有一半機率是背面。random 回傳 0（含）到 1（不含）。 */
export function tossLine(random: () => number = Math.random): LineValue {
    const coin = (): Coin => (random() < 0.5 ? 'back' : 'face');
    return coinsToValue([coin(), coin(), coin()]);
}

/** 一次搖完六爻，由初爻到上爻。 */
export function tossHexagram(random: () => number = Math.random): LineValue[] {
    return Array.from({ length: 6 }, () => tossLine(random));
}

export interface TimeCastInput {
    /** 農曆年的地支，例如「午」。 */
    yearBranch: string;
    /** 農曆月（閏月取同一個月數）與日。 */
    lunarMonth: number;
    lunarDay: number;
    /** 時辰的地支。 */
    hourBranch: string;
}

/**
 * 時間起卦（梅花易數的年月日時起卦法）：
 *   上卦＝（年支數＋月＋日）÷ 8 的餘數，下卦＝（年支數＋月＋日＋時支數）÷ 8 的餘數，
 *   動爻＝（年支數＋月＋日＋時支數）÷ 6 的餘數；餘 0 取 8（卦）或 6（爻）。
 * 地支數：子 1 … 亥 12；卦數用先天數（乾 1 兌 2 離 3 震 4 巽 5 坎 6 艮 7 坤 8）。只有一個動爻。
 */
export function castByTime(input: TimeCastInput): LineValue[] {
    const yearN = BRANCHES.indexOf(input.yearBranch) + 1;
    const hourN = BRANCHES.indexOf(input.hourBranch) + 1;
    if (yearN < 1 || hourN < 1) throw new Error('年支或時支不正確。');
    const upperSum = yearN + Math.abs(input.lunarMonth) + input.lunarDay;
    const total = upperSum + hourN;
    const upper = trigramByOrder(upperSum % 8 || 8);
    const lower = trigramByOrder(total % 8 || 8);
    const moving = total % 6 || 6;
    const code = TRIGRAMS[lower].code + TRIGRAMS[upper].code;
    return [...code].map((c, i) => {
        const yang = c === '1';
        if (i + 1 === moving) return yang ? 9 : 6;
        return yang ? 7 : 8;
    });
}

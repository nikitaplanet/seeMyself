import { TAROT_CARDS } from './data/cards';
import type { DealtCard, Orientation, TarotCard } from './types';

// 洗牌與抽牌 — pure functions。隨機來源由呼叫端傳入（畫面用 Math.random，測試用固定序列）。

const CARD_BY_ID = new Map(TAROT_CARDS.map((c) => [c.id, c]));

export const cardById = (id: string): TarotCard | undefined => CARD_BY_ID.get(id);

/** Fisher–Yates 洗牌，回傳新陣列。random 回傳 0（含）到 1（不含）。 */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.min(i, Math.floor(random() * (i + 1)));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** 洗整副 78 張牌，並讓每張牌各有一半機率逆位。使用者點選的位置就是這副牌的索引。 */
export function dealDeck(
    random: () => number = Math.random,
    cards: readonly TarotCard[] = TAROT_CARDS,
): DealtCard[] {
    return shuffle(cards, random).map((card) => ({
        card,
        orientation: (random() < 0.5 ? 'reversed' : 'upright') as Orientation,
    }));
}

/** 依使用者點選的索引（依點選順序）從洗好的牌堆取牌；索引重複或超出範圍就丟錯。 */
export function pickFromDeck(deck: readonly DealtCard[], indices: readonly number[]): DealtCard[] {
    if (new Set(indices).size !== indices.length) throw new Error('不能重複選同一張牌。');
    return indices.map((i) => {
        const dealt = deck[i];
        if (!dealt) throw new Error('選的牌不在牌堆裡。');
        return dealt;
    });
}

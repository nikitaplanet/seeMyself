import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TarotTab } from '@/components/tarot/TarotView';
import { TAROT_CARDS } from '@/lib/tarot/data/cards';
import { cardById, dealDeck, pickFromDeck, shuffle } from '@/lib/tarot/draw';
import { buildTarotAiPrompt } from '@/lib/tarot/prompt';
import { summaryText, tarotItems } from '@/lib/tarot/report';
import { SPREADS, spreadById } from '@/lib/tarot/spreads';
import type { DealtCard } from '@/lib/tarot/types';
import {
    addTarotReading,
    parseTarotHistory,
    readTarotHistoryRaw,
    removeTarotReading,
    updateTarotNote,
    type TarotRecord,
} from '@/lib/ui/tarotHistoryStore';
import { len } from '@/lib/text/tracker';

/** 固定序列的隨機來源（線性同餘），同一個種子永遠得到同一串數字。 */
function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

const spread1 = spreadById('single')!;
const spread3 = spreadById('three')!;

const dealt = (id: string, orientation: 'upright' | 'reversed'): DealtCard => ({
    card: cardById(id)!,
    orientation,
});

describe('牌組資料', () => {
    it('78 張、id 不重複、大小牌數量正確', () => {
        expect(TAROT_CARDS).toHaveLength(78);
        expect(new Set(TAROT_CARDS.map((c) => c.id)).size).toBe(78);
        expect(TAROT_CARDS.filter((c) => c.arcana === 'major')).toHaveLength(22);
        for (const suit of ['wands', 'cups', 'swords', 'pentacles']) {
            expect(TAROT_CARDS.filter((c) => c.suit === suit)).toHaveLength(14);
        }
    });

    it('字數限制：hook ≤ 20、meaning ≤ 80、advice ≤ 50，關鍵詞 3 個', () => {
        for (const c of TAROT_CARDS) {
            for (const o of ['upright', 'reversed'] as const) {
                const f = c[o];
                expect(len(f.hook), `${c.id} ${o} hook`).toBeLessThanOrEqual(20);
                expect(len(f.meaning), `${c.id} ${o} meaning`).toBeLessThanOrEqual(80);
                expect(len(f.advice), `${c.id} ${o} advice`).toBeLessThanOrEqual(50);
                expect(f.keywords).toHaveLength(3);
            }
        }
    });
});

describe('抽牌', () => {
    it('同一個隨機序列得到同一副牌，不同序列不同', () => {
        const a = dealDeck(seeded(1)).map((d) => `${d.card.id}:${d.orientation}`);
        const b = dealDeck(seeded(1)).map((d) => `${d.card.id}:${d.orientation}`);
        const c = dealDeck(seeded(2)).map((d) => `${d.card.id}:${d.orientation}`);
        expect(a).toEqual(b);
        expect(a).not.toEqual(c);
    });

    it('整副牌 78 張不重複，正逆位約各半', () => {
        const deck = dealDeck(seeded(7));
        expect(deck).toHaveLength(78);
        expect(new Set(deck.map((d) => d.card.id)).size).toBe(78);
        const reversed = deck.filter((d) => d.orientation === 'reversed').length;
        expect(reversed).toBeGreaterThan(20);
        expect(reversed).toBeLessThan(58);
    });

    it('隨機值 < 0.5 逆位、≥ 0.5 正位', () => {
        expect(dealDeck(() => 0).every((d) => d.orientation === 'reversed')).toBe(true);
        expect(dealDeck(() => 0.99).every((d) => d.orientation === 'upright')).toBe(true);
    });

    it('shuffle 不改動原陣列', () => {
        const src = [1, 2, 3, 4, 5];
        const out = shuffle(src, seeded(3));
        expect(src).toEqual([1, 2, 3, 4, 5]);
        expect([...out].sort()).toEqual([1, 2, 3, 4, 5]);
    });

    it('點選的索引對應洗好的牌堆，且不能重複', () => {
        const deck = dealDeck(seeded(11));
        const picked = pickFromDeck(deck, [5, 0, 17]);
        expect(picked.map((d) => d.card.id)).toEqual([deck[5], deck[0], deck[17]].map((d) => d.card.id));
        expect(new Set(picked.map((d) => d.card.id)).size).toBe(3);
        expect(() => pickFromDeck(deck, [1, 1])).toThrow();
        expect(() => pickFromDeck(deck, [200])).toThrow();
    });
});

describe('解讀', () => {
    const three = [
        dealt('major-00', 'upright'),
        dealt('wands-03', 'reversed'),
        dealt('cups-07', 'upright'),
    ];

    it('單張牌陣：一張牌卡 + 建議', () => {
        const items = tarotItems([dealt('major-01', 'upright')], spread1, { question: '要不要換工作', tags: ['工作'] });
        expect(items).toHaveLength(2);
        expect(items[0].term).toContain(cardById('major-01')!.name);
        expect(items[0].term).toContain('正位');
        expect(items[0].hook).toBe(cardById('major-01')!.upright.hook);
        expect(items[0].meaning).toContain(cardById('major-01')!.upright.meaning);
        expect(items[1].meaning).toContain('【工作】');
        expect(items[1].meaning).toContain(cardById('major-01')!.upright.advice);
    });

    it('三張牌陣：三張牌卡 + 整體 + 建議，位置名稱依序出現', () => {
        const items = tarotItems(three, spread3);
        expect(items).toHaveLength(5);
        expect(items.slice(0, 3).map((i) => i.term.split('：')[0])).toEqual(['過去', '現在', '未來']);
        expect(items[1].term).toContain('逆位');
        expect(items[1].meaning).toContain(cardById('wands-03')!.reversed.meaning);
        expect(items[3].term).toBe('整體來看');
    });

    it('同一份解讀沒有重複的句子', () => {
        const items = tarotItems(three, spread3, { tags: ['關係', '選擇'] });
        const sentences = items.flatMap((i) => i.meaning.split(/[。\n]/).filter(Boolean));
        expect(new Set(sentences).size).toBe(sentences.length);
    });

    it('分類只影響建議段，牌義不變', () => {
        const a = tarotItems(three, spread3, { tags: [] });
        const b = tarotItems(three, spread3, { tags: ['財務'] });
        expect(a.slice(0, 4)).toEqual(b.slice(0, 4));
        expect(a[4].meaning).not.toEqual(b[4].meaning);
        expect(b[4].meaning).toContain('【財務】');
        // 不認得的分類直接略過
        expect(tarotItems(three, spread3, { tags: ['不存在'] })[4].meaning).toEqual(a[4].meaning);
    });

    it('不同的牌，整體小結不同', () => {
        const draws: DealtCard[][] = [
            three,
            [dealt('major-00', 'upright'), dealt('major-05', 'upright'), dealt('major-10', 'upright')],
            [dealt('swords-02', 'reversed'), dealt('swords-05', 'reversed'), dealt('swords-09', 'reversed')],
            [dealt('cups-02', 'reversed'), dealt('wands-05', 'upright'), dealt('pentacles-08', 'upright')],
        ];
        const texts = draws.map(summaryText);
        expect(new Set(texts).size).toBe(draws.length);
        expect(texts[1]).toContain('三張都是大牌');
        expect(texts[2]).toContain('寶劍');
        expect(texts[2]).toContain('三張全是逆位');
    });

    it('位置點題句：同一位置的不同牌不會都用同一句', () => {
        const frames = new Set(
            ['major-00', 'major-03', 'cups-05', 'wands-09', 'swords-12'].map((id) =>
                tarotItems([dealt(id, 'upright'), dealt('major-21', 'upright'), dealt('major-20', 'upright')], spread3)[0]
                    .meaning.split('\n')[0],
            ),
        );
        expect(frames.size).toBeGreaterThan(1);
    });

    it('預設牌陣資料完整', () => {
        expect(SPREADS.map((s) => s.positions.length)).toEqual([1, 3]);
        for (const s of SPREADS) {
            for (const p of s.positions) {
                expect(p.frames.upright.length).toBeGreaterThanOrEqual(3);
                expect(p.frames.reversed.length).toBeGreaterThanOrEqual(3);
            }
        }
    });
});

describe('AI 提示詞', () => {
    const drawn = [dealt('major-00', 'reversed'), dealt('cups-07', 'upright'), dealt('swords-12', 'upright')];

    it('包含問題、牌名、位置與正逆位', () => {
        const text = buildTarotAiPrompt(drawn, spread3, { question: '這份工作適合我嗎', tags: ['工作'] });
        expect(text).toContain('這份工作適合我嗎');
        expect(text).toContain('分類：工作');
        expect(text).toContain('過去');
        expect(text).toContain(cardById('major-00')!.name);
        expect(text).toContain(cardById('major-00')!.nameEn);
        expect(text).toContain('逆位');
        expect(text).toContain('正位');
        expect(text).toContain('台灣繁體中文');
        expect(text).toContain('不要恐嚇');
    });

    it('資料版本不含任務說明；沒有問題時註明未填寫', () => {
        const data = buildTarotAiPrompt(drawn, spread3, {}, { includeTask: false });
        expect(data.startsWith('塔羅占卜資料')).toBe(true);
        expect(data).toContain('未填寫');
        expect(data).not.toContain('解讀原則');
        expect(buildTarotAiPrompt(drawn, spread3, {})).toContain('解讀原則');
    });
});

describe('歷史紀錄', () => {
    const record: TarotRecord = {
        id: 't1',
        question: '最近的狀態',
        tags: ['今日狀態'],
        drawnAt: '2026-12-21T02:00:00.000Z',
        spreadId: 'three',
        cards: [
            { cardId: 'major-00', orientation: 'upright' },
            { cardId: 'cups-07', orientation: 'reversed' },
            { cardId: 'swords-12', orientation: 'upright' },
        ],
        note: '',
    };

    it('新增、改筆記、刪除的來回', () => {
        addTarotReading(record);
        expect(parseTarotHistory(readTarotHistoryRaw())).toEqual([record]);
        updateTarotNote('t1', '後來順利');
        expect(parseTarotHistory(readTarotHistoryRaw())[0].note).toBe('後來順利');
        removeTarotReading('t1');
        expect(parseTarotHistory(readTarotHistoryRaw())).toEqual([]);
    });

    it('壞掉的資料被丟棄而不是丟錯', () => {
        expect(parseTarotHistory(null)).toEqual([]);
        expect(parseTarotHistory('not json')).toEqual([]);
        expect(parseTarotHistory('{"a":1}')).toEqual([]);
        const bad = [
            { ...record, id: '' },
            { ...record, drawnAt: 'yesterday' },
            { ...record, spreadId: 'celtic' },
            { ...record, cards: record.cards.slice(0, 2) },
            { ...record, cards: [record.cards[0], record.cards[0], record.cards[2]] },
            { ...record, cards: [{ cardId: 'nope', orientation: 'upright' }, record.cards[1], record.cards[2]] },
            { ...record, cards: [{ cardId: 'major-00', orientation: 'sideways' }, record.cards[1], record.cards[2]] },
            null,
            'x',
        ];
        expect(parseTarotHistory(JSON.stringify(bad))).toEqual([]);
        // 好的與壞的混在一起，只留好的
        expect(parseTarotHistory(JSON.stringify([bad[0], record]))).toEqual([record]);
    });
});

describe('畫面', () => {
    it('抽牌畫面：問題選填、可選牌陣、尚未洗牌', () => {
        const html = renderToStaticMarkup(createElement(TarotTab));
        expect(html).toContain('想問的事');
        expect(html).toContain('（選填）');
        expect(html).toContain('單張');
        expect(html).toContain('洗牌，開始選牌');
        expect(html).toContain('歷史占卜');
        expect(html).not.toContain('牌背');
    });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LifeNumberPairTab } from '@/components/lifenum/LifeNumberPairView';
import { analyzeLifeNumber } from '@/lib/lifenum/compute';
import {
    analyzeLifeNumberSynastry,
    buildLifeNumberSynastryAiPrompt,
    lifeNumberSynastryItems,
    NUMBER_GROUP,
    NUMBER_IN_RELATION,
    numberPair,
    pairYears,
    relationLabel,
    type LifeNumberPartner,
} from '@/lib/lifenum/synastry';

const partner = (name: string, date: string, sun?: number): LifeNumberPartner => {
    const analysis = analyzeLifeNumber(date, sun);
    if (!analysis) throw new Error(`cannot analyze ${date}`);
    return { name, analysis };
};

// 甲：命數 2（29 → 11 → 2），有 1、2、5、9，缺 3、4、6、7、8，連線 159。
// 乙：命數 6（24 → 6），有 2、4、6、7、9，缺 1、3、5、8，連線 24、26。
const A = partner('甲', '1990-12-25');
const B = partner('乙', '2004-09-27');

describe('生命靈數合盤：計算', () => {
    it('命數與生日數的組合：同號、同組、不同組', () => {
        expect(numberPair(4, 4).relation).toBe('same');
        expect(numberPair(1, 7)).toMatchObject({ relation: 'sameGroup', groupA: 'mind' });
        expect(numberPair(2, 6)).toMatchObject({
            relation: 'cross',
            groupA: 'practical',
            groupB: 'heart',
        });
        expect(relationLabel(numberPair(4, 4))).toBe('同號相遇');
        expect(relationLabel(numberPair(3, 9))).toBe('同屬情感組');
        expect(relationLabel(numberPair(2, 6))).toBe('務實組遇上情感組');
        for (let n = 1; n <= 9; n += 1) {
            expect(NUMBER_GROUP[n]).toBeTruthy();
            expect(NUMBER_IN_RELATION[n].gives.length).toBeGreaterThan(5);
        }
    });

    it('九宮格：互補、共同空缺與合起來才連成的線', () => {
        const syn = analyzeLifeNumberSynastry(A.analysis, B.analysis);
        expect(syn.life).toMatchObject({ a: 2, b: 6, relation: 'cross' });
        expect(syn.birthday).toMatchObject({ a: 7, b: 9 });
        expect(syn.echoes).toEqual([]);
        expect(syn.fillsForA).toEqual([4, 6, 7]);
        expect(syn.fillsForB).toEqual([1, 5]);
        expect(syn.sharedMissing).toEqual([3, 8]);
        expect(syn.sharedStrong).toEqual([2, 9].filter((n) => B.analysis.grid[n - 1].count > 1));
        expect(syn.grid[0]).toEqual({ n: 1, a: 5, b: 0 });
        // 159 甲自己就有、24 與 26 乙自己就有，都不算「合起來才有」。
        expect(syn.newLines.map((l) => l.id)).toEqual(['456', '147']);
        expect(syn.sharedLines).toEqual([]);
    });

    it('對調兩人，結果左右互換', () => {
        const ab = analyzeLifeNumberSynastry(A.analysis, B.analysis);
        const ba = analyzeLifeNumberSynastry(B.analysis, A.analysis);
        expect(ba.fillsForA).toEqual(ab.fillsForB);
        expect(ba.fillsForB).toEqual(ab.fillsForA);
        expect(ba.sharedMissing).toEqual(ab.sharedMissing);
        expect(ba.newLines).toEqual(ab.newLines);
    });

    it('同一個人：沒有互補、沒有新連線，連線全部共有', () => {
        const syn = analyzeLifeNumberSynastry(A.analysis, A.analysis);
        expect(syn.life.relation).toBe('same');
        expect(syn.fillsForA).toEqual([]);
        expect(syn.newLines).toEqual([]);
        expect(syn.sharedMissing).toEqual(A.analysis.missing);
        expect(syn.sharedLines).toEqual(A.analysis.lines);
    });

    it('命數與生日數呼應', () => {
        // 1993-06-21 命數 4；乙方 13 日 → 生日數 4。
        const x = partner('丙', '1993-06-21');
        const y = partner('丁', '2000-01-13');
        expect(analyzeLifeNumberSynastry(x.analysis, y.analysis).echoes).toContainEqual({
            owner: 'a',
            number: 4,
        });
    });

    it('流年：兩人的差距每年都一樣', () => {
        const y = pairYears(A.analysis, B.analysis, 2026);
        expect(y.current).toEqual({ year: 2026, a: 2, b: 1 });
        expect(y.next).toEqual({ year: 2027, a: 3, b: 2 });
        expect(y).toMatchObject({ ahead: 'a', years: 1 });
        expect(pairYears(B.analysis, A.analysis, 2026)).toMatchObject({ ahead: 'b', years: 1 });
        expect(pairYears(A.analysis, A.analysis, 2026)).toMatchObject({ ahead: null, years: 0 });
        for (let year = 2020; year < 2040; year += 1) {
            const z = pairYears(A.analysis, B.analysis, year);
            expect(z).toMatchObject({ ahead: 'a', years: 1 });
            // 走在前面的人現在的數字，另一人 years 年後會走到。
            expect(pairYears(A.analysis, B.analysis, year + z.years).current.b).toBe(z.current.a);
        }
    });
});

describe('生命靈數合盤：文案', () => {
    it('各種日期組合都排得出卡片，沒有漏掉的資料', () => {
        const dates = Array.from({ length: 60 }, (_, d) =>
            new Date(Date.UTC(1960, 0, 1 + d * 397)).toISOString().slice(0, 10),
        );
        const relations = new Set<string>();
        for (const da of dates) {
            for (const db of dates) {
                const a = partner('甲', da);
                const b = partner('乙', db, 3);
                const syn = analyzeLifeNumberSynastry(a.analysis, b.analysis);
                relations.add(syn.life.relation);
                const items = lifeNumberSynastryItems(a, b, syn, 2026);
                const text =
                    JSON.stringify(items) + buildLifeNumberSynastryAiPrompt(a, b, syn, 2026);
                expect(text, `${da} × ${db}`).not.toMatch(/undefined|NaN|\[object/);
                // 文案用名字與「兩人」，不出現個人盤的「你」。
                expect(JSON.stringify(items), `${da} × ${db}`).not.toContain('你');
                expect(items.length).toBe(a.analysis.master || b.analysis.master ? 8 : 7);
                expect(new Set(items.map((i) => i.term)).size).toBe(items.length);
            }
        }
        expect([...relations].sort()).toEqual(['cross', 'same', 'sameGroup']);
    });

    it('卡片內容對得上計算結果', () => {
        const syn = analyzeLifeNumberSynastry(A.analysis, B.analysis);
        const items = lifeNumberSynastryItems(A, B, syn, 2026);
        const by = (term: string) => items.find((i) => i.term.startsWith(term))!;
        expect(items[0].term).toBe('命數組合：2 × 6');
        expect(items[0].hook).toBe('務實組遇上情感組');
        expect(by('卓越數').term).toBe('卓越數：11');
        expect(by('九宮格互補').tags).toEqual(['乙補 4', '乙補 6', '乙補 7', '甲補 1', '甲補 5']);
        expect(by('共同的強項').meaning).toContain('兩人都缺的 3');
        expect(by('合在一起').meaning).toContain('甲有 1，乙有 4、7');
        expect(by('流年對照').term).toBe('流年對照：2026 年是 2 與 1');
        expect(by('流年對照').meaning).toContain('甲在九年循環裡走在前面 1 年');
        expect(by('算法說明').collapsed).toBe(true);
        // 兩人都沒有星盤資料時，說明星座是依日期表推算。
        expect(by('算法說明').meaning).toContain('甲、乙沒有星盤資料');
    });

    it('提示詞：資料版不含題目', () => {
        const syn = analyzeLifeNumberSynastry(A.analysis, B.analysis);
        const full = buildLifeNumberSynastryAiPrompt(A, B, syn, 2026);
        const data = buildLifeNumberSynastryAiPrompt(A, B, syn, 2026, { includeTask: false });
        expect(data.split('\n')[0]).toBe('生命靈數雙人合盤資料');
        for (const m of ['請', '解讀原則', '建議', '不要', '避免']) expect(data).not.toContain(m);
        for (const k of ['## 甲', '## 乙', '1990-12-25', '2004-09-27', '2026 年：甲 2、乙 1']) {
            expect(data).toContain(k);
            expect(full).toContain(k);
        }
        expect(data.length).toBeLessThan(full.length);
    });
});

describe('生命靈數合盤：畫面', () => {
    const render = (props: Parameters<typeof LifeNumberPairTab>[0]) =>
        renderToStaticMarkup(createElement(LifeNumberPairTab, props));

    it('顯示兩人的數字、合併九宮格、報告書與提示詞', () => {
        const html = render({
            a: { name: '甲', date: '1990-12-25' },
            b: { name: '乙', date: '2004-09-27' },
            year: 2026,
        });
        expect(html).toContain('命數 2 × 6：務實組遇上情感組');
        expect(html).toContain('合併九宮格');
        expect(html).toContain('1-4-7 務實線');
        expect(html).toContain('合盤報告書');
        expect(html).toContain('提供給 AI 的提示詞');
    });

    it('日期無法判讀時指出是誰', () => {
        const html = render({
            a: { name: '甲', date: 'x' },
            b: { name: '乙', date: '2004-09-27' },
        });
        expect(html).toContain('role="alert"');
        expect(html).toContain('甲的出生日期無法判讀');
    });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LifeNumberTab } from '@/components/lifenum/LifeNumberView';
import {
    analyzeLifeNumber,
    personalYearNumber,
    personalYears,
    signIndexByDate,
    SIGN_NAMES,
} from '@/lib/lifenum/compute';
import { LINE_MEANING, NUMBER_PROFILE, YEAR_THEME } from '@/lib/lifenum/kb';
import { LIFE_LINES } from '@/lib/lifenum/compute';
import { buildLifeNumberAiPrompt } from '@/lib/lifenum/prompt';
import { formulaText, lifeNumberItems } from '@/lib/lifenum/report';

// 範例都取自參考文章裡的算例（見 src/lib/lifenum/kb.ts 的 SOURCES）。
const must = (date: string, sun?: number) => {
    const a = analyzeLifeNumber(date, sun);
    if (!a) throw new Error(`cannot analyze ${date}`);
    return a;
};

describe('生命靈數：計算', () => {
    it('命數加到個位數，並記下加總過程', () => {
        const a = must('1990-12-25');
        expect(a.steps).toEqual([29, 11, 2]);
        expect(a.lifeNumber).toBe(2);
        expect(a.master).toBe(11);
        expect(a.talent).toBe(11);
        expect(a.talentFirst).toBe(29);
        expect(formulaText(a)).toBe('1+9+9+0+1+2+2+5=29 → 2+9=11 → 1+1=2');
    });

    it('卓越數 33、22 與沒有卓越數', () => {
        expect(must('1996-06-11')).toMatchObject({ steps: [33, 6], master: 33, lifeNumber: 6 });
        expect(must('1979-10-29')).toMatchObject({ steps: [38, 11, 2], master: 11 });
        expect(must('2022-10-01')).toMatchObject({ steps: [8], master: null, lifeNumber: 8 });
        expect(must('2022-10-01').talent).toBeNull();
        expect(must('1993-06-21')).toMatchObject({ steps: [31, 4], talent: 31, talentFirst: null });
    });

    it('生日數、星座數、空缺數（2004/9/27 的算例）', () => {
        const a = must('2004-09-27');
        expect(a.lifeNumber).toBe(6);
        expect(a.talent).toBe(24);
        expect(a.birthdayNumber).toBe(9);
        expect(a.zodiacSign).toBe('天秤');
        expect(a.zodiacNumber).toBe(7);
        expect(a.missing).toEqual([1, 3, 5, 8]);
        // 2 出現在年、日、加總 24：三個圈
        expect(a.grid[1]).toMatchObject({ n: 2, count: 3, bySource: { birth: 2, calc: 1 } });
        expect(a.grid[6]).toMatchObject({ n: 7, count: 2, bySource: { birth: 1, zodiac: 1 } });
        expect(a.strong.map((c) => c.n)).toEqual(
            [2, 4, 6, 7, 9].filter((n) => a.grid[n - 1].count > 1),
        );
        expect(a.lines.map((l) => l.id)).toEqual(['24', '26']);
    });

    it('星座日期表與星盤傳入的太陽星座', () => {
        expect(SIGN_NAMES[signIndexByDate(1, 1)]).toBe('摩羯');
        expect(SIGN_NAMES[signIndexByDate(1, 20)]).toBe('水瓶');
        expect(SIGN_NAMES[signIndexByDate(3, 20)]).toBe('雙魚');
        expect(SIGN_NAMES[signIndexByDate(3, 21)]).toBe('牡羊');
        expect(SIGN_NAMES[signIndexByDate(10, 29)]).toBe('天蠍');
        expect(SIGN_NAMES[signIndexByDate(12, 22)]).toBe('摩羯');
        expect(SIGN_NAMES[signIndexByDate(12, 21)]).toBe('射手');
        const byDate = must('1993-06-21');
        expect(byDate).toMatchObject({ zodiacSign: '雙子', zodiacExact: false, zodiacNumber: 3 });
        expect(must('1993-06-21', 3)).toMatchObject({
            zodiacSign: '巨蟹',
            zodiacExact: true,
            zodiacNumber: 4,
        });
    });

    it('連線：直線三個數字都要有，短線兩個', () => {
        const a = must('1979-10-29'); // 1,9,7,9,1,2,9 + 38,11,2 + 天蠍 8
        expect(a.missing).toEqual([4, 5, 6]);
        expect(a.lines.map((l) => l.id)).toEqual(['123', '789']);
    });

    it('流年：年份加出生月日', () => {
        expect(personalYearNumber(2026, 11, 24)).toBe(9);
        expect(personalYearNumber(2026, 11, 17)).toBe(2);
        expect(personalYearNumber(2025, 8, 7)).toBe(6);
        const y = personalYears({ month: 8, day: 7 }, 2025);
        expect(y.current).toEqual({ year: 2025, number: 6 });
        expect(y.previous.number).toBe(5);
        expect(y.next.number).toBe(7);
    });

    it('日期讀不出來時回傳 null', () => {
        expect(analyzeLifeNumber('')).toBeNull();
        expect(analyzeLifeNumber('1990-02-30')).toBeNull();
        expect(analyzeLifeNumber('1990/12/25')).toBeNull();
    });
});

describe('生命靈數：文案', () => {
    it('文案庫涵蓋 1–9、每條連線與九個流年', () => {
        for (let n = 1; n <= 9; n += 1) {
            expect(NUMBER_PROFILE[n].strength.length).toBeGreaterThan(10);
            expect(YEAR_THEME[n].stage).toMatch(/期$/);
        }
        for (const l of LIFE_LINES) expect(LINE_MEANING[l.id]).toBeTruthy();
    });

    it('每個日期都排得出卡片，沒有漏掉的資料', () => {
        for (let d = 0; d < 800; d += 1) {
            const date = new Date(Date.UTC(1960, 0, 1 + d * 29)).toISOString().slice(0, 10);
            const a = must(date);
            const items = lifeNumberItems(a, 2026);
            const text = JSON.stringify(items) + buildLifeNumberAiPrompt(a, 2026);
            expect(text, date).not.toMatch(/undefined|NaN|\[object/);
            expect(items.length).toBe(a.master ? 10 : 9);
            expect(new Set(items.map((i) => i.term)).size).toBe(items.length);
        }
    });

    it('卓越數卡片只在有卓越數時出現；空缺數與流年寫進標題', () => {
        const a = must('1990-12-25');
        const terms = lifeNumberItems(a, 2026).map((i) => i.term);
        expect(terms[0]).toBe('命數：2 號人');
        expect(terms).toContain('卓越數：11');
        expect(terms).toContain('流年：2026 年是流年 2');
        expect(lifeNumberItems(must('2004-09-27'), 2026).map((i) => i.term)).not.toContain(
            '卓越數：11',
        );
    });

    it('提示詞：資料版不含題目', () => {
        const a = must('1990-12-25');
        const full = buildLifeNumberAiPrompt(a, 2026);
        const data = buildLifeNumberAiPrompt(a, 2026, { includeTask: false });
        expect(buildLifeNumberAiPrompt(a, 2026, { includeTask: true })).toBe(full);
        expect(data.split('\n')[0]).toBe('生命靈數資料');
        for (const m of ['請', '解讀原則', '建議', '不要', '避免']) expect(data).not.toContain(m);
        for (const k of ['1990-12-25', '2+9=11', '## 空缺數', '2026 年：2']) {
            expect(data).toContain(k);
            expect(full).toContain(k);
        }
        expect(data.length).toBeLessThan(full.length);
    });
});

describe('生命靈數：畫面', () => {
    const render = (props: Parameters<typeof LifeNumberTab>[0]) =>
        renderToStaticMarkup(createElement(LifeNumberTab, props));

    it('顯示命數、九宮格、說明與提示詞', () => {
        const html = render({ date: '2004-09-27', year: 2026 });
        expect(html).toContain('命數 6：守護者');
        expect(html).toContain('九宮格');
        expect(html).toContain('空缺數：1、3、5、8');
        expect(html).toContain('生命靈數說明');
        expect(html).toContain('提供給 AI 的提示詞');
        expect(html).toContain('參考資料');
    });

    it('日期無法判讀時顯示錯誤', () => {
        expect(render({ date: 'x' })).toContain('role="alert"');
    });
});

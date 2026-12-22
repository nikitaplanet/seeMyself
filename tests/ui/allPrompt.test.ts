import { describe, expect, it } from 'vitest';
import { computeAstro } from '@/lib/astro/compute';
import { buildAstroAiPrompt } from '@/lib/astro/prompt';
import { computeBazi } from '@/lib/bazi/compute';
import { buildBaziAiPrompt } from '@/lib/bazi/prompt';
import { computeChart } from '@/lib/hd/chart';
import { swephProvider } from '@/lib/hd/ephemeris/sweph-provider';
import { buildHdAiPrompt } from '@/lib/hd/prompt';
import { analyzeLifeNumber } from '@/lib/lifenum/compute';
import { buildLifeNumberAiPrompt } from '@/lib/lifenum/prompt';
import { buildAllAiPrompt } from '@/lib/ui/allPrompt';
import type { StoredChart } from '@/lib/ui/chartClient';
import { computeZiwei } from '@/lib/ziwei/compute';
import { buildZiweiAiPrompt } from '@/lib/ziwei/prompt';

const A = { date: '1993-06-21', time: '11:18', timezone: 'Asia/Taipei', gender: 'female' as const };
const PLACE = { name: '臺北市', lat: 25.04776, lon: 121.53185, countryCode: 'TW' };
const DATA_ONLY = { includeTask: false };
const YEAR = 2026;

// Same list as tests/ui/promptDataOnly.test.ts. Copied rather than imported: importing a test file
// would register its tests a second time under this file.
const TASK_MARKERS = [
    '請',
    '解讀原則',
    '排盤說明：',
    '撰寫規則',
    '寫作規則',
    '輸出格式',
    '金句',
    '語氣',
    '建議',
    '取材',
    '避免',
    '不要',
];

const hdOnly: StoredChart = {
    input: A,
    result: computeChart(A, swephProvider),
    timeUnknown: false,
    placeLabel: '臺北市',
};
const full: StoredChart = {
    ...hdOnly,
    ziwei: computeZiwei(A),
    bazi: computeBazi(A),
    astro: computeAstro({ ...A, place: PLACE }),
};

function parts(stored: StoredChart, opts: { includeTask?: boolean }) {
    const sunSign = stored.astro!.bodies.find((b) => b.key === 'sun')!.sign;
    return [
        buildHdAiPrompt(
            {
                input: stored.input,
                result: stored.result,
                timeUnknown: false,
                placeLabel: '臺北市',
            },
            opts,
        ),
        buildZiweiAiPrompt(stored.ziwei!, opts),
        buildBaziAiPrompt(stored.bazi!, opts),
        buildAstroAiPrompt(stored.astro!, opts),
        buildLifeNumberAiPrompt(analyzeLifeNumber(stored.input.date, sunSign)!, YEAR, opts),
    ];
}

function expectInOrder(text: string, needles: string[]) {
    let from = 0;
    for (const n of needles) {
        const at = text.indexOf(n, from);
        expect(at, `「${n}」應依序出現`).toBeGreaterThanOrEqual(0);
        from = at + n.length;
    }
}

describe('buildAllAiPrompt', () => {
    const HEADINGS = [
        '# 一、人類圖',
        '# 二、紫微斗數',
        '# 三、八字',
        '# 四、星盤',
        '# 五、生命靈數',
    ];

    it('joins all five prompts in a fixed order', () => {
        const all = buildAllAiPrompt(full, YEAR);
        expect(all.included).toEqual(['人類圖', '紫微斗數', '八字', '星盤', '生命靈數']);
        expect(all.missing).toEqual([]);

        expect(
            all.text.startsWith(
                '以下是同一個人的 5 份命盤提示詞（人類圖、紫微斗數、八字、星盤、生命靈數）。',
            ),
        ).toBe(true);
        const fullParts = parts(full, {});
        expectInOrder(
            all.text,
            HEADINGS.flatMap((h, i) => [`\n\n---\n\n${h}\n\n`, fullParts[i]]),
        );

        expect(
            all.dataText.startsWith(
                '以下是同一個人的 5 份命盤資料（人類圖、紫微斗數、八字、星盤、生命靈數）。\n\n---\n\n',
            ),
        ).toBe(true);
        const dataParts = parts(full, DATA_ONLY);
        expectInOrder(
            all.dataText,
            HEADINGS.flatMap((h, i) => [`\n\n---\n\n${h}\n\n`, dataParts[i]]),
        );
        expect(all.dataText.length).toBeLessThan(all.text.length);
        expect(all.text).not.toMatch(/undefined|NaN|\[object/);
    });

    it('keeps the data-only version free of task wording', () => {
        const { dataText } = buildAllAiPrompt(full, YEAR);
        for (const m of TASK_MARKERS) expect(dataText, `資料版不應含「${m}」`).not.toContain(m);
        const only = buildAllAiPrompt(hdOnly, YEAR).dataText;
        for (const m of TASK_MARKERS) expect(only, `資料版不應含「${m}」`).not.toContain(m);
    });

    it('leaves out charts without data and renumbers the headings', () => {
        const all = buildAllAiPrompt(hdOnly, YEAR);
        expect(all.included).toEqual(['人類圖', '生命靈數']);
        expect(all.missing).toEqual(['紫微斗數', '八字', '星盤']);
        expect(all.text.startsWith('以下是同一個人的 2 份命盤提示詞（人類圖、生命靈數）。')).toBe(
            true,
        );
        expect(all.dataText.startsWith('以下是同一個人的 2 份命盤資料（人類圖、生命靈數）。')).toBe(
            true,
        );
        for (const t of [all.text, all.dataText]) {
            expectInOrder(t, ['# 一、人類圖\n', '\n---\n\n# 二、生命靈數\n']);
            expect(t).not.toContain('紫微斗數');
            expect(t).not.toContain('# 三、');
            expect(t.split('\n---\n').length).toBe(3);
        }
        // 沒有星盤時，星座數依日期表推算。
        expect(all.text).toContain(buildLifeNumberAiPrompt(analyzeLifeNumber(A.date, null)!, YEAR));
    });

    it('still uses the same layout when a chart is the only one', () => {
        const all = buildAllAiPrompt({ ...hdOnly, input: { ...A, date: '' } }, YEAR);
        expect(all.included).toEqual(['人類圖']);
        expect(all.missing).toEqual(['紫微斗數', '八字', '星盤', '生命靈數']);
        expect(
            all.dataText.startsWith(
                '以下是同一個人的 1 份命盤資料（人類圖）。\n\n---\n\n# 一、人類圖\n\n',
            ),
        ).toBe(true);
    });
});

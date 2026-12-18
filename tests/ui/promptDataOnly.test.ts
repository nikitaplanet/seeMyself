import { describe, expect, it } from 'vitest';
import { computeAstro } from '@/lib/astro/compute';
import { buildAstroAiPrompt } from '@/lib/astro/prompt';
import { analyzeAstroSynastry, buildAstroSynastryAiPrompt } from '@/lib/astro/synastry';
import { computeBazi } from '@/lib/bazi/compute';
import { buildBaziAiPrompt } from '@/lib/bazi/prompt';
import { analyzeBaziSynastry, buildBaziSynastryAiPrompt } from '@/lib/bazi/synastry';
import { computeChart } from '@/lib/hd/chart';
import { swephProvider } from '@/lib/hd/ephemeris/sweph-provider';
import { buildHdAiPrompt } from '@/lib/hd/prompt';
import { analyzeHdSynastry, buildHdSynastryAiPrompt, chartGates } from '@/lib/hd/synastry';
import { buildNameAiPrompt } from '@/lib/name/prompt';
import { computeZiwei } from '@/lib/ziwei/compute';
import { buildZiweiAiPrompt } from '@/lib/ziwei/prompt';
import { analyzeZiweiSynastry, buildZiweiSynastryAiPrompt } from '@/lib/ziwei/synastry';
import { makeAnalysis } from '../name/fixtures';

// Every AI prompt has two versions: the full prompt (ask + rules + data) and a data-only one
// (`includeTask: false`) for people who only want to copy the chart data.

const A = { date: '1993-06-21', time: '11:18', timezone: 'Asia/Taipei', gender: 'female' as const };
const B = { date: '1990-11-03', time: '20:40', timezone: 'Asia/Taipei', gender: 'male' as const };
const PLACE = { name: '臺北市', lat: 25.04776, lon: 121.53185, countryCode: 'TW' };
const DATA_ONLY = { includeTask: false };

/** Wording that only belongs to the ask: requests, rules, tone and output format. */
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

function expectDataOnly(full: string, data: string, title: string, keep: string[]) {
    const [first, blank, ...rest] = data.split('\n');
    expect(first).toContain(title);
    expect(blank).toBe('');
    for (const m of TASK_MARKERS) expect(data, `資料版不應含「${m}」`).not.toContain(m);
    for (const k of keep) {
        expect(data).toContain(k);
        expect(full).toContain(k);
    }
    expect(data).not.toMatch(/undefined|NaN|\[object/);
    expect(data.length).toBeLessThan(full.length);
    return rest.join('\n');
}

describe('AI prompts: data-only version', () => {
    it('astro natal', () => {
        const chart = computeAstro({ ...A, place: PLACE });
        const full = buildAstroAiPrompt(chart);
        expect(buildAstroAiPrompt(chart, { includeTask: true })).toBe(full);
        const data = buildAstroAiPrompt(chart, DATA_ONLY);
        const body = expectDataOnly(full, data, '西洋占星本命盤資料', [
            '## 基本資料',
            '- 太陽：雙子',
            '上升 ASC：',
            '第 12 宮：',
            '## 主要相位',
        ]);
        // The data block is the same text the full prompt ends with.
        expect(full.endsWith(body)).toBe(true);
        expect(data).not.toContain('權重');
    });

    it('astro natal with an unknown birth time keeps the caveat as a fact', () => {
        const data = buildAstroAiPrompt(computeAstro({ ...A, place: PLACE }, true), DATA_ONLY);
        expect(data).toContain('出生時間不確定：行星以當地 12:00 推算');
        expect(data).toContain('（無宮位資料）');
        for (const m of TASK_MARKERS) expect(data).not.toContain(m);
    });

    it('human design', () => {
        const result = computeChart(A, swephProvider);
        const input = { input: A, result, timeUnknown: false, placeLabel: '臺北市' };
        const full = buildHdAiPrompt(input);
        const body = expectDataOnly(full, buildHdAiPrompt(input, DATA_ONLY), '人類圖', [
            '## 出生資料',
            '- 類型：',
            '## 已成立通道',
            '側啟動',
        ]);
        expect(full).toContain(body);
    });

    it('ziwei', () => {
        const chart = computeZiwei(A);
        const full = buildZiweiAiPrompt(chart);
        const data = buildZiweiAiPrompt(chart, DATA_ONLY);
        expectDataOnly(full, data, '紫微斗數本命盤資料', [
            '## 盤頭',
            '## 十二宮',
            '巨門化權',
            '交友宮',
        ]);
        expect(full).toContain(data.slice(data.indexOf('## 盤頭')));
    });

    it('bazi', () => {
        const chart = computeBazi(A);
        const full = buildBaziAiPrompt(chart);
        const body = expectDataOnly(full, buildBaziAiPrompt(chart, DATA_ONLY), '八字命盤資料', [
            '## 四柱',
            '癸酉',
            '## 用神',
            '## 大運',
        ]);
        expect(full).toContain(body);
    });

    it('name', () => {
        const a = makeAnalysis([['王', 4, '土', ['王']]], [['怡', 9, '土', ['心', '口']]]);
        const full = buildNameAiPrompt(a);
        const data = buildNameAiPrompt(a, DATA_ONLY);
        expectDataOnly(full, data, '姓名學資料', ['王怡', '人格：13 畫（火）', '## 三才']);
        expect(data).toContain('未提供出生日期');
        expect(full).toContain('略過生肖字根');
    });

    it('human design synastry', () => {
        const ca = computeChart(A, swephProvider);
        const cb = computeChart(B, swephProvider);
        const syn = analyzeHdSynastry(chartGates(ca), chartGates(cb));
        const pa = { name: '甲', chart: ca, timeUnknown: false };
        const pb = { name: '乙', chart: cb, timeUnknown: true };
        const full = buildHdSynastryAiPrompt(pa, pb, syn);
        const body = expectDataOnly(
            full,
            buildHdSynastryAiPrompt(pa, pb, syn, DATA_ONLY),
            '人類圖',
            ['### 甲', '### 乙', '## 合盤', '電磁通道'],
        );
        expect(full).toContain(body);
    });

    it('ziwei synastry', () => {
        const ca = computeZiwei(A);
        const cb = computeZiwei(B);
        const syn = analyzeZiweiSynastry(ca, cb);
        const pa = { name: '甲', chart: ca, timeUnknown: false };
        const pb = { name: '乙', chart: cb, timeUnknown: false };
        const full = buildZiweiSynastryAiPrompt(pa, pb, syn);
        const body = expectDataOnly(
            full,
            buildZiweiSynastryAiPrompt(pa, pb, syn, DATA_ONLY),
            '紫微斗數',
            ['## 兩人命盤', '## 四化互飛', '## 兩人重點宮位'],
        );
        expect(full).toContain(body);
    });

    it('bazi synastry', () => {
        const ca = computeBazi(A);
        const cb = computeBazi(B);
        const syn = analyzeBaziSynastry(ca, cb);
        const pa = { name: '甲', chart: ca };
        const pb = { name: '乙', chart: cb };
        const full = buildBaziSynastryAiPrompt(pa, pb, syn);
        const body = expectDataOnly(
            full,
            buildBaziSynastryAiPrompt(pa, pb, syn, DATA_ONLY),
            '八字',
            ['## 兩人命盤', '## 合盤摘要', '- 日主：'],
        );
        expect(full).toContain(body);
    });

    it('astro synastry lists the cross-chart contacts once, strongest first', () => {
        const pa = { name: '甲', chart: computeAstro({ ...A, place: PLACE }) };
        const pb = { name: '乙', chart: computeAstro({ ...B, place: PLACE }) };
        const syn = analyzeAstroSynastry(pa.chart, pb.chart);
        const full = buildAstroSynastryAiPrompt(pa, pb, syn);
        const data = buildAstroSynastryAiPrompt(pa, pb, syn, DATA_ONLY);
        expectDataOnly(full, data, '西洋占星雙人比對盤', ['## 兩人星盤', '### 甲', '### 乙']);
        expect(data).not.toContain('互動主軸');
        const rows = data
            .slice(data.indexOf('## 跨盤接觸'))
            .split('\n')
            .filter((l) => l.startsWith('- '));
        expect(rows.length).toBeGreaterThan(0);
        expect(new Set(rows).size).toBe(rows.length);
        const scores = rows.map((l) => Number(l.match(/權重 (\d+)$/)?.[1]));
        expect(scores).toEqual([...scores].sort((x, y) => y - x));
    });
});

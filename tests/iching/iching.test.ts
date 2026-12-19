import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chartOfRecord, HexagramBoard, IchingTab } from '@/components/iching/IchingView';
import { castByTime, coinsToValue, tossHexagram } from '@/lib/iching/cast';
import {
    buildChart,
    changedCode,
    changeEffect,
    lineTitle,
    mutualCode,
    najia,
    primaryCode,
    relativeOf,
    sixPatternOf,
    voidBranchesOf,
} from '@/lib/iching/chart';
import { TRIGRAMS } from '@/lib/iching/data/trigrams';
import { hexagramByCode, hexagramByNo, HEXAGRAMS } from '@/lib/iching/hexagrams';
import { HEXAGRAM_TONE, TAG_NAMES } from '@/lib/iching/kb';
import { buildIchingAiPrompt } from '@/lib/iching/prompt';
import { ICHING_LIMITS, ichingItems, plainBlocks } from '@/lib/iching/report';
import type { CastMethod, LineValue } from '@/lib/iching/types';
import { rankMovingLines } from '@/lib/iching/weight';
import { len, sentencesOf } from '@/lib/text/tracker';
import { parseIchingHistory } from '@/lib/ui/ichingHistoryStore';

const CTX = {
    method: 'coins' as CastMethod,
    castAt: '2026-12-19T10:00:00.000Z',
    dayPillar: '甲子',
    monthBranch: '子',
};
const chart = (values: LineValue[], over: Partial<typeof CTX> = {}) =>
    buildChart({ values, ...CTX, ...over });
const names = (pattern: '六冲' | '六合') =>
    HEXAGRAMS.filter((h) => sixPatternOf(h) === pattern).map((h) => h.name);

describe('64 卦編碼', () => {
    it('64 個卦碼互不相同，卦序 1–64，經文齊全', () => {
        expect(HEXAGRAMS).toHaveLength(64);
        expect(new Set(HEXAGRAMS.map((h) => h.code)).size).toBe(64);
        HEXAGRAMS.forEach((h, i) => {
            expect(h.no).toBe(i + 1);
            expect(h.code).toMatch(/^[01]{6}$/);
            expect(h.code).toBe(TRIGRAMS[h.lower].code + TRIGRAMS[h.upper].code);
            expect(h.judgment.length).toBeGreaterThan(1);
            expect(h.lines).toHaveLength(6);
            expect(hexagramByCode(h.code)).toBe(h);
            expect(HEXAGRAM_TONE[h.no].tone.length).toBeGreaterThan(10);
        });
    });

    it('卦碼由初爻往上，卦名與上下卦對得上', () => {
        expect(hexagramByCode('111111')).toMatchObject({ no: 1, fullName: '乾為天' });
        expect(hexagramByCode('000000')).toMatchObject({ no: 2, fullName: '坤為地' });
        // 屯：下震（初爻陽）上坎
        expect(hexagramByCode('100010')).toMatchObject({ no: 3, fullName: '水雷屯' });
        expect(hexagramByCode('111000')).toMatchObject({ no: 11, fullName: '地天泰' });
        expect(hexagramByCode('000111')).toMatchObject({ no: 12, fullName: '天地否' });
        expect(hexagramByCode('101010')).toMatchObject({ no: 63, fullName: '水火既濟' });
        expect(hexagramByCode('010101')).toMatchObject({ no: 64, fullName: '火水未濟' });
        expect(() => hexagramByCode('11111')).toThrow();
    });

    it('只有乾、坤有用九、用六', () => {
        expect(HEXAGRAMS.filter((h) => h.extra).map((h) => h.name)).toEqual(['乾', '坤']);
        expect(hexagramByNo(1).extra).toBe('見羣龍无首，吉。');
    });
});

describe('八宮與世應', () => {
    it('每一宮八個卦，世應相隔三位', () => {
        for (const key of Object.keys(TRIGRAMS)) {
            const group = HEXAGRAMS.filter((h) => h.palace === key);
            expect(group).toHaveLength(8);
            expect(new Set(group.map((h) => h.stage)).size).toBe(8);
        }
        for (const h of HEXAGRAMS) expect(Math.abs(h.shi - h.ying)).toBe(3);
    });

    it('乾宮八卦的次序與世爻', () => {
        const qian = ['乾', '姤', '遯', '否', '觀', '剝', '晉', '大有'];
        const stages = ['本宮', '一世', '二世', '三世', '四世', '五世', '遊魂', '歸魂'];
        const shi = [6, 1, 2, 3, 4, 5, 4, 3];
        qian.forEach((name, i) => {
            const h = HEXAGRAMS.find((x) => x.name === name)!;
            expect(h, name).toMatchObject({ palace: 'qian', stage: stages[i], shi: shi[i] });
        });
    });

    it('其他宮的抽查', () => {
        const at = (name: string) => HEXAGRAMS.find((h) => h.name === name)!;
        expect(at('泰')).toMatchObject({ palace: 'kun', stage: '三世', shi: 3, ying: 6 });
        expect(at('既濟')).toMatchObject({ palace: 'kan', stage: '三世', shi: 3, ying: 6 });
        expect(at('未濟')).toMatchObject({ palace: 'li', stage: '三世' });
        expect(at('歸妹')).toMatchObject({ palace: 'dui', stage: '歸魂', shi: 3 });
        expect(at('頤')).toMatchObject({ palace: 'xun', stage: '遊魂', shi: 4, ying: 1 });
        expect(at('復')).toMatchObject({ palace: 'kun', stage: '一世', shi: 1, ying: 4 });
        expect(at('豐')).toMatchObject({ palace: 'kan', stage: '五世', shi: 5, ying: 2 });
    });
});

describe('納甲與六親', () => {
    it('六親：同我兄弟、我生子孫、我剋妻財、剋我官鬼、生我父母', () => {
        expect(relativeOf('金', '金')).toBe('兄弟');
        expect(relativeOf('金', '水')).toBe('子孫');
        expect(relativeOf('金', '木')).toBe('妻財');
        expect(relativeOf('金', '火')).toBe('官鬼');
        expect(relativeOf('金', '土')).toBe('父母');
    });

    it('乾為天：甲子寅辰、壬午申戌', () => {
        const lines = najia(hexagramByNo(1));
        expect(lines.map((l) => l.stem + l.branch)).toEqual([
            '甲子',
            '甲寅',
            '甲辰',
            '壬午',
            '壬申',
            '壬戌',
        ]);
        expect(lines.map((l) => l.relative)).toEqual([
            '子孫',
            '妻財',
            '父母',
            '官鬼',
            '兄弟',
            '父母',
        ]);
    });

    it('坤為地：乙未巳卯、癸丑亥酉', () => {
        const lines = najia(hexagramByNo(2));
        expect(lines.map((l) => l.stem + l.branch)).toEqual([
            '乙未',
            '乙巳',
            '乙卯',
            '癸丑',
            '癸亥',
            '癸酉',
        ]);
        expect(lines.map((l) => l.relative)).toEqual([
            '兄弟',
            '父母',
            '官鬼',
            '兄弟',
            '妻財',
            '子孫',
        ]);
    });

    it('天風姤（乾宮金）：內巽辛丑亥酉，外乾壬午申戌', () => {
        const lines = najia(HEXAGRAMS.find((h) => h.name === '姤')!);
        expect(lines.map((l) => l.stem + l.branch)).toEqual([
            '辛丑',
            '辛亥',
            '辛酉',
            '壬午',
            '壬申',
            '壬戌',
        ]);
        expect(lines.map((l) => l.relative)).toEqual([
            '父母',
            '子孫',
            '兄弟',
            '官鬼',
            '兄弟',
            '父母',
        ]);
    });

    it('缺的六親從本宮首卦借來當伏神', () => {
        // 姤缺妻財；乾為天的妻財是二爻甲寅木。
        const c = chart([8, 7, 7, 7, 7, 7]);
        expect(c.primary.name).toBe('姤');
        expect(c.missingRelatives).toEqual(['妻財']);
        expect(c.lines[1].hidden).toMatchObject({ stem: '甲', branch: '寅', relative: '妻財' });
        expect(c.lines.filter((l) => l.hidden)).toHaveLength(1);
        // 六親齊全的卦沒有伏神
        const full = chart([7, 7, 7, 7, 7, 7]);
        expect(full.missingRelatives).toEqual([]);
        expect(full.lines.some((l) => l.hidden)).toBe(false);
    });
});

describe('動爻與變卦', () => {
    it('老陽變陰、老陰變陽，少陽少陰不變', () => {
        expect(primaryCode([9, 7, 8, 6, 7, 8])).toBe('110010');
        expect(changedCode([9, 7, 8, 6, 7, 8])).toBe('010110');
        // 乾初爻老陽 → 姤
        const c = chart([9, 7, 7, 7, 7, 7]);
        expect(c.primary.name).toBe('乾');
        expect(c.changed?.name).toBe('姤');
        expect(c.movingPositions).toEqual([1]);
        expect(c.lines[0]).toMatchObject({ title: '初九', moving: true, yang: true });
        // 變爻辛丑土，以乾宮金論是父母；丑土剋原爻子水，是回頭剋。
        expect(c.lines[0].changed).toMatchObject({
            branch: '丑',
            relative: '父母',
            effect: 'backCtl',
        });
        // 坤初爻老陰 → 復
        const k = chart([6, 8, 8, 8, 8, 8]);
        expect(k.changed?.name).toBe('復');
        expect(k.lines[0]).toMatchObject({ title: '初六', moving: true, yang: false });
    });

    it('沒有動爻時沒有變卦；六爻全動時乾變坤', () => {
        const still = chart([7, 8, 7, 8, 7, 8]);
        expect(still.changed).toBeNull();
        expect(still.movingPositions).toEqual([]);
        expect(still.lines.some((l) => l.changed)).toBe(false);
        const all = chart([9, 9, 9, 9, 9, 9]);
        expect(all.changed?.name).toBe('坤');
        expect(all.movingPositions).toEqual([1, 2, 3, 4, 5, 6]);
        expect(chart([6, 6, 6, 6, 6, 6]).changed?.name).toBe('乾');
    });

    it('互卦取二三四、三四五爻', () => {
        expect(mutualCode('100010')).toBe('000001'); // 屯的互卦是剝
        expect(chart([7, 8, 8, 8, 7, 8]).mutual.name).toBe('剝');
        expect(chart([7, 7, 7, 7, 7, 7]).mutual.name).toBe('乾');
        expect(chart([7, 8, 7, 8, 7, 8]).mutual.name).toBe('未濟'); // 既濟互未濟
    });

    it('變爻的作用：回頭生剋、化進化退、伏吟', () => {
        const l = (branch: string, wuxing: '木' | '火' | '土' | '金' | '水') => ({
            stem: '甲',
            branch,
            wuxing,
            relative: '兄弟' as const,
        });
        expect(changeEffect(l('寅', '木'), l('卯', '木'))).toBe('advance');
        expect(changeEffect(l('卯', '木'), l('寅', '木'))).toBe('retreat');
        expect(changeEffect(l('丑', '土'), l('辰', '土'))).toBe('advance');
        expect(changeEffect(l('辰', '土'), l('丑', '土'))).toBe('retreat');
        expect(changeEffect(l('寅', '木'), l('子', '水'))).toBe('backGen');
        expect(changeEffect(l('寅', '木'), l('申', '金'))).toBe('backCtl');
        expect(changeEffect(l('寅', '木'), l('午', '火'))).toBe('drain');
        expect(changeEffect(l('寅', '木'), l('戌', '土'))).toBe('ctlOut');
        expect(changeEffect(l('寅', '木'), l('寅', '木'))).toBe('same');
    });

    it('爻題與輸入檢查', () => {
        expect([1, 2, 3, 4, 5, 6].map((p) => lineTitle(p, true)).join('')).toBe(
            '初九九二九三九四九五上九',
        );
        expect(lineTitle(6, false)).toBe('上六');
        expect(() => chart([7, 7, 7] as LineValue[])).toThrow();
        expect(() => chart([7, 7, 7, 7, 7, 5] as unknown as LineValue[])).toThrow();
    });
});

describe('六冲、六合、旬空、月破', () => {
    it('六冲卦十個、六合卦八個', () => {
        expect(names('六冲').sort()).toEqual(
            ['乾', '坤', '坎', '離', '震', '艮', '巽', '兌', '无妄', '大壯'].sort(),
        );
        expect(names('六合').sort()).toEqual(
            ['泰', '否', '困', '節', '賁', '旅', '豫', '復'].sort(),
        );
    });

    it('六冲變六合記在卦盤上', () => {
        const c = chart([6, 8, 8, 8, 8, 8]); // 坤（六冲）→ 復（六合）
        expect(c.pattern).toBe('六冲');
        expect(c.changedPattern).toBe('六合');
        expect(chart([7, 8, 8, 8, 7, 8]).pattern).toBeNull();
    });

    it('旬空：甲子旬空戌亥，跨到年底的旬也正確', () => {
        expect(voidBranchesOf('甲子')).toEqual(['戌', '亥']);
        expect(voidBranchesOf('癸酉')).toEqual(['戌', '亥']);
        expect(voidBranchesOf('甲戌')).toEqual(['申', '酉']);
        expect(voidBranchesOf('甲寅')).toEqual(['子', '丑']);
        expect(voidBranchesOf('癸亥')).toEqual(['子', '丑']);
        expect(() => voidBranchesOf('子甲')).toThrow();
    });

    it('旬空與月破標在爻上', () => {
        // 乾為天：子寅辰午申戌。甲子日空戌亥 → 上爻空；子月冲午 → 四爻月破。
        const c = chart([7, 7, 7, 7, 7, 7]);
        expect(c.lines.map((l) => l.void)).toEqual([false, false, false, false, false, true]);
        expect(c.lines.map((l) => l.monthBreak)).toEqual([false, false, false, true, false, false]);
        expect(c.elementSummary).toEqual({ 木: 1, 火: 1, 土: 2, 金: 1, 水: 1 });
    });
});

describe('起卦', () => {
    it('三枚銅錢：背面 3、字面 2', () => {
        expect(coinsToValue(['face', 'face', 'face'])).toBe(6);
        expect(coinsToValue(['back', 'face', 'face'])).toBe(7);
        expect(coinsToValue(['back', 'back', 'face'])).toBe(8);
        expect(coinsToValue(['back', 'back', 'back'])).toBe(9);
    });

    it('隨機搖卦用傳入的亂數，結果固定', () => {
        expect(tossHexagram(() => 0)).toEqual([9, 9, 9, 9, 9, 9]);
        expect(tossHexagram(() => 0.99)).toEqual([6, 6, 6, 6, 6, 6]);
        const seq = [0.1, 0.9, 0.9];
        let i = 0;
        expect(tossHexagram(() => seq[i++ % 3])).toEqual([7, 7, 7, 7, 7, 7]);
    });

    it('時間起卦：年支數＋月＋日得上卦，再加時支數得下卦與動爻', () => {
        // 午年(7)＋11 月＋11 日＝29 → 29%8=5 巽在上；＋子時(1)＝30 → 30%8=6 坎在下；30%6=0 → 上爻動
        const values = castByTime({
            yearBranch: '午',
            lunarMonth: 11,
            lunarDay: 11,
            hourBranch: '子',
        });
        const c = chart(values, { method: 'time' });
        expect(c.primary.fullName).toBe('風水渙');
        expect(c.movingPositions).toEqual([6]);
        expect(values.filter((v) => v === 6 || v === 9)).toHaveLength(1);
        // 餘數為 0 時取 8（坤）；閏月（負數）取同一個月數
        const k = castByTime({ yearBranch: '子', lunarMonth: -3, lunarDay: 4, hourBranch: '亥' });
        expect(chart(k).primary.upper).toBe('kun');
        expect(() =>
            castByTime({ yearBranch: 'x', lunarMonth: 1, lunarDay: 1, hourBranch: '子' }),
        ).toThrow();
    });
});

describe('解讀', () => {
    // 4096 種卦象（每爻四種）抽樣，加上所有 64 個靜卦。
    const samples: LineValue[][] = [];
    const vals: LineValue[] = [6, 7, 8, 9];
    for (let n = 0; n < 4096; n += 7)
        samples.push([0, 1, 2, 3, 4, 5].map((i) => vals[(n >> (i * 2)) & 3]));
    for (const h of HEXAGRAMS) samples.push([...h.code].map((c) => (c === '1' ? 7 : 8)));

    it('白話區塊不超過 150 字，同一份解讀沒有重複的句子，資料沒有漏洞', () => {
        samples.forEach((values, i) => {
            const c = chart(values, { dayPillar: i % 2 ? '丙寅' : '辛酉', monthBranch: '巳' });
            const ctx = { tags: i % 3 === 0 ? TAG_NAMES : i % 3 === 1 ? ['工作'] : [] };
            const items = ichingItems(c, ctx);
            expect(new Set(items.map((x) => x.term)).size).toBe(items.length);
            const seen = new Set<string>();
            for (const item of items) {
                if (item.collapsed) continue;
                for (const block of plainBlocks(item)) {
                    expect(len(block), `${item.term}：${block}`).toBeLessThanOrEqual(
                        ICHING_LIMITS.block,
                    );
                    expect(len(block), item.term).toBeGreaterThan(0);
                    for (const s of sentencesOf(block)) {
                        expect(seen.has(s), `重複：${s}`).toBe(false);
                        seen.add(s);
                    }
                }
            }
            const text = JSON.stringify(items) + buildIchingAiPrompt(c, ctx);
            expect(text).not.toMatch(/undefined|NaN|\[object|null/);
        });
    });

    it('卡片依本卦、動爻、變卦、互卦、世應的次序；古文與白話分層', () => {
        const c = chart([9, 7, 7, 7, 7, 7]);
        const items = ichingItems(c);
        expect(items.map((x) => x.term)).toEqual([
            '本卦：乾為天',
            '動爻：初九',
            '變卦：天風姤',
            '互卦：乾為天',
            '世應關係',
            '需要留意的訊號',
            '排盤依據',
        ]);
        expect(items[0].meaning).toContain('【卦辭（原文）】元亨。利貞。');
        expect(items[0].meaning).toContain('【白話】');
        expect(items[1].meaning).toContain('【爻辭（原文）】潛龍勿用。');
        expect(items[2].hook).toBe('剛健 → 不期而遇');
    });

    it('沒有動爻時是靜卦；有標籤才出現標籤卡', () => {
        const still = chart([7, 8, 7, 8, 7, 8]);
        const terms = ichingItems(still).map((x) => x.term);
        expect(terms).toContain('動爻：無');
        expect(terms.some((x) => x.startsWith('變卦'))).toBe(false);
        expect(terms.some((x) => x.startsWith('標籤'))).toBe(false);
        expect(
            ichingItems(still, { tags: ['工作', '不存在的標籤', '工作'] }).filter((x) =>
                x.term.startsWith('標籤'),
            ),
        ).toHaveLength(1);
    });

    it('多個動爻時依權重排序，世爻優先；超過三個只列原文', () => {
        const c = chart([9, 9, 9, 9, 9, 9], { dayPillar: '甲戌' }); // 乾：世在上爻（戌不落空）
        const ranked = rankMovingLines(c);
        expect(ranked[0].line.isShi).toBe(true);
        expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
        const terms = ichingItems(c).map((x) => x.term);
        expect(terms.filter((x) => x.startsWith('動爻：'))).toHaveLength(3);
        expect(terms).toContain('其餘動爻');
        expect(terms).toContain('用九');
        // 標籤的用神會加分：工作看官鬼（乾的四爻午火）
        expect(
            rankMovingLines(chart([7, 7, 7, 9, 9, 7]), [{ kind: 'relative', relative: '官鬼' }])[0]
                .line.position,
        ).toBe(4);
    });

    it('提示詞：沒有問題時不預設主題；資料版不含題目', () => {
        const c = chart([9, 7, 7, 7, 7, 7]);
        const full = buildIchingAiPrompt(c);
        expect(full).toContain('這次沒有特定的問題');
        expect(buildIchingAiPrompt(c, { question: '要不要換工作' })).toContain(
            '緊扣上面的問題回答',
        );
        const data = buildIchingAiPrompt(c, {}, { includeTask: false });
        expect(data.split('\n')[0]).toBe('易經卜卦資料');
        for (const m of ['請', '解讀原則', '建議', '不要', '避免']) expect(data).not.toContain(m);
        for (const k of ['本卦：乾為天', '變卦：天風姤', '初九：潛龍勿用。', '旬空：戌、亥']) {
            expect(data).toContain(k);
            expect(full).toContain(k);
        }
    });
});

describe('畫面與歷史紀錄', () => {
    const record = {
        id: 'r1',
        question: '',
        tags: ['工作'],
        castAt: '2026-12-19T02:00:00.000Z',
        method: 'coins' as CastMethod,
        values: [9, 7, 7, 7, 7, 7] as LineValue[],
        note: '',
    };

    it('起卦畫面：問題是選填，預設三枚銅錢', () => {
        const html = renderToStaticMarkup(createElement(IchingTab));
        expect(html).toContain('想問的事');
        expect(html).toContain('（選填）');
        expect(html).toContain('歷史占卜');
        expect(html).toContain('搖初爻');
        expect(html).not.toContain('required');
    });

    it('卦盤列出本卦、互卦、變卦與世應', () => {
        const chart = chartOfRecord(record);
        const html = renderToStaticMarkup(createElement(HexagramBoard, { chart }));
        for (const k of ['乾為天', '天風姤', '初九', '上九', '世', '應', '三枚銅錢', '旬空']) {
            expect(html).toContain(k);
        }
        expect(chart.dayPillar).toMatch(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/);
    });

    it('歷史紀錄：問題可以是空字串，格式不對的略過', () => {
        const raw = JSON.stringify([
            record,
            { ...record, id: 'bad', values: [1, 2, 3] },
            { ...record, id: '', castAt: 'x' },
            'junk',
        ]);
        expect(parseIchingHistory(raw)).toEqual([record]);
        expect(parseIchingHistory('not json')).toEqual([]);
        expect(parseIchingHistory(null)).toEqual([]);
    });
});

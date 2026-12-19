import { BRANCH_WUXING, BRANCHES, STEMS, TRIGRAMS } from './data/trigrams';
import { hexagramByCode, palaceHexagram } from './hexagrams';
import type {
    CastCalendar,
    CastMethod,
    ChangeEffect,
    ChartLine,
    Hexagram,
    IchingChart,
    LineStem,
    LineValue,
    Relative,
    SixPattern,
    Wuxing,
} from './types';

// 六爻排盤 — pure functions. 六個爻值（初爻 → 上爻）加上日辰與月建，算出本卦、互卦、變卦、
// 納甲、六親、世應、伏神、旬空與月破。不讀時鐘、不碰瀏覽器；曆法資料由 calendar.ts 提供。

const WUXING_ORDER: Wuxing[] = ['木', '火', '土', '金', '水'];
export const RELATIVES: Relative[] = ['父母', '兄弟', '子孫', '妻財', '官鬼'];

export const isYang = (v: LineValue): boolean => v === 7 || v === 9;
export const isMoving = (v: LineValue): boolean => v === 6 || v === 9;

/** 爻值 → 本卦卦碼。 */
export const primaryCode = (values: LineValue[]): string =>
    values.map((v) => (isYang(v) ? '1' : '0')).join('');

/** 爻值 → 變卦卦碼：老陽 9 變陰、老陰 6 變陽，少陽少陰不變。 */
export const changedCode = (values: LineValue[]): string =>
    values.map((v) => (v === 9 ? '0' : v === 6 ? '1' : isYang(v) ? '1' : '0')).join('');

/** 互卦卦碼：二三四爻為下卦，三四五爻為上卦。 */
export const mutualCode = (code: string): string => code.slice(1, 4) + code.slice(2, 5);

/** me 對 other 的六親：同我兄弟、我生子孫、我剋妻財、剋我官鬼、生我父母。 */
export function relativeOf(me: Wuxing, other: Wuxing): Relative {
    const d = (WUXING_ORDER.indexOf(other) - WUXING_ORDER.indexOf(me) + 5) % 5;
    return (['兄弟', '子孫', '妻財', '官鬼', '父母'] as const)[d];
}

/** 一個卦六爻的納甲；六親以 palaceWuxing 為「我」。 */
export function najia(hex: Hexagram, palaceWuxing: Wuxing = hex.palaceWuxing): LineStem[] {
    const inner = TRIGRAMS[hex.lower].inner;
    const outer = TRIGRAMS[hex.upper].outer;
    return [...inner.branches, ...outer.branches].map((branch, i) => {
        const wuxing = BRANCH_WUXING[branch];
        return {
            stem: i < 3 ? inner.stem : outer.stem,
            branch,
            wuxing,
            relative: relativeOf(palaceWuxing, wuxing),
        };
    });
}

/** 日辰所在那一旬空掉的兩個地支，例如甲子旬空戌、亥。 */
export function voidBranchesOf(dayPillar: string): [string, string] {
    const s = STEMS.indexOf(dayPillar[0]);
    const b = BRANCHES.indexOf(dayPillar[1]);
    if (s < 0 || b < 0) throw new Error(`invalid day pillar: ${dayPillar}`);
    const first = (b - s + 10 + 12) % 12;
    return [BRANCHES[first], BRANCHES[(first + 1) % 12]];
}

const branchIndex = (branch: string) => BRANCHES.indexOf(branch);

/** 六冲：子午、丑未、寅申、卯酉、辰戌、巳亥。 */
export const isClash = (a: string, b: string): boolean =>
    (branchIndex(a) - branchIndex(b) + 12) % 12 === 6;

/** 六合：子丑、寅亥、卯戌、辰酉、巳申、午未。 */
export const isCombine = (a: string, b: string): boolean =>
    (branchIndex(a) + branchIndex(b)) % 12 === 1;

/** 六冲卦／六合卦：初四、二五、三上三組爻的地支都相冲或都相合。 */
export function sixPatternOf(hex: Hexagram): SixPattern | null {
    const b = najia(hex).map((l) => l.branch);
    const pairs: Array<[string, string]> = [
        [b[0], b[3]],
        [b[1], b[4]],
        [b[2], b[5]],
    ];
    if (pairs.every(([x, y]) => isClash(x, y))) return '六冲';
    if (pairs.every(([x, y]) => isCombine(x, y))) return '六合';
    return null;
}

const gen = (a: Wuxing, b: Wuxing) =>
    (WUXING_ORDER.indexOf(b) - WUXING_ORDER.indexOf(a) + 5) % 5 === 1;
const ctl = (a: Wuxing, b: Wuxing) =>
    (WUXING_ORDER.indexOf(b) - WUXING_ORDER.indexOf(a) + 5) % 5 === 2;

/** 變爻對原爻的作用。五行相同時看地支：往後一位（同五行）是化進，往前是化退。 */
export function changeEffect(from: LineStem, to: LineStem): ChangeEffect {
    if (from.branch === to.branch) return 'same';
    if (gen(to.wuxing, from.wuxing)) return 'backGen';
    if (ctl(to.wuxing, from.wuxing)) return 'backCtl';
    if (gen(from.wuxing, to.wuxing)) return 'drain';
    if (ctl(from.wuxing, to.wuxing)) return 'ctlOut';
    // 同五行：寅→卯、巳→午、申→酉、亥→子 差 1；土的 丑→辰→未→戌→丑 差 3，都是化進。
    const d = (branchIndex(to.branch) - branchIndex(from.branch) + 12) % 12;
    return d === 1 || d === 3 ? 'advance' : 'retreat';
}

const TITLE_POS = ['初', '二', '三', '四', '五', '上'];

/** 爻題：初九、六二、九三…上六。 */
export function lineTitle(position: number, yang: boolean): string {
    const n = yang ? '九' : '六';
    return position === 1 || position === 6
        ? `${TITLE_POS[position - 1]}${n}`
        : `${n}${TITLE_POS[position - 1]}`;
}

export function assertValues(values: unknown): asserts values is LineValue[] {
    if (
        !Array.isArray(values) ||
        values.length !== 6 ||
        values.some((v) => v !== 6 && v !== 7 && v !== 8 && v !== 9)
    )
        throw new Error('需要六個爻值（6、7、8、9），由初爻到上爻。');
}

export interface ChartInput extends CastCalendar {
    /** 初爻 → 上爻 */
    values: LineValue[];
    method: CastMethod;
    /** ISO 8601 */
    castAt: string;
}

export function buildChart(input: ChartInput): IchingChart {
    const { values, method, castAt, dayPillar, monthBranch } = input;
    assertValues(values);
    const primary = hexagramByCode(primaryCode(values));
    const mutual = hexagramByCode(mutualCode(primary.code));
    const movingPositions = values.flatMap((v, i) => (isMoving(v) ? [i + 1] : []));
    const changed = movingPositions.length ? hexagramByCode(changedCode(values)) : null;
    const voidBranches = voidBranchesOf(dayPillar);

    const own = najia(primary);
    // 變爻的六親仍然以本卦所屬的宮來定。
    const next = changed ? najia(changed, primary.palaceWuxing) : null;
    const missingRelatives = RELATIVES.filter((r) => !own.some((l) => l.relative === r));
    const home = najia(palaceHexagram(primary.palace));

    const lines: ChartLine[] = own.map((l, i) => {
        const position = i + 1;
        const value = values[i];
        const yang = isYang(value);
        const moving = isMoving(value);
        const line: ChartLine = {
            ...l,
            position,
            value,
            yang,
            moving,
            title: lineTitle(position, yang),
            isShi: primary.shi === position,
            isYing: primary.ying === position,
            void: voidBranches.includes(l.branch),
            monthBreak: isClash(l.branch, monthBranch),
        };
        if (moving && next) line.changed = { ...next[i], effect: changeEffect(l, next[i]) };
        if (missingRelatives.includes(home[i].relative)) line.hidden = home[i];
        return line;
    });

    const elementSummary: Record<Wuxing, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    for (const l of lines) elementSummary[l.wuxing] += 1;

    return {
        method,
        castAt,
        values: [...values],
        dayPillar,
        monthBranch,
        voidBranches,
        primary,
        mutual,
        changed,
        movingPositions,
        lines,
        missingRelatives,
        pattern: sixPatternOf(primary),
        changedPattern: changed ? sixPatternOf(changed) : null,
        elementSummary,
    };
}

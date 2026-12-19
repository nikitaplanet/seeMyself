// 生命靈數（畢達哥拉斯數字學的台灣通行版本）— pure logic, no React, no runtime API.
// 只需要西元出生日期。各家算法有出入的地方（卓越數要不要化簡、天賦數取哪個二位數、流年以
// 元旦或生日為界）都把兩種結果算出來，由文案說明差異，不替使用者選邊。

export type MasterNumber = 11 | 22 | 33;

/** Where one circle on the 九宮格 comes from. */
export type CircleSource = 'birth' | 'calc' | 'zodiac';

export interface GridCell {
    /** 1..9 */
    n: number;
    /** Total circles. */
    count: number;
    bySource: Record<CircleSource, number>;
}

export interface LifeLine {
    id: string;
    /** The numbers that must all be present. */
    numbers: number[];
    name: string;
    /** 主導的能力，例如「執行力」。 */
    power: string;
    kind: 'straight' | 'diamond';
}

export interface PersonalYear {
    /** 西元年 */
    year: number;
    /** 1..9 */
    number: number;
}

export interface LifeNumberAnalysis {
    /** 'YYYY-MM-DD' */
    date: string;
    year: number;
    month: number;
    day: number;
    /** 先天數：出生年月日的 8 個數字（含 0）。 */
    birthDigits: number[];
    /** 加總過程，例如 [29, 11, 2]；最後一個是命數。 */
    steps: number[];
    /** 命數（1..9）。 */
    lifeNumber: number;
    /** 加總過程中出現的卓越數；沒有則為 null。 */
    master: MasterNumber | null;
    /** 天賦數：加總過程中最後一個二位數；總和本身就是個位數時為 null。 */
    talent: number | null;
    /** 第一次加總的二位數與 talent 不同時（例如 29 → 11），另一派取這個。 */
    talentFirst: number | null;
    /** 生日數：出生「日」化簡到個位數。 */
    birthdayNumber: number;
    /** 太陽星座名稱（兩個字，例如「天秤」）與對應的星座數。 */
    zodiacSign: string;
    zodiacNumber: number;
    /** true 時星座來自星盤的實際太陽位置；false 時依日期表推算。 */
    zodiacExact: boolean;
    /** 九宮格 1..9 的圈數。 */
    grid: GridCell[];
    /** 出現 2 次以上的數字（由多到少）。 */
    strong: GridCell[];
    /** 空缺數。 */
    missing: number[];
    /** 已連成的線。 */
    lines: LifeLine[];
}

export const SIGN_NAMES = [
    '牡羊',
    '金牛',
    '雙子',
    '巨蟹',
    '獅子',
    '處女',
    '天秤',
    '天蠍',
    '射手',
    '摩羯',
    '水瓶',
    '雙魚',
] as const;

/** 星座數：牡羊 1 … 射手 9，摩羯 1、水瓶 2、雙魚 3。 */
export const SIGN_NUMBER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3] as const;

// First day (month, day) of each sign in the common date table; index into SIGN_NAMES.
const SIGN_STARTS: Array<[number, number, number]> = [
    [1, 20, 10],
    [2, 19, 11],
    [3, 21, 0],
    [4, 20, 1],
    [5, 21, 2],
    [6, 22, 3],
    [7, 23, 4],
    [8, 23, 5],
    [9, 23, 6],
    [10, 24, 7],
    [11, 23, 8],
    [12, 22, 9],
];

/** Sun sign index (0 = 牡羊) from the common date table. Cusp days can be off by one. */
export function signIndexByDate(month: number, day: number): number {
    let sign = 9; // 1/1–1/19 is 摩羯
    for (const [m, d, s] of SIGN_STARTS) {
        if (month > m || (month === m && day >= d)) sign = s;
    }
    return sign;
}

/** 九宮格以電話鍵盤排列：上排 1 2 3、中排 4 5 6、下排 7 8 9。 */
export const LIFE_LINES: LifeLine[] = [
    { id: '123', numbers: [1, 2, 3], name: '藝術線', power: '藝術感受力', kind: 'straight' },
    { id: '456', numbers: [4, 5, 6], name: '組織線', power: '組織規劃力', kind: 'straight' },
    { id: '789', numbers: [7, 8, 9], name: '權力線', power: '貴人與財務管理', kind: 'straight' },
    { id: '147', numbers: [1, 4, 7], name: '務實線', power: '執行力', kind: 'straight' },
    { id: '258', numbers: [2, 5, 8], name: '感情線', power: '心智與情感力', kind: 'straight' },
    { id: '369', numbers: [3, 6, 9], name: '智慧線', power: '創意力', kind: 'straight' },
    { id: '159', numbers: [1, 5, 9], name: '事業線', power: '堅持力', kind: 'straight' },
    { id: '357', numbers: [3, 5, 7], name: '人際線', power: '好人緣', kind: 'straight' },
    { id: '24', numbers: [2, 4], name: '靈巧線', power: '精簡與優化', kind: 'diamond' },
    { id: '48', numbers: [4, 8], name: '穩定線', power: '勤勞', kind: 'diamond' },
    { id: '26', numbers: [2, 6], name: '和平線', power: '維持關係', kind: 'diamond' },
    { id: '68', numbers: [6, 8], name: '誠懇線', power: '誠實', kind: 'diamond' },
];

const digitsOf = (n: number): number[] => [...String(n)].map(Number);
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/** Repeated digit sums until one digit is left: 29 → [29, 11, 2]. */
export function reduceSteps(total: number): number[] {
    const steps = [total];
    while (steps[steps.length - 1] > 9) steps.push(sum(digitsOf(steps[steps.length - 1])));
    return steps;
}

const reduce = (n: number): number => reduceSteps(n).at(-1)!;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(date: string): { year: number; month: number; day: number } | null {
    const m = DATE.exec(date);
    if (!m) return null;
    const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
        return null;
    return { year, month, day };
}

/**
 * 個人流年數：流年的西元年＋出生月＋出生日，全部數字相加後化簡到個位數。
 * （等於「年份化簡後＋月＋日」再化簡，結果相同。）
 */
export function personalYearNumber(year: number, month: number, day: number): number {
    return reduce(sum([...digitsOf(year), ...digitsOf(month), ...digitsOf(day)]));
}

/**
 * 今年與明年的流年數（以元旦為界，多數資料的算法）。另一派以生日為界：今年生日還沒到的人，
 * 目前仍在「去年」的流年數裡，所以把去年的也一起回傳。
 */
export function personalYears(
    a: Pick<LifeNumberAnalysis, 'month' | 'day'>,
    thisYear: number,
): { previous: PersonalYear; current: PersonalYear; next: PersonalYear } {
    const at = (year: number): PersonalYear => ({
        year,
        number: personalYearNumber(year, a.month, a.day),
    });
    return { previous: at(thisYear - 1), current: at(thisYear), next: at(thisYear + 1) };
}

/**
 * @param date 西元出生日期 'YYYY-MM-DD'
 * @param sunSign 星盤算出的太陽星座（0 = 牡羊 … 11 = 雙魚）；沒有就依日期表推算
 * @returns null when the date cannot be read.
 */
export function analyzeLifeNumber(
    date: string,
    sunSign?: number | null,
): LifeNumberAnalysis | null {
    const parsed = parseDate(date);
    if (!parsed) return null;
    const { year, month, day } = parsed;
    const birthDigits = [...date.replaceAll('-', '')].map(Number);
    const steps = reduceSteps(sum(birthDigits));
    const lifeNumber = steps.at(-1)!;
    const master = (steps.find((s) => s === 11 || s === 22 || s === 33) as MasterNumber) ?? null;
    const twoDigit = steps.filter((s) => s > 9);
    const talent = twoDigit.at(-1) ?? null;
    const talentFirst = twoDigit.length > 1 ? twoDigit[0] : null;

    const zodiacExact =
        typeof sunSign === 'number' && Number.isInteger(sunSign) && sunSign >= 0 && sunSign < 12;
    const signIndex = zodiacExact ? (sunSign as number) : signIndexByDate(month, day);
    const zodiacNumber = SIGN_NUMBER[signIndex];

    // 九宮格：出生年月日的數字、加總過程出現的數字（二位數拆開）、星座數，各畫一個圈。
    const grid: GridCell[] = Array.from({ length: 9 }, (_, i) => ({
        n: i + 1,
        count: 0,
        bySource: { birth: 0, calc: 0, zodiac: 0 },
    }));
    const circle = (n: number, source: CircleSource) => {
        if (n < 1 || n > 9) return; // 0 不入格
        grid[n - 1].count += 1;
        grid[n - 1].bySource[source] += 1;
    };
    birthDigits.forEach((d) => circle(d, 'birth'));
    steps.flatMap(digitsOf).forEach((d) => circle(d, 'calc'));
    circle(zodiacNumber, 'zodiac');

    const has = (n: number) => grid[n - 1].count > 0;

    return {
        date,
        year,
        month,
        day,
        birthDigits,
        steps,
        lifeNumber,
        master,
        talent,
        talentFirst,
        birthdayNumber: reduce(day),
        zodiacSign: SIGN_NAMES[signIndex],
        zodiacNumber,
        zodiacExact,
        grid,
        strong: grid.filter((c) => c.count >= 2).sort((x, y) => y.count - x.count || x.n - y.n),
        missing: grid.filter((c) => c.count === 0).map((c) => c.n),
        lines: LIFE_LINES.filter((l) => l.numbers.every(has)),
    };
}

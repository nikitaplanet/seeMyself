import type { TrigramKey, Wuxing } from '../types';

// 八卦：卦碼（初爻 → 上爻）、取象、五行、先天數與納甲（內卦／外卦各三爻的天干地支）。

export interface Trigram {
    key: TrigramKey;
    name: string;
    /** 取象：天、澤、火、雷、風、水、山、地。 */
    image: string;
    code: string;
    wuxing: Wuxing;
    /** 先天八卦數：乾 1、兌 2、離 3、震 4、巽 5、坎 6、艮 7、坤 8（時間起卦用）。 */
    order: number;
    /** 納甲：在內卦（下卦）時的天干與三爻地支（由下而上）。 */
    inner: { stem: string; branches: [string, string, string] };
    /** 納甲：在外卦（上卦）時。 */
    outer: { stem: string; branches: [string, string, string] };
}

export const TRIGRAMS: Record<TrigramKey, Trigram> = {
    qian: {
        key: 'qian',
        name: '乾',
        image: '天',
        code: '111',
        wuxing: '金',
        order: 1,
        inner: { stem: '甲', branches: ['子', '寅', '辰'] },
        outer: { stem: '壬', branches: ['午', '申', '戌'] },
    },
    dui: {
        key: 'dui',
        name: '兌',
        image: '澤',
        code: '110',
        wuxing: '金',
        order: 2,
        inner: { stem: '丁', branches: ['巳', '卯', '丑'] },
        outer: { stem: '丁', branches: ['亥', '酉', '未'] },
    },
    li: {
        key: 'li',
        name: '離',
        image: '火',
        code: '101',
        wuxing: '火',
        order: 3,
        inner: { stem: '己', branches: ['卯', '丑', '亥'] },
        outer: { stem: '己', branches: ['酉', '未', '巳'] },
    },
    zhen: {
        key: 'zhen',
        name: '震',
        image: '雷',
        code: '100',
        wuxing: '木',
        order: 4,
        inner: { stem: '庚', branches: ['子', '寅', '辰'] },
        outer: { stem: '庚', branches: ['午', '申', '戌'] },
    },
    xun: {
        key: 'xun',
        name: '巽',
        image: '風',
        code: '011',
        wuxing: '木',
        order: 5,
        inner: { stem: '辛', branches: ['丑', '亥', '酉'] },
        outer: { stem: '辛', branches: ['未', '巳', '卯'] },
    },
    kan: {
        key: 'kan',
        name: '坎',
        image: '水',
        code: '010',
        wuxing: '水',
        order: 6,
        inner: { stem: '戊', branches: ['寅', '辰', '午'] },
        outer: { stem: '戊', branches: ['申', '戌', '子'] },
    },
    gen: {
        key: 'gen',
        name: '艮',
        image: '山',
        code: '001',
        wuxing: '土',
        order: 7,
        inner: { stem: '丙', branches: ['辰', '午', '申'] },
        outer: { stem: '丙', branches: ['戌', '子', '寅'] },
    },
    kun: {
        key: 'kun',
        name: '坤',
        image: '地',
        code: '000',
        wuxing: '土',
        order: 8,
        inner: { stem: '乙', branches: ['未', '巳', '卯'] },
        outer: { stem: '癸', branches: ['丑', '亥', '酉'] },
    },
};

export const TRIGRAM_KEYS = Object.keys(TRIGRAMS) as TrigramKey[];

const BY_CODE = new Map(TRIGRAM_KEYS.map((k) => [TRIGRAMS[k].code, k]));
const BY_ORDER = new Map(TRIGRAM_KEYS.map((k) => [TRIGRAMS[k].order, k]));

export const trigramByCode = (code: string): TrigramKey => BY_CODE.get(code)!;
/** 先天數 1..8 → 卦。 */
export const trigramByOrder = (order: number): TrigramKey => BY_ORDER.get(order)!;

export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];

export const BRANCH_WUXING: Record<string, Wuxing> = {
    子: '水',
    丑: '土',
    寅: '木',
    卯: '木',
    辰: '土',
    巳: '火',
    午: '火',
    未: '土',
    申: '金',
    酉: '金',
    戌: '土',
    亥: '水',
};

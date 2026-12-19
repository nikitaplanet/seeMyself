// 易經卜卦（六爻）的型別。排盤是純函式：六個爻值加上起卦當下的日辰、月建，就能重算整個卦盤。

/** 老陰 6（陰動）、少陽 7（陽靜）、少陰 8（陰靜）、老陽 9（陽動）。 */
export type LineValue = 6 | 7 | 8 | 9;

/** coins 三枚銅錢（手動或隨機）；time 時間起卦。 */
export type CastMethod = 'coins' | 'time';

export type TrigramKey = 'qian' | 'dui' | 'li' | 'zhen' | 'xun' | 'kan' | 'gen' | 'kun';

export type Wuxing = '木' | '火' | '土' | '金' | '水';

export type Relative = '父母' | '兄弟' | '子孫' | '妻財' | '官鬼';

/** 八宮裡的位置：本宮、一世到五世、遊魂、歸魂。 */
export type PalaceStage = '本宮' | '一世' | '二世' | '三世' | '四世' | '五世' | '遊魂' | '歸魂';

export interface Hexagram {
    /** 通行本卦序 1..64 */
    no: number;
    /** 卦名，例如「姤」。 */
    name: string;
    /** 全名，例如「天風姤」「乾為天」。 */
    fullName: string;
    /** 卦碼：初爻 → 上爻，'1' 陽、'0' 陰，例如乾 '111111'。 */
    code: string;
    upper: TrigramKey;
    lower: TrigramKey;
    /** 所屬的宮與宮的五行（六親由此而定）。 */
    palace: TrigramKey;
    palaceWuxing: Wuxing;
    stage: PalaceStage;
    /** 世爻、應爻的爻位 1..6。 */
    shi: number;
    ying: number;
    /** 卦辭 */
    judgment: string;
    /** 爻辭，初爻 → 上爻（不含爻題）。 */
    lines: string[];
    /** 乾的用九、坤的用六。 */
    extra?: string;
}

/** 納甲後的一爻：天干、地支、五行，以及相對於某一宮的六親。 */
export interface LineStem {
    stem: string;
    branch: string;
    wuxing: Wuxing;
    relative: Relative;
}

/**
 * 動爻變出來的爻對原爻的作用：
 * backGen 回頭生、backCtl 回頭剋、advance 化進、retreat 化退、drain 化洩（原爻生變爻）、
 * ctlOut 化出受制的爻（原爻剋變爻）、same 伏吟（地支不變）。
 */
export type ChangeEffect =
    'backGen' | 'backCtl' | 'advance' | 'retreat' | 'drain' | 'ctlOut' | 'same';

export interface ChartLine extends LineStem {
    /** 1 初爻 … 6 上爻 */
    position: number;
    value: LineValue;
    yang: boolean;
    moving: boolean;
    /** 爻題，例如「初九」「六三」。 */
    title: string;
    isShi: boolean;
    isYing: boolean;
    /** 旬空 */
    void: boolean;
    /** 月破 */
    monthBreak: boolean;
    /** 動爻變出來的爻（六親仍以本卦的宮來定）。 */
    changed?: LineStem & { effect: ChangeEffect };
    /** 伏神：本卦缺的六親，從本宮首卦同一爻位借來。 */
    hidden?: LineStem;
}

/** 起卦當下的曆法資料，由 calendar.ts 依時間算出。 */
export interface CastCalendar {
    /** 日辰，例如「甲子」。 */
    dayPillar: string;
    /** 月建（以節氣為界的月支）。 */
    monthBranch: string;
}

export type SixPattern = '六冲' | '六合';

export interface IchingChart {
    method: CastMethod;
    /** ISO 8601 */
    castAt: string;
    values: LineValue[];
    dayPillar: string;
    monthBranch: string;
    /** 旬空的兩個地支。 */
    voidBranches: [string, string];
    primary: Hexagram;
    /** 互卦（二三四爻為下卦、三四五爻為上卦）。 */
    mutual: Hexagram;
    /** 變卦（之卦）；沒有動爻時為 null。 */
    changed: Hexagram | null;
    /** 動爻的爻位，由下而上。 */
    movingPositions: number[];
    /** 初爻 → 上爻 */
    lines: ChartLine[];
    /** 本卦沒有出現的六親。 */
    missingRelatives: Relative[];
    pattern: SixPattern | null;
    changedPattern: SixPattern | null;
    /** 本卦六爻的五行分布，預留給其他系統（八字、姓名學…）對照。 */
    elementSummary: Record<Wuxing, number>;
}

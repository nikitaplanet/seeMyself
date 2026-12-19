import { HEXAGRAM_TEXT } from './data/hexagramText';
import { TRIGRAM_KEYS, TRIGRAMS, trigramByCode } from './data/trigrams';
import type { Hexagram, PalaceStage, TrigramKey } from './types';

// 64 卦：經文（data/hexagramText.ts）加上由卦碼推出來的八宮歸屬與世應。
// 八宮的排法：本宮卦由初爻起逐爻變到五爻（一世…五世），再把四爻變回去是遊魂，
// 最後把下卦整個變回本宮的卦是歸魂。世爻依序在 上、初、二、三、四、五、四、三 爻。

const flip = (code: string, positions: number[]): string =>
    [...code].map((c, i) => (positions.includes(i + 1) ? (c === '1' ? '0' : '1') : c)).join('');

const STAGES: Array<{ stage: PalaceStage; shi: number }> = [
    { stage: '本宮', shi: 6 },
    { stage: '一世', shi: 1 },
    { stage: '二世', shi: 2 },
    { stage: '三世', shi: 3 },
    { stage: '四世', shi: 4 },
    { stage: '五世', shi: 5 },
    { stage: '遊魂', shi: 4 },
    { stage: '歸魂', shi: 3 },
];

/** 卦碼 → 所屬的宮、階段與世爻。 */
function buildPalaces(): Map<string, { palace: TrigramKey; stage: PalaceStage; shi: number }> {
    const out = new Map<string, { palace: TrigramKey; stage: PalaceStage; shi: number }>();
    for (const palace of TRIGRAM_KEYS) {
        const base = TRIGRAMS[palace].code.repeat(2);
        const fifth = flip(base, [1, 2, 3, 4, 5]);
        const wandering = flip(fifth, [4]);
        const codes = [
            base,
            flip(base, [1]),
            flip(base, [1, 2]),
            flip(base, [1, 2, 3]),
            flip(base, [1, 2, 3, 4]),
            fifth,
            wandering,
            base.slice(0, 3) + wandering.slice(3),
        ];
        codes.forEach((code, i) => out.set(code, { palace, ...STAGES[i] }));
    }
    return out;
}

const PALACES = buildPalaces();

export const HEXAGRAMS: Hexagram[] = HEXAGRAM_TEXT.map((t) => {
    const upper = TRIGRAMS[t.upper];
    const lower = TRIGRAMS[t.lower];
    const code = lower.code + upper.code;
    const { palace, stage, shi } = PALACES.get(code)!;
    return {
        ...t,
        fullName:
            t.upper === t.lower
                ? `${t.name}為${upper.image}`
                : `${upper.image}${lower.image}${t.name}`,
        code,
        palace,
        palaceWuxing: TRIGRAMS[palace].wuxing,
        stage,
        shi,
        ying: shi > 3 ? shi - 3 : shi + 3,
    };
});

const BY_CODE = new Map(HEXAGRAMS.map((h) => [h.code, h]));

/** 卦碼（初爻 → 上爻的 '1'／'0'）→ 卦。 */
export function hexagramByCode(code: string): Hexagram {
    const h = BY_CODE.get(code);
    if (!h) throw new Error(`unknown hexagram code: ${code}`);
    return h;
}

export const hexagramByNo = (no: number): Hexagram => HEXAGRAMS[no - 1];

/** 該宮的首卦（八純卦），伏神由此借爻。 */
export const palaceHexagram = (palace: TrigramKey): Hexagram =>
    hexagramByCode(TRIGRAMS[palace].code.repeat(2));

export const upperOf = (code: string): TrigramKey => trigramByCode(code.slice(3));
export const lowerOf = (code: string): TrigramKey => trigramByCode(code.slice(0, 3));

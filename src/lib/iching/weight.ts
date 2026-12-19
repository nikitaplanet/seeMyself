import type { TagFocus } from './kb';
import type { ChartLine, IchingChart } from './types';

// 動爻的權重：多個爻同時在動時，決定先解讀哪一爻（分數高的先講，最多講三爻）。
// 這張表是本專案自訂的排序規則，用來取捨篇幅，不是古法的斷卦口訣。

export const LINE_WEIGHT = {
    base: 10,
    /** 世爻動：自己在變，最切身。 */
    shi: 30,
    /** 應爻動：對方或環境在變。 */
    ying: 15,
    /** 符合標籤的觀察重點（用神）。 */
    focus: 25,
    /** 五爻是主導的位置。 */
    fifth: 10,
    /** 回頭生、回頭剋：變動的後果最明顯。 */
    strongEffect: 10,
    /** 旬空、月破：力量不足，往後排。 */
    weak: -10,
} as const;

export const MAX_MOVING_CARDS = 3;

export function matchesFocus(line: ChartLine, focus: TagFocus): boolean {
    if (focus.kind === 'relative') return line.relative === focus.relative;
    if (focus.kind === 'shi') return line.isShi;
    if (focus.kind === 'ying') return line.isYing;
    return line.moving;
}

export function lineScore(line: ChartLine, focuses: TagFocus[]): number {
    let score: number = LINE_WEIGHT.base;
    if (line.isShi) score += LINE_WEIGHT.shi;
    if (line.isYing) score += LINE_WEIGHT.ying;
    if (focuses.some((f) => f.kind !== 'moving' && matchesFocus(line, f)))
        score += LINE_WEIGHT.focus;
    if (line.position === 5) score += LINE_WEIGHT.fifth;
    const effect = line.changed?.effect;
    if (effect === 'backGen' || effect === 'backCtl') score += LINE_WEIGHT.strongEffect;
    if (line.void) score += LINE_WEIGHT.weak;
    if (line.monthBreak) score += LINE_WEIGHT.weak;
    return score;
}

/** 動爻依權重由高到低；同分時爻位高的在前（越接近事情的結果）。 */
export function rankMovingLines(
    chart: IchingChart,
    focuses: TagFocus[] = [],
): Array<{ line: ChartLine; score: number }> {
    return chart.lines
        .filter((l) => l.moving)
        .map((line) => ({ line, score: lineScore(line, focuses) }))
        .sort((a, b) => b.score - a.score || b.line.position - a.line.position);
}

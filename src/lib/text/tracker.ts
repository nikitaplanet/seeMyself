// 文案組裝的共用工具：字數計算、已使用追蹤器、依字數與重複挑句子。
// 姓名學（src/lib/name/assemble.ts）與易經卜卦（src/lib/iching/report.ts）共用，本身不含任何文案。

export const len = (s: string) => [...s].length;

export const sentencesOf = (text: string): string[] =>
    text
        .split(/(?<=[。！？]|[。！？][」』])(?![」』])/)
        .map((s) => s.trim())
        .filter(Boolean);

/**
 * 已使用追蹤器：usedRuleIds 記錄用過的規則／片段 ID，sentences 記錄已寫進報告的句子，
 * 確保同一份報告沒有重複的句子。
 */
export class Tracker {
    readonly usedRuleIds = new Set<string>();
    private readonly sentences = new Set<string>();

    has(id: string): boolean {
        return this.usedRuleIds.has(id);
    }

    /** 這個 ID 還沒用過就占用並回傳 true。 */
    claim(id: string): boolean {
        if (this.usedRuleIds.has(id)) return false;
        this.usedRuleIds.add(id);
        return true;
    }

    fresh(text: string): boolean {
        return sentencesOf(text).every((s) => !this.sentences.has(s));
    }

    commit(text: string): void {
        for (const s of sentencesOf(text)) this.sentences.add(s);
    }
}

/** 第一個不超過字數上限、且沒有重複句子的候選；都不符合時取最短的。 */
export function fit(t: Tracker, candidates: string[], limit: number): string {
    const ok = candidates.find((c) => len(c) <= limit && t.fresh(c));
    const chosen = ok ?? [...candidates].sort((x, y) => len(x) - len(y))[0];
    t.commit(chosen);
    return chosen;
}

/** 在不超過上限、不重複的前提下，把補充句接在後面。 */
export function append(t: Tracker, base: string, extra: string | undefined, limit: number): string {
    if (!extra || len(base) + len(extra) > limit || !t.fresh(extra)) return base;
    t.commit(extra);
    return base + extra;
}

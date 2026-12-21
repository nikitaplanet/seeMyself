import { ORIENTATION_NAMES, SUIT_NAMES, type ReadingContext } from './report';
import type { DealtCard, Spread } from './types';

/** 給使用者自行貼到 AI 工具的提示詞（App 本身不呼叫任何 API）。 */
export function buildTarotAiPrompt(
    drawn: DealtCard[],
    spread: Spread,
    ctx: ReadingContext = {},
    opts: { includeTask?: boolean } = {},
): string {
    const question = (ctx.question ?? '').trim();
    const tags = ctx.tags ?? [];
    const rows = drawn
        .map((d, i) => {
            const pos = spread.positions[i];
            const face = d.card[d.orientation];
            const kind = d.card.suit
                ? `${SUIT_NAMES[d.card.suit]}・小阿爾克那`
                : '大阿爾克那';
            return `- ${pos?.name ?? `第 ${i + 1} 張`}（${pos?.field ?? ''}）：${d.card.name} ${d.card.nameEn}・${ORIENTATION_NAMES[d.orientation]}（${kind}）\n  關鍵詞：${face.keywords.join('、')}`;
        })
        .join('\n');

    const data = `## 問題
${question || '未填寫'}${tags.length ? `\n分類：${tags.join('、')}` : ''}

## 牌陣
${spread.name}

## 抽到的牌（依位置順序）
${rows}`;

    if (opts.includeTask === false) return `塔羅占卜資料\n\n${data}`;

    return `請依下列塔羅牌陣，用台灣繁體中文做解讀。

解讀原則：
- 依位置順序逐張說明，再整體看三張之間的關係；只有一張牌時，就專注講這張牌。
- ${question ? '緊扣上面的問題回答。' : '這次沒有特定的問題，請以牌面的基調為主，不要預設問事主題。'}
- 正位與逆位要分清楚；逆位不是壞牌，講成需要調整、轉向內在或還沒到位即可。
- 語氣客觀、可操作，不要恐嚇，也不要講成必然的命運。

${data}

請依序說明：每個位置的牌意、整體走向，最後給三條具體可做的建議。每一段不超過 150 字。`;
}

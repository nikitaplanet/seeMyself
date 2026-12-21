import { fit, Tracker } from '@/lib/text/tracker';
import type { MeaningItem } from '@/lib/ui/personMeaning';
import type { DealtCard, Orientation, Spread, Suit } from './types';

// 塔羅占卜的解讀文案組裝（純函式）。牌義來自 data/cards.ts；這裡只負責
//   1. 每張牌：位置點題句 + 該方向的牌義（點題句依牌挑選，同一份解讀不重複句子）
//   2. 三張牌陣的整體小結：依這次抽到的牌（逆位比例、大小牌、主導花色、過去到未來的走向）組出
//   3. 建議：分類（選填）只影響這一段的開頭，不影響牌義本身
// 語氣以「目前的狀態」與「可以怎麼做」為主，不下定論。

export interface ReadingContext {
    /** 選填；沒有問題時只講牌面的基調。 */
    question?: string;
    tags?: string[];
}

export const ORIENTATION_NAMES: Record<Orientation, string> = { upright: '正位', reversed: '逆位' };

export const SUIT_NAMES: Record<Suit, string> = {
    wands: '權杖',
    cups: '聖杯',
    swords: '寶劍',
    pentacles: '錢幣',
};

const SUIT_THEME: Record<Suit, string> = {
    wands: '行動與熱情',
    cups: '情感與關係',
    swords: '思考與溝通',
    pentacles: '現實與資源',
};

const REVERSED_LINE = [
    '三張都是正位，力量大致順著走，現在的重點是把它好好用上。',
    '三張裡只有一張逆位，整體算順，只有一處需要多花點心思。',
    '三張裡有兩張逆位，這件事有不少地方在調整，拆開來、慢一點處理會比較穩。',
    '三張全是逆位，比較像是內在還在整理，或外在條件還沒到位，不用急著下結論。',
];

/** 分類（選填）的建議開頭：[多數正位, 多數逆位]。 */
const TAG_ADVICE: Record<string, [string, string]> = {
    工作: [
        '放在工作上，建議把牌面的做法轉成一個這週就能開始的小動作。',
        '放在工作上，先釐清卡在哪個環節，再決定要不要換做法。',
    ],
    關係: [
        '放在關係上，可以把牌面的提醒當成一個開口的切入點，不必一次談完。',
        '放在關係上，先確認自己真正在意的是什麼，再去和對方對話。',
    ],
    選擇: [
        '放在選擇上，牌面提供的是參考角度，最後仍由你的優先順序決定。',
        '放在選擇上，逆位的地方是你還沒想清楚的條件，先把它們列出來。',
    ],
    今日狀態: [
        '放在今天的狀態上，順著牌面的節奏安排就好，不用額外逼自己。',
        '放在今天的狀態上，把步調放慢一點，先照顧好最需要被留意的那一塊。',
    ],
    財務: [
        '放在財務上，建議用具體數字檢視一遍，讓牌面的提醒落到實際的安排。',
        '放在財務上，先停一下大筆的決定，把收支和風險看清楚再往下走。',
    ],
    學習: [
        '放在學習上，把牌面的方向轉成一個固定的練習時段，比一次衝刺有效。',
        '放在學習上，找出目前最不順的一個環節，單獨補強就夠了。',
    ],
};

/** 從候選裡依種子輪轉，讓不同的牌從不同的說法開始挑。 */
function rotate<T>(items: readonly T[], seed: number): T[] {
    const k = ((seed % items.length) + items.length) % items.length;
    return [...items.slice(k), ...items.slice(0, k)];
}

function seedOf(d: DealtCard, index: number): number {
    const suitShift = d.card.suit ? ['wands', 'cups', 'swords', 'pentacles'].indexOf(d.card.suit) + 1 : 0;
    return d.card.number + suitShift * 3 + index + (d.orientation === 'reversed' ? 1 : 0);
}

/** 三張牌陣的整體小結；依實際抽到的牌組出，不同的牌會得到不同的文字。 */
export function summaryText(drawn: DealtCard[]): string {
    const reversed = drawn.filter((d) => d.orientation === 'reversed').length;
    const lines: string[] = [REVERSED_LINE[Math.min(reversed, 3)]];

    const majors = drawn.filter((d) => d.card.arcana === 'major');
    if (majors.length === 0) {
        lines.push('沒有大牌，重點落在日常的選擇與做法，靠自己的安排就能推動。');
    } else if (majors.length === drawn.length) {
        lines.push('三張都是大牌，這件事比表面看起來更貼近人生的大方向，值得認真看待。');
    } else {
        lines.push(
            `其中${majors.map((d) => `「${d.card.name}」`).join('、')}是大牌，是這組牌裡比較有分量的主題。`,
        );
    }

    const counts = new Map<Suit, number>();
    for (const d of drawn) if (d.card.suit) counts.set(d.card.suit, (counts.get(d.card.suit) ?? 0) + 1);
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length && ranked[0][1] >= 2 && ranked[0][1] > (ranked[1]?.[1] ?? 0)) {
        const [suit, n] = ranked[0];
        lines.push(`${SUIT_NAMES[suit]}出現了 ${n} 張，主線偏向${SUIT_THEME[suit]}。`);
    } else if (ranked.length >= 2) {
        lines.push('花色分散，沒有單一面向主導，要把幾個面向一起顧。');
    }

    const past = drawn[0].orientation;
    const future = drawn[drawn.length - 1].orientation;
    if (past === 'reversed' && future === 'upright') {
        lines.push('從過去到未來，由卡住走向順暢，趨勢是慢慢鬆開。');
    } else if (past === 'upright' && future === 'reversed') {
        lines.push('過去的底子不錯，未來位置有個提醒，現在剛好是調整的時機。');
    }
    return lines.join('');
}

export function tarotItems(drawn: DealtCard[], spread: Spread, ctx: ReadingContext = {}): MeaningItem[] {
    const t = new Tracker();
    const items: MeaningItem[] = [];

    drawn.forEach((d, i) => {
        const pos = spread.positions[i];
        if (!pos) return;
        const face = d.card[d.orientation];
        const frame = fit(t, rotate(pos.frames[d.orientation], seedOf(d, i)), 200);
        t.commit(face.meaning);
        items.push({
            term: `${pos.name}：${d.card.name}（${ORIENTATION_NAMES[d.orientation]}）`,
            field: pos.field,
            hook: face.hook,
            meaning: `${frame}\n${face.meaning}`,
            tags: [...face.keywords],
        });
    });

    if (drawn.length >= 3) {
        const text = summaryText(drawn);
        t.commit(text);
        items.push({ term: '整體來看', field: '三張牌合在一起的樣子', meaning: text });
    }

    const reversed = drawn.filter((d) => d.orientation === 'reversed').length;
    const mostlyReversed = reversed * 2 > drawn.length ? 1 : 0;
    const lines: string[] = [];
    for (const tag of [...new Set(ctx.tags ?? [])]) {
        const variants = TAG_ADVICE[tag];
        if (variants) lines.push(`【${tag}】${variants[mostlyReversed]}`);
    }
    drawn.forEach((d, i) => {
        const pos = spread.positions[i];
        if (!pos) return;
        lines.push(`【${pos.name}・${d.card.name}】${d.card[d.orientation].advice}`);
    });
    items.push({ term: '可以怎麼做', field: '每張牌給的小建議', meaning: lines.join('\n') });
    return items;
}

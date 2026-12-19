import { TRIGRAMS } from './data/trigrams';
import { EFFECT_NAME } from './kb';
import { METHOD_NAMES, POSITION_NAMES, type ReadingContext } from './report';
import type { IchingChart } from './types';

/** 給使用者自行貼到 AI 工具的提示詞（App 本身不呼叫任何 API）。 */
export function buildIchingAiPrompt(
    c: IchingChart,
    ctx: ReadingContext = {},
    opts: { includeTask?: boolean } = {},
): string {
    const question = (ctx.question ?? '').trim();
    const tags = ctx.tags ?? [];
    const rows = [...c.lines]
        .reverse()
        .map((l) =>
            [
                `- ${POSITION_NAMES[l.position - 1]} ${l.title}：${l.relative} ${l.stem}${l.branch}${l.wuxing}`,
                l.isShi ? '（世）' : l.isYing ? '（應）' : '',
                l.void ? '［旬空］' : '',
                l.monthBreak ? '［月破］' : '',
                l.changed
                    ? ` → 動，變 ${l.changed.relative} ${l.changed.stem}${l.changed.branch}${l.changed.wuxing}（${EFFECT_NAME[l.changed.effect]}）`
                    : '',
                l.hidden ? `　伏神：${l.hidden.relative} ${l.hidden.branch}${l.hidden.wuxing}` : '',
            ].join(''),
        )
        .join('\n');
    const moving = c.lines
        .filter((l) => l.moving)
        .map((l) => `- ${l.title}：${c.primary.lines[l.position - 1]}`)
        .join('\n');

    const data = `## 問題
${question || '未填寫'}${tags.length ? `\n分類：${tags.join('、')}` : ''}

## 起卦
方式：${METHOD_NAMES[c.method]}
時間：${c.castAt}
日辰：${c.dayPillar}日　月建：${c.monthBranch}月　旬空：${c.voidBranches.join('、')}

## 卦象
本卦：${c.primary.fullName}（${TRIGRAMS[c.primary.palace].name}宮${c.primary.stage}${c.pattern ? `，${c.pattern}卦` : ''}）
互卦：${c.mutual.fullName}
變卦：${c.changed ? `${c.changed.fullName}${c.changedPattern ? `（${c.changedPattern}卦）` : ''}` : '無（靜卦）'}

## 六爻（由上爻到初爻）
${rows}

## 本卦卦辭
${c.primary.judgment}

## 動爻爻辭
${moving || '無'}${c.changed ? `\n\n## 變卦卦辭\n${c.changed.judgment}` : ''}`;

    if (opts.includeTask === false) return `易經卜卦資料\n\n${data}`;

    return `請依下列六爻卦象，用台灣繁體中文做解讀。

解讀原則：
- 先講本卦的整體局面，再講動爻的重點、變卦的走向，最後看世爻與應爻的關係。
- ${question ? '緊扣上面的問題回答。' : '這次沒有特定的問題，請以卦象的基調與動爻的方向為主，不要預設問事主題。'}
- 古籍原文與白話說明分開寫；語氣客觀、可操作，不要用吉凶恐嚇，也不要講成必然的命運。

${data}

請依序說明：本卦基調、動爻重點、變卦走向、世應關係，最後給三條具體可做的建議。每一段不超過 150 字。`;
}

import { personalYears, type LifeNumberAnalysis } from './compute';
import { formulaText } from './report';

/** 給使用者自行貼到 AI 工具的提示詞（App 本身不呼叫任何 API）。 */
export function buildLifeNumberAiPrompt(
    a: LifeNumberAnalysis,
    thisYear: number,
    opts: { includeTask?: boolean } = {},
): string {
    const { current, next } = personalYears(a, thisYear);
    const grid = a.grid.map((c) => `- ${c.n}：${c.count} 個圈`).join('\n');
    const lines = a.lines.length
        ? a.lines.map((l) => `- ${l.numbers.join('-')} ${l.name}（${l.power}）`).join('\n')
        : '- 無';

    const data = `## 出生日期
西元 ${a.date}

## 命數
${a.lifeNumber}（${formulaText(a)}）

## 卓越數
${a.master ?? '無'}

## 天賦數
${a.talent ?? '無'}${a.talentFirst !== null ? `（第一次加總為 ${a.talentFirst}）` : ''}

## 生日數
${a.birthdayNumber}

## 星座數
${a.zodiacSign}座，${a.zodiacNumber}

## 九宮格（出生數字、加總過程的數字、星座數各一個圈）
${grid}

## 連線
${lines}

## 空缺數
${a.missing.length ? a.missing.join('、') : '無'}

## 流年（元旦為界）
- ${current.year} 年：${current.number}
- ${next.year} 年：${next.number}`;

    if (opts.includeTask === false) return `生命靈數資料\n\n${data}`;

    return `請依下列生命靈數資料，用台灣繁體中文做解讀。

解讀原則：
- 以命數為主軸，再用天賦數、生日數、九宮格的圈數、連線與空缺數補充，轉譯成性格、行為與相處方式的描述。
- 卓越數與流年各家算法不同，有出入的地方請說明是哪一種看法。
- 這是象徵性的說明，不是必然命運；不要用吉凶恐嚇，請給日常可以做的調整。

${data}

請依序說明下列主題，每個主題先講優勢，再講盲點與一條具體建議：
1. 性格底色與人生方向
2. 天賦與最自然的表現方式
3. 特別明顯的特質與連線帶來的能力
4. 空缺數的課題
5. 今年與明年的流年主題`;
}

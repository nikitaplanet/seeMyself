import type { MeaningItem } from '@/lib/ui/personMeaning';
import { personalYears, type GridCell, type LifeNumberAnalysis } from './compute';
import { LINE_MEANING, MASTER_PROFILE, NUMBER_PROFILE, YEAR_THEME } from './kb';

// 生命靈數個人盤文案 — pure logic. 每張卡片的內文是性格與行為的描述；數字與算式放在 tags。

export const LIFE_CARD_TERMS = {
    life: '命數',
    master: '卓越數',
    talent: '天賦數',
    birthday: '生日數',
    zodiac: '星座數',
    strong: '九宮格的強項數字',
    lines: '九宮格連線',
    missing: '空缺數',
    year: '流年',
    method: '算法與流派差異',
} as const;

/** 「1+9+9+0+1+2+2+5=29 → 2+9=11 → 1+1=2」 */
export function formulaText(a: LifeNumberAnalysis): string {
    const parts = [`${a.birthDigits.join('+')}=${a.steps[0]}`];
    for (let i = 1; i < a.steps.length; i += 1) {
        parts.push(`${[...String(a.steps[i - 1])].join('+')}=${a.steps[i]}`);
    }
    return parts.join(' → ');
}

const digitsOf = (n: number): number[] => [...String(n)].map(Number).filter((d) => d > 0);
const p = (n: number) => NUMBER_PROFILE[n];

function lifeCard(a: LifeNumberAnalysis): MeaningItem {
    const n = a.lifeNumber;
    const prof = p(n);
    return {
        term: `${LIFE_CARD_TERMS.life}：${n} 號人`,
        field: '出生年月日全部數字加總到個位數，是整份靈數的主軸，看的是性格底色與人生方向。',
        hook: `${prof.role}：${prof.keyword}`,
        meaning: [
            `【關鍵詞】${prof.traits}`,
            `【優勢】${prof.strength}`,
            `【盲點】${prof.blind}`,
            `【在意的事】${prof.pursuit}`,
            `【可以這樣做】${prof.advice}`,
        ].join('\n'),
        tags: [`命數 ${n}`, formulaText(a)],
    };
}

function masterCard(a: LifeNumberAnalysis): MeaningItem | null {
    if (!a.master) return null;
    const m = MASTER_PROFILE[a.master];
    return {
        term: `${LIFE_CARD_TERMS.master}：${a.master}`,
        field: '加總過程出現 11、22、33 時，有些流派不再化簡，視為加強版的數字。',
        hook: m.role,
        meaning: [
            `【天賦】${m.gift}`,
            `【課題】${m.challenge}`,
            `【怎麼看】${a.master} 化簡後是 ${m.base}，所以你同時帶著 ${m.base} 號人「${p(m.base).keyword}」的底色。要不要把 ${a.master} 當成命數，各家說法不一；可以把它看成 ${m.base} 號特質的放大版，責任與挑戰也跟著放大。`,
        ].join('\n'),
        tags: [`卓越數 ${a.master}`, `化簡為 ${m.base}`],
    };
}

function talentCard(a: LifeNumberAnalysis): MeaningItem {
    if (a.talent === null) {
        return {
            term: LIFE_CARD_TERMS.talent,
            field: '加總過程中的二位數，拆成兩個數字來看與生俱來的能力。',
            meaning: `你的出生數字加總直接就是個位數 ${a.lifeNumber}，過程沒有出現二位數，所以沒有另外的天賦數；天賦直接看命數 ${a.lifeNumber} 的「${p(a.lifeNumber).energy}」。`,
            tags: [`總和 ${a.steps[0]}`],
        };
    }
    const ds = digitsOf(a.talent);
    const uniq = [...new Set(ds)];
    const lines = uniq.map((d) => {
        const doubled = ds.filter((x) => x === d).length > 1;
        return `【${d}${doubled ? '（出現兩次，特別明顯）' : ''}：${p(d).energy}】${p(d).strength}`;
    });
    if (String(a.talent).includes('0')) {
        lines.push('【0】0 不代表特定能力，一般解讀成把旁邊數字的特質放大。');
    }
    if (a.talentFirst !== null) {
        lines.push(
            `【另一種取法】也有人取第一次加總的 ${a.talentFirst}，那麼天賦會落在 ${digitsOf(
                a.talentFirst,
            )
                .map((d) => `${d}「${p(d).energy}」`)
                .join('與')}。`,
        );
    }
    return {
        term: `${LIFE_CARD_TERMS.talent}：${[...String(a.talent)].join('、')}`,
        field: '加總過程中最後出現的二位數，拆成兩個數字來看與生俱來、用起來不費力的能力。',
        meaning: lines.join('\n'),
        tags: [
            `天賦數 ${a.talent}`,
            ...(a.talentFirst !== null ? [`第一次加總 ${a.talentFirst}`] : []),
        ],
    };
}

function birthdayCard(a: LifeNumberAnalysis): MeaningItem {
    const n = a.birthdayNumber;
    const same = n === a.lifeNumber;
    return {
        term: `${LIFE_CARD_TERMS.birthday}：${n}`,
        field: '只看出生「日」，加到個位數；看的是日常裡最自然的表現方式。',
        meaning: `平常待人處事時，你最容易先拿出來的是 ${n} 的「${p(n).energy}」：${p(n).traits}。${
            same
                ? `生日數和命數相同，${n} 號的特質在你身上會特別一致、也特別明顯。`
                : `命數 ${a.lifeNumber} 是你的方向，生日數 ${n} 則是你平常做事的手法，兩者可以互相搭配。`
        }`,
        tags: [`${a.day} 日`, `生日數 ${n}`],
    };
}

function zodiacCard(a: LifeNumberAnalysis): MeaningItem {
    const n = a.zodiacNumber;
    return {
        term: `${LIFE_CARD_TERMS.zodiac}：${n}`,
        field: '太陽星座對應的數字，用來替九宮格多補一個圈。',
        meaning: `${a.zodiacSign}座對應數字 ${n}，替你多添一分「${p(n).energy}」的能量。${
            a.zodiacExact
                ? ''
                : '\n星座是依出生日期的常見日期表推算；生日剛好在兩個星座交界那一兩天的人，實際星座可能差一格，可以到「星盤」分頁確認太陽星座。'
        }`,
        tags: [`${a.zodiacSign}座`, `星座數 ${n}`],
    };
}

function strongCard(a: LifeNumberAnalysis): MeaningItem {
    const describe = (c: GridCell) =>
        `【${c.n}：${c.count} 個圈】「${p(c.n).energy}」在你身上特別明顯。${p(c.n).strength}`;
    return {
        term: LIFE_CARD_TERMS.strong,
        field: '同一個數字出現越多次，代表那個數字的特質越明顯。',
        meaning: a.strong.length
            ? a.strong.slice(0, 3).map(describe).join('\n')
            : '九宮格裡沒有哪個數字重複出現，能量分布得比較平均，沒有特別偏向哪一種特質。',
        tags: a.strong.map((c) => `${c.n} × ${c.count}`),
    };
}

function linesCard(a: LifeNumberAnalysis): MeaningItem {
    return {
        term: LIFE_CARD_TERMS.lines,
        field: '九宮格裡三個數字連成一直線（或兩個偶數相鄰）時，會多出一種能力。',
        meaning: a.lines.length
            ? a.lines
                  .map(
                      (l) =>
                          `【${l.numbers.join('-')} ${l.name}：${l.power}】${LINE_MEANING[l.id]}`,
                  )
                  .join('\n')
            : '九宮格裡沒有連成線的組合。常見的說法是人生的起伏會比較明顯，可以多參考當年的流年：順的時候積極一點，卡住的時候保守一點。',
        tags: a.lines.map((l) => `${l.numbers.join('-')} ${l.name}`),
    };
}

function missingCard(a: LifeNumberAnalysis): MeaningItem {
    return {
        term: `${LIFE_CARD_TERMS.missing}${a.missing.length ? `：${a.missing.join('、')}` : ''}`,
        field: '九宮格裡一個圈都沒有的數字，代表比較缺乏、需要後天練習的能量。',
        meaning: a.missing.length
            ? a.missing.map((n) => `【缺 ${n}：${p(n).keyword}】${p(n).missing}`).join('\n')
            : '1 到 9 每個數字都至少出現一次，沒有空缺數。各種特質你都有一點，重點會放在怎麼取捨與專注。',
        tags: a.missing.map((n) => `缺 ${n}`),
    };
}

function yearCard(a: LifeNumberAnalysis, thisYear: number): MeaningItem {
    const { previous, current, next } = personalYears(a, thisYear);
    const block = (label: string, y: { year: number; number: number }) => {
        const t = YEAR_THEME[y.number];
        return `【${label} ${y.year} 年：流年 ${y.number}・${t.stage}】${t.keywords}。${t.advice}`;
    };
    return {
        term: `${LIFE_CARD_TERMS.year}：${current.year} 年是流年 ${current.number}`,
        field: '流年的西元年加上出生月、日，加到個位數；九年一個循環，看的是這一年的主題。',
        meaning: [
            block('今年', current),
            block('明年', next),
            `【以生日為界的算法】多數資料從元旦起算。也有一派認為流年從當年生日才開始：如果今年生日還沒到，你目前仍在流年 ${previous.number}（${YEAR_THEME[previous.number].stage}），生日過後才進入流年 ${current.number}。`,
        ].join('\n'),
        tags: [
            `${current.year} 流年 ${current.number}`,
            `${next.year} 流年 ${next.number}`,
            `生日 ${a.month}/${a.day}`,
        ],
    };
}

function methodCard(a: LifeNumberAnalysis): MeaningItem {
    return {
        term: LIFE_CARD_TERMS.method,
        field: '這一頁的數字怎麼算，以及各家說法不一樣的地方。',
        collapsed: true,
        meaning: [
            `【命數】西元出生年月日的每個數字相加，超過 9 就把十位與個位再相加，直到剩一位數。你的算式：${formulaText(a)}。`,
            '【卓越數】過程出現 11、22、33 時，有的流派保留不化簡，有的照樣加到個位數。這一頁兩個都列：命數用個位數，卓越數另外一張卡片。',
            '【天賦數】這裡取加總過程「最後出現的二位數」；也有人取第一次加總的二位數，兩者不同時會一併說明。',
            '【生日數】只取出生日（例如 27 日是 2+7=9）。',
            '【星座數】牡羊、摩羯 1；金牛、水瓶 2；雙子、雙魚 3；巨蟹 4；獅子 5；處女 6；天秤 7；天蠍 8；射手 9。',
            '【九宮格】依 1 2 3／4 5 6／7 8 9 排列。出生年月日的數字、加總過程出現的數字（二位數拆開）、星座數，各畫一個圈；0 不畫。',
            '【連線】八條直線（三橫、三直、兩斜）加上 2、4、6、8 兩兩相鄰的四條短線，線上的數字都有圈就算成立。連線的名稱各家略有不同。',
            '【空缺數】公開資料多半只說「缺少那個數字的能量」。這裡每個空缺數的說明，是由該數字的特質反推出來的整理，不是單一來源的原文。',
            '【流年】多數資料以元旦為界，另一派以生日為界，卡片裡兩種都有列。',
            '【名字算的靈數】西方還有用英文姓名字母換算的算法，中文名字不適用，所以這裡只用出生日期。',
            '【提醒】生命靈數是象徵性的解讀，沒有科學依據，適合當成認識自己的參考，不必當成定論。',
        ].join('\n'),
    };
}

/**
 * @param thisYear 用來算流年的西元年（由畫面傳入今天的年份）。
 */
export function lifeNumberItems(a: LifeNumberAnalysis, thisYear: number): MeaningItem[] {
    return [
        lifeCard(a),
        masterCard(a),
        talentCard(a),
        birthdayCard(a),
        zodiacCard(a),
        strongCard(a),
        linesCard(a),
        missingCard(a),
        yearCard(a, thisYear),
        methodCard(a),
    ].filter((x): x is MeaningItem => x !== null);
}

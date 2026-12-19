import type { MeaningItem } from '@/lib/ui/personMeaning';
import { LIFE_LINES, personalYears, type LifeLine, type LifeNumberAnalysis } from './compute';
import { LINE_MEANING, MASTER_PROFILE, NUMBER_PROFILE, YEAR_THEME } from './kb';
import { formulaText } from './report';

// 生命靈數雙人合盤 — pure logic, no React, no runtime API. 比對兩份 LifeNumberAnalysis：
//   - 命數與生日數的組合（同號、同組、不同組）；
//   - 九宮格：一方的空缺由另一方補上、兩人都缺、兩人都強；
//   - 兩人的圈合在一起才連成的線；
//   - 流年的對照（兩人的流年差距每年都一樣）。
// 公開的中文資料幾乎只談個人盤；合盤的說明是由每個數字的特質整理出來的，在「算法說明」卡片裡
// 有寫明，不假裝是哪一家的定論。文案一律用名字與「對方」「兩人」，不預設兩人是伴侶。

export interface LifeNumberPartner {
    name: string;
    analysis: LifeNumberAnalysis;
}

/** 西方數字學常見的三組分法：1-5-7、2-4-8、3-6-9。 */
export type NumberGroup = 'mind' | 'practical' | 'heart';

export const NUMBER_GROUP: Record<number, NumberGroup> = {
    1: 'mind',
    5: 'mind',
    7: 'mind',
    2: 'practical',
    4: 'practical',
    8: 'practical',
    3: 'heart',
    6: 'heart',
    9: 'heart',
};

export const GROUP_NAMES: Record<NumberGroup, string> = {
    mind: '心智組',
    practical: '務實組',
    heart: '情感組',
};

const GROUP_NUMBERS: Record<NumberGroup, string> = {
    mind: '1、5、7',
    practical: '2、4、8',
    heart: '3、6、9',
};

export type PairRelation = 'same' | 'sameGroup' | 'cross';

export interface NumberPair {
    a: number;
    b: number;
    relation: PairRelation;
    groupA: NumberGroup;
    groupB: NumberGroup;
}

export function numberPair(a: number, b: number): NumberPair {
    const groupA = NUMBER_GROUP[a];
    const groupB = NUMBER_GROUP[b];
    return {
        a,
        b,
        relation: a === b ? 'same' : groupA === groupB ? 'sameGroup' : 'cross',
        groupA,
        groupB,
    };
}

export interface CombinedCell {
    /** 1..9 */
    n: number;
    /** 各自的圈數。 */
    a: number;
    b: number;
}

export interface LifeNumberSynastry {
    life: NumberPair;
    birthday: NumberPair;
    /** 一方的命數正好是另一方的生日數；owner 是命數的主人。 */
    echoes: Array<{ owner: 'a' | 'b'; number: number }>;
    grid: CombinedCell[];
    /** a 的空缺數裡，b 有圈的。 */
    fillsForA: number[];
    /** b 的空缺數裡，a 有圈的。 */
    fillsForB: number[];
    sharedMissing: number[];
    /** 兩人都有 2 個圈以上的數字。 */
    sharedStrong: number[];
    /** 各自都沒連成、兩人的圈合起來才成立的線。 */
    newLines: LifeLine[];
    /** 兩人各自都有的線。 */
    sharedLines: LifeLine[];
}

export function analyzeLifeNumberSynastry(
    a: LifeNumberAnalysis,
    b: LifeNumberAnalysis,
): LifeNumberSynastry {
    const grid: CombinedCell[] = a.grid.map((c, i) => ({ n: c.n, a: c.count, b: b.grid[i].count }));
    const hasA = (n: number) => grid[n - 1].a > 0;
    const hasB = (n: number) => grid[n - 1].b > 0;
    const own = (x: LifeNumberAnalysis, l: LifeLine) => x.lines.some((y) => y.id === l.id);

    const echoes: LifeNumberSynastry['echoes'] = [];
    if (a.lifeNumber === b.birthdayNumber) echoes.push({ owner: 'a', number: a.lifeNumber });
    if (b.lifeNumber === a.birthdayNumber) echoes.push({ owner: 'b', number: b.lifeNumber });

    return {
        life: numberPair(a.lifeNumber, b.lifeNumber),
        birthday: numberPair(a.birthdayNumber, b.birthdayNumber),
        echoes,
        grid,
        fillsForA: a.missing.filter(hasB),
        fillsForB: b.missing.filter(hasA),
        sharedMissing: a.missing.filter((n) => !hasB(n)),
        sharedStrong: grid.filter((c) => c.a >= 2 && c.b >= 2).map((c) => c.n),
        newLines: LIFE_LINES.filter(
            (l) => !own(a, l) && !own(b, l) && l.numbers.every((n) => hasA(n) || hasB(n)),
        ),
        sharedLines: LIFE_LINES.filter((l) => own(a, l) && own(b, l)),
    };
}

export interface PairYear {
    /** 西元年 */
    year: number;
    a: number;
    b: number;
}

export interface PairYears {
    current: PairYear;
    next: PairYear;
    /**
     * 流年是「年份＋出生月日」化簡的結果，所以兩人的差距每年都一樣。ahead 是在九年循環裡走在
     * 前面的人，years 是另一人走到同一階段還要幾年（1..4）；兩人同步時 ahead 為 null。
     */
    ahead: 'a' | 'b' | null;
    years: number;
}

/** 兩人今年與明年的流年（元旦為界）。 */
export function pairYears(
    a: Pick<LifeNumberAnalysis, 'month' | 'day'>,
    b: Pick<LifeNumberAnalysis, 'month' | 'day'>,
    thisYear: number,
): PairYears {
    const ya = personalYears(a, thisYear);
    const yb = personalYears(b, thisYear);
    const d = (ya.current.number - yb.current.number + 9) % 9;
    return {
        current: { year: thisYear, a: ya.current.number, b: yb.current.number },
        next: { year: thisYear + 1, a: ya.next.number, b: yb.next.number },
        ahead: d === 0 ? null : d <= 4 ? 'a' : 'b',
        years: d <= 4 ? d : 9 - d,
    };
}

// ---------------------------------------------------------------------------
// 文案
// ---------------------------------------------------------------------------

/** 每個數字在一段關係裡帶來什麼、需要什麼（由 NUMBER_PROFILE 的特質整理）。 */
export const NUMBER_IN_RELATION: Record<number, { gives: string; needs: string }> = {
    1: {
        gives: '方向感與行動力，願意先做決定、先踏出去',
        needs: '被信任，有自己作主的空間',
    },
    2: {
        gives: '傾聽與體貼，會留意對方沒說出口的感受',
        needs: '得到回應，確認彼此站在同一邊',
    },
    3: {
        gives: '輕鬆的氣氛與話題，讓相處有趣不沉悶',
        needs: '被聽見、被欣賞，可以自在地表達',
    },
    4: {
        gives: '穩定與可靠，答應的事會做到',
        needs: '可預期的節奏，以及說到做到的安全感',
    },
    5: {
        gives: '新鮮感與彈性，會帶著對方嘗試沒做過的事',
        needs: '自由的空間，不被盯得太緊',
    },
    6: {
        gives: '照顧與承擔，把對方的事放在心上',
        needs: '被需要，付出有被看見',
    },
    7: {
        gives: '深度與獨到的觀察，願意把事情想清楚再說',
        needs: '獨處的時間，以及不被打擾的思考空間',
    },
    8: {
        gives: '目標感與執行力，會把兩人的計畫推到有結果',
        needs: '被尊重，努力的成果得到肯定',
    },
    9: {
        gives: '包容與遠見，願意看大方向、不計較小事',
        needs: '理想被理解，有一件兩人都相信的事',
    },
};

const GROUP_TRAIT: Record<NumberGroup, string> = {
    mind: '重視想法、獨立與個人空間',
    practical: '看重穩定、承諾與實際的成果',
    heart: '重視感受、表達與理想',
};

const SAME_GROUP_TEXT: Record<NumberGroup, { bright: string; friction: string }> = {
    mind: {
        bright: '相處時不太黏，能尊重對方的步調，聊想法、聊計畫特別有共鳴。',
        friction: '兩人都需要空間，容易各忙各的，感情上的需要放在心裡沒有說出口。',
    },
    practical: {
        bright: '在生活規劃、分工與金錢觀上容易有共識，一起做事很踏實。',
        friction: '都把責任看得重，容易只談事情、忘了談心情，也可能在誰來主導上較勁。',
    },
    heart: {
        bright: '容易聊得來，願意為彼此付出，在一起的氣氛溫暖。',
        friction: '情緒與理想都多，容易在興頭上一起做決定，現實的細節沒有人收尾。',
    },
};

const CROSS_TEXT: Record<string, { bright: string; friction: string }> = {
    'mind-practical': {
        bright: '一個帶來想法與變化，一個負責落實與穩住，兩人合起來既有方向也做得完。',
        friction: '一方要空間與彈性，另一方要穩定與確定，容易在「事情要不要先講好」上有落差。',
    },
    'heart-mind': {
        bright: '一個冷靜抽離、一個感受豐富，能替對方補上自己看不到的那一面。',
        friction:
            '一方需要獨處與安靜，另一方需要回應與陪伴，安靜容易被讀成冷淡，關心容易被讀成太黏。',
    },
    'heart-practical': {
        bright: '一個顧現實、一個顧感受，生活可以同時有秩序也有溫度。',
        friction: '一方重計畫與成果，另一方重感覺與理想，容易覺得對方太現實，或太不切實際。',
    },
};

const crossText = (x: NumberGroup, y: NumberGroup) => CROSS_TEXT[[x, y].sort().join('-')];

const p = (n: number) => NUMBER_PROFILE[n];
const rel = (n: number) => NUMBER_IN_RELATION[n];

export function relationLabel(pair: NumberPair): string {
    if (pair.relation === 'same') return '同號相遇';
    if (pair.relation === 'sameGroup') return `同屬${GROUP_NAMES[pair.groupA]}`;
    return `${GROUP_NAMES[pair.groupA]}遇上${GROUP_NAMES[pair.groupB]}`;
}

function pairText(pair: NumberPair): { bright: string; friction: string } {
    if (pair.relation === 'same') {
        return {
            bright: `兩人同樣是 ${pair.a}，在意的事與做事的節奏很像，很多話不用解釋就懂。`,
            friction: `相同的特質沒有人互補，${pair.a} 的盲點容易加倍：${p(pair.a).blind}`,
        };
    }
    if (pair.relation === 'sameGroup') {
        const t = SAME_GROUP_TEXT[pair.groupA];
        return {
            bright: `${pair.a} 與 ${pair.b} 同屬${GROUP_NAMES[pair.groupA]}（${GROUP_NUMBERS[pair.groupA]}），都${GROUP_TRAIT[pair.groupA]}。${t.bright}`,
            friction: t.friction,
        };
    }
    const t = crossText(pair.groupA, pair.groupB);
    return {
        bright: `${pair.a} 屬${GROUP_NAMES[pair.groupA]}，${GROUP_TRAIT[pair.groupA]}；${pair.b} 屬${GROUP_NAMES[pair.groupB]}，${GROUP_TRAIT[pair.groupB]}。${t.bright}`,
        friction: t.friction,
    };
}

function lifeCard(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
): MeaningItem {
    const { life } = syn;
    const t = pairText(life);
    return {
        term: `命數組合：${life.a} × ${life.b}`,
        field: '兩人的命數放在一起看，是合盤的主軸：各自帶來什麼、哪裡合拍、哪裡需要磨合。',
        hook: relationLabel(life),
        meaning: [
            `【${a.name}帶來的】${life.a} 號人「${p(life.a).role}」：${rel(life.a).gives}。`,
            `【${b.name}帶來的】${life.b} 號人「${p(life.b).role}」：${rel(life.b).gives}。`,
            `【合拍的地方】${t.bright}`,
            `【需要磨合的地方】${t.friction}`,
            `【可以這樣做】${
                life.a === life.b
                    ? `兩人需要的都是${rel(life.a).needs}`
                    : `${a.name}需要的是${rel(life.a).needs}；${b.name}需要的是${rel(life.b).needs}`
            }。把自己需要什麼直接說出來，比猜對方的想法有用。`,
        ].join('\n'),
        tags: [
            `${a.name} 命數 ${life.a}`,
            `${b.name} 命數 ${life.b}`,
            ...(life.relation === 'same'
                ? []
                : [GROUP_NAMES[life.groupA], GROUP_NAMES[life.groupB]].filter(
                      (g, i, xs) => xs.indexOf(g) === i,
                  )),
        ],
    };
}

function masterCard(a: LifeNumberPartner, b: LifeNumberPartner): MeaningItem | null {
    const holders = [a, b].filter((x) => x.analysis.master);
    if (holders.length === 0) return null;
    const lines = holders.map((x) => {
        const m = MASTER_PROFILE[x.analysis.master!];
        return `【${x.name}：${x.analysis.master}・${m.role}】${m.gift}`;
    });
    lines.push(
        holders.length === 2
            ? '【放在關係裡】兩人的加總過程都出現卓越數，敏感度與對自己的要求都比較高。彼此容易懂對方的壓力，也要留意兩個人同時繃緊，記得輪流當放鬆的那一個。'
            : `【放在關係裡】卓越數常被看成原本特質的放大版，責任與壓力也跟著放大。${holders[0].name}繃得比較緊的時候，對方多一點體諒、少一點催促，會很有幫助。`,
    );
    return {
        term: `卓越數：${holders.map((x) => x.analysis.master).join('、')}`,
        field: '加總過程出現 11、22、33 時，有些流派視為加強版的數字；這裡看它在關係裡的影響。',
        meaning: lines.join('\n'),
        tags: holders.map((x) => `${x.name} 卓越數 ${x.analysis.master}`),
    };
}

function birthdayCard(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
): MeaningItem {
    const { birthday } = syn;
    const style =
        birthday.relation === 'same'
            ? `兩人的生日數相同，日常的步調與反應很像，生活上容易有默契；也因為太像，${birthday.a} 的習慣沒有人提醒：${p(birthday.a).blind}`
            : birthday.relation === 'sameGroup'
              ? `兩個數字同屬${GROUP_NAMES[birthday.groupA]}，處理日常事情的手法相近，配合起來不太需要解釋。`
              : `兩人的手法不同：${crossText(birthday.groupA, birthday.groupB).bright}生活上的小摩擦多半來自「我以為這樣做才對」，把做法的差異當成分工就好。`;
    const lines = [
        birthday.a === birthday.b
            ? `【日常的樣子】平常相處時，兩人最先拿出來的都是 ${birthday.a} 的「${p(birthday.a).energy}」。`
            : `【日常的樣子】平常相處時，${a.name}最先拿出來的是 ${birthday.a} 的「${p(birthday.a).energy}」，${b.name}是 ${birthday.b} 的「${p(birthday.b).energy}」。`,
        `【相處起來】${style}`,
    ];
    for (const e of syn.echoes) {
        const [owner, other] = e.owner === 'a' ? [a, b] : [b, a];
        lines.push(
            `【命數與生日數呼應】${owner.name}的命數 ${e.number} 正好是${other.name}的生日數：${owner.name}一路想走的方向，是${other.name}平常就很自然的做法，${other.name}容易成為${owner.name}的示範與助力。`,
        );
    }
    return {
        term: `生日數組合：${birthday.a} × ${birthday.b}`,
        field: '只看出生「日」的數字；命數是方向，生日數是平常做事與相處的手法。',
        meaning: lines.join('\n'),
        tags: [
            `${a.name} ${a.analysis.day} 日 → ${birthday.a}`,
            `${b.name} ${b.analysis.day} 日 → ${birthday.b}`,
        ],
    };
}

function fillCard(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
): MeaningItem {
    const block = (
        who: LifeNumberPartner,
        giver: LifeNumberPartner,
        numbers: number[],
        count: (n: number) => number,
    ) =>
        numbers.map(
            (n) =>
                `【${giver.name}補${who.name}的 ${n}：${p(n).keyword}】${who.name}的九宮格缺 ${n}，${giver.name}有 ${count(n)} 個圈。${giver.name}的「${p(n).energy}」可以替${who.name}補上這一塊，${who.name}也能從對方身上學到怎麼用。`,
        );
    const lines = [
        ...block(a, b, syn.fillsForA, (n) => syn.grid[n - 1].b),
        ...block(b, a, syn.fillsForB, (n) => syn.grid[n - 1].a),
    ];
    const none =
        a.analysis.missing.length === 0 && b.analysis.missing.length === 0
            ? '兩人的九宮格都沒有空缺數，不需要靠對方補哪一塊；相處的重點在命數與生日數的搭配。'
            : '兩人的空缺數剛好都是對方也沒有的數字，九宮格上沒有互補的地方，可以看下一張「共同的強項與空缺」。';
    return {
        term: '九宮格互補',
        field: '一方缺的數字另一方有圈，代表那一塊的能量可以由對方帶進來。',
        meaning: lines.length ? lines.join('\n') : none,
        tags: [
            ...syn.fillsForA.map((n) => `${b.name}補 ${n}`),
            ...syn.fillsForB.map((n) => `${a.name}補 ${n}`),
        ],
    };
}

function sharedCard(syn: LifeNumberSynastry): MeaningItem {
    const lines = [
        ...syn.sharedStrong.map(
            (n) =>
                `【兩人都強的 ${n}：${p(n).keyword}】兩人的九宮格都有兩個以上的 ${n}，「${p(n).energy}」是共同的強項，也是最容易有共鳴的地方。同一種特質加倍時要留意：${p(n).blind}`,
        ),
        ...syn.sharedMissing.map(
            (n) =>
                `【兩人都缺的 ${n}：${p(n).keyword}】這一塊沒有人能替對方補，需要一起練習。${p(n).missing}`,
        ),
    ];
    return {
        term: '共同的強項與空缺',
        field: '兩人都重複出現的數字是共同語言；兩人都沒有的數字是這段關係裡比較容易被忽略的事。',
        meaning: lines.length
            ? lines.join('\n')
            : '兩人沒有同時特別強的數字，也沒有同時空缺的數字：各自的強項不一樣，缺的部分對方多少都有，組合起來相當互補。',
        tags: [
            ...syn.sharedStrong.map((n) => `都強 ${n}`),
            ...syn.sharedMissing.map((n) => `都缺 ${n}`),
        ],
    };
}

// LINE_MEANING 是寫給個人盤的，其中兩條用了「你」；合盤改成「兩人」。
const pairLineMeaning = (id: string) => LINE_MEANING[id].replaceAll('你', '兩人');

function linesCard(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
): MeaningItem {
    const holds = (who: 'a' | 'b', l: LifeLine) =>
        l.numbers.filter((n) => syn.grid[n - 1][who] > 0).join('、');
    const lines = syn.newLines.map(
        (l) =>
            `【${l.numbers.join('-')} ${l.name}：${l.power}】${a.name}有 ${holds('a', l)}，${b.name}有 ${holds('b', l)}，合在一起才連成線。${pairLineMeaning(l.id)}`,
    );
    if (syn.sharedLines.length) {
        lines.push(
            `【兩人各自都有的線】${syn.sharedLines
                .map((l) => `${l.numbers.join('-')} ${l.name}（${l.power}）`)
                .join('、')}。這些能力兩人本來就都有，做起相關的事不太需要磨合。`,
        );
    }
    return {
        term: '合在一起才連成的線',
        field: '各自的九宮格都沒連成、兩人的圈合起來才成立的線，代表在一起時多出來的能力。',
        meaning: lines.length
            ? lines.join('\n')
            : '兩人的圈合起來沒有多連出新的線，各自原有的連線就是這段關係裡用得到的能力。',
        tags: [
            ...syn.newLines.map((l) => `合成 ${l.numbers.join('-')} ${l.name}`),
            ...syn.sharedLines.map((l) => `都有 ${l.numbers.join('-')} ${l.name}`),
        ],
    };
}

function yearCard(a: LifeNumberPartner, b: LifeNumberPartner, thisYear: number): MeaningItem {
    const y = pairYears(a.analysis, b.analysis, thisYear);
    const block = (label: string, x: PairYear) => {
        const ta = YEAR_THEME[x.a];
        const tb = YEAR_THEME[x.b];
        const head = `【${label} ${x.year} 年】${a.name}流年 ${x.a}・${ta.stage}，${b.name}流年 ${x.b}・${tb.stage}。`;
        return x.a === x.b
            ? `${head}兩人這一年的主題一致：${ta.keywords}。${ta.advice}`
            : `${head}${a.name}這一年的重點是${ta.keywords}；${b.name}是${tb.keywords}。步調不同的時候，先講好各自這一年要顧的事，再找兩人可以一起做的部分。`;
    };
    const [ahead, behind] = y.ahead === 'b' ? [b, a] : [a, b];
    return {
        term: `流年對照：${y.current.year} 年是 ${y.current.a} 與 ${y.current.b}`,
        field: '兩人各自的個人流年放在一起，看這一年彼此的步調；九年一個循環。',
        meaning: [
            block('今年', y.current),
            block('明年', y.next),
            y.ahead === null
                ? '【兩人的節奏】流年由年份加上出生月日算出，所以兩人的差距每年都一樣。兩人的流年數字永遠相同，九年循環是同步走的：一起開始、一起收成、也一起進入休息期。'
                : `【兩人的節奏】流年由年份加上出生月日算出，所以兩人的差距每年都一樣。${ahead.name}在九年循環裡走在前面 ${y.years} 年：${ahead.name}現在的階段，${behind.name} ${y.years} 年後也會走到，可以把自己的經驗留給對方參考。`,
            '【以生日為界的算法】這裡以元旦為界。另一派認為流年從當年生日才開始，生日還沒到的人仍算前一年的流年。',
        ].join('\n'),
        tags: [
            `${a.name} ${y.current.year} 流年 ${y.current.a}`,
            `${b.name} ${y.current.year} 流年 ${y.current.b}`,
        ],
    };
}

function methodCard(a: LifeNumberPartner, b: LifeNumberPartner): MeaningItem {
    const inexact = [a, b].filter((x) => !x.analysis.zodiacExact).map((x) => x.name);
    return {
        term: '算法說明',
        field: '合盤的數字怎麼算，以及這些說明的來源與限制。',
        collapsed: true,
        meaning: [
            `【兩人的命數】${a.name}：${formulaText(a.analysis)}。${b.name}：${formulaText(b.analysis)}。`,
            '【三組分法】西方數字學常把 1、5、7 歸為心智組，2、4、8 歸為務實組，3、6、9 歸為情感組，同組的數字被認為比較合拍。這只是其中一種分法，各家的配對表並不一致。',
            '【合盤說明的來源】公開的中文資料大多只談個人的生命靈數。這一頁每張卡片的說明，是由個人盤裡每個數字的特質整理出來的，不是單一來源的原文。',
            '【九宮格】兩人各自的九宮格畫法與個人盤相同（出生數字、加總過程的數字、星座數各一個圈）。互補看的是「一方缺、另一方有」，合成的線看的是「各自沒有、合起來才有」。',
            ...(inexact.length
                ? [
                      `【星座數】${inexact.join('、')}沒有星盤資料，星座依出生日期的常見日期表推算；生日在兩個星座交界那一兩天的人，星座數可能差一格。`,
                  ]
                : []),
            '【流年】以元旦為界計算；以生日為界的算法寫在流年卡片裡。',
            '【提醒】生命靈數是象徵性的解讀，沒有科學依據。這一頁說的是相處的傾向，不是合不合的判決。',
        ].join('\n'),
    };
}

/**
 * @param thisYear 用來算流年的西元年（由畫面傳入今天的年份）。
 */
export function lifeNumberSynastryItems(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
    thisYear: number,
): MeaningItem[] {
    return [
        lifeCard(a, b, syn),
        masterCard(a, b),
        birthdayCard(a, b, syn),
        fillCard(a, b, syn),
        sharedCard(syn),
        linesCard(a, b, syn),
        yearCard(a, b, thisYear),
        methodCard(a, b),
    ].filter((x): x is MeaningItem => x !== null);
}

// ---------------------------------------------------------------------------
// 提示詞
// ---------------------------------------------------------------------------

function personData(x: LifeNumberPartner): string {
    const a = x.analysis;
    return `## ${x.name}
- 出生日期：西元 ${a.date}
- 命數：${a.lifeNumber}（${formulaText(a)}）
- 卓越數：${a.master ?? '無'}
- 天賦數：${a.talent ?? '無'}${a.talentFirst !== null ? `（第一次加總為 ${a.talentFirst}）` : ''}
- 生日數：${a.birthdayNumber}
- 星座數：${a.zodiacSign}座，${a.zodiacNumber}
- 九宮格圈數：${a.grid.map((c) => `${c.n}×${c.count}`).join('、')}
- 連線：${a.lines.length ? a.lines.map((l) => `${l.numbers.join('-')} ${l.name}`).join('、') : '無'}
- 空缺數：${a.missing.length ? a.missing.join('、') : '無'}`;
}

/** 給使用者自行貼到 AI 工具的提示詞（App 本身不呼叫任何 API）。 */
export function buildLifeNumberSynastryAiPrompt(
    a: LifeNumberPartner,
    b: LifeNumberPartner,
    syn: LifeNumberSynastry,
    thisYear: number,
    opts: { includeTask?: boolean } = {},
): string {
    const y = pairYears(a.analysis, b.analysis, thisYear);
    const list = (xs: number[]) => (xs.length ? xs.join('、') : '無');
    const lineList = (xs: LifeLine[]) =>
        xs.length
            ? xs.map((l) => `${l.numbers.join('-')} ${l.name}（${l.power}）`).join('、')
            : '無';

    const data = `${personData(a)}

${personData(b)}

## 兩人的比對
- 命數組合：${syn.life.a} × ${syn.life.b}（${relationLabel(syn.life)}）
- 生日數組合：${syn.birthday.a} × ${syn.birthday.b}（${relationLabel(syn.birthday)}）
- ${a.name}的空缺數裡，${b.name}有的：${list(syn.fillsForA)}
- ${b.name}的空缺數裡，${a.name}有的：${list(syn.fillsForB)}
- 兩人都缺的數字：${list(syn.sharedMissing)}
- 兩人都有 2 個圈以上的數字：${list(syn.sharedStrong)}
- 合在一起才連成的線：${lineList(syn.newLines)}
- 兩人各自都有的線：${lineList(syn.sharedLines)}

## 流年（元旦為界）
- ${y.current.year} 年：${a.name} ${y.current.a}、${b.name} ${y.current.b}
- ${y.next.year} 年：${a.name} ${y.next.a}、${b.name} ${y.next.b}`;

    if (opts.includeTask === false) return `生命靈數雙人合盤資料\n\n${data}`;

    return `請依下列兩人的生命靈數資料，用台灣繁體中文做合盤解讀。

解讀原則：
- 以兩人的命數組合為主軸，再用生日數、九宮格的互補與共同空缺、合起來才連成的線補充，轉譯成相處方式的描述。
- 資料沒有說明兩人的關係（伴侶、家人、朋友或同事），請用各種關係都適用的方式描述，不要預設是情侶。
- 數字的配對各家說法不一，請說明你採用的是哪一種看法；卓越數與流年有不同算法的地方也請註明。
- 這是象徵性的說明，不是合不合的判決；不要用吉凶恐嚇，請給日常做得到的調整。

${data}

請依序說明下列主題，每個主題先講兩人合拍的地方，再講需要磨合之處與一條具體建議：
1. 兩人各自的性格底色，以及放在一起的互動
2. 日常相處的手法與步調
3. 彼此可以替對方補上的地方
4. 兩人都比較缺、需要一起練習的事
5. 今年與明年兩人的流年主題與步調`;
}

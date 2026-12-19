import { append, len, sentencesOf, Tracker } from '@/lib/text/tracker';
import type { MeaningItem } from '@/lib/ui/personMeaning';
import { TRIGRAMS } from './data/trigrams';
import {
    BREAK_NOTE,
    DIRECTION_MEANING,
    EFFECT_MEANING,
    EFFECT_NAME,
    HEXAGRAM_TONE,
    HIDDEN_MEANING,
    movingCountNote,
    PATTERN_MEANING,
    PATTERN_SHIFT,
    POSITION_MEANING,
    RELATIVE_MEANING,
    SHI_STATE,
    SHI_YING_RELATION,
    STATIC_NOTE,
    tagDef,
    VOID_NOTE,
    YING_STATE,
    type TagDef,
} from './kb';
import type { ChartLine, Hexagram, IchingChart, Relative, Wuxing } from './types';
import { MAX_MOVING_CARDS, rankMovingLines } from './weight';

// 易經卜卦的解讀卡片 — pure logic. 每張卡片把「古籍原文」與「白話」分成不同區塊；
// 白話區塊一律不超過 ICHING_LIMITS.block 個字。Tracker 追蹤整份解讀用過的規則 ID 與句子：
// 同一個爻位、六親、作用的說法用過就換下一個或略過，不同卡片不會出現重複的句子。

export const ICHING_LIMITS = { block: 150 } as const;

/** 古籍原文區塊的標題（這些區塊不算在白話字數限制內）。 */
export const CLASSIC_HEADINGS = ['卦辭（原文）', '爻辭（原文）', '用九（原文）', '用六（原文）'];

export const POSITION_NAMES = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
export const METHOD_NAMES = { coins: '三枚銅錢', time: '時間起卦' } as const;

export interface ReadingContext {
    /** 選填；沒有問題時只講卦象基調與動爻方向。 */
    question?: string;
    tags?: string[];
}

const WUXING_ORDER: Wuxing[] = ['木', '火', '土', '金', '水'];

type WxRelation = keyof typeof SHI_YING_RELATION;

function wxRelation(from: Wuxing, to: Wuxing): WxRelation {
    const d = (WUXING_ORDER.indexOf(to) - WUXING_ORDER.indexOf(from) + 5) % 5;
    return (['same', 'gen', 'ctl', 'ctlBy', 'genBy'] as const)[d];
}

const posName = (position: number) => POSITION_NAMES[position - 1];
const stemText = (l: { stem: string; branch: string; wuxing: Wuxing }) =>
    `${l.stem}${l.branch}${l.wuxing}`;
const palaceText = (h: Hexagram) => `${TRIGRAMS[h.palace].name}宮${h.stage}`;

/** 依序把句子接起來，超過字數或重複的就略過。 */
function compose(t: Tracker, parts: Array<string | undefined | false>): string {
    let out = '';
    for (const part of parts) if (part) out = append(t, out, part, ICHING_LIMITS.block);
    return out;
}

/** 兩個說法裡第一個還沒用過的；都用過回傳 undefined。 */
function variant(t: Tracker, id: string, options: readonly string[]): string | undefined {
    for (let i = 0; i < options.length; i += 1) if (t.claim(`${id}:${i}`)) return options[i];
    return undefined;
}

const blocks = (pairs: Array<[string, string | undefined | false]>): string =>
    pairs
        .filter((p): p is [string, string] => !!p[1])
        .map(([title, text]) => `【${title}】${text}`)
        .join('\n');

function primaryCard(c: IchingChart, t: Tracker): MeaningItem {
    const h = c.primary;
    const tone = HEXAGRAM_TONE[h.no];
    t.claim(`tone:${h.no}`);
    return {
        term: `本卦：${h.fullName}`,
        field: '起卦得到的卦，代表事情目前的整體局面。',
        hook: tone.keyword,
        meaning: blocks([
            ['卦辭（原文）', h.judgment],
            ['白話', compose(t, [tone.tone, movingCountNote(c.movingPositions.length)])],
        ]),
        tags: [
            `第 ${h.no} 卦`,
            palaceText(h),
            `${TRIGRAMS[h.upper].name}上${TRIGRAMS[h.lower].name}下`,
            METHOD_NAMES[c.method],
        ],
    };
}

function lineTags(l: ChartLine, score?: number): string[] {
    return [
        `${stemText(l)}・${l.relative}`,
        ...(l.isShi ? ['世爻'] : l.isYing ? ['應爻'] : []),
        ...(l.changed
            ? [`變 ${stemText(l.changed)}・${l.changed.relative}`, EFFECT_NAME[l.changed.effect]]
            : []),
        ...(l.void ? ['旬空'] : []),
        ...(l.monthBreak ? ['月破'] : []),
        ...(score !== undefined ? [`權重 ${score}`] : []),
    ];
}

function movingCard(c: IchingChart, l: ChartLine, score: number, t: Tracker): MeaningItem {
    const effect = l.changed?.effect;
    const direction = l.yang ? 'yangToYin' : 'yinToYang';
    return {
        term: `動爻：${l.title}`,
        field: `${posName(l.position)}在動。動爻是這一卦正在變化、最需要留意的地方。`,
        meaning: blocks([
            ['爻辭（原文）', c.primary.lines[l.position - 1]],
            [
                '白話',
                compose(t, [
                    variant(t, `pos:${l.position}`, POSITION_MEANING[l.position]),
                    variant(t, `rel:${l.relative}`, RELATIVE_MEANING[l.relative]),
                    t.claim(`dir:${direction}`) && DIRECTION_MEANING[direction],
                    effect && t.claim(`eff:${effect}`) && EFFECT_MEANING[effect],
                ]),
            ],
        ]),
        tags: lineTags(l, score),
    };
}

function movingCards(c: IchingChart, t: Tracker, tags: TagDef[]): MeaningItem[] {
    const ranked = rankMovingLines(
        c,
        tags.map((x) => x.focus),
    );
    if (ranked.length === 0) {
        return [
            {
                term: '動爻：無',
                field: '六爻都是少陽或少陰，沒有老陽、老陰。',
                meaning: compose(t, [STATIC_NOTE]),
                tags: ['靜卦'],
            },
        ];
    }
    const cards = ranked.slice(0, MAX_MOVING_CARDS).map((r) => movingCard(c, r.line, r.score, t));
    const rest = ranked.slice(MAX_MOVING_CARDS);
    if (rest.length) {
        cards.push({
            term: '其餘動爻',
            field: '權重較低的動爻，這裡只列原文。',
            meaning: rest
                .sort((a, b) => a.line.position - b.line.position)
                .map((r) => `【${r.line.title}】${c.primary.lines[r.line.position - 1]}`)
                .join('\n'),
            tags: rest.map((r) => `${r.line.title} 權重 ${r.score}`),
        });
    }
    if (ranked.length === 6 && c.primary.extra) {
        const name = c.primary.no === 1 ? '用九' : '用六';
        cards.push({
            term: name,
            field: `${c.primary.name}卦六爻全動時另外看的一條。`,
            meaning: blocks([
                [`${name}（原文）`, c.primary.extra],
                [
                    '白話',
                    c.primary.no === 1
                        ? '六個陽爻全部轉陰：力量強到極點時，不搶著當頭、懂得放下主導，反而順利。'
                        : '六個陰爻全部轉陽：一路配合到底之後，貴在長久守住正道，穩定就是力量。',
                ],
            ]),
            tags: ['六爻全動'],
        });
    }
    return cards;
}

function changedCard(c: IchingChart, t: Tracker): MeaningItem | null {
    const h = c.changed;
    if (!h) return null;
    const from = HEXAGRAM_TONE[c.primary.no];
    const to = HEXAGRAM_TONE[h.no];
    const shift =
        c.pattern === '六冲' && c.changedPattern === '六合'
            ? PATTERN_SHIFT.clashToCombine
            : c.pattern === '六合' && c.changedPattern === '六冲'
              ? PATTERN_SHIFT.combineToClash
              : undefined;
    t.claim(`trend:${h.no}`);
    return {
        term: `變卦：${h.fullName}`,
        field: '動爻變過之後的卦，代表事情接下來的走向。',
        hook: `${from.keyword} → ${to.keyword}`,
        meaning: blocks([
            ['卦辭（原文）', h.judgment],
            [
                '走向',
                compose(t, [
                    `從「${from.keyword}」的局面出發，${to.trend}`,
                    sentencesOf(to.tone).at(-1),
                    shift,
                ]),
            ],
        ]),
        tags: [
            `第 ${h.no} 卦`,
            palaceText(h),
            ...(c.changedPattern ? [`${c.changedPattern}卦`] : []),
        ],
    };
}

function mutualCard(c: IchingChart, t: Tracker): MeaningItem {
    const h = c.mutual;
    const tone = HEXAGRAM_TONE[h.no];
    const text =
        h.no === c.primary.no
            ? '互卦與本卦相同，表裡一致，檯面上看到的就是實際的情況，沒有另一層隱情。'
            : c.changed && h.no === c.changed.no
              ? '互卦與變卦相同，過程與結果是同一個方向，事情的走向相當明確。'
              : compose(t, [
                    `事情內部正在醞釀的是「${tone.keyword}」。`,
                    t.claim(`tone:${h.no}`) ? sentencesOf(tone.tone)[0] : undefined,
                    '這是過程裡會經過的狀態，不是最後的結果。',
                ]);
    return {
        term: `互卦：${h.fullName}`,
        field: '取二到五爻重組的卦，看事情內部的過程與還沒說出口的部分。',
        meaning: blocks([['過程', text]]),
        tags: [`第 ${h.no} 卦`, '二三四爻為下卦', '三四五爻為上卦'],
    };
}

function lineStates(l: ChartLine, table: typeof SHI_STATE | typeof YING_STATE): string[] {
    return [
        ...(l.moving ? [table.moving] : []),
        ...(l.void ? [table.void] : []),
        ...(l.monthBreak ? [table.monthBreak] : []),
    ];
}

function shiYingCard(c: IchingChart, t: Tracker): MeaningItem {
    const shi = c.lines[c.primary.shi - 1];
    const ying = c.lines[c.primary.ying - 1];
    const rel = wxRelation(shi.wuxing, ying.wuxing);
    t.claim(`shiying:${rel}`);
    return {
        term: '世應關係',
        field: '世爻代表問卦的自己，應爻代表對方或外在環境。',
        meaning: blocks([
            [
                '位置',
                `世爻在${posName(shi.position)}（${shi.relative}・${shi.branch}${shi.wuxing}），應爻在${posName(ying.position)}（${ying.relative}・${ying.branch}${ying.wuxing}）。`,
            ],
            [
                '關係',
                compose(t, [
                    SHI_YING_RELATION[rel],
                    ...lineStates(shi, SHI_STATE),
                    ...lineStates(ying, YING_STATE),
                ]),
            ],
        ]),
        tags: [
            `世 ${stemText(shi)}`,
            `應 ${stemText(ying)}`,
            ...(shi.void || ying.void ? ['旬空'] : []),
            ...(shi.monthBreak || ying.monthBreak ? ['月破'] : []),
        ],
    };
}

/** 用神（某個六親）在卦裡的狀態；動的、持世的優先。 */
function relativeStatus(c: IchingChart, relative: Relative): string {
    const found = c.lines
        .filter((l) => l.relative === relative)
        .sort((a, b) => Number(b.moving) - Number(a.moving) || Number(b.isShi) - Number(a.isShi));
    if (found.length === 0) {
        const hidden = c.lines.find((l) => l.hidden?.relative === relative);
        return `本卦沒有${relative}爻，表示${HIDDEN_MEANING[relative]}${
            hidden ? `；它伏在${posName(hidden.position)}之下，要等時機才會出來。` : '。'
        }`;
    }
    const l = found[0];
    return [
        `${relative}爻在${posName(l.position)}`,
        l.isShi ? '，正好是世爻，關鍵在你自己手上' : l.isYing ? '，落在應爻，關鍵在對方或環境' : '',
        l.moving ? '；它在動，這方面正在起變化。' : '；它沒有動，這方面目前維持現狀。',
        l.void ? '逢旬空，暫時還落不到實處。' : '',
        l.monthBreak ? '逢月破，這段時間力量偏弱。' : '',
    ].join('');
}

function focusCard(c: IchingChart, def: TagDef, t: Tracker): MeaningItem {
    const shi = c.lines[c.primary.shi - 1];
    const ying = c.lines[c.primary.ying - 1];
    const f = def.focus;
    const top = rankMovingLines(c, [f])[0];
    const status =
        f.kind === 'relative'
            ? relativeStatus(c, f.relative)
            : f.kind === 'shi'
              ? `世爻在${posName(shi.position)}，是${shi.relative}爻${shi.moving ? '，正在動' : '，沒有動'}${shi.void ? '，逢旬空' : ''}${shi.monthBreak ? '，逢月破' : ''}。${shi.moving || shi.void || shi.monthBreak ? '今天的狀態比較浮動，重要的決定可以緩一緩。' : '今天的狀態算穩，照原本的步調走即可。'}`
              : f.kind === 'ying'
                ? `應爻在${posName(ying.position)}，是${ying.relative}爻${ying.moving ? '，正在動' : '，沒有動'}${ying.void ? '，逢旬空' : ''}${ying.monthBreak ? '，逢月破' : ''}。${ying.moving ? '對方的想法還在變，先聽再回應。' : '對方目前沒有大的動作，主動權多半在你。'}`
                : top
                  ? `這次最關鍵的是${top.line.title}（${top.line.relative}爻）；變卦是${c.changed?.fullName ?? ''}，可以把它當成「選了之後」的樣子來參考。`
                  : '這一卦沒有動爻，現階段兩邊的差距不大，維持現狀或再多收集一點資訊都可以。';
    return {
        term: `標籤：${def.tag}`,
        field: '依你選的分類，這一卦可以特別看的地方。',
        meaning: blocks([['怎麼看', compose(t, [def.lead, status])]]),
        tags: [def.tag],
    };
}

function signalCard(c: IchingChart, t: Tracker): MeaningItem | null {
    const voids = c.lines.filter((l) => l.void);
    const breaks = c.lines.filter((l) => l.monthBreak);
    const list = (ls: ChartLine[]) => ls.map((l) => `${l.title}（${l.relative}）`).join('、');
    const hidden = c.lines.filter((l) => l.hidden);
    const pairs: Array<[string, string | undefined | false]> = [
        [c.pattern ?? '', c.pattern ? compose(t, [PATTERN_MEANING[c.pattern]]) : undefined],
        ['旬空', voids.length > 0 && compose(t, [`${list(voids)}落在旬空。`, VOID_NOTE])],
        ['月破', breaks.length > 0 && compose(t, [`${list(breaks)}逢月破。`, BREAK_NOTE])],
        [
            '伏神',
            hidden.length > 0 &&
                compose(t, [
                    `本卦缺${c.missingRelatives.join('、')}。`,
                    ...hidden.map(
                        (l) =>
                            `${l.hidden!.relative}（${l.hidden!.branch}${l.hidden!.wuxing}）伏在${posName(l.position)}之下，${HIDDEN_MEANING[l.hidden!.relative]}。`,
                    ),
                ]),
        ],
    ];
    const meaning = blocks(pairs);
    if (!meaning) return null;
    return {
        term: '需要留意的訊號',
        field: '六冲、六合、旬空、月破與伏神：這些會影響各爻使不使得上力。',
        meaning,
        tags: [
            ...(c.pattern ? [`${c.pattern}卦`] : []),
            `旬空 ${c.voidBranches.join('')}`,
            `月建 ${c.monthBranch}`,
            ...c.missingRelatives.map((r) => `缺${r}`),
        ],
    };
}

function methodCard(c: IchingChart): MeaningItem {
    return {
        term: '排盤依據',
        field: '這一卦怎麼排出來的，以及讀的時候可以記得的事。',
        collapsed: true,
        meaning: [
            `【起卦】${
                c.method === 'coins'
                    ? '三枚銅錢法：每次擲三枚，背面記 3、字面記 2，相加得 6 老陰、7 少陽、8 少陰、9 老陽；由初爻往上排六次。老陽與老陰是動爻。'
                    : '時間起卦：以農曆的年支數、月、日相加除以 8 得上卦，再加時支數除以 8 得下卦、除以 6 得動爻，所以只會有一個動爻。'
            }`,
            `【時間】起卦當下的日辰是${c.dayPillar}日，月建是${c.monthBranch}月，這一旬空的是${c.voidBranches.join('、')}。`,
            '【變卦與互卦】老陽變陰、老陰變陽得到變卦；取二三四爻為下卦、三四五爻為上卦得到互卦。',
            '【納甲與六親】各爻配上天干地支（納甲），再以本卦所屬那一宮的五行為「我」定出父母、兄弟、子孫、妻財、官鬼；世爻、應爻依八宮的次序而定。',
            '【伏神】本卦沒有出現的六親，從同一宮的首卦借來，伏在同一個爻位之下。',
            '【原文】卦辭與爻辭取自《周易》通行本，文字依維基文庫；白話是現代的轉譯，不是逐字翻譯。',
            '【提醒】卜卦是整理思緒、換個角度看事情的工具，沒有科學依據。請把它當成參考，重要的決定仍要回到實際的資訊與自己的判斷。',
        ].join('\n'),
    };
}

/** 整份解讀的卡片。同一個卦盤與同樣的標籤，永遠得到同樣的文字。 */
export function ichingItems(chart: IchingChart, ctx: ReadingContext = {}): MeaningItem[] {
    const t = new Tracker();
    const tags = [...new Set(ctx.tags ?? [])].map((x) => tagDef(x)).filter((x): x is TagDef => !!x);
    return [
        primaryCard(chart, t),
        ...movingCards(chart, t, tags),
        changedCard(chart, t),
        mutualCard(chart, t),
        shiYingCard(chart, t),
        ...tags.map((def) => focusCard(chart, def, t)),
        signalCard(chart, t),
        methodCard(chart),
    ].filter((x): x is MeaningItem => x !== null);
}

/** 測試與檢查用：一張卡片裡所有白話區塊（不含古籍原文）的文字。 */
export function plainBlocks(item: MeaningItem): string[] {
    const out: string[] = [];
    for (const line of item.meaning.split('\n')) {
        const m = /^【([^】]+)】(.*)$/.exec(line);
        if (!m) out.push(line);
        else if (!CLASSIC_HEADINGS.includes(m[1]) && !/^[初上九六二三四五]{2}$/.test(m[1]))
            out.push(m[2]);
    }
    return out.filter((s) => len(s) > 0);
}

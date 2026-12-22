import { buildAstroAiPrompt } from '@/lib/astro/prompt';
import { buildBaziAiPrompt } from '@/lib/bazi/prompt';
import { buildHdAiPrompt } from '@/lib/hd/prompt';
import { analyzeLifeNumber } from '@/lib/lifenum/compute';
import { buildLifeNumberAiPrompt } from '@/lib/lifenum/prompt';
import { buildZiweiAiPrompt } from '@/lib/ziwei/prompt';
import type { StoredChart } from './chartClient';

export interface AllAiPrompt {
    /** 每個命盤的完整提示詞（題目＋規則＋資料）。 */
    text: string;
    /** 只有命盤資料，不含題目與規則。 */
    dataText: string;
    /** 有放進來的命盤名稱，依固定順序。 */
    included: string[];
    /** 因為缺資料而沒放進來的命盤名稱，依固定順序。 */
    missing: string[];
}

const NUMERALS = ['一', '二', '三', '四', '五'];

type Build = (opts: { includeTask?: boolean }) => string;

/**
 * 把人類圖、紫微斗數、八字、星盤、生命靈數的提示詞合成一份，方便一次複製。
 * 只會放入已經有資料的命盤；沒有的列在 `missing`。
 */
export function buildAllAiPrompt(stored: StoredChart, thisYear: number): AllAiPrompt {
    const { ziwei, bazi, astro } = stored;
    const sunSign = astro?.bodies.find((b) => b.key === 'sun')?.sign ?? null;
    const lifeNumber = analyzeLifeNumber(stored.input.date, sunSign);

    const sections: { label: string; build: Build | null }[] = [
        {
            label: '人類圖',
            build: (opts) =>
                buildHdAiPrompt(
                    {
                        input: stored.input,
                        result: stored.result,
                        timeUnknown: stored.timeUnknown,
                        placeLabel: stored.placeLabel,
                    },
                    opts,
                ),
        },
        { label: '紫微斗數', build: ziwei ? (opts) => buildZiweiAiPrompt(ziwei, opts) : null },
        { label: '八字', build: bazi ? (opts) => buildBaziAiPrompt(bazi, opts) : null },
        { label: '星盤', build: astro ? (opts) => buildAstroAiPrompt(astro, opts) : null },
        {
            label: '生命靈數',
            build: lifeNumber
                ? (opts) => buildLifeNumberAiPrompt(lifeNumber, thisYear, opts)
                : null,
        },
    ];

    const present = sections.flatMap((s) => (s.build ? [{ label: s.label, build: s.build }] : []));
    const included = present.map((s) => s.label);
    const missing = sections.filter((s) => !s.build).map((s) => s.label);
    const list = included.join('、');

    const join = (preamble: string, opts: { includeTask?: boolean }) =>
        [
            preamble,
            ...present.map((s, i) => `# ${NUMERALS[i]}、${s.label}\n\n${s.build(opts)}`),
        ].join('\n\n---\n\n');

    return {
        text: join(
            `以下是同一個人的 ${included.length} 份命盤提示詞（${list}）。請依序完成每一份的解讀，每份各自依照該段落內的規則與題目撰寫，並以該段落的標題分開，不要互相混用術語。`,
            {},
        ),
        dataText: join(`以下是同一個人的 ${included.length} 份命盤資料（${list}）。`, {
            includeTask: false,
        }),
        included,
        missing,
    };
}

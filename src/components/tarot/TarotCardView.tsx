'use client';

import type { CSSProperties } from 'react';
import { ORIENTATION_NAMES, SUIT_NAMES } from '@/lib/tarot/report';
import type { Orientation, Suit, TarotCard } from '@/lib/tarot/types';

// 塔羅牌的外觀：牌背與牌面都是 CSS／SVG，沒有圖檔；翻牌用 CSS 3D transform，
// prefers-reduced-motion 時不做轉場。顏色只用主題變數，淺色與深色主題都能用。

const ROMAN: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
];

/** 大阿爾克那的羅馬數字；0 顯示為 0。 */
export function toRoman(n: number): string {
    if (n <= 0) return '0';
    let rest = n;
    let out = '';
    for (const [v, s] of ROMAN) {
        while (rest >= v) {
            out += s;
            rest -= v;
        }
    }
    return out;
}

const COURT: Record<number, string> = { 11: 'P', 12: 'Kn', 13: 'Q', 14: 'K' };

/** 牌面左上角的編號：大牌用羅馬數字，小牌 A、2–10、P／Kn／Q／K。 */
export function cardNumberLabel(card: TarotCard): string {
    if (card.arcana === 'major') return toRoman(card.number);
    if (card.number === 1) return 'A';
    return COURT[card.number] ?? String(card.number);
}

// 五芒星的頂點（連成星形要隔一個點連）。
const PENTAGRAM = [0, 2, 4, 1, 3]
    .map((k) => {
        const a = ((-90 + k * 72) * Math.PI) / 180;
        return `${(24 + 11 * Math.cos(a)).toFixed(2)},${(24 + 11 * Math.sin(a)).toFixed(2)}`;
    })
    .join(' ');

function Glyph({ suit }: { suit?: Suit }) {
    const common = {
        viewBox: '0 0 48 48',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
        'aria-hidden': true,
        className: 'h-full w-full',
    };
    switch (suit) {
        case 'wands':
            return (
                <svg {...common}>
                    <path d="M33 6 16 42" />
                    <path d="M27 20c4-1 7-4 8-8M23 29c-5 0-8-2-10-6M30 13c-1-4-4-6-8-6" />
                </svg>
            );
        case 'cups':
            return (
                <svg {...common}>
                    <path d="M11 12h26c0 11-5 19-13 19S11 23 11 12Z" />
                    <path d="M24 31v9M16 41h16" />
                </svg>
            );
        case 'swords':
            return (
                <svg {...common}>
                    <path d="M24 4l4 8v21h-8V12Z" />
                    <path d="M14 33h20M24 33v11" />
                </svg>
            );
        case 'pentacles':
            return (
                <svg {...common}>
                    <circle cx="24" cy="24" r="17" />
                    <polygon points={PENTAGRAM} />
                </svg>
            );
        default:
            // 大阿爾克那：八芒星
            return (
                <svg {...common}>
                    <rect x="13" y="13" width="22" height="22" />
                    <rect x="13" y="13" width="22" height="22" transform="rotate(45 24 24)" />
                    <circle cx="24" cy="24" r="4" />
                </svg>
            );
    }
}

/** 牌背：深色底、雙框線與八芒星。 */
export function CardBack() {
    return (
        <div className="h-full w-full rounded-lg border border-border bg-accent p-1.5 text-accent-fg">
            <div className="flex h-full w-full items-center justify-center rounded-md border border-current/40">
                <div className="h-1/2 w-1/2 opacity-70">
                    <Glyph />
                </div>
            </div>
        </div>
    );
}

/** 牌面：編號與圖樣在逆位時整個轉 180°，牌名維持正向好讀。 */
function CardFront({ card, orientation }: { card: TarotCard; orientation: Orientation }) {
    const reversed = orientation === 'reversed';
    return (
        <div className="flex h-full w-full flex-col rounded-lg border border-border bg-surface p-1.5 text-fg sm:p-2">
            <div
                className={`flex min-h-0 flex-1 flex-col ${reversed ? 'rotate-180' : ''}`}
            >
                <div className="flex items-start justify-between text-[10px] leading-none text-muted sm:text-xs">
                    <span className="tabular-nums">{cardNumberLabel(card)}</span>
                    <span>{card.suit ? SUIT_NAMES[card.suit] : '大牌'}</span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center py-1">
                    <div className="h-3/5 max-h-14 w-3/5 max-w-14 text-accent">
                        <Glyph suit={card.suit} />
                    </div>
                </div>
            </div>
            <div className="border-t border-border pt-1 text-center">
                <p className="font-serif text-sm leading-tight sm:text-base">{card.name}</p>
                <p className="text-[9px] leading-tight text-muted sm:text-[10px]">{card.nameEn}</p>
                {reversed ? <p className="text-[10px] text-accent">逆位</p> : null}
            </div>
        </div>
    );
}

const FACE_STYLE: CSSProperties = {
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
};

/**
 * 會翻轉的一張牌。faceUp 為 false 時顯示牌背；沒有 card 時永遠是牌背。
 * 螢幕閱讀器只讀到「牌名（正位／逆位）」或「牌背」。
 */
export function TarotCardView({
    card,
    orientation = 'upright',
    faceUp,
}: {
    card?: TarotCard;
    orientation?: Orientation;
    faceUp: boolean;
}) {
    const shown = faceUp && !!card;
    return (
        <div
            role="img"
            aria-label={shown && card ? `${card.name}（${ORIENTATION_NAMES[orientation]}）` : '牌背'}
            className="relative aspect-[2/3] w-full"
            style={{ perspective: '800px' }}
        >
            <div
                className="absolute inset-0 transition-transform duration-500 motion-reduce:transition-none"
                style={{
                    transformStyle: 'preserve-3d',
                    transform: shown ? 'rotateY(180deg)' : 'rotateY(0deg)',
                }}
            >
                <div className="absolute inset-0" style={FACE_STYLE} aria-hidden="true">
                    <CardBack />
                </div>
                <div
                    className="absolute inset-0"
                    style={{ ...FACE_STYLE, transform: 'rotateY(180deg)' }}
                    aria-hidden="true"
                >
                    {card ? <CardFront card={card} orientation={orientation} /> : null}
                </div>
            </div>
        </div>
    );
}

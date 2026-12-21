// 塔羅占卜的共用型別。牌義資料在 data/cards.ts，抽牌在 draw.ts，牌陣在 spreads.ts。

export type Arcana = 'major' | 'minor'
export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles'
export type Orientation = 'upright' | 'reversed'

/** 單一方向（正位或逆位）的牌義文案 */
export type TarotFace = {
  /** 3 個關鍵詞，每個 2–4 字 */
  keywords: [string, string, string]
  /** 一句話點題，20 字以內 */
  hook: string
  /** 白話牌義，80 字以內 */
  meaning: string
  /** 可以怎麼做，50 字以內 */
  advice: string
}

export type TarotCard = {
  /** 'major-00' … 'major-21'；小牌為 `${suit}-01` … `${suit}-14` */
  id: string
  arcana: Arcana
  /** 只有小阿爾克那有 */
  suit?: Suit
  /** 大牌 0–21；小牌 1–14（11 侍者、12 騎士、13 王后、14 國王） */
  number: number
  /** 台灣慣用中文牌名，例如「愚者」「權杖三」「聖杯王后」 */
  name: string
  /** 英文牌名，例如 'The Fool'、'Three of Wands' */
  nameEn: string
  upright: TarotFace
  reversed: TarotFace
}

// ---- 牌陣與抽牌結果 ----

export type SpreadId = 'single' | 'three'

/** 牌陣中的一個位置 */
export type SpreadPosition = {
  /** 位置名，例如「過去」 */
  name: string
  /** 這個位置在問什麼（簡短，顯示在牌名旁） */
  field: string
  /** 位置專屬的點題句（正位／逆位各有多種說法，依牌挑選，避免每張牌都像同一個模板） */
  frames: Record<Orientation, string[]>
}

export type Spread = {
  id: SpreadId
  name: string
  description: string
  positions: SpreadPosition[]
}

/** 洗好牌後牌堆中的一張：牌 + 方向 */
export type DealtCard = {
  card: TarotCard
  orientation: Orientation
}

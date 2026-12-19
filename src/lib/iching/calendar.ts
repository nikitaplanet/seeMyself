import { Solar } from 'lunar-javascript';
import type { TimeCastInput } from './cast';
import type { CastCalendar } from './types';

// 起卦時間 → 曆法資料（日辰、月建、農曆月日）。排盤本身不依賴這個檔案，方便單獨測試。

export interface CastMoment extends CastCalendar, TimeCastInput {}

/** 依這台裝置的當地時間換算。 */
export function calendarOf(date: Date): CastMoment {
    const lunar = Solar.fromYmdHms(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
    ).getLunar();
    const ec = lunar.getEightChar();
    return {
        dayPillar: ec.getDayGan() + ec.getDayZhi(),
        monthBranch: ec.getMonthZhi(),
        yearBranch: lunar.getYearZhi(),
        lunarMonth: lunar.getMonth(),
        lunarDay: lunar.getDay(),
        hourBranch: lunar.getTimeZhi(),
    };
}

"use client";

import { useSyncExternalStore } from "react";

export interface DayWindow {
	open: number; // minutes since midnight (America/Chicago)
	kitchenClose: number;
	barClose: number;
	kitchenCloseLabel: string;
	barCloseLabel: string;
}

export const HOURS_BY_DAY: Record<number, DayWindow | null> = {
	0: {
		open: 11 * 60 + 30,
		kitchenClose: 19 * 60,
		barClose: 19 * 60,
		kitchenCloseLabel: "7:00pm",
		barCloseLabel: "7:00pm",
	},
	1: {
		open: 11 * 60 + 30,
		kitchenClose: 20 * 60,
		barClose: 20 * 60,
		kitchenCloseLabel: "8:00pm",
		barCloseLabel: "8:00pm",
	},
	2: null, // Tuesday: Closed
	3: {
		open: 11 * 60 + 30,
		kitchenClose: 20 * 60,
		barClose: 21 * 60,
		kitchenCloseLabel: "8:00pm",
		barCloseLabel: "9:00pm",
	},
	4: {
		open: 11 * 60 + 30,
		kitchenClose: 20 * 60,
		barClose: 21 * 60,
		kitchenCloseLabel: "8:00pm",
		barCloseLabel: "9:00pm",
	},
	5: {
		open: 11 * 60 + 30,
		kitchenClose: 21 * 60,
		barClose: 22 * 60,
		kitchenCloseLabel: "9:00pm",
		barCloseLabel: "10:00pm",
	},
	6: {
		open: 11 * 60 + 30,
		kitchenClose: 21 * 60,
		barClose: 22 * 60,
		kitchenCloseLabel: "9:00pm",
		barCloseLabel: "10:00pm",
	},
};

export interface HolidayOverride {
	/** Specific date in YYYY-MM-DD (America/Chicago) */
	date: string;
	/** Display name, e.g. "Christmas Eve" or "Christmas Day" */
	name: string;
	/** Optional YYYY-MM-DD when the upcoming holiday banner should start showing */
	noticeFrom?: string;
	/** Custom hours for the day, or null if closed all day */
	window: DayWindow | null;
	/** Optional banner copy override shown in HoursLedger, Footer, and MobileNav */
	bannerText?: string;
}

/**
 * Add holiday closures or special hours here (e.g., Christmas Eve / Christmas Day).
 * Example:
 * {
 * 	date: "2026-12-25",
 * 	name: "Christmas Day",
 * 	noticeFrom: "2026-12-18",
 * 	window: null,
 * 	bannerText: "Closed Christmas Day (December 25)",
 * }
 */
export const HOLIDAY_OVERRIDES: HolidayOverride[] = [];

const DAY_NAMES = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
] as const;

const WEEKDAY_MAP: Record<string, number> = {
	Sun: 0,
	Mon: 1,
	Tue: 2,
	Wed: 3,
	Thu: 4,
	Fri: 5,
	Sat: 6,
};

export interface TaproomStatus {
	day: number;
	dateIso: string;
	isOpen: boolean;
	isKitchenOpen: boolean;
	label: string;
	detail: string;
	holidayNote?: string;
}

export function getChicagoTimeParts(now: Date = new Date()): {
	day: number;
	minutes: number;
	dateIso: string;
} {
	try {
		const parts = new Intl.DateTimeFormat("en-US", {
			timeZone: "America/Chicago",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			weekday: "short",
			hour: "numeric",
			minute: "numeric",
			hourCycle: "h23",
		}).formatToParts(now);

		const yearStr = parts.find((p) => p.type === "year")?.value ?? "2026";
		const monthStr = parts.find((p) => p.type === "month")?.value ?? "01";
		const dayStr = parts.find((p) => p.type === "day")?.value ?? "01";
		const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "";
		const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
		const minuteStr = parts.find((p) => p.type === "minute")?.value ?? "0";

		const day = WEEKDAY_MAP[weekdayStr] ?? now.getDay();
		const minutes = (Number(hourStr) % 24) * 60 + Number(minuteStr);
		const dateIso = `${yearStr}-${monthStr}-${dayStr}`;
		return { day, minutes, dateIso };
	} catch {
		const y = now.getFullYear();
		const m = String(now.getMonth() + 1).padStart(2, "0");
		const d = String(now.getDate()).padStart(2, "0");
		return {
			day: now.getDay(),
			minutes: now.getHours() * 60 + now.getMinutes(),
			dateIso: `${y}-${m}-${d}`,
		};
	}
}

function addDaysIso(dateIso: string, offsetDays: number): string {
	const [y, m, d] = dateIso.split("-").map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
	return dt.toISOString().slice(0, 10);
}

function getWindowForDate(
	dateIso: string,
	dayOfWeek: number,
): DayWindow | null {
	const override = HOLIDAY_OVERRIDES.find((h) => h.date === dateIso);
	if (override) return override.window;
	return HOURS_BY_DAY[dayOfWeek];
}

function formatMinutesLabel(totalMinutes: number): string {
	const h24 = Math.floor(totalMinutes / 60) % 24;
	const mins = totalMinutes % 60;
	const suffix = h24 >= 12 ? "pm" : "am";
	const h12 = h24 % 12 || 12;
	return `${h12}:${String(mins).padStart(2, "0")}${suffix}`;
}

function getNextOpenDetail(dateIso: string, dayOfWeek: number): string {
	for (let offset = 1; offset <= 7; offset++) {
		const nextIso = addDaysIso(dateIso, offset);
		const nextDow = (dayOfWeek + offset) % 7;
		const nextWindow = getWindowForDate(nextIso, nextDow);
		if (nextWindow) {
			const openLabel = formatMinutesLabel(nextWindow.open);
			if (offset === 1) return `Opens tomorrow at ${openLabel}`;
			return `Opens ${DAY_NAMES[nextDow]} at ${openLabel}`;
		}
	}
	return "Check back soon for updated hours";
}

function getActiveHolidayNote(dateIso: string): string | undefined {
	const active = HOLIDAY_OVERRIDES.find((h) => {
		const start = h.noticeFrom ?? h.date;
		return dateIso >= start && dateIso <= h.date;
	});
	if (!active) return undefined;
	if (active.bannerText) return active.bannerText;
	if (active.window === null) {
		return dateIso === active.date
			? `Closed Today for ${active.name}`
			: `Closed for ${active.name} (${active.date})`;
	}
	return `${active.name}: Open ${formatMinutesLabel(active.window.open)} - ${active.window.barCloseLabel}`;
}

export function computeTaproomStatus(now: Date = new Date()): TaproomStatus {
	const { day, minutes, dateIso } = getChicagoTimeParts(now);
	const todayOverride = HOLIDAY_OVERRIDES.find((h) => h.date === dateIso);
	const todayWindow = todayOverride
		? todayOverride.window
		: HOURS_BY_DAY[day];
	const holidayNote = getActiveHolidayNote(dateIso);

	if (!todayWindow) {
		return {
			day,
			dateIso,
			isOpen: false,
			isKitchenOpen: false,
			label: todayOverride
				? `Closed for ${todayOverride.name}`
				: "Closed Today",
			detail: getNextOpenDetail(dateIso, day),
			holidayNote,
		};
	}

	if (minutes < todayWindow.open) {
		return {
			day,
			dateIso,
			isOpen: false,
			isKitchenOpen: false,
			label: "Closed Now",
			detail: `Opens today at ${formatMinutesLabel(todayWindow.open)}`,
			holidayNote,
		};
	}

	if (minutes < todayWindow.kitchenClose) {
		const sameClose = todayWindow.kitchenClose === todayWindow.barClose;
		return {
			day,
			dateIso,
			isOpen: true,
			isKitchenOpen: true,
			label: "Open Now",
			detail: sameClose
				? `Until ${todayWindow.barCloseLabel}`
				: `Kitchen til ${todayWindow.kitchenCloseLabel} · Bar til ${todayWindow.barCloseLabel}`,
			holidayNote,
		};
	}

	if (minutes < todayWindow.barClose) {
		return {
			day,
			dateIso,
			isOpen: true,
			isKitchenOpen: false,
			label: "Bar Open Now",
			detail: `Until ${todayWindow.barCloseLabel} · Kitchen closed`,
			holidayNote,
		};
	}

	return {
		day,
		dateIso,
		isOpen: false,
		isKitchenOpen: false,
		label: "Closed Now",
		detail: getNextOpenDetail(dateIso, day),
		holidayNote,
	};
}

let cachedKey = "";
let cachedSnapshot: TaproomStatus | null = null;

function getStatusSnapshot(): TaproomStatus {
	const now = new Date();
	const { day, minutes, dateIso } = getChicagoTimeParts(now);
	const key = `${dateIso}:${day}:${minutes}`;
	if (key !== cachedKey || !cachedSnapshot) {
		cachedKey = key;
		cachedSnapshot = computeTaproomStatus(now);
	}
	return cachedSnapshot;
}

export function subscribeClock(callback: () => void): () => void {
	const interval = setInterval(callback, 60_000);
	const handleVisibility = () => {
		if (!document.hidden) callback();
	};
	document.addEventListener("visibilitychange", handleVisibility);

	return () => {
		clearInterval(interval);
		document.removeEventListener("visibilitychange", handleVisibility);
	};
}

export function useTaproomStatus(): TaproomStatus | null {
	return useSyncExternalStore(subscribeClock, getStatusSnapshot, () => null);
}

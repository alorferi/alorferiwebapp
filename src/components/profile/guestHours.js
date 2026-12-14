// The library uses a Sunday-first bit mask. Evaluate overnight hours against
// the day on which the shift started.
export function isLibraryOpen(hours, now) {
    const minutes = value => {
        const m = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value || "");
        return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const start = minutes(hours.opens), end = minutes(hours.closes);
    if (start == null || end == null || start === end || !hours.timezone) return null;
    try {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: hours.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).formatToParts(now);
        const part = key => parts.find(p => p.type === key).value;
        const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday"));
        const time = Number(part("hour")) * 60 + Number(part("minute"));
        const openDay = dayIndex => !(hours.off_days & (1 << dayIndex));
        if (start < end) return openDay(day) && time >= start && time < end;
        return (time >= start && openDay(day)) || (time < end && openDay((day + 6) % 7));
    } catch {
        return null;
    }
}

export function weeklyHolidays(mask, locale) {
    const format = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, day) => day)
        .filter(day => mask & (1 << day))
        .map(day => format.format(Date.UTC(2023, 0, 1 + day))).join(", ");
}

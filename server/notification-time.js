export function getLocalDateTime(timezone, date) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return {
        date: `${values.year}-${values.month}-${values.day}`,
        hour: Number(values.hour),
        minute: Number(values.minute),
        minutes: Number(values.hour) * 60 + Number(values.minute),
    };
}

export function addLocalDays(date, days) {
    const shifted = new Date(`${date}T00:00:00Z`);
    shifted.setUTCDate(shifted.getUTCDate() + days);
    return shifted.toISOString().slice(0, 10);
}

export function localDateTimeToUtc(date, hour, minute, timezone) {
    const [year, month, day] = date.split('-').map(Number);
    const targetTime = Date.UTC(year, month - 1, day, hour, minute);
    let candidateTime = targetTime;

    for (let attempt = 0; attempt < 4; attempt += 1) {
        const local = getLocalDateTime(timezone, new Date(candidateTime));
        const [localYear, localMonth, localDay] = local.date.split('-').map(Number);
        const representedTime = Date.UTC(localYear, localMonth - 1, localDay, local.hour, local.minute);
        const difference = targetTime - representedTime;
        if (difference === 0) return new Date(candidateTime);
        candidateTime += difference;
    }

    return null;
}

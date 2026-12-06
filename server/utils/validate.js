export function parsePositiveInt(val) {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val === 'boolean') return null;
    const str = String(val).trim();
    if (!/^\d+$/.test(str)) return null;
    const num = Number(str);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function parseOptionalInt(val, fieldName, opts = {}) {
    const { min = 0, nullable = true, defaultVal = null } = opts;
    if (val === undefined) return { valid: true, value: undefined };
    if (val === null || val === '') {
        return nullable
            ? { valid: true, value: defaultVal }
            : { valid: false, error: `${fieldName} is required.` };
    }
    if (typeof val === 'boolean') {
        return { valid: false, error: `${fieldName} must be an integer.` };
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < min) {
        return { valid: false, error: `${fieldName} must be an integer >= ${min}.` };
    }
    return { valid: true, value: num };
}

export function parseOptionalNumber(val, fieldName, opts = {}) {
    const { min = 0, exclusiveMin = false, nullable = true, defaultVal = null } = opts;
    if (val === undefined) return { valid: true, value: undefined };
    if (val === null || val === '') {
        return nullable
            ? { valid: true, value: defaultVal }
            : { valid: false, error: `${fieldName} is required.` };
    }
    if (typeof val === 'boolean') {
        return { valid: false, error: `${fieldName} must be a number.` };
    }
    const num = Number(val);
    const tooSmall = exclusiveMin ? num <= min : num < min;
    if (!Number.isFinite(num) || tooSmall) {
        const op = exclusiveMin ? '>' : '>=';
        return { valid: false, error: `${fieldName} must be a number ${op} ${min}.` };
    }
    return { valid: true, value: num };
}

export function normalizeDateInput(val) {
    if (val === undefined) return { valid: true, value: undefined };
    if (val === null || (typeof val === 'string' && !val.trim())) {
        return { valid: true, value: null };
    }
    if (typeof val !== 'string') return { valid: false, value: null };

    const candidate = val.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
        return { valid: false, value: null };
    }

    const [y, m, d] = candidate.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d));
    const isRealDate =
        utc.getUTCFullYear() === y &&
        utc.getUTCMonth() === m - 1 &&
        utc.getUTCDate() === d;

    return isRealDate ? { valid: true, value: candidate } : { valid: false, value: null };
}

export function normalizeTimestampInput(val) {
    if (val === undefined) return { valid: true, value: undefined };
    if (val === null || (typeof val === 'string' && !val.trim())) {
        return { valid: true, value: null };
    }
    if (typeof val !== 'string') return { valid: false, value: null };
    const parsed = new Date(val.trim());
    if (Number.isNaN(parsed.getTime())) return { valid: false, value: null };
    return { valid: true, value: val.trim() };
}

export function emptyToNull(val, maxLength = undefined) {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const str = String(val).trim();
    if (!str) return null;
    return maxLength ? str.slice(0, maxLength) : str;
}

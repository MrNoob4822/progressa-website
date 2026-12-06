import assert from 'node:assert/strict';
import test from 'node:test';
import {
    addLocalDays,
    getLocalDateTime,
    localDateTimeToUtc,
} from './notification-time.js';

test('formats a timestamp in the requested local timezone', () => {
    assert.deepEqual(
        getLocalDateTime('Asia/Manila', new Date('2026-11-30T00:00:00.000Z')),
        { date: '2026-11-30', hour: 8, minute: 0, minutes: 480 }
    );
});

test('converts recurring local times across daylight saving changes', () => {
    assert.equal(
        localDateTimeToUtc('2026-03-08', 9, 0, 'America/New_York')?.toISOString(),
        '2026-03-08T13:00:00.000Z'
    );
    assert.equal(localDateTimeToUtc('2026-03-08', 2, 30, 'America/New_York'), null);
});

test('advances calendar dates without depending on the server timezone', () => {
    assert.equal(addLocalDays('2026-12-31', 1), '2027-01-01');
});

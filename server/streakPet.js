export const PET_STAGES = [
  {
    minDays: 30,
    stage: 5,
    stageName: 'Cyan Ember',
    emoji: '🔥',
    colorTheme: '#22d3ee',
    bgGradient: 'from-cyan-500/20 to-teal-500/10',
    gifUrl: '/assets/streak/flame_cyan.gif',
    staticImage: '/assets/streak/flame_cyan.png',
    statusText: 'Check back for updates',
  },
  {
    minDays: 14,
    stage: 4,
    stageName: 'Electric Blaze',
    emoji: '🔥',
    colorTheme: '#3b82f6',
    bgGradient: 'from-blue-600/20 to-indigo-600/10',
    gifUrl: '/assets/streak/flame_blue.gif',
    staticImage: '/assets/streak/flame_blue.png',
    statusText: 'Unstoppable fire',
  },
  {
    minDays: 7,
    stage: 3,
    stageName: 'Cosmic Violet',
    emoji: '🔥',
    colorTheme: '#c084fc',
    bgGradient: 'from-purple-600/20 to-pink-600/10',
    gifUrl: '/assets/streak/flame_purple.gif',
    staticImage: '/assets/streak/flame_purple.png',
    statusText: 'Blazing strong',
  },
  {
    minDays: 3,
    stage: 2,
    stageName: 'Wildfire',
    emoji: '🔥',
    colorTheme: '#f97316',
    bgGradient: 'from-orange-500/20 to-red-500/10',
    gifUrl: '/assets/streak/flame_orange.gif',
    staticImage: '/assets/streak/flame_orange.png',
    statusText: 'Heating up',
  },
  {
    minDays: 0,
    stage: 1,
    stageName: 'Little Spark',
    emoji: '✨',
    colorTheme: '#eab308',
    bgGradient: 'from-yellow-400/20 to-amber-500/10',
    gifUrl: '/assets/streak/flame_yellow.gif',
    staticImage: '/assets/streak/flame_yellow.png',
    statusText: 'Kindling',
  },
];

export const MILESTONE_TARGETS = [3, 7, 14, 30];
export const MS_PER_DAY = 86400000;

export function normalizeDateString(dateVal) {
  if (!dateVal) return null;
  if (dateVal instanceof Date) {
    if (Number.isNaN(dateVal.getTime())) return null;
    if (
      dateVal.getTimezoneOffset() !== 0 &&
      dateVal.getHours() === 0 &&
      dateVal.getMinutes() === 0 &&
      dateVal.getSeconds() === 0 &&
      dateVal.getMilliseconds() === 0
    ) {
      const y = dateVal.getFullYear();
      const m = String(dateVal.getMonth() + 1).padStart(2, '0');
      const d = String(dateVal.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return dateVal.toISOString().slice(0, 10);
  }
  const str = String(dateVal).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : null;
}

export function getTodayInTimezone(timezone = 'Asia/Manila') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}

export function daysBetweenDates(dateStrA, dateStrB) {
  const aStr = normalizeDateString(dateStrA);
  const bStr = normalizeDateString(dateStrB);
  if (!aStr || !bStr) return null;

  const [ay, am, ad] = aStr.split('-').map(Number);
  const [by, bm, bd] = bStr.split('-').map(Number);

  const utcA = Date.UTC(ay, am - 1, ad);
  const utcB = Date.UTC(by, bm - 1, bd);

  return Math.round((utcB - utcA) / MS_PER_DAY);
}

export function getPetStageInfo(currentStreak = 0) {
  const streak = Math.max(0, Number(currentStreak) || 0);
  const match = PET_STAGES.find((s) => streak >= s.minDays) || PET_STAGES[PET_STAGES.length - 1];

  return {
    stage: match.stage,
    totalStages: PET_STAGES.length,
    stageName: match.stageName,
    emoji: match.emoji,
    gifUrl: match.gifUrl,
    staticImage: match.staticImage,
    colorTheme: match.colorTheme,
    bgGradient: match.bgGradient,
    statusText: match.statusText,
    displayLabel: `Stage ${match.stage} of ${PET_STAGES.length} • ${match.stageName}`,
  };
}

export function getMilestones(currentStreak = 0) {
  const streak = Math.max(0, Number(currentStreak) || 0);
  return MILESTONE_TARGETS.map((targetDays) => ({
    targetDays,
    unlocked: streak >= targetDays,
    daysLeft: Math.max(0, targetDays - streak),
  }));
}

export function evaluateStreakOnRead(currentStreak, lastActivityDate, todayStr) {
  const normalizedLast = normalizeDateString(lastActivityDate);
  if (!normalizedLast) return 0;

  const diff = daysBetweenDates(normalizedLast, todayStr);
  if (diff === null || diff > 1) {
    return 0;
  }

  return Math.max(0, Number(currentStreak) || 0);
}

export function calculateStreakOnActivity(
  { currentStreak = 0, longestStreak = 0, experiencePoints = 0, lastActivityDate = null },
  todayStr,
  xpEarned = 15
) {
  const normalizedLast = normalizeDateString(lastActivityDate);
  const safeCurrent = Math.max(0, Number(currentStreak) || 0);
  let newStreak;

  if (!normalizedLast) {
    newStreak = 1;
  } else {
    const diff = daysBetweenDates(normalizedLast, todayStr);
    if (diff === 0) {
      newStreak = Math.max(1, safeCurrent);
    } else if (diff === 1) {
      newStreak = safeCurrent + 1;
    } else if (diff > 1) {
      newStreak = 1;
    } else {
      newStreak = Math.max(1, safeCurrent);
    }
  }

  const newLongest = Math.max(Number(longestStreak) || 0, newStreak);
  const newXp = (Number(experiencePoints) || 0) + xpEarned;

  return {
    currentStreak: newStreak,
    longestStreak: newLongest,
    experiencePoints: newXp,
    lastActivityDate: todayStr,
  };
}
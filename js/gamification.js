export const LEVELS = [
  { name: "مبتدئ", min: 0, max: 99 },
  { name: "طالب مجتهد", min: 100, max: 299 },
  { name: "متعلم نشيط", min: 300, max: 599 },
  { name: "متفوق", min: 600, max: 999 },
  { name: "متميز", min: 1000, max: 1499 },
  { name: "خبير تمريض", min: 1500, max: 2499 },
  { name: "محترف", min: 2500, max: 3999 },
  { name: "أسطورة بوابة التمريض", min: 4000, max: 5999 },
  { name: "النخبة", min: 6000, max: 9999 },
  { name: "القمة", min: 10000, max: 14999 },
  { name: "المثابر", min: 15000, max: 20599 },
  { name: "صانع الإنجاز", min: 20600, max: 26871 },
  { name: "باحث نشيط", min: 26872, max: 33896 },
  { name: "متخصص واعد", min: 33897, max: 41764 },
  { name: "متخصص متميز", min: 41765, max: 50576 },
  { name: "خبير متقدم", min: 50577, max: 60445 },
  { name: "قائد التعلم", min: 60446, max: 71498 },
  { name: "نجم التمريض", min: 71499, max: 83877 },
  { name: "خبير سريري", min: 83878, max: 97741 },
  { name: "قمة التميز", min: 97742, max: 113269 },
  { name: "رائد المعرفة", min: 113270, max: 130660 },
  { name: "قائد التميز", min: 130661, max: 150138 },
  { name: "أستاذ المراجعة", min: 150139, max: 171953 },
  { name: "موسوعة التمريض", min: 171954, max: 196386 },
  { name: "نخبة المعرفة", min: 196387, max: 223751 },
  { name: "بطل التعلم", min: 223752, max: 254400 },
  { name: "قائد الأجيال", min: 254401, max: 288727 },
  { name: "حارس المعرفة", min: 288728, max: 327173 },
  { name: "سفير التمريض", min: 327174, max: 370233 },
  { name: "أسطورة المعرفة", min: 370234, max: 418460 },
  { name: "الماسي الأول", min: 418461, max: 472474 },
  { name: "الماسي الثاني", min: 472475, max: 532970 },
  { name: "الماسي الثالث", min: 532971, max: 600726 },
  { name: "الماسي الرابع", min: 600727, max: 676613 },
  { name: "الماسي الخامس", min: 676614, max: 761606 },
  { name: "النخبة الذهبية", min: 761607, max: 856798 },
  { name: "النخبة البلاتينية", min: 856799, max: 963413 },
  { name: "النخبة الماسية", min: 963414, max: 1082822 },
  { name: "العبقري", min: 1082823, max: 1216560 },
  { name: "المرجع العلمي", min: 1216561, max: 1366347 },
  { name: "قائد الخبراء", min: 1366348, max: 1534108 },
  { name: "سيد الإنجاز", min: 1534109, max: 1722000 },
  { name: "قمة النخبة", min: 1722001, max: 1932439 },
  { name: "أسطورة التمريض", min: 1932440, max: 2168131 },
  { name: "الأسطورة الكبرى", min: 2168132, max: 2432106 },
  { name: "الأسطورة الخالدة", min: 2432107, max: 2727758 },
  { name: "رائد البوابة", min: 2727759, max: 3058888 },
  { name: "قائد البوابة", min: 3058889, max: 3429754 },
  { name: "قمة المعرفة", min: 3429755, max: 3845124 },
  { name: "قمة القمم", min: 3845125, max: Infinity }
];

export const BADGES = [
  { id: "first_exam", title: "أول اختبار", description: "إكمال أول اختبار تم تصحيحه واعتماد نتيجته", icon: "📝", test: ({ examCount }) => examCount >= 1 },
  { id: "perfect_exam", title: "العقل المتميز", description: "تحقيق 100% في اختبار معتمد", icon: "🧠", test: ({ perfectExam }) => perfectExam },
  { id: "challenge_10", title: "بطل التحديات", description: "حل 10 تحديات يومية صحيحة ومعتمدة", icon: "🏆", test: ({ challengeCount }) => challengeCount >= 10 },
  { id: "streak_7", title: "المثابر", description: "7 أيام متتالية من النشاط التعليمي المعتمد", icon: "🔥", test: ({ streakDays }) => streakDays >= 7 },
  { id: "streak_30", title: "صاحب الاستمرارية", description: "30 يومًا متتاليًا من النشاط التعليمي المعتمد", icon: "🌟", test: ({ streakDays }) => streakDays >= 30 },
  { id: "xp_100", title: "بداية قوية", description: "جمع 100 نقطة خبرة", icon: "⭐", test: ({ xp }) => xp >= 100 },
  { id: "xp_500", title: "صاحب عزيمة", description: "جمع 500 نقطة خبرة", icon: "💎", test: ({ xp }) => xp >= 500 },
  { id: "xp_1000", title: "المتفوق", description: "جمع 1000 نقطة خبرة", icon: "🥇", test: ({ xp }) => xp >= 1000 },
  { id: "xp_2500", title: "المحترف", description: "جمع 2500 نقطة خبرة", icon: "🎖️", test: ({ xp }) => xp >= 2500 },
  { id: "xp_5000", title: "أسطورة البوابة", description: "جمع 5000 نقطة خبرة", icon: "👑", test: ({ xp }) => xp >= 5000 }
  ,{ id: "streak_3", title: "بداية الاستمرار", description: "3 أيام متتالية من النشاط التعليمي", icon: "🌱", test: ({ streakDays }) => streakDays >= 3 }
  ,{ id: "streak_14", title: "أسبوعان من الإنجاز", description: "14 يومًا متتالية من النشاط التعليمي", icon: "🌿", test: ({ streakDays }) => streakDays >= 14 }
  ,{ id: "streak_60", title: "ستون يومًا من الالتزام", description: "60 يومًا متتالية من النشاط التعليمي", icon: "🌳", test: ({ streakDays }) => streakDays >= 60 }
  ,{ id: "streak_100", title: "مئة يوم من التميز", description: "100 يوم متتالية من النشاط التعليمي", icon: "🏵️", test: ({ streakDays }) => streakDays >= 100 }
  ,{ id: "xp_10000", title: "خبير البوابة", description: "جمع 10,000 نقطة خبرة", icon: "💠", test: ({ xp }) => xp >= 10000 }
  ,{ id: "xp_25000", title: "نخبة التمريض", description: "جمع 25,000 نقطة خبرة", icon: "🏆", test: ({ xp }) => xp >= 25000 }
  ,{ id: "xp_50000", title: "قمة المعرفة", description: "جمع 50,000 نقطة خبرة", icon: "👑", test: ({ xp }) => xp >= 50000 }
  ,{ id: "xp_100000", title: "أسطورة المعرفة", description: "جمع 100,000 نقطة خبرة", icon: "🌟", test: ({ xp }) => xp >= 100000 }

];


export const XP_REWARDS = Object.freeze({
  correctReviewQuestion: 1,
  completedStudyActivity: 2,
  completedQuestionSet: 3,
  completedChapter: 8,
  completedSubject: 30,
  dailyMission: 3,
  weeklyMission: 20,
  monthlyMilestone: 50
});

export function getCurrentWeekKey(date = new Date(), timeZone = "Africa/Cairo") {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = type => Number(parts.find(p => p.type === type)?.value || 0);
  const d = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + "-W" + String(week).padStart(2, "0");
}

export function getLevel(value = 0) {
  const xp = Math.max(0, Number(value) || 0);
  const index = LEVELS.findIndex(level => xp >= level.min && xp <= level.max);
  const current = LEVELS[index < 0 ? LEVELS.length - 1 : index];
  const next = LEVELS[index + 1] || null;
  const progress = next ? Math.max(0, Math.min(100, ((xp - current.min) / (next.min - current.min)) * 100)) : 100;
  return { ...current, next, progress: Math.round(progress), remaining: next ? Math.max(0, next.min - xp) : 0 };
}

export function getExamXp(percentage = 0) {
  const score = Number(percentage) || 0;
  if (score >= 95) return 40;
  if (score >= 85) return 30;
  if (score >= 70) return 20;
  if (score >= 50) return 10;
  return 0;
}

export function getVerifiedStreak(transactions = [], timeZone = "Africa/Cairo") {
  const dateKey = value => {
    const parts = new Intl.DateTimeFormat("en", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
    const part = type => parts.find(item => item.type === type)?.value || "00";
    return part("year") + "-" + part("month") + "-" + part("day");
  };
  const verified = transactions.map(item => ({ item, date: item.createdAt?.toDate ? item.createdAt.toDate() : (typeof item.createdAt === "string" || typeof item.createdAt === "number" ? new Date(item.createdAt) : null) })).filter(x => ["exam", "challenge", "task", "study", "chapter", "subject", "simulation"].includes(x.item.sourceType) && x.date && !Number.isNaN(x.date.getTime()));
  const days = [...new Set(verified.map(x => dateKey(x.date)))].sort().reverse();
  if (!days.length) return 0;
  const today = dateKey(new Date());
  const yesterdayDate = new Date(today + "T00:00:00Z");
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  if (days[0] !== today && days[0] !== yesterday) return 0;
  let streak = 0;
  const expected = new Date(days[0] + "T00:00:00Z");
  for (const day of days) {
    if (day !== expected.toISOString().slice(0, 10)) break;
    streak += 1;
    expected.setUTCDate(expected.getUTCDate() - 1);
  }
  return streak;
}


// All-time best streak from the same verified learning activity records.
export function getBestVerifiedStreak(transactions = [], timeZone = "Africa/Cairo") {
  const dateKey = value => {
    const date = value?.toDate ? value.toDate() : (typeof value === "string" || typeof value === "number" ? new Date(value) : null);
    if (!date || Number.isNaN(date.getTime())) return null;
    const parts = new Intl.DateTimeFormat("en", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    const part = type => parts.find(item => item.type === type)?.value || "00";
    return part("year") + "-" + part("month") + "-" + part("day");
  };
  const days = [...new Set(transactions.filter(item => ["exam", "challenge", "task", "study", "chapter", "subject", "simulation"].includes(item.sourceType)).map(item => dateKey(item.createdAt)).filter(Boolean))].sort();
  let best = 0, run = 0, previous = null;
  for (const day of days) {
    const current = new Date(day + "T00:00:00Z");
    const expected = previous ? new Date(previous + "T00:00:00Z") : null;
    if (expected) expected.setUTCDate(expected.getUTCDate() + 1);
    run = expected && current.getTime() === expected.getTime() ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

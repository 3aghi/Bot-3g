/**
 * قواعد خالص پیشرفت ساقی‌پول (بدون وابستگی به دیتابیس) — مرجع Python: core.py / progression.py / retention.py.
 * ماژول‌های progression، missions، level_rewards و economy_live همه از همین‌جا می‌خوانند تا یک «منبع حقیقت» باشد.
 *
 * محتوا: منحنی XP، جدول قفل قابلیت‌ها، راهنمای قابلیت‌ها، پاداش ارتقای سطح، سقف‌های XP روزانه.
 * نکته: این فایل هیچ import ندارد؛ فقط ثابت و تابع خالص.
 */
export const MAX_LEVEL = 100;

// منحنی پایه (همان LEVEL_XP در core.py): سطح۲=۵، سطح۳=۱۲، بعد 5+(L-3)^1.55
export const LEVEL_XP = (() => {
  const a = [0, 5, 12];
  for (let level = 4; level <= MAX_LEVEL; level++) a[level - 1] = a[level - 2] + Math.round(5 + (level - 3) ** 1.55);
  return Object.freeze(a);
})();

// منحنی مقیاس‌شده (apply_level_xp_scale در economy_live.py): اکیداً صعودی، سطح ۱ = ۰
const _scaled = new Map();
export function scaledLevelXp(scale = 1) {
  const s = Number(scale);
  if (!Number.isFinite(s) || s === 1) return LEVEL_XP;
  const key = Math.round(Math.max(0.25, Math.min(10, s)) * 1000) / 1000;
  if (key === 1) return LEVEL_XP;
  if (_scaled.has(key)) return _scaled.get(key);
  const out = [0];
  for (let i = 1; i < MAX_LEVEL; i++) out[i] = Math.max(out[i - 1] + 1, Math.round(LEVEL_XP[i] * key));
  const frozen = Object.freeze(out);
  if (_scaled.size > 20) _scaled.clear();
  _scaled.set(key, frozen);
  return frozen;
}
export const levelForXpOn = (xp, curve = LEVEL_XP) => {
  const n = Math.max(0, Math.trunc(Number(xp) || 0)); let level = 1;
  for (let i = 2; i <= MAX_LEVEL; i++) { if (n < curve[i - 1]) break; level = i; }
  return level;
};

// ── قفل قابلیت‌ها ──
// تفاوت‌ها با Python (عمدی): Python در FEATURE_REGISTRY نهایی collection/mystery/tickets/global_event/league را ندارد
// (gate آن‌ها همیشه «unknown» می‌شد) ولی UNLOCK_LEVELS دارد؛ اینجا همه با سطح UNLOCK_LEVELS ثبت شده‌اند.
// shop در Python یک‌جا ۳ و جای دیگر ۴ بود؛ سطح ۳ (همان که به بازیکن گفته می‌شود) نگه داشته شد. union/city_vote وابسته به city (مثل Python).
export const FEATURE_REGISTRY = Object.freeze({
  life:{level:1,requires:[]}, saqi:{level:1,requires:[]}, daily:{level:1,requires:['life']},
  luck:{level:1,requires:['life']}, city:{level:1,requires:[]}, pet:{level:1,requires:['city']},
  games:{level:2,requires:[]}, minigame:{level:2,requires:['games']},
  daily_missions:{level:2,requires:['life']}, saqi_upgrade:{level:2,requires:['saqi']},
  bank:{level:3,requires:['city']}, friends:{level:3,requires:['city']}, shop:{level:3,requires:['city']},
  collection:{level:4,requires:['life']}, mystery:{level:4,requires:['life']},
  trade:{level:5,requires:['shop']}, tickets:{level:5,requires:['life']}, global_event:{level:5,requires:['life']},
  league:{level:6,requires:['games']}, advanced_pet:{level:7,requires:['pet']},
  crime:{level:8,requires:['life']}, club:{level:8,requires:['city']},
  factory:{level:10,requires:['city']}, union:{level:12,requires:['city']},
  city_vote:{level:12,requires:['city']}, empire:{level:15,requires:['city']},
  advanced_economy:{level:18,requires:['trade','factory']}
});
export const FEATURE_LABELS = Object.freeze({
  life:'👤 زندگی من',saqi:'🥃 ساقی',daily:'📅 ورود روزانه',luck:'🎰 شانس روزانه',
  games:'🎮 بازی‌ها',minigame:'⚡ مینی‌گیم',daily_missions:'🎯 مأموریت روزانه',
  saqi_upgrade:'⬆️ ارتقای ساقی',bank:'🏦 بانک',friends:'🤝 رفیق / تیم',
  city:'🏙️ شهر من',shop:'🏪 مغازه',collection:'🃏 کلکسیون',pet:'🐾 حیوانات',
  mystery:'📦 صندوق مرموز',tickets:'🎟️ بلیت',global_event:'🌎 رویداد سراسری',
  league:'🏅 لیگ',advanced_pet:'🐾 پت پیشرفته',crime:'🕶️ سیستم خلاف',
  club:'🥂 کلاب',factory:'🏭 کارخانه',union:'🤝 اتحادیه',
  city_vote:'🗳️ شورای شهر',empire:'👑 امپراتوری',advanced_economy:'📈 اقتصاد پیشرفته',
  trade:'🔄 تجارت'
});
// راهنمای «کجا و با چه دستوری» (FEATURE_GUIDE در Python) — فقط دستورهایی که در نسخهٔ JS واقعاً وجود دارند؛ بقیه «از منو».
export const FEATURE_GUIDE = Object.freeze({
  life:{command:'خانه',location:'منوی اصلی',description:'مرکز وضعیت و کارهای روزانهٔ خانه.'},
  saqi:{command:'ساقی',location:'پنل ساقی',description:'هستهٔ درآمد غیرفعال تو؛ غذا بده و درآمد را برداشت کن.'},
  daily:{command:'روزانه',location:'منوی اصلی',description:'پاداش ورود روزانه و استریک.'},
  luck:{command:'شانس',location:'جایزه‌ها',description:'یک چرخش شانس در هر روز.'},
  city:{command:'شهر',location:'منوی اصلی',description:'ساختمان‌ها و امکانات شهری.'},
  pet:{command:'پت',location:'حیوانات',description:'نگهداری حیوانات و گرفتن سکهٔ آن‌ها.'},
  games:{command:'بازی‌ها',location:'منوی اصلی',description:'بازی‌های دونفره و گروهی.'},
  minigame:{command:'مینی‌گیم',location:'جایزه‌ها',description:'بازی کوتاه برای XP و جایزه.'},
  daily_missions:{command:'ماموریت',location:'منوی اصلی',description:'۳۰ مأموریت روزانه با جایزه.'},
  saqi_upgrade:{command:'ساقی',location:'پنل ساقی',description:'ارتقای قدرت، سرعت، کیفیت و شکم.'},
  bank:{command:'بانک',location:'منوی اصلی',description:'سپرده، برداشت و سود روزانه (با سقف).'},
  friends:{command:'رابطه',location:'منوی اصلی',description:'تعامل اجتماعی و رابطه.'},
  shop:{command:'کیف',location:'اسلحه‌فروشی/داروخانه',description:'خرید و استفاده از آیتم‌ها.'},
  collection:{command:'کلکسیون',location:'جایزه‌ها',description:'جمع کردن کارت و آیتم.'},
  mystery:{command:'صندوق',location:'جایزه‌ها',description:'باز کردن صندوق‌های جایزه.'},
  trade:{command:'بازار',location:'بازار',description:'خرید و فروش بین بازیکنان.'},
  tickets:{command:'بلیت',location:'جایزه‌ها',description:'بلیت و قرعه‌کشی هفتگی.'},
  global_event:{command:'رویداد',location:'جایزه‌ها',description:'رویداد مشترک همهٔ بازیکن‌ها.'},
  league:{command:'لیگ',location:'جایزه‌ها',description:'رقابت ماهانهٔ بازیکن‌ها.'},
  advanced_pet:{command:'پت',location:'حیوانات',description:'مهارت‌ها و پاداش‌های پیشرفتهٔ حیوانات.'},
  crime:{command:'خلاف',location:'جایزه‌ها',description:'ریسک و پاداش؛ ممکن است جریمه شوی.'},
  club:{command:'ملک',location:'املاک',description:'ملک و درآمد اجاره.'},
  factory:{command:'کارخانه',location:'منوی اصلی',description:'تولید و درآمد صنعتی.'},
  union:{command:'اتحاد',location:'اتحادها',description:'ساخت یا پیوستن به اتحاد.'},
  city_vote:{command:'شورا',location:'جایزه‌ها',description:'رأی‌گیری شهری.'},
  empire:{command:'از منو',location:'—',description:'امپراتوری هنوز از Python منتقل نشده است.'},
  advanced_economy:{command:'اقتصاد',location:'اقتصاد',description:'وضعیت اقتصاد، سقف‌ها و قوانین سود.'}
});
// قابلیت‌های حیوانات که با سطح باز می‌شوند (pet_caps در retention.py)
export const PET_CAPS = Object.freeze({2:'استخراج کوین و XP حیوانات',4:'کلکسیون و مراحل ظاهری حیوانات',6:'مهارت‌های پیشرفتهٔ حیوانات',8:'رویدادهای رقابتی حیوانات'});

// سطح‌های تغییر‌یافتهٔ مالک (settings → economy_live)؛ فقط «حداقل سطح» جایگزین می‌شود. featureGate همگام می‌ماند.
let _overrides = {};
export function setLevelOverrides(map) {
  const out = {};
  for (const [k, v] of Object.entries(map || {})) { const n = Math.trunc(Number(v)); if (FEATURE_REGISTRY[k] && n >= 1 && n <= MAX_LEVEL) out[k] = n; }
  _overrides = out;
}
export const getLevelOverrides = () => ({ ..._overrides });
export const requiredLevel = key => (_overrides[key] ?? FEATURE_REGISTRY[key]?.level);

export function featureGate(levelOrUser, key) {
  const user = typeof levelOrUser === 'object' && levelOrUser ? levelOrUser : { level: Number(levelOrUser) || 1 };
  const row = FEATURE_REGISTRY[key];
  if (!row) return { ok: false, kind: 'unknown', message: 'این قابلیت هنوز در فهرست امکانات ثبت نشده است.' };
  const level = Math.max(1, Number(user.level) || 1), need = requiredLevel(key);
  if (level < need) return { ok: false, kind: 'level', required: need, message: `این قابلیت در سطح ${need} باز می‌شود. سطح فعلی تو ${level} است.` };
  for (const dep of row.requires) { const d = requiredLevel(dep); if (d != null && level < d) return { ok: false, kind: 'dependency', required: d, message: `ابتدا ${FEATURE_LABELS[dep] || dep} را باز کن (سطح ${d}).` }; }
  return { ok: true, kind: 'unlocked', message: '' };
}
export const unlockedFeatures = user => Object.keys(FEATURE_REGISTRY).filter(k => featureGate(user, k).ok);
// قابلیت‌هایی که با گذر از old به new تازه باز شده‌اند (سطح مؤثر هر قابلیت = max(سطح خودش، سطح وابستگی‌ها))
export function effectiveLevel(key, seen = new Set()) {
  const row = FEATURE_REGISTRY[key]; if (!row || seen.has(key)) return 1; seen.add(key);
  return Math.max(requiredLevel(key), ...row.requires.map(d => effectiveLevel(d, seen)));
}
export function newlyUnlocked(oldLevel, newLevel) {
  return Object.keys(FEATURE_REGISTRY).map(key => ({ key, level: effectiveLevel(key) }))
    .filter(x => x.level > oldLevel && x.level <= newLevel)
    .sort((a, b) => a.level - b.level || (FEATURE_LABELS[a.key] || a.key).localeCompare(FEATURE_LABELS[b.key] || b.key));
}
export function nextUnlocks(user, limit = 5) {
  const level = Math.max(1, Number(user.level) || 1);
  return Object.keys(FEATURE_REGISTRY).map(key => ({ key, label: FEATURE_LABELS[key] || key, level: effectiveLevel(key), requires: FEATURE_REGISTRY[key].requires }))
    .filter(x => x.level > level).sort((a, b) => a.level - b.level || a.label.localeCompare(b.label)).slice(0, Math.max(1, limit));
}

// ── پاداش ارتقای سطح ──
// Python: پول هر سطح جدید = 20 + 5×سطح، الماس ۱ عدد در هر سطح مضرب ۵. (get_level_up_reward_bundle)
// افزودهٔ JS (قابل‌خاموش با تنظیم مالک): بلیت/صندوق/الماس اضافه در milestoneهای ۵/۱۰/۲۵/۵۰/۱۰۰ — Python چنین چیزی نداشت.
export const LEVEL_MILESTONES = Object.freeze({
  5:{tickets:1}, 10:{tickets:2,chests:1}, 25:{tickets:3,chests:1,diamonds:2},
  50:{tickets:5,chests:2,diamonds:5}, 100:{tickets:10,chests:3,diamonds:10}
});
export function levelRewardFor(level) {
  const L = Math.trunc(Number(level) || 0), m = LEVEL_MILESTONES[L] || {};
  return { money: 20 + 5 * L, diamonds: (L % 5 === 0 ? 1 : 0) + (m.diamonds || 0), tickets: m.tickets || 0, chests: m.chests || 0 };
}
export function levelRewardBundle(oldLevel, newLevel, { moneyMult = 1, milestones = true } = {}) {
  const from = Math.max(1, Math.trunc(Number(oldLevel) || 1)), to = Math.max(from, Math.min(MAX_LEVEL, Math.trunc(Number(newLevel) || 1)));
  const b = { money: 0, diamonds: 0, tickets: 0, chests: 0 };
  for (let L = from + 1; L <= to; L++) {
    const r = levelRewardFor(L);
    b.money += r.money; b.diamonds += r.diamonds;
    if (milestones) { b.tickets += r.tickets; b.chests += r.chests; }
    else b.diamonds -= (LEVEL_MILESTONES[L]?.diamonds || 0);
  }
  b.money = Math.max(0, Math.round(b.money * Math.max(0, Number(moneyMult) || 0)));
  return b;
}

// ── سقف XP روزانه (ضد فارمینگ) ──
// جمع روزانه (قابل‌تنظیم) و سقف هر منبع؛ منبع ناشناس سقف پیش‌فرض دارد. اگر مالک سقف کل را عوض کند، سقف منبع‌ها هم متناسب می‌شود.
export const XP_DAILY_CAP_DEFAULT = 400;
export const XP_EVENT_CAP_DEFAULT = 60;
export const XP_EVENT_CAPS = Object.freeze({
  daily_login:10, daily_luck:20, mystery_chest:30, work:60, saqi_collect:20, farm_harvest:60, farm_sell:10, factory_collect:10,
  home_chore:20, transfer:5, game_finish:60, dice_play:20, multiplayer_win:40, social:30, pet_action:20, city_open:5,
  mission:150, xp:0, diamonds_earned:0
});
export const xpEventCap = (event, totalCap) => {
  if (!totalCap || totalCap <= 0) return 0; // ۰ = بدون سقف
  const base = XP_EVENT_CAPS[event] ?? XP_EVENT_CAP_DEFAULT;
  return base === 0 ? 0 : Math.max(1, Math.round(base * totalCap / XP_DAILY_CAP_DEFAULT));
};

// مزرعهٔ ساقی‌پول: هر زمین یک دکمه است و پنل خودش را باز می‌کند (کاشت، آبیاری، برداشت). همه‌چیز با دکمه، داخل گروه.
import { all, get, run, now, esc, btn, kb, panel, edit, answer, kvGet, kvSet } from './kit.js';
import { recordActivity } from './progression.js';
import { auditLedger } from './economy.js';

// [نماد، نام، قیمت بذر، ثانیهٔ رشد، قیمت فروش، سطح لازم]
export const CROPS = {
  wheat: ['🌾', 'گندم', 10, 300, 14, 1], carrot: ['🥕', 'هویج', 20, 600, 30, 1], corn: ['🌽', 'ذرت', 40, 1200, 62, 2],
  tomato: ['🍅', 'گوجه', 70, 2400, 110, 3], berry: ['🍓', 'توت‌فرنگی', 120, 3600, 190, 4], melon: ['🍉', 'هندوانه', 250, 7200, 400, 6],
};
const START_LAND = 4, MAX_LAND = 12, COLS = 3;
const lvOf = xp => 1 + Math.floor(Math.sqrt(xp / 15));
const barnCap = lv => 30 + 10 * lv;
const landCost = n => 150 * 2 ** (n - START_LAND);
const dur = s => (s >= 3600 ? `${Math.floor(s / 3600)}س ${Math.floor(s % 3600 / 60)}د` : s >= 60 ? `${Math.ceil(s / 60)}د` : `${Math.max(1, s)}ث`);
const fresh = () => ({ land: START_LAND, plots: Array(START_LAND).fill(null), barn: {}, xp: 0 });
const barnN = f => Object.values(f.barn).reduce((a, b) => a + b, 0);
const spend = async (uid, n) => {const ok=(await all('UPDATE users SET money=money-:n WHERE id=:i AND money>=:n RETURNING id',{i:uid,n})).length===1;if(ok)await auditLedger(uid,'money',-n,'farm_seed_or_land');return ok;};
const earn = async (uid,n) => {const rows=await all('UPDATE users SET money=money+:n WHERE id=:i RETURNING id',{i:uid,n});if(rows.length)await auditLedger(uid,'money',n,'farm_sell');return rows.length>0;};

// هر کاربر هم‌زمان فقط یک تغییر روی مزرعه‌اش دارد (دوبار زدن دکمه نباید دوبار حساب شود)
async function withFarm(uid, fn) {
  const t = now(), lk = `flk:${uid}`;
  if (!(await all("INSERT INTO kv(k,v,until) VALUES(:k,'1',:u) ON CONFLICT(k) DO UPDATE SET until=:u WHERE kv.until<:n RETURNING k", { k: lk, u: t + 6, n: t })).length) return { busy: true };
  try {
    const f = (await kvGet(`farm:${uid}`)) || fresh();
    while (f.plots.length < f.land) f.plots.push(null);
    const r = await fn(f);
    await kvSet(`farm:${uid}`, f, 0);
    return r || {};
  } finally { await run('DELETE FROM kv WHERE k=:k', { k: lk }); }
}

export async function farmScreen(uid, name, note = '') {
  const f = (await kvGet(`farm:${uid}`)) || fresh(), u = await get('SELECT money FROM users WHERE id=:i', { i: uid }), t = now(), lv = lvOf(f.xp);
  const cb = a => `f:${uid}:${a}`, rows = [];
  const cells = f.plots.slice(0, f.land).map((p, i) => {
    if (!p) return btn('🟫 خالی', cb(`p${i}`), '');
    const c = CROPS[p.c];
    return p.e <= t ? btn(`${c[0]} آماده ✅`, cb(`h${i}`), 'success') : btn(`${c[0]} ${dur(p.e - t)}`, cb(`p${i}`), '');
  });
  if (f.land < MAX_LAND) cells.push(btn(`🔒 ${landCost(f.land)}`, cb('land'), ''));
  for (let i = 0; i < cells.length; i += COLS) rows.push(cells.slice(i, i + COLS));
  const ripe = f.plots.filter(p => p && p.e <= t).length;
  rows.push([btn('🧺 انبار و فروش', cb('barn'), 'success'), btn(ripe ? `🧺 برداشت همه (${ripe})` : '🔄 تازه‌سازی', cb(ripe ? 'ha' : 'farm'), ripe ? 'success' : '')]);
  rows.push([btn('🏠 منو', `q:${uid}:menu`, '')]);
  const need = (lv ** 2 - 1) * 15, next = ((lv + 1) ** 2 - 1) * 15;
  return [panel(`🌾 مزرعهٔ ${esc(name)}`, [`⭐ سطح ${lv} (${f.xp - need}/${next - need})  ·  💵 ${u ? u.money : 0}`, `🧺 انبار ${barnN(f)}/${barnCap(lv)}`, note || 'روی هر زمین بزن؛ زمین خالی = کاشت.']), kb(...rows)];
}

export async function farmCallback(q) {
  const [, owner, act, x] = String(q.data || '').split(':'), uid = Number(owner);
  if (uid !== q.from.id) return void await answer(q, 'این مزرعه مال تو نیست. برای مزرعهٔ خودت «مزرعه» بنویس.', true);
  const name = String(q.from.first_name || '').slice(0, 40), cb = a => `f:${uid}:${a}`, t = now();
  await run('INSERT INTO users(id,name,calc) VALUES(:i,:n,:t) ON CONFLICT(id) DO UPDATE SET name=:n', { i: uid, n: name, t });
  let note = '', screen = null;
  const r = await withFarm(uid, async f => {
    const i = /^[phwsx]\d+$/.test(act) ? Number(act.slice(1)) : -1, p = i >= 0 ? f.plots[i] : null, lv = lvOf(f.xp);
    const harvest = idx => {
      const pl = f.plots[idx], c = CROPS[pl.c];
      if (barnN(f) >= barnCap(lv)) return false;
      f.plots[idx] = null; f.barn[pl.c] = (f.barn[pl.c] || 0) + 1;
      f.xp += Math.round(c[2] / 4) + 2; return c;
    };
    if (act === 'p' + i && i >= 0) {
      if (i >= f.land) return;
      if (!p) { // انتخاب محصول
        const rows = Object.entries(CROPS).map(([k, c]) => [btn(c[5] > lv ? `🔒 ${c[1]} (سطح ${c[5]})` : `${c[0]} ${c[1]} — ${c[2]} · ${dur(c[3])} · فروش ${c[4]}`, cb(c[5] > lv ? 'farm' : `s${i}:${k}`), '')]);
        screen = [panel('🌱 چه چیزی بکاریم؟', ['قیمت بذر · زمان رشد · قیمت فروش']), kb(...rows, [btn('⬅️ برگشت', cb('farm'), '')])]; return;
      }
      const c = CROPS[p.c], left = p.e - t;
      if (left <= 0) { const h = harvest(i); note = h ? `${h[0]} برداشت شد.` : '🧺 انبار پر است؛ اول بفروش.'; return; }
      screen = [panel(`${c[0]} ${c[1]}`, [`⏳ ${dur(left)} تا رسیدن`, `💰 ارزش فروش: ${c[4]}`, p.w ? '💧 آبیاری شده (۲۵٪ سریع‌تر)' : '💧 با آبیاری ۲۵٪ زمان باقی‌مانده کم می‌شود.']), kb(p.w ? [] : [btn('💧 آبیاری', cb(`w${i}`), 'success')], [btn('⬅️ برگشت', cb('farm'), '')])]; return;
    }
    if (act === 'farm') return;
    if (act.startsWith('s') && i >= 0 && x) {
      const c = CROPS[x]; if (!c || i >= f.land) return; if (p) { note = 'این زمین پر است.'; return; }
      if (c[5] > lv) { note = `این محصول از سطح ${c[5]} باز می‌شود.`; return; }
      if (!await spend(uid, c[2])) { note = `برای بذر ${c[1]} ${c[2]} پول لازم است.`; return; }
      f.plots[i] = { c: x, e: t + c[3], w: 0 }; note = `${c[0]} کاشته شد؛ ${dur(c[3])} دیگر می‌رسد.`; return;
    }
    if (act.startsWith('w') && i >= 0) {
      if (!p || p.w || p.e <= t) { note = 'آبیاری لازم نیست.'; return; }
      p.w = 1; p.e = t + Math.ceil((p.e - t) * 0.75); note = '💧 آبیاری شد؛ زودتر می‌رسد.'; return;
    }
    if (act.startsWith('h') && i >= 0) {
      if (!p || p.e > t) { note = 'هنوز نرسیده.'; return; }
      const h = harvest(i); if (h) await recordActivity(uid,'farm_harvest',1,5); note = h ? `${h[0]} برداشت شد (+${Math.round(h[2] / 4) + 2} تجربه مزرعه · ⭐ +5 XP).` : '🧺 انبار پر است؛ اول بفروش.'; return;
    }
    if (act === 'ha') {
      let n = 0; for (let k = 0; k < f.plots.length; k++) if (f.plots[k] && f.plots[k].e <= t && harvest(k)) n++;
      if (n) await recordActivity(uid,'farm_harvest',n,5*n); note = n ? `🧺 ${n} محصول برداشت شد · ⭐ +${5*n} XP.` : 'چیزی برای برداشت نیست یا انبار پر است.'; return;
    }
    if (act === 'land') {
      if (f.land >= MAX_LAND) { note = 'بیشتر از این زمین نمی‌شود.'; return; }
      const cost = landCost(f.land);
      if (!await spend(uid, cost)) { note = `برای زمین تازه ${cost} پول لازم است.`; return; }
      f.land++; f.plots.push(null); note = '🟫 یک زمین تازه خریدی!'; return;
    }
    if (act === 'barn' || act === 'sell') {
      let total = 0, n = 0;
      if (act === 'sell') { for (const [k, c] of Object.entries(f.barn)) { total += c * CROPS[k][4]; n += c; } f.barn = {}; if (total) { await earn(uid,total); await recordActivity(uid,'farm_sell',n,1); } note = total ? `🏪 ${n} محصول فروخته شد: +${total} پول.` : 'انبار خالی است.'; return; }
      const lines = Object.entries(f.barn).filter(([, c]) => c > 0).map(([k, c]) => `${CROPS[k][0]} ${CROPS[k][1]} × ${c} = ${c * CROPS[k][4]}`);
      const sum = Object.entries(f.barn).reduce((a, [k, c]) => a + c * CROPS[k][4], 0);
      screen = [panel('🧺 انبار', [...(lines.length ? lines : ['خالی است.']), ...(sum ? [`جمع: ${sum} پول`] : [])]), kb(sum ? [btn(`🏪 فروش همه (+${sum})`, cb('sell'), 'success')] : [], [btn('⬅️ مزرعه', cb('farm'), '')])];
    }
  });
  if (r.busy) return void await answer(q, 'یک لحظه…');
  await answer(q, screen ? '' : note.slice(0, 190));
  const [tx, k] = screen || await farmScreen(uid, name, act === 'sell' ? note : '');
  await edit(q, tx, k);
}

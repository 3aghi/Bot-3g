/* ───── v30: کاور بازی‌ها، جوین اجباری، بازی با لینک ───── */
const COVER={
 duel:'<svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice"><defs><pattern id="cg1" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="var(--cv1)"/><rect width="15" height="15" fill="var(--cv2)"/><rect x="15" y="15" width="15" height="15" fill="var(--cv2)"/></pattern><radialGradient id="cgf"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#ffe27a"/><stop offset=".75" stop-color="#ff7a2a"/><stop offset="1" stop-color="#ff3c14" stop-opacity="0"/></radialGradient><linearGradient id="cgc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc766"/><stop offset="1" stop-color="#e0702a"/></linearGradient></defs>'+
  '<rect width="320" height="150" fill="url(#cg1)"/>'+
  '<g fill="#5a6a98" stroke="#2f3a63" stroke-width="2"><rect x="30" y="30" width="30" height="30" rx="5"/><rect x="90" y="30" width="30" height="30" rx="5"/><rect x="210" y="90" width="30" height="30" rx="5"/><rect x="270" y="90" width="30" height="30" rx="5"/><rect x="150" y="60" width="30" height="30" rx="5"/></g>'+
  '<g stroke="#8a3f12" stroke-width="2"><rect x="60" y="90" width="30" height="30" rx="6" fill="url(#cgc)"/><rect x="240" y="30" width="30" height="30" rx="6" fill="url(#cgc)"/><rect x="120" y="120" width="30" height="30" rx="6" fill="url(#cgc)"/></g>'+
  '<g fill="#fff6e1" font-family="system-ui" font-weight="900" font-size="15" text-anchor="middle"><text x="75" y="111">3</text><text x="255" y="51">3</text><text x="135" y="141">3</text></g>'+
  '<g><rect x="108" y="66" width="108" height="18" rx="9" fill="url(#cgf)" opacity=".95"/><rect x="153" y="21" width="18" height="108" rx="9" fill="url(#cgf)" opacity=".95"/><circle cx="162" cy="75" r="20" fill="url(#cgf)"/></g>'+
  '<circle cx="162" cy="75" r="11" fill="#1a2140" stroke="#ffb347" stroke-width="3"/><path d="M168 66l7-7" stroke="#ffb347" stroke-width="3" stroke-linecap="round"/><circle cx="177" cy="57" r="3.500" fill="#fff"/>'+
  '<g><circle cx="45" cy="105" r="13" fill="#3ee0ff" stroke="#0a8fb5" stroke-width="2"/><rect x="35" y="99" width="20" height="10" rx="5" fill="#0b1330"/><circle cx="41" cy="104" r="2.200" fill="#9ff3ff"/><circle cx="49" cy="104" r="2.200" fill="#9ff3ff"/></g>'+
  '<g><circle cx="285" cy="45" r="13" fill="#ff5fb0" stroke="#b5266e" stroke-width="2"/><rect x="275" y="39" width="20" height="10" rx="5" fill="#0b1330"/><circle cx="281" cy="44" r="2.200" fill="#ffd0ea"/><circle cx="289" cy="44" r="2.200" fill="#ffd0ea"/></g></svg>',
 tank:'<svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice"><defs><pattern id="cg2" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="var(--cv1)"/><path d="M0 .5H30M.5 0V30" stroke="var(--cv2)" stroke-width="1"/></pattern><linearGradient id="cgb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcf70"/><stop offset="1" stop-color="#d9631f"/></linearGradient><radialGradient id="cgx"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffd54a"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient></defs>'+
  '<rect width="320" height="150" fill="url(#cg2)"/>'+
  '<g stroke="#7a2f08" stroke-width="2"><rect x="120" y="0" width="30" height="30" rx="4" fill="url(#cgb)"/><rect x="150" y="0" width="30" height="30" rx="4" fill="url(#cgb)"/><rect x="120" y="120" width="30" height="30" rx="4" fill="url(#cgb)"/><rect x="180" y="120" width="30" height="30" rx="4" fill="url(#cgb)"/></g>'+
  '<g fill="#7a89ad" stroke="#38456c" stroke-width="2"><rect x="0" y="60" width="30" height="30" rx="3"/><rect x="290" y="60" width="30" height="30" rx="3"/><rect x="150" y="60" width="30" height="30" rx="3"/></g>'+
  '<g transform="translate(55,100)"><rect x="-30" y="-24" width="60" height="12" rx="6" fill="#1b2236"/><rect x="-30" y="12" width="60" height="12" rx="6" fill="#1b2236"/><rect x="-24" y="-16" width="48" height="32" rx="8" fill="#3ee0ff" stroke="#0b86a8" stroke-width="2"/><circle cx="-2" cy="0" r="11" fill="#bff6ff" stroke="#0b86a8" stroke-width="2"/><rect x="4" y="-4" width="38" height="8" rx="3" fill="#0b86a8"/></g>'+
  '<g transform="translate(265,50) scale(-1,1)"><rect x="-30" y="-24" width="60" height="12" rx="6" fill="#1b2236"/><rect x="-30" y="12" width="60" height="12" rx="6" fill="#1b2236"/><rect x="-24" y="-16" width="48" height="32" rx="8" fill="#ff5fb0" stroke="#a62468" stroke-width="2"/><circle cx="-2" cy="0" r="11" fill="#ffd0ea" stroke="#a62468" stroke-width="2"/><rect x="4" y="-4" width="38" height="8" rx="3" fill="#a62468"/></g>'+
  '<path d="M104 98H166" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/><circle cx="170" cy="98" r="5" fill="#fff"/><path d="M214 52H236" stroke="#ffb38a" stroke-width="4" stroke-linecap="round"/><circle cx="190" cy="140" r="18" fill="url(#cgx)"/></svg>',
 chess:'<svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice"><defs><pattern id="cg3" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="var(--cv1)"/><rect width="20" height="20" fill="var(--cv2)"/><rect x="20" y="20" width="20" height="20" fill="var(--cv2)"/></pattern><linearGradient id="cgG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".55" stop-color="#e0a21b"/><stop offset="1" stop-color="#8f5a00"/></linearGradient><linearGradient id="cgW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#aebddc"/></linearGradient></defs>'+
  '<rect width="320" height="150" fill="url(#cg3)"/>'+
  '<g transform="translate(95,20) scale(2.1)" stroke="#4a2f00" stroke-width="1.5" stroke-linejoin="round" fill="url(#cgG)"><path d="M12.500 33c-2-8.500 2-13.500 10-15.500 8 2 12 7 10 15.500z"/><path d="M22.500 5v11M18 9h9" fill="none"/><rect x="10.500" y="33" width="24" height="4.500" rx="2"/></g>'+
  '<g transform="translate(185,28) scale(2)" stroke="#1c2a55" stroke-width="1.5" stroke-linejoin="round" fill="url(#cgW)"><path d="M13 33c.8-9 3.500-13 8-16.500l-3-3.500 5-4c7 .8 12 6 12 14.500V33z"/><circle cx="24.500" cy="14.500" r="1.300" fill="#1c2a55" stroke="none"/><rect x="11" y="33" width="24" height="4.500" rx="2"/></g>'+
  '<g transform="translate(14,48) scale(1.4)" stroke="#4a2f00" stroke-width="1.5" stroke-linejoin="round" fill="url(#cgG)"><circle cx="22.500" cy="13" r="5.600"/><path d="M15.500 33c0-6.500 3.200-9 7-11 3.800 2 7 4.500 7 11z"/><rect x="11.500" y="33" width="22" height="4.500" rx="2"/></g>'+
  '<g transform="translate(262,60) scale(1.4)" stroke="#1c2a55" stroke-width="1.5" stroke-linejoin="round" fill="url(#cgW)"><circle cx="22.500" cy="13" r="5.600"/><path d="M15.500 33c0-6.500 3.200-9 7-11 3.800 2 7 4.500 7 11z"/><rect x="11.500" y="33" width="22" height="4.500" rx="2"/></g></svg>'};
const COVER_IMG={duel:"bomb",tank:"tank",chess:"chess",crash:"crash"};
function coverHTML(g,title){const im=COVER_IMG[g];
 if(!im)return '<div class="cover cv-'+g+'">'+(COVER[g]||"")+'<div class="cvt"><b>'+title+'</b></div></div>';
 return '<div class="cover cover-img cv-'+g+'">'+(COVER[g]||"")+'<img src="/games/'+im+'.jpg" alt="'+esc(title)+'" loading="lazy" decoding="async" onerror="this.remove()"></div>'}

/* ───── جوین اجباری ───── */
function vGate(gt){const ch=gt.channels||[];let h=hero("سرگرمی","برای ورود چند شرط ساده داریم",false,"gamepad");
 h+='<div class="card" style="margin-top:14px">';
 ch.forEach(c=>{h+='<div class="row"><span class="gk '+(c.joined?"ok":"no")+'">'+I(c.joined?"check-c":"x-c")+'عضو کانال '+esc(c.ref.startsWith("@")?c.ref:"اجباری")+'</span>'+(c.joined?'':'<button class="btn sm" data-a="gateOpen" data-v="'+esc(c.url||"")+'">'+I("link")+'عضو شو</button>')+'</div>'});
 if(gt.tag)h+='<div class="row"><span class="gk '+(gt.tag_ok?"ok":"no")+'">'+I(gt.tag_ok?"check-c":"x-c")+'تگ <b dir="ltr">'+esc(gt.tag)+'</b> در نام</span></div>';
 if(gt.tag&&!gt.tag_ok)h+='<small class="muted" style="display:block;margin:8px 0">تلگرام ← تنظیمات ← ویرایش پروفایل ← در «نام» یا «نام خانوادگی» عبارت <b dir="ltr">'+esc(gt.tag)+'</b> را اضافه کن. بعد دکمهٔ «بررسی دوباره» را بزن.</small>';
 h+='<button class="btn full" style="margin-top:10px" data-a="gateCheck">'+I("refresh")+'بررسی دوباره</button></div>';
 return h+'<div class="brandline">'+I("brand")+'<span>3aghi Games</span></div>'}
Object.assign(ACT,{
 gateOpen:v=>{if(!v)return;try{if(tg&&tg.openTelegramLink&&v.indexOf("t.me")>=0)tg.openTelegramLink(v);else window.open(v,"_blank")}catch(e){window.open(v,"_blank")}},
 gateCheck:(v,b)=>run(b,async()=>{const l=await api("/api/mini/pvp/lobby?force=1");S.pvl=l;S.fun=null;S._lfunh=0;if(S.chal&&S.chal.code){const r=await api("/api/mini/pvp/link/"+S.chal.code);S.chal={code:S.chal.code,found:r.found,info:r.info,gate:r.gate,bal:r.bal}}if(l.gate&&!l.gate.ok)toast("هنوز شرط‌ها کامل نیست",1);else toast("خوش آمدی!");render()})});
function gateBlocked(){const gt=S.pvl&&S.pvl.gate;return gt&&!gt.ok?gt:null}

/* ───── بازی با لینک ───── */
function chalLink(code){const mu=(S.me&&S.me.mother_username)||"";return mu?"https://t.me/"+mu+"?start=ch_"+code:""}
S.lk=S.lk||{cur:"stars",amt:""};
function vLinkMake(st,g){const sy=st.sys||{};if(!sy.link_on)return"";const lk=S.lk,mn=(sy.link_min||{})[lk.cur];const amt=lk.amt||"";const a=Number(amt)||0;
 const potv=a?a*2:0,tax=sy.link_tax||0;
 return '<div class="card" style="margin-top:12px"><b>'+I("link")+' بازی با لینک (شرط را خودت تعیین کن)</b>'+
  '<small class="muted" style="display:block;margin:8px 0">مبلغ ورودی را خودت می‌گذاری؛ لینک را برای دوستت بفرست. هر کس لینک را باز کند و موجودی داشته باشد با همین شرط وارد می‌شود. برنده کل جایزه را (منهای مالیات '+fa(tax)+'٪) می‌برد.</small>'+
  '<div class="chips" style="margin-bottom:8px">'+["stars","ton"].map(c=>'<button class="chip '+(lk.cur===c?"on":"")+'" data-a="lkCur" data-v="'+c+'">'+CUR_IC(c)+CN[c]+'</button>').join("")+'</div>'+
  '<div class="field"><label>مبلغ ورودی هر نفر — حداقل '+fa((sy.link_min||{})[lk.cur]||"")+' '+CN[lk.cur]+'</label><input id="lk_amt" inputmode="decimal" value="'+esc(amt)+'" placeholder="'+esc((sy.link_min||{})[lk.cur]||"")+'"></div>'+
  (a?'<small class="muted" style="display:block;margin-bottom:8px">جایزهٔ برنده ≈ '+fa(+(potv*(1-tax/100)).toFixed(4))+' '+CN[lk.cur]+'</small>':'')+
  '<button class="btn full" data-a="lkMake">'+I("link")+'ساخت بازی و گرفتن لینک</button></div>'}
function vLinkWait(g,m){const link=chalLink(m.code);
 return pvTop(g)+'<div class="card" style="text-align:center;padding:22px"><div class="spin" style="margin:0 auto 12px"></div><b>منتظر دوستت هستی…</b>'+
  '<small class="muted" style="display:block;margin:8px 0">ورودی: <b>'+fa(m.stake)+' '+CN[m.cur]+'</b> از کیفت کم شد. لینک زیر را بفرست؛ می‌توانی مینی‌اپ را ببندی و در تلگرام چت کنی، بازی روی سرور می‌ماند. اگر کسی نیاید تا '+fa(Math.ceil(m.left/60))+' دقیقهٔ دیگر ورودی خودکار برمی‌گردد.</small>'+
  (link?'<div class="codebox">'+esc(link)+'</div><div class="flex" style="margin-top:12px;justify-content:center"><button class="btn sm" data-a="copyv" data-v="'+esc(link)+'">'+I("copy")+'کپی</button><button class="btn sm" data-a="lkShare" data-v="'+esc(link)+'">'+I("share")+'ارسال در تلگرام</button></div>':note("لینک ساخته نشد؛ نام کاربری ربات مادر در دسترس نیست.",1))+
  '<button class="btn sm ghost" style="margin-top:14px" data-a="pvCancel">'+I("undo")+'لغو و بازگشت ورودی</button></div>'}
function vChal(){const c=S.chal;if(!c||c.loading)return hero("دعوت به بازی","در حال بررسی…",false,"gamepad")+skel(2);
 const gt=c.gate;if(gt&&!gt.ok)return vGate(gt);
 if(!c.found)return hero("دعوت به بازی","",false,"gamepad")+'<div class="card">'+empty("gamepad","این بازی دیگر وجود ندارد؛ شاید لغو شده، شروع شده یا منقضی شده باشد.")+'<button class="btn full" data-a="chalHome">بازی‌های دیگر</button></div>';
 const i=c.info,m=PV_META[i.game],need=i.cur==="ton"?Math.round(parseFloat(i.stake)*1e9):Number(i.stake),ok=((c.bal||{})[i.cur]||0)>=need;
 return hero(m.t,"دعوت از طرف "+esc(i.creator),false,m.ic)+'<div class="card" style="margin-top:14px"><div class="row"><span>ورودی هر نفر</span><b class="pc">'+CUR_IC(i.cur)+fa(i.stake)+'</b></div><div class="row"><span>جایزهٔ برنده</span><b class="pc">'+CUR_IC(i.cur)+fa(i.prize)+'</b></div><div class="row"><span>مالیات</span><b>'+fa(i.tax)+'٪</b></div>'+
  '<small class="muted" style="display:block;margin:10px 0">با قبول، ورودی از کیف پولت کم می‌شود. مساوی = بازگشت ورودی.</small><button class="btn full" data-a="chalJoin"'+(ok?"":" disabled")+'>'+I(m.ic)+'قبول و ورود'+(ok?"":" (موجودی کم است)")+'</button></div>'}
Object.assign(ACT,{
 lkCur:v=>{S.lk.amt=fv("lk_amt")||S.lk.amt;S.lk.cur=v;S.lk.amt="";render()},
 lkMake:(v,b)=>run(b,async()=>{S.lk.amt=fv("lk_amt");const r=await api("/api/mini/pvp/"+S.game+"/link",{cur:S.lk.cur,amount:S.lk.amt});S.pvAck[S.game]=null;pvApply(S.game,r.state);pvEnsure();pvKick()}),
 lkShare:v=>{share(v,"بیا بازی کنیم! شرط بسته شده 🎮")},
 chalHome:()=>{S.chal=null;S.game=null;render()},
 chalJoin:(v,b)=>run(b,async()=>{const r=await api("/api/mini/pvp/link/"+S.chal.code+"/join",{});const g=r.game;S.chal=null;S.game=g;S.pv[g]=null;S.pvAck[g]=null;PV_KEY="";pvApply(g,r.state);pvEnsure();pvKick()})});
async function pvBoot(){try{let n=0;while(!S.me&&n++<60)await new Promise(r=>setTimeout(r,100));if(!S.me)return;
 let code="";try{code=new URLSearchParams(location.search).get("ch")||"";const sp=tg&&tg.initDataUnsafe&&tg.initDataUnsafe.start_param;if(!code&&sp&&sp.indexOf("ch_")===0)code=sp.slice(3)}catch(e){}
 if(code&&/^[A-Za-z0-9]{4,16}$/.test(code)){S.tab="fun";S.game="chal";S.chal={code,loading:true};render();const r=await api("/api/mini/pvp/link/"+code);S.chal={code,found:r.found,info:r.info,gate:r.gate,bal:r.bal};if(r.busy&&r.found){S.game=r.busy;S.chal=null}render();return}
 const l=await api("/api/mini/pvp/lobby");S.pvl=l;if(l.busy){S.tab="fun";S.game=l.busy;S.pv[l.busy]=null;PV_KEY="";render()}}catch(e){}}

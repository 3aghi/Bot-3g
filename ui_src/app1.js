"use strict";
let tg=window.Telegram&&window.Telegram.WebApp;
function getInit(){try{const w=window.Telegram&&window.Telegram.WebApp;if(w&&w.initData)return w.initData}catch(e){}try{const h=new URLSearchParams(location.hash.slice(1));const d=h.get("tgWebAppData");if(d){try{sessionStorage.setItem("tgi",d)}catch(e){}return d}}catch(e){}try{return sessionStorage.getItem("tgi")||""}catch(e){}return ""}
(function(){function boot(){if(window.Telegram&&window.Telegram.WebApp){tg=window.Telegram.WebApp;try{tg.ready&&tg.ready();tg.expand&&tg.expand()}catch(e){}return}const s=document.createElement("script");s.src="https://telegram.org/js/telegram-web-app.js";s.async=true;s.onload=function(){tg=window.Telegram&&window.Telegram.WebApp;try{tg&&tg.ready&&tg.ready();tg&&tg.expand&&tg.expand()}catch(e){}try{window.__tgReady&&window.__tgReady()}catch(e){}};document.head.appendChild(s)}boot()})();
window.addEventListener("error",function(e){const a=document.getElementById("app");if(a&&a.dataset.loading)a.innerHTML='<div class="error">خطای جاوااسکریپت: '+String(e.message||e).replace(/</g,"&lt;")+'</div>'});
setTimeout(function(){const a=document.getElementById("app");if(a&&a.dataset.loading)a.innerHTML='<div class="error">پاسخی از سرور نیامد. اینترنت/فیلترشکن را چک کن و دوباره باز کن.</div>'},15000);

/* ───── ثابت‌ها ───── */
const KIND_ICON={member13:"users-plus",selfbot:"bolt-sq",gifthunter:"target",groupmgr:"shield-check",saghipool:"coins",mediabot:"film",anonbot:"ghost",contest:"trophy",storebuilder:"bag",gamebot:"gamepad",ultrabot:"star",reactionbot:"heart",uploader:"cloud-up",talkbot:"users-plus"};
const TX_LABEL={deposit:"شارژ",referral:"پاداش زیرمجموعه",transfer_in:"انتقال دریافتی",transfer_out:"انتقال ارسالی",purchase:"خرید",withdraw_hold:"درخواست برداشت",withdraw_reject:"بازگشت برداشت",restore:"بازگشت وجه",refund:"بازگشت وجه",admin_add:"شارژ مدیر",admin_sub:"کسر مدیر",commission:"کمیسیون",wide_claim:"درآمد گسترده",game_win:"برد بازی",wide_refund:"بازگشت کمپین",wheel_win:"جایزهٔ چرخش",task_reward:"جایزهٔ مأموریت",stake_lock:"واریز به استیک",stake_return:"بازگشت اصل استیک",stake_profit:"سود استیک",check:"جایزهٔ چک",check_fund:"بلوکهٔ چک",check_back:"برگشت چک"};
const TX_ICON={deposit:"down",referral:"gift",transfer_in:"inbox",transfer_out:"send",purchase:"bag",withdraw_hold:"up",withdraw_reject:"undo",restore:"undo",refund:"undo",admin_add:"plus",admin_sub:"minus",commission:"percent",wide_claim:"globe",game_win:"trophy",wide_refund:"undo",wheel_win:"gift",task_reward:"gift"};
const WD_STATUS={pending:["در انتظار","warn"],paid:["پرداخت شد","good"],rejected:["رد شد","bad"]};
const ORD_ST={paid:["در انتظار تحویل","warn"],delivered:["تحویل شد","good"],refunded:["برگشت خورد","off"],failed:["ناموفق","bad"]};
const CN={ton:"تون",stars:"استارز"};
const S={tab:(location.hash==="#ld"?"market":"home"),me:null,ov:null,bots:[],wallet:null,wide:null,income:null,admin:null,market:null,amarket:null,pricing:null,coupons:null,fun:null,duel:null,funadm:null,duelAdm:null,game:null,report:null,aorders:null,kinds:null,
 bsub:"new",bq:"",bflt:"all",kind:null,wz:null,msub:"shop",mq:"",win:null,prod:null,selAcc:null,selTier:"normal",asub:"wd",aoflt:"",aouser:"",rdays:30,rcur:"ton",
 detail:null,lg:null,tcAddr:"",tcBal:null,tcFail:false};
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fa=n=>Number(n||0).toLocaleString("fa-IR");
const tonF=x=>Number(x||0).toLocaleString("en-US",{maximumFractionDigits:8});
const starF=x=>Number(x||0).toLocaleString("en-US",{maximumFractionDigits:8});
const noEmoji=s=>String(s==null?"":s).replace(/[\u{1F000}-\u{1FFFF}☀-➿⬀-⯿←-⇿️‍]/gu,"").replace(/\s+/g," ").trim();
const I=(n,c)=>'<svg class="ic '+(c||"")+'" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const kI=(k,c)=>I(KIND_ICON[k]||"bot",c);
const curI=c=>I(c==="ton"?"ton":"star","c-"+c);
const USDM=()=>!(S&&S.wallet&&S.wallet.usd_mode===false);
const usdF=v=>"$"+Number(v||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const toUsd=(c,x)=>c==="ton"?Number(x||0)*Number((S.wallet&&S.wallet.ton_usd)||0):Number(x||0)/100;
const money=(c,x)=>USDM()?'<span class="money">'+usdF(toUsd(c,x))+'</span>':'<span class="money">'+(c==="ton"?tonF(x):starF(x))+curI(c)+'</span>';
const moneyT=(c,x)=>USDM()?usdF(toUsd(c,x)):(c==="ton"?tonF(x):starF(x))+" "+CN[c];
const bdi=s=>'<bdi dir="ltr">'+esc(s)+'</bdi>';
const short=a=>a&&a.length>16?a.slice(0,7)+"…"+a.slice(-6):(a||"");
const skel=(n,h)=>Array.from({length:n||3},()=>'<div class="skel" style="height:'+(h||64)+'px"></div>').join("");
const empty=(ic,t)=>'<div class="empty">'+I(ic||"package")+t+'</div>';
function when(s){try{const d=new Date(s);if(isNaN(d))return s||"";return d.toLocaleDateString("fa-IR")+" "+d.toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}catch(e){return s||""}}
function dayF(s){try{return new Date(s+"T00:00:00").toLocaleDateString("fa-IR",{month:"numeric",day:"numeric"})}catch(e){return s}}

function _srv(){const w=window.Telegram&&window.Telegram.WebApp;return w&&w.Serverless}
function _wait(){return new Promise((res,rej)=>{let n=0;(function t(){const s=_srv();if(s)return res(s);if(++n>100)return rej(Error("اتصال به سرور تلگرام برقرار نشد؛ مینی‌اپ را از داخل ربات مادر باز کن."));setTimeout(t,100)})()})}
async function _httpCall(input){const r=await fetch("/api/mini",{method:"POST",headers:{"content-type":"application/json","x-init-data":getInit()},body:JSON.stringify(input)});let j=null;try{j=await r.json()}catch(e){}if(!j||!j.ok)throw Error((j&&j.error)||"خطا در ارتباط با سرور");return j.result}
async function api(path,body){let p=path;const q={};const i=path.indexOf("?");if(i>=0){p=path.slice(0,i);new URLSearchParams(path.slice(i+1)).forEach((v,k)=>{q[k]=v})}if(window.__SAGHI_HTTP)return _httpCall({m:body===undefined?"GET":"POST",p:p,q:q,b:body===undefined?{}:body});const sv=await _wait();return new Promise((res,rej)=>sv.call("mini",{m:body===undefined?"GET":"POST",p:p,q:q,b:body===undefined?{}:body},(e,r)=>{if(e)rej(Error((e&&(e.message||e.error))||(typeof e==="string"?e:"")||"خطا در ارتباط با سرور"));else res(r)}))}
function toast(t,err){const old=$(".toast");if(old)old.remove();const d=document.createElement("div");d.className="toast"+(err?" err":"");d.textContent=t;document.body.appendChild(d);try{tg&&tg.HapticFeedback&&tg.HapticFeedback.notificationOccurred(err?"error":"success")}catch(e){}setTimeout(()=>d.remove(),3400)}
function copy(t){try{navigator.clipboard.writeText(t).then(()=>toast("کپی شد"),()=>fb())}catch(e){fb()}function fb(){const i=document.createElement("input");i.value=t;document.body.appendChild(i);i.select();try{document.execCommand("copy");toast("کپی شد")}catch(e){toast("کپی نشد",1)}i.remove()}}
function share(url,text){const u="https://t.me/share/url?url="+encodeURIComponent(url)+"&text="+encodeURIComponent(text||"");if(tg&&tg.openTelegramLink)tg.openTelegramLink(u);else window.open(u,"_blank")}
function ask(msg,cb){if(tg&&tg.showConfirm)tg.showConfirm(msg,ok=>ok&&cb());else if(confirm(msg))cb()}
function sheet(title,html,sub){closeSheet();const l=$("#layer");l.innerHTML='<div class="sheetbg" data-a="bg"><div class="sheet"><div class="grab"></div><h3>'+title+'</h3>'+(sub?'<div class="muted" style="margin-bottom:6px">'+sub+'</div>':"")+html+'</div></div>'}
function closeSheet(){$("#layer").innerHTML=""}
function busy(btn,on){if(!btn)return;btn.disabled=!!on;if(on){btn.dataset.t=btn.innerHTML;btn.innerHTML='<span class="spin"></span>'}else if(btn.dataset.t)btn.innerHTML=btn.dataset.t}
async function run(btn,fn){busy(btn,1);try{await fn()}catch(e){toast(e.message,1)}finally{busy(btn,0)}}
function seg(items,cur,act){return '<div class="seg">'+items.map(i=>'<button class="'+(i[0]===cur?"on":"")+'" data-a="'+act+'" data-v="'+i[0]+'">'+(i[2]?I(i[2]):"")+i[1]+'</button>').join("")+'</div>'}
function chips(items,cur,act,scroll){return '<div class="chips'+(scroll?" scroll":"")+'">'+items.map(i=>'<button class="chip '+(i[0]===cur?"on":"")+'" data-a="'+act+'" data-v="'+i[0]+'">'+i[1]+'</button>').join("")+'</div>'}
function searchBox(id,val,ph,act){return '<div class="search">'+I("search")+'<input id="'+id+'" class="rtl" data-s="'+act+'" placeholder="'+esc(ph)+'" value="'+esc(val)+'" autocomplete="off"></div>'}
function note(t,warn,ic){return '<div class="note'+(warn?" warn":"")+'">'+I(ic||(warn?"warn":"info"))+'<div>'+t+'</div></div>'}
function pillF(label,cls){return '<span class="pill '+(cls||"")+'">'+label+'</span>'}

/* ───── TON Connect ───── */
let tc=null,tcLoading=false;
function commentBoc(text){const t=new TextEncoder().encode(text);if(t.length>120)throw Error("ممو طولانی است");const data=new Uint8Array(4+t.length);data.set(t,4);const cell=[0,data.length*2].concat(Array.from(data));const boc=[0xb5,0xee,0x9c,0x72,1,1,1,1,0,cell.length,0].concat(cell);return btoa(String.fromCharCode.apply(null,boc))}
const TC_SRC=["https://unpkg.com/@tonconnect/ui@3.0.0/dist/tonconnect-ui.min.js","https://cdn.jsdelivr.net/npm/@tonconnect/ui@3.0.0/dist/tonconnect-ui.min.js","https://unpkg.com/@tonconnect/ui@2.0.9/dist/tonconnect-ui.min.js","https://cdn.jsdelivr.net/npm/@tonconnect/ui@2.0.9/dist/tonconnect-ui.min.js"];
function loadTC(i){if(tc||(tcLoading&&i===undefined))return;i=i||0;tcLoading=true;if(i>=TC_SRC.length){S.tcFail=true;return}const s=document.createElement("script");s.src=TC_SRC[i];s.async=true;s.onload=initTC;s.onerror=()=>{s.remove();loadTC(i+1)};document.head.appendChild(s)}
function initTC(){try{tc=new TON_CONNECT_UI.TonConnectUI({manifestUrl:location.origin+"/tonconnect-manifest.json",actionsConfiguration:{twaReturnUrl:"https://t.me/"+((S.me&&S.me.mother_username)||"")+"?startapp=wallet",skipRedirectToWallet:"never",returnStrategy:"back"}});tc.onStatusChange(onWallet)}catch(e){S.tcFail=true}}
async function onWallet(w){if(!w||!w.account)return;if(w.account.chain==='-3'){try{tc.disconnect()}catch(e){}toast('این کیف پول روی شبکهٔ تست است؛ کیف پول اصلی (Mainnet) وصل کن.',1);return}S.tcApp=(w.device&&w.device.appName)||(w.name)||'';if(S.pendPay){const a=S.pendPay;S.pendPay=0;setTimeout(()=>sendDeposit(a).catch(e=>toast(e.message,1)),700)}let a=w.account.address;try{a=TON_CONNECT_UI.toUserFriendlyAddress(a,w.account.chain==="-3")}catch(e){}S.tcAddr=a;fetchBal(a);if(S.me&&S.me.ton_wallet!==a){try{await api("/api/mini/wallet/address",{address:a});S.me.ton_wallet=a;if(S.wallet)S.wallet.ton_wallet=a;toast("کیف پول متصل شد");render()}catch(e){toast(e.message,1)}}else render()}
async function fetchBal(a){try{const r=await fetch("https://toncenter.com/api/v2/getAddressBalance?address="+encodeURIComponent(a));const j=await r.json();if(j.ok){S.tcBal=Number(j.result)/1e9;render()}}catch(e){}}
function connectWallet(){if(tc){tc.openModal()}else if(S.tcFail){manualAddr()}else{loadTC();toast("در حال آماده‌سازی اتصال…");setTimeout(()=>{if(tc)tc.openModal();else manualAddr()},2500)}}
function tcErr(e){const m=String((e&&e.message)||e||"");if(/reject|declin|cancel|User|not sent/i.test(m))return"تراکنش در کیف پول لغو شد.";if(/expired|timeout/i.test(m))return"مهلت تأیید تمام شد؛ دوباره امتحان کن.";return m||"خطا در ارسال تراکنش"}
async function sendDeposit(a){const d=(S.wallet&&S.wallet.deposit)||{};if(!tc||!tc.connected)throw Error("اول کیف پول را وصل کن.");if(!(a>0))throw Error("مقدار را وارد کن.");if(a<parseFloat(d.min_ton||0))throw Error("کمتر از حداقل شارژ است.");if(tc.wallet&&tc.wallet.account&&tc.wallet.account.chain==='-3')throw Error('کیف پول روی شبکهٔ تست است.');
const wal=S.tcAddr||S.me.ton_wallet||'';let nano=Math.round(a*1e9);try{const ir=await api('/api/mini/deposit/intent',{amount:a,wallet:wal});if(ir&&ir.nano)nano=ir.nano}catch(e){}
// بدون انتظار برای جواب کیف پول (در تلگرام ممکن است جواب هرگز به مینی‌اپ برنگردد): درخواست می‌رود و بررسی سرور همان لحظه شروع می‌شود
const p=tc.sendTransaction({validUntil:Math.floor(Date.now()/1000)+600,messages:[{address:d.ton_address,amount:String(nano),payload:commentBoc(S.wallet.memo)}]},{modals:["error"],notifications:["error"]});
p.then(()=>{toast("تراکنش ارسال شد؛ شارژ خودکار ثبت می‌شود");watchDeposit(1)}).catch(e=>{const m=tcErr(e);if(/لغو|مهلت/.test(m)){S.watchN=0;closeSheet();toast(m,1)}});
payWaitSheet(nano/1e9);setTimeout(()=>{if(S.watchN&&!document.hidden)openWallet()},1200);watchDeposit()}
function walletLink(){try{const w=tc&&(tc.walletInfo||{});return w.universalLink||w.deepLink||(tc.wallet&&tc.wallet.universalLink)||""}catch(e){return""}}
function openWallet(){const l=walletLink()||"https://t.me/wallet";try{const T=window.Telegram&&Telegram.WebApp;if(T&&/^https:\/\/t\.me\//.test(l)&&T.openTelegramLink)T.openTelegramLink(l);else if(T&&T.openLink)T.openLink(l);else window.open(l,"_blank")}catch(e){window.open(l,"_blank")}}
function payWaitSheet(a){sheet(I("wallet")+"تأیید پرداخت",'<div class="card" style="text-align:center"><div class="spin" style="margin:6px auto"></div><div style="margin-top:10px"><b>'+(Number(a)).toFixed(6).replace(/0+$/,'')+' TON</b><br>درخواست پرداخت به کیف پولت رفت؛ همان‌جا «Confirm» را بزن.<br><small class="muted">مبلغ شامل چند ذرهٔ بسیار کوچک اضافه است تا بانک بداند واریز مال حساب توست؛ همین مبلغ را بدون تغییر تأیید کن.</small></div></div><button class="btn full" style="margin-top:10px" data-a="openWallet">'+I("wallet")+'باز کردن کیف پول</button><div class="flex" style="gap:8px;margin-top:8px"><button class="btn sm ghost" data-a="manualDep">پرداخت دستی</button><button class="btn sm ghost" data-a="chkDep">🔄 بررسی شارژ</button></div>','بعد از تأیید، شارژ خودکار ثبت می‌شود.')}
async function checkDep(){try{const r=await api('/api/mini/deposit/check',{});if(r&&r.found>0){S.watchN=0;S.wallet=r.wallet||null;try{tc.closeModal()}catch(e){}closeSheet();toast('✅ شارژ ثبت شد');await afterMoney();return true}}catch(e){}return false}
function watchDeposit(fast){S.watchN=(S.watchN||0)+1;const n=S.watchN;let k=0;const tick=async()=>{if(S.watchN!==n||k++>90)return;if(await checkDep())return;setTimeout(tick,k<20?4000:10000)};setTimeout(tick,fast?1500:3500)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.watchN)checkDep()});
function manualDep(a){const d=(S.wallet&&S.wallet.deposit)||{},m=(S.wallet&&S.wallet.memo)||'',amt=a>0?a:parseFloat(d.min_ton||1);const nano=Math.round(amt*1e9);sheet(I('wallet')+'پرداخت دستی','<small class="muted" style="display:block;margin-bottom:8px">اگر کیف پول خودکار باز نشد: همین مقدار را با کیف پولت به این آدرس بفرست و <b>حتماً</b> کد (ممو) را در بخش کامنت بنویس.</small><div class="field"><label>آدرس</label><div class="codebox" dir="ltr">'+esc(d.ton_address||'')+'</div><button class="btn sm" data-a="copyv" data-v="'+esc(d.ton_address||'')+'">کپی آدرس</button></div><div class="field"><label>کامنت (ممو) — الزامی</label><div class="codebox" dir="ltr">'+esc(m)+'</div><button class="btn sm" data-a="copyv" data-v="'+esc(m)+'">کپی کامنت</button></div><a class="btn full" style="display:block;text-align:center;margin-top:8px" href="https://app.tonkeeper.com/transfer/'+encodeURIComponent(d.ton_address||'')+'?amount='+nano+'&text='+encodeURIComponent(m)+'" target="_blank">باز کردن در Tonkeeper</a><button class="btn full ghost" style="margin-top:8px" data-a="chkDep">🔄 بررسی شارژ</button>');watchDeposit()}
function manualAddr(){sheet(I("wallet")+"ثبت آدرس کیف پول تون",'<div class="field"><label>آدرس کیف پول (شروع با UQ یا EQ)</label><input id="f_addr" placeholder="UQ…" autocomplete="off"></div><button class="btn full" data-a="saveAddr">ذخیره آدرس</button>','اتصال خودکار در دسترس نیست؛ آدرس را دستی وارد کن.')}
async function disconnectWallet(){try{if(tc&&tc.connected)await tc.disconnect()}catch(e){}try{await api("/api/mini/wallet/address",{address:""});S.me.ton_wallet="";if(S.wallet)S.wallet.ton_wallet="";S.tcAddr="";S.tcBal=null;toast("اتصال قطع شد");render()}catch(e){toast(e.message,1)}}

/* ───── بارگذاری داده ───── */
async function load(){try{const [me,ov,bs]=await Promise.all([api("/api/mini/me"),api("/api/mini/overview"),api("/api/mini/bots")]);S.me=me;S.ov=ov;S.bots=bs.bots;try{postMe()}catch(e){}render();loadTC();try{gateLoad().then(()=>{if(typeof gateBlock==="function")gateBlock(S.tab)})}catch(e){}try{if(typeof acRestore==='function'&&acRestore()&&!S.acAuto){S.acAuto=1;apiGuide(acRestore())}}catch(e){}}catch(e){const a=$("#app");delete a.dataset.loading;a.innerHTML='<div class="error">'+esc(e.message)+'<p class="muted">مینی‌اپ را از دکمهٔ «Open App» داخل ربات مادر باز کن.</p></div>'}}
async function ensure(k,url,force){if(S[k]&&!force)return;if(S["_l"+k])return;S["_l"+k]=1;try{S[k]=await api(url);S["_l"+k]=0;render()}catch(e){S["_l"+k]=0;S[k]=null;toast(e.message,1)}}
const LOAD={tg:()=>ensure("tg","/api/mini/admin/tg"),wallet:()=>ensure("wallet","/api/mini/wallet"),wide:()=>ensure("wide","/api/mini/wide"),ld:()=>ensure("ld","/api/mini/linkdoni"),ldadm:()=>ensure("ldadm","/api/mini/admin/linkdoni"),notes:()=>ensure("notes","/api/mini/admin/notices"),income:()=>ensure("income","/api/mini/income"),market:()=>ensure("market","/api/mini/market"),amarket:()=>ensure("amarket","/api/mini/admin/market"),admin:()=>ensure("admin","/api/mini/admin"),
 kinds:()=>ensure("kinds","/api/mini/build/kinds"),pricing:()=>ensure("pricing","/api/mini/admin/pricing"),coupons:()=>ensure("coupons","/api/mini/admin/coupons"),funadm:()=>ensure("funadm","/api/mini/admin/fun"),report:()=>ensure("report","/api/mini/admin/report?days="+S.rdays),reqs:()=>ensure("reqs","/api/mini/admin/reqstats"),node:()=>ensure("node","/api/mini/admin/node"),finance:()=>ensure("finance","/api/mini/admin/finance"),
 aorders:()=>ensure("aorders","/api/mini/admin/orders?status="+encodeURIComponent(S.aoflt)+"&user="+encodeURIComponent(S.aouser))};
async function reloadMe(){try{S.me=await api("/api/mini/me")}catch(e){}}
async function reloadBots(){try{const [ov,bs]=await Promise.all([api("/api/mini/overview"),api("/api/mini/bots")]);S.ov=ov;S.bots=bs.bots}catch(e){}}
async function afterMoney(){S.wallet=null;S.income=null;await reloadMe();try{S.wallet=await api("/api/mini/wallet")}catch(e){}render()}

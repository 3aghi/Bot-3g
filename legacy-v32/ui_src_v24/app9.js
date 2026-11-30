/* ───── v30: شطرنج ───── */
let CH=null;
function chReset(){CH={sel:null,busy:false,promo:null,opt:null,sig:"",err:""}}
chReset();
const BASEP='<path d="M9.500 40.500h26l-.7-2.600c-.3-1-1.200-1.600-2.200-1.600H12.400c-1 0-1.900.600-2.200 1.600z"/><path d="M13 36.300c.5-2.200 1.600-3.200 3.200-3.700h12.600c1.600.5 2.700 1.500 3.200 3.700z"/>';
const PSVG={
 P:'<circle cx="22.500" cy="11.800" r="5.300"/><path d="M17.200 18.800c0 1.400 2.300 2.400 5.300 2.400s5.300-1 5.300-2.400c0-1.200-2.300-2-5.300-2s-5.300.8-5.300 2z"/><path d="M18.600 21c-.6 5-3.400 7.800-4.800 11.600h17.400c-1.400-3.800-4.200-6.600-4.800-11.600z"/>'+BASEP+'<path class="hl" d="M20.200 9.800c.7-1 1.700-1.500 2.800-1.500"/>',
 R:'<path d="M12.200 5.800h4.300v3.600h3.700V5.800h5.100v3.600h3.700V5.800h4.300v9.600H12.200z"/><path d="M14.500 15.400h16l-1.400 3.400H15.900z"/><path d="M16.200 18.800h12.600l1.600 14H14.600z"/>'+BASEP+'<path class="hl" d="M14 7.600v5.600M17.600 21v9"/>',
 N:'<path d="M11.200 33c-.2-7.200 3.300-11.800 8.800-14.800-2.800.2-5.200 1.800-7.600 3.800-1.600-1.200-2.200-3.100-1-4.700 2-2.700 4.600-4.600 5.800-8.700l.4-2.800 3.400 2.800c1-1.400 2-2.600 3-3.200l.5 3.800c7 2.200 11.600 7.200 11.600 17.600l.3 6.200z"/><circle cx="18.200" cy="13.600" r="1.350" class="eye"/><path class="cut" d="M13.800 21.600c1.200-.4 2.400-1.200 3.200-2.300M27 11.200c3.400 2.800 5.400 7 5.800 12"/>'+BASEP,
 B:'<circle cx="22.500" cy="6.800" r="2.600"/><path d="M22.500 9.200c4.600 2.600 7.200 6.600 7.200 10.800 0 2.300-1.400 3.800-3.200 4.500h-8c-1.800-.7-3.200-2.200-3.200-4.500 0-4.200 2.600-8.200 7.200-10.800z"/><path class="cut" d="M20.200 13.400l4.600 4.600"/><path d="M15.400 24.500h14.200l-1.300 3.200H16.700z"/><path d="M18.200 27.700h8.600l2.800 5.300H15.400z"/>'+BASEP+'<path class="hl" d="M19.600 12.600c-1.200 2.200-1.600 4.200-1.400 6.200"/>',
 Q:'<path d="M12.800 31.800 10 13.400l5.800 6.200 2.700-9.800 4 8.800 4-8.800 2.700 9.800 5.800-6.200-2.800 18.400z"/><circle cx="10" cy="11.600" r="2.100"/><circle cx="18.500" cy="8.200" r="2.100"/><circle cx="22.500" cy="6.600" r="2.100"/><circle cx="26.500" cy="8.200" r="2.100"/><circle cx="35" cy="11.600" r="2.100"/><path d="M13 27.600h19l.6 4.200H12.400z"/>'+BASEP+'<path class="hl" d="M14.600 17.400l1.600 8M30.400 17.400l-1.600 8"/>',
 K:'<path d="M20.900 1.800h3.200v3.200h3.200v3.200h-3.200v3h-3.200v-3h-3.200V5h3.200z"/><path d="M13.300 21.200c-1-6.600 3.200-10.400 9.200-10.400s10.200 3.800 9.200 10.400z"/><path class="cut" d="M22.500 11v10.200M17.800 12.400c-1.200 2.600-1.200 5.400-.8 8.800M27.200 12.400c1.200 2.600 1.200 5.400.8 8.800"/><path d="M12.600 21.200h19.800l-.4 2.800H13z"/><path d="M14.200 24h16.600c.5 3.600-.6 6.600 2 9.200H12.200c2.600-2.600 1.500-5.600 2-9.200z"/>'+BASEP+'<path class="hl" d="M16.800 14.200c1.400-1.600 3.200-2.200 5-2.200M16.600 24c-.2 2.200-.8 4-1.800 6"/>'};
function chPiece(p){const w=p===p.toUpperCase();return '<svg viewBox="0 0 45 45" class="pc '+(w?"pw":"pb")+'">'+PSVG[p.toUpperCase()]+'</svg>'}
const CHN=["a","b","c","d","e","f","g","h"];
function chSq(i){return CHN[i%8]+(8-Math.floor(i/8))}
function chIdx(s){return(8-Number(s[1]))*8+CHN.indexOf(s[0])}
function chMine(s,p){return p!=="."&&((s.you===0)===(p===p.toUpperCase()))}
function chBoard(m){const s=m.snap,you=m.you;let b=CH.opt||s.board;const leg=s.legal||[];const targets=new Set();
 if(CH.sel!==null){const f=chSq(CH.sel);leg.forEach(l=>{if(l.slice(0,2)===f)targets.add(chIdx(l.slice(2,4)))})}
 const order=[];for(let k=0;k<64;k++)order.push(you===1?63-k:k);let h="";
 for(const i of order){const r=Math.floor(i/8),c=i%8,dark=(r+c)%2===1,p=b[i];let cl="sq "+(dark?"dk":"lt");
  if(s.last&&(s.last[0]===i||s.last[1]===i))cl+=" last";if(CH.sel===i)cl+=" sel";if(s.check===i)cl+=" chk";if(targets.has(i))cl+=p!=="."?" cap":" tgt";
  const lab=(you===0?(c===0?'<i class="rk">'+(8-r)+'</i>':""):(c===7?'<i class="rk">'+(8-r)+'</i>':""))+(you===0?(r===7?'<i class="fl">'+CHN[c]+'</i>':""):(r===0?'<i class="fl">'+CHN[c]+'</i>':""));
  h+='<button class="'+cl+'" data-a="chSq" data-v="'+i+'">'+lab+(p!=="."?chPiece(p):"")+'</button>'}
 return h}
function chBar(m,i){const s=m.snap,mine=i===m.you,nm=mine?"تو":esc(m.names[i]);const act=!s.over&&s.turn===i;
 return '<div class="chbar'+(act?" on":"")+'"><span class="pchip" style="--pc:'+(i===0?"#f4f0e6":"#6b78c4")+'">'+I("user")+nm+'<small>'+(i===0?"سفید":"سیاه")+'</small></span><b class="clk" data-i="'+i+'">00:00</b></div>'}
function vChessPlay(st,m){chPrep(m);const s=m.snap,top=1-m.you;
 return '<div class="chwrap">'+chBar(m,top)+'<div class="board'+(m.you===1?" flip":"")+'" id="chb">'+chBoard(m)+'</div><div id="chpromo"></div>'+chBar(m,m.you)+'</div>'+
 '<div id="chact">'+chActions(m)+'</div><div class="potline">'+I("trophy")+'جایزه: '+potHTML(m.pot)+'</div>'+
 '<div class="chmoves" id="chmv">'+chMoves(s)+'</div>'}
function chMoves(s){return(s.moves||[]).map((x,i)=>'<span>'+x+'</span>').join("")||'<small class="muted">هنوز حرکتی انجام نشده؛ سفید شروع می‌کند.</small>'}
function chActions(m){const s=m.snap;if(s.over)return"";let h="";
 if(s.draw!==null&&s.draw!==undefined&&s.draw!==m.you)h+='<div class="note">'+I("info")+'<div>حریف پیشنهاد مساوی داده است.</div></div><div class="flex" style="margin-bottom:8px"><button class="btn sm" data-a="chDraw" data-v="accept">'+I("check-c")+'قبول</button><button class="btn sm ghost" data-a="chDraw" data-v="decline">رد</button></div>';
 else h+='<div class="flex" style="margin-top:10px"><button class="btn sm ghost" data-a="chDraw" data-v="offer"'+(s.draw===m.you?" disabled":"")+'>'+I("swap")+(s.draw===m.you?"پیشنهاد مساوی داده شد":"پیشنهاد مساوی")+'</button><button class="btn sm bad" data-a="chResign">'+I("flag")+'تسلیم</button></div>';
 return h}
function chPrep(m){const sig=m.snap.board+m.snap.turn+m.snap.n;if(sig!==CH.sig){CH.sig=sig;CH.opt=null;CH.promo=null;if(CH.sel!==null&&!(m.snap.legal||[]).some(l=>l.slice(0,2)===chSq(CH.sel)))CH.sel=null}}
function chHud(m){chPrep(m);const s=m.snap,b=document.getElementById("chb");if(!b)return;const sig=s.board+s.turn+s.n+(CH.sel)+(CH.opt||"")+s.draw+(s.legal||[]).length;
 if(sig!==CH.hsig){CH.hsig=sig;b.innerHTML=chBoard(m);const a=document.getElementById("chact");if(a)a.innerHTML=chActions(m);const mv=document.getElementById("chmv");if(mv)mv.innerHTML=chMoves(s);
  document.querySelectorAll(".chbar").forEach((e,k)=>{e.classList.toggle("on",!s.over&&s.turn===(k===0?1-m.you:m.you))})}
 chPromoDraw(m)}
function chPromoDraw(m){const el=document.getElementById("chpromo");if(!el)return;const want=CH.promo?"1":"";if(el.dataset.p===want)return;el.dataset.p=want;
 el.innerHTML=CH.promo?'<div class="promo">'+["q","r","b","n"].map(p=>'<button data-a="chPromo" data-v="'+p+'">'+chPiece(m.you===0?p.toUpperCase():p)+'</button>').join("")+'</div>':""}
function chTick(m){const s=m.snap;document.querySelectorAll(".clk").forEach(e=>{const i=Number(e.dataset.i);let ms=s.clock[i];if(!s.over&&s.turn===i)ms-=Math.max(0,srvNow()-s.t*1000);const sec=Math.max(0,ms/1000);const v=mmss(sec);if(e.textContent!==v){e.textContent=v;e.classList.toggle("low",sec<20&&!s.over)}})}
async function chSend(body){const m=pvMe();if(!m)return;CH.busy=true;try{const r=await api("/api/mini/pvp/chess/act",body);if(r.ok===false)toast(r.error||"انجام نشد",1);CH.opt=null;CH.promo=null;CH.sel=null;CH.hsig="";pvApply("chess",r.state);if(pvMe()&&pvMe().status==="playing")chHud(pvMe())}catch(e){toast(e.message,1);CH.opt=null;CH.hsig=""}CH.busy=false;pvKick()}
Object.assign(ACT,{
 chSq:v=>{const m=pvMe();if(!m||m.status!=="playing"||CH.busy||CH.promo)return;const s=m.snap;if(s.over||s.turn!==m.you)return;const i=Number(v),b=s.board,leg=s.legal||[];
  if(CH.sel!==null){const f=chSq(CH.sel),t=chSq(i),mv=leg.filter(l=>l.slice(0,4)===f+t);
   if(mv.length){if(mv.length>1||mv[0].length>4){CH.promo={f,t};CH.hsig="";chHud(m);return}
    const a=b.split("");a[i]=a[CH.sel];a[CH.sel]=".";CH.opt=a.join("");chSend({move:f+t});return}}
  CH.sel=(chMine(s,b[i])&&leg.some(l=>l.slice(0,2)===chSq(i)))?(CH.sel===i?null:i):null;CH.hsig="";chHud(m)},
 chPromo:v=>{const m=pvMe();if(!CH.promo||!m)return;const mv=CH.promo.f+CH.promo.t+v;chSend({move:mv})},
 chResign:()=>ask("تسلیم می‌شوی و حریف برنده می‌شود. مطمئنی؟",()=>chSend({resign:1})),
 chDraw:v=>chSend({draw:v})});

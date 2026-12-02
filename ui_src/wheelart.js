/* ───── هنر چرخ شانس (SVG خالص؛ بدون وابستگی) ───── */
const WNAME={teddy:"گیفت تدی",self1d:"سلف پرو مکس",stars:"استارز",ton:"تون",coupon:"کد تخفیف",nft:"گیفت NFT",diamond:"گیفت الماس",prem:"پرمیوم ۱۲ ماهه",empty:"پوچ",again:"چرخش دوباره"};
const WEMO={teddy:"🧸",self1d:"🤖",stars:"⭐",ton:"💎",coupon:"🎟",nft:"🖼",diamond:"💠",prem:"👑",empty:"💨",again:"🔁"};
const WCL={teddy:["#ff6b8b","#c2185b"],self1d:["#7aa2ff","#3558d6"],stars:["#ffd36b","#d98a00"],ton:["#4fc3ff","#0a6fd1"],coupon:["#b48cff","#6a35d8"],nft:["#4fe3b5","#0a9a73"],diamond:["#6fc2ff","#1f6fb8"],prem:["#ffa066","#d94f12"],empty:["#7d89a8","#3b4560"],again:["#d98cff","#8a2bd1"]};
function wheelSvg(P,id,rot){const n=P.length,seg=360/n,C=200,R=168;let d='<defs>';
P.forEach((p,i)=>{const c=WCL[p.id]||["#7aa2ff","#3558d6"];d+='<radialGradient id="'+id+'g'+i+'" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="'+c[0]+'"/><stop offset="1" stop-color="'+c[1]+'"/></radialGradient>'});
d+='<linearGradient id="'+id+'rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset=".5" stop-color="#e0a21a"/><stop offset="1" stop-color="#8a5a00"/></linearGradient><radialGradient id="'+id+'hub"><stop offset="0" stop-color="#2a3566"/><stop offset="1" stop-color="#0d1330"/></radialGradient></defs>';
d+='<circle cx="'+C+'" cy="'+C+'" r="196" fill="url(#'+id+'rim)"/>';
let g='<g id="'+(id==="w"?"wDisc":id+"Disc")+'" style="transform-origin:'+C+'px '+C+'px;transform:rotate('+(rot||0)+'deg)">';
const pt=(a,r)=>{const t=(a-90)*Math.PI/180;return[(C+r*Math.cos(t)).toFixed(2),(C+r*Math.sin(t)).toFixed(2)]};
P.forEach((p,i)=>{const a0=i*seg,a1=(i+1)*seg,m=a0+seg/2,s=pt(a0,R),e=pt(a1,R);
g+='<path d="M'+C+' '+C+' L'+s[0]+' '+s[1]+' A'+R+' '+R+' 0 0 1 '+e[0]+' '+e[1]+' Z" fill="url(#'+id+'g'+i+')" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/>';
const q=pt(m,146),t=pt(m,88),rt=((m-90)+(m>180?180:0)).toFixed(1);
g+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="19" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.6)" stroke-width="1.5"/><text x="'+q[0]+'" y="'+(+q[1]+8)+'" font-size="22" text-anchor="middle">'+(WEMO[p.id]||"🎁")+'</text>';
g+='<text transform="rotate('+rt+' '+t[0]+' '+t[1]+')" x="'+t[0]+'" y="'+(+t[1]+3.5)+'" font-size="'+((WNAME[p.id]||"").length>9?10.5:12.5)+'" font-weight="800" text-anchor="middle" fill="#fff" stroke="rgba(10,14,40,.75)" stroke-width="3" paint-order="stroke" font-family="inherit">'+(WNAME[p.id]||p.label||"")+'</text>'});
g+='</g>';
let b="";for(let i=0;i<24;i++){const q=pt(i*15,181);b+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="4.2" fill="'+(i%2?"#fff6c9":"#ffd24a")+'"/>'}
return '<svg viewBox="0 0 400 400" class="wsvg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="چرخ شانس">'+d+g+b+'<circle cx="'+C+'" cy="'+C+'" r="34" fill="url(#'+id+'rim)"/><circle cx="'+C+'" cy="'+C+'" r="28" fill="url(#'+id+'hub)"/><text x="'+C+'" y="'+(C+9)+'" font-size="26" text-anchor="middle">⭐</text></svg>'}
function wheelBannerSvg(P){const w=wheelSvg(P,"b",0);
return '<svg viewBox="0 0 640 360" xmlns="http://www.w3.org/2000/svg" class="wban"><defs><linearGradient id="bgb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a7a"/><stop offset=".55" stop-color="#4a2aa8"/><stop offset="1" stop-color="#14123d"/></linearGradient><linearGradient id="rib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5470"/><stop offset="1" stop-color="#b3122f"/></linearGradient><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#ffc83d"/><stop offset="1" stop-color="#e08a00"/></linearGradient></defs><rect width="640" height="360" fill="url(#bgb)"/>'+
[[60,50,2],[120,300,1.6],[300,40,1.8],[600,60,2.4],[560,320,1.6],[420,330,2],[250,330,1.4],[360,20,1.4]].map(s=>'<circle cx="'+s[0]+'" cy="'+s[1]+'" r="'+s[2]+'" fill="#fff" opacity=".7"/>').join("")+
'<g transform="translate(20 62) scale(.68)">'+w+'</g>'+
'<g font-family="inherit" text-anchor="middle"><text x="478" y="108" font-size="48" font-weight="900" fill="url(#gold)" stroke="#6b2d00" stroke-width="6" paint-order="stroke">چرخ شانس</text>'+
'<path d="M340 150 h270 l-12 28 l12 28 h-270 l12 -28 z" fill="url(#rib)" stroke="#ffd36b" stroke-width="2.5"/><text x="475" y="187" font-size="19" font-weight="800" fill="#fff">هر ۲۴ ساعت یک چرخش</text>'+
'<text x="475" y="250" font-size="17" font-weight="800" fill="#ffe28a">تون · استارز · کد تخفیف · سلف</text>'+
'<rect x="375" y="278" width="190" height="40" rx="20" fill="#ffd24a"/><text x="470" y="305" font-size="18" font-weight="900" fill="#3a2400">همین حالا بچرخان!</text></g></svg>'}

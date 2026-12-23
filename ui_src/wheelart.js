/* ───── هنر چرخ شانس (SVG خالص؛ بدون وابستگی) ───── */
const WNAME={teddy:"گیفت تدی",self1d:"سلف پرو مکس",stars:"استارز",ton:"گرام",coupon:"کد تخفیف",nft:"گیفت NFT",diamond:"گیفت الماس",prem:"پرمیوم ۱۲ ماهه",empty:"پوچ",again:"چرخش دوباره"};
const WEMO={teddy:"🧸",self1d:"🤖",stars:"⭐",ton:"💎",coupon:"🎟",nft:"🖼",diamond:"💠",prem:"👑",empty:"💨",again:"🔁"};
const WCL={teddy:["#ff6b8b","#c2185b"],self1d:["#7aa2ff","#3558d6"],stars:["#ffd36b","#d98a00"],ton:["#4fc3ff","#0a6fd1"],coupon:["#b48cff","#6a35d8"],nft:["#4fe3b5","#0a9a73"],diamond:["#6fc2ff","#1f6fb8"],prem:["#ffa066","#d94f12"],empty:["#7d89a8","#3b4560"],again:["#d98cff","#8a2bd1"]};

/* نمادهای اختصاصی چرخ (۲۴×۲۴؛ همان خط‌های آیکون‌های مینی‌اپ) */
const WG={
ton:'<path d="M12 3.2 4.2 9.4 12 20.8l7.8-11.4z" fill="rgba(255,255,255,.28)"/><path d="M12 3.2 4.2 9.4 12 20.8l7.8-11.4zM4.2 9.4h15.6M12 3.2v17.6"/>',
stars:'<path d="m12 3.2 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z" fill="#fff3b0" stroke="#fff"/>',
nft:'<rect x="4" y="10.5" width="16" height="9.5" rx="2" fill="rgba(255,255,255,.28)"/><path d="M3.4 7.2h17.2v3.3H3.4zM12 7.2V20M12 7.2C10.6 3.6 6.8 4.2 7.2 6c.2.9 1.8 1.2 4.8 1.2zM12 7.2c1.4-3.6 5.2-3 4.8-1.2-.2.9-1.8 1.2-4.8 1.2z"/><circle cx="17.6" cy="15.4" r="1" fill="#fff" stroke="none"/><circle cx="6.8" cy="15.4" r="1" fill="#fff" stroke="none"/>',
teddy:'<circle cx="6.6" cy="6.8" r="2.6" fill="rgba(255,255,255,.28)"/><circle cx="17.4" cy="6.8" r="2.6" fill="rgba(255,255,255,.28)"/><circle cx="12" cy="13" r="7.4" fill="rgba(255,255,255,.2)"/><ellipse cx="12" cy="15.4" rx="3" ry="2.3" fill="rgba(255,255,255,.35)"/><circle cx="9.2" cy="11.4" r=".9" fill="#fff" stroke="none"/><circle cx="14.8" cy="11.4" r=".9" fill="#fff" stroke="none"/><path d="M11 14.4h2M12 14.4v1.3"/>',
diamond:'<path d="M7 4.5h10l3.6 5L12 20.2 3.4 9.5z" fill="rgba(255,255,255,.28)"/><path d="M7 4.5h10l3.6 5L12 20.2 3.4 9.5zM3.4 9.5h17.2M9.5 4.5 8 9.5l4 10.7 4-10.7-1.5-5"/>',
prem:'<path d="M4.2 8.2 8.4 12 12 5.6 15.6 12l4.2-3.8-1.6 10H5.8z" fill="#ffe08a" stroke="#fff"/><path d="M6.2 21h11.6"/>',
coupon:'<path d="M3.5 8.2a1.7 1.7 0 0 1 1.7-1.7h13.6a1.7 1.7 0 0 1 1.7 1.7v2a2 2 0 0 0 0 3.6v2a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7v-2a2 2 0 0 0 0-3.6z" fill="rgba(255,255,255,.28)"/><path d="M14.5 7v1.6M14.5 11.2v1.6M14.5 15.4V17"/>',
self1d:'<rect x="5" y="8.5" width="14" height="11" rx="3.6" fill="rgba(255,255,255,.28)"/><path d="M12 5v3.5M9.4 13.2v1.4M14.6 13.2v1.4M9.4 17.2h5.2M3 12.5v3M21 12.5v3"/><circle cx="12" cy="4" r="1.1" fill="#fff" stroke="none"/>',
empty:'<path d="M7 17.5a3.7 3.7 0 0 1-.4-7.4 5 5 0 0 1 9.6-1.2 4.2 4.2 0 0 1 .9 8.6z" fill="rgba(255,255,255,.22)"/><path d="M9.5 13.2h.01M14.5 13.2h.01M10 15.8c1.3-.8 2.7-.8 4 0"/>',
again:'<path d="M19 8.5A7.6 7.6 0 0 0 5.4 9.6M5 15.5a7.6 7.6 0 0 0 13.6-1.1"/><path d="M19.2 4.6v4.2h-4.2M4.8 19.4v-4.2H9" />'
};
const wglyph=(id,x,y,k)=>'<g transform="translate('+(+x-12*k).toFixed(2)+' '+(+y-12*k).toFixed(2)+') scale('+k+')" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(WG[id]||WG.nft)+'</g>';
function wheelSvg(P,id,rot){const n=P.length,seg=360/n,C=200,R=168;let d='<defs>';
P.forEach((p,i)=>{const c=WCL[p.id]||["#7aa2ff","#3558d6"];d+='<radialGradient id="'+id+'g'+i+'" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="'+c[0]+'"/><stop offset="1" stop-color="'+c[1]+'"/></radialGradient>'});
d+='<linearGradient id="'+id+'rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset=".5" stop-color="#e0a21a"/><stop offset="1" stop-color="#8a5a00"/></linearGradient><radialGradient id="'+id+'hub"><stop offset="0" stop-color="#2a3566"/><stop offset="1" stop-color="#0d1330"/></radialGradient></defs>';
d+='<circle cx="'+C+'" cy="'+C+'" r="196" fill="url(#'+id+'rim)"/>';
let g='<g id="'+(id==="w"?"wDisc":id+"Disc")+'" style="transform-origin:'+C+'px '+C+'px;transform:rotate('+(rot||0)+'deg)">';
const pt=(a,r)=>{const t=(a-90)*Math.PI/180;return[(C+r*Math.cos(t)).toFixed(2),(C+r*Math.sin(t)).toFixed(2)]};
P.forEach((p,i)=>{const a0=i*seg,a1=(i+1)*seg,m=a0+seg/2,s=pt(a0,R),e=pt(a1,R);
g+='<path d="M'+C+' '+C+' L'+s[0]+' '+s[1]+' A'+R+' '+R+' 0 0 1 '+e[0]+' '+e[1]+' Z" fill="url(#'+id+'g'+i+')" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/>';
const q=pt(m,146),t=pt(m,88),rt=((m-90)+(m>180?180:0)).toFixed(1);
g+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="19" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.6)" stroke-width="1.5"/>'+wglyph(p.id,q[0],q[1],1.05);
g+='<text transform="rotate('+rt+' '+t[0]+' '+t[1]+')" x="'+t[0]+'" y="'+(+t[1]+3.5)+'" font-size="'+((WNAME[p.id]||"").length>9?10.5:12.5)+'" font-weight="800" text-anchor="middle" fill="#fff" stroke="rgba(10,14,40,.75)" stroke-width="3" paint-order="stroke" font-family="inherit">'+(WNAME[p.id]||p.label||"")+'</text>'});
g+='</g>';
let b="";for(let i=0;i<24;i++){const q=pt(i*15,181);b+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="4.2" fill="'+(i%2?"#fff6c9":"#ffd24a")+'"/>'}
return '<svg viewBox="0 0 400 400" class="wsvg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="چرخ شانس">'+d+g+b+'<circle cx="'+C+'" cy="'+C+'" r="34" fill="url(#'+id+'rim)"/><circle cx="'+C+'" cy="'+C+'" r="28" fill="url(#'+id+'hub)"/>'+wglyph('stars',C,C,1.5)+'</svg>'}
function wheelBannerSvg(P){const w=wheelSvg(P,"b",0);
return '<svg viewBox="0 0 640 360" xmlns="http://www.w3.org/2000/svg" class="wban"><defs><linearGradient id="bgb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a7a"/><stop offset=".55" stop-color="#4a2aa8"/><stop offset="1" stop-color="#14123d"/></linearGradient><linearGradient id="rib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5470"/><stop offset="1" stop-color="#b3122f"/></linearGradient><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#ffc83d"/><stop offset="1" stop-color="#e08a00"/></linearGradient></defs><rect width="640" height="360" fill="url(#bgb)"/>'+
[[60,50,2],[120,300,1.6],[300,40,1.8],[600,60,2.4],[560,320,1.6],[420,330,2],[250,330,1.4],[360,20,1.4]].map(s=>'<circle cx="'+s[0]+'" cy="'+s[1]+'" r="'+s[2]+'" fill="#fff" opacity=".7"/>').join("")+
'<g transform="translate(20 62) scale(.68)">'+w+'</g>'+
'<g font-family="inherit" text-anchor="middle"><text x="478" y="108" font-size="48" font-weight="900" fill="url(#gold)" stroke="#6b2d00" stroke-width="6" paint-order="stroke">چرخ شانس</text>'+
'<path d="M340 150 h270 l-12 28 l12 28 h-270 l12 -28 z" fill="url(#rib)" stroke="#ffd36b" stroke-width="2.5"/><text x="475" y="187" font-size="19" font-weight="800" fill="#fff">هر ۲۴ ساعت یک چرخش</text>'+
'<text x="475" y="250" font-size="17" font-weight="800" fill="#ffe28a">گرام · استارز · کد تخفیف · سلف</text>'+
'<rect x="375" y="278" width="190" height="40" rx="20" fill="#ffd24a"/><text x="470" y="305" font-size="18" font-weight="900" fill="#3a2400">همین حالا بچرخان!</text></g></svg>'}

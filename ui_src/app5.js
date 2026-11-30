/* ───── v26: تم روز/شب، دکمهٔ برگشت شناور و بستن ───── */
const THEME_KEY="sbf_theme";
function _ls(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){}return null}
function sysTheme(){try{if(tg&&tg.colorScheme)return tg.colorScheme==="light"?"light":"dark"}catch(e){}try{return window.matchMedia&&matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}catch(e){}return"dark"}
function curTheme(){return document.documentElement.getAttribute("data-theme")==="light"?"light":"dark"}
function applyTheme(t){document.documentElement.setAttribute("data-theme",t);
const col=t==="light"?"#f3f5fb":"#0a1020";
try{tg&&tg.setHeaderColor&&tg.setHeaderColor(col)}catch(e){}try{tg&&tg.setBackgroundColor&&tg.setBackgroundColor(col)}catch(e){}try{tg&&tg.setBottomBarColor&&tg.setBottomBarColor(col)}catch(e){}
const b=document.getElementById("themeBtn");if(b){b.innerHTML=I(t==="light"?"moon":"sun");b.title=t==="light"?"حالت شب":"حالت روز";b.setAttribute("aria-label",b.title)}}
function initTheme(){const saved=_ls(THEME_KEY);applyTheme(saved==="light"||saved==="dark"?saved:sysTheme())}
window.__tgReady=function(){const saved=_ls(THEME_KEY);if(!(saved==="light"||saved==="dark"))applyTheme(sysTheme());else applyTheme(saved);
try{tg.onEvent&&tg.onEvent("themeChanged",function(){const s=_ls(THEME_KEY);if(!(s==="light"||s==="dark"))applyTheme(sysTheme())})}catch(e){}
try{tg.BackButton&&tg.BackButton.onClick(doBack)}catch(e){}updateNav()};
function toggleTheme(){const n=curTheme()==="light"?"dark":"light";_ls(THEME_KEY,n);applyTheme(n)}

/* برگشت: هر صفحه/برگه‌ای که باز است یک سطح عقب می‌رود؛ در صفحهٔ اصلی «بستن» می‌آید */
function backAction(){
if(document.querySelector("#layer .sheetbg"))return closeSheet;
if(S.detail)return ACT.closeBot;
if(S.tab==="build"){if(S.wz)return ACT.wzBack;if(S.kind)return ACT.kindBack}
if(S.tab==="market"){if(S.prod)return ACT.prodBack;if(S.win!=null)return ACT.winClose}
if(S.tab==="fun"&&S.game)return function(){stopAllFun();S.game=null;render()};
if(S.tab!=="home")return function(){ACT.tab("home")};
return null}
function doBack(){const f=backAction();if(f){f();updateNav();try{window.scrollTo(0,0)}catch(e){}}else{try{tg&&tg.close&&tg.close()}catch(e){}}}
function updateNav(){const f=backAction(),bb=document.getElementById("backBtn"),cb=document.getElementById("closeBtn");if(!bb||!cb)return;
bb.hidden=!f;cb.hidden=!!f;
if(!bb.innerHTML)bb.innerHTML=I("arrow-r");if(!cb.innerHTML)cb.innerHTML=I("x");
try{if(tg&&tg.BackButton){if(f)tg.BackButton.show();else tg.BackButton.hide()}}catch(e){}}
(function(){const _render=render;render=function(){_render.apply(this,arguments);updateNav()};
const _sheet=sheet;sheet=function(){_sheet.apply(this,arguments);updateNav()};
const _close=closeSheet;closeSheet=function(){_close.apply(this,arguments);updateNav()}})();
document.addEventListener("click",function(e){const t=e.target.closest&&e.target.closest("#themeBtn,#backBtn,#closeBtn");if(!t)return;if(t.id==="themeBtn")toggleTheme();else doBack()});
initTheme();updateNav();


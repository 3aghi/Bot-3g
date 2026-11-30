# -*- coding: utf-8 -*-
"""رابط مینی‌اپ (تولیدشده؛ منبع در ui_src)."""
HTML = r"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>Saghi Bot Factory</title><style>:root{--bg:#0a1020;--bg2:#101a30;--card:rgba(255,255,255,.055);--card2:rgba(255,255,255,.085);--line:rgba(255,255,255,.09);--fg:#eef2fb;--muted:#9aa8c2;--acc:#5b8cff;--acc2:#8b5cf6;--good:#2dd4a0;--bad:#ff6b81;--warn:#ffc94d;--ton:#38bdf8;--star:#ffc94d;--r:18px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.65 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
body{background:radial-gradient(1200px 500px at 85% -10%,rgba(91,140,255,.22),transparent 60%),radial-gradient(900px 500px at -10% 10%,rgba(139,92,246,.18),transparent 60%),var(--bg);min-height:100vh;padding-bottom:100px}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
input,select{font:inherit;color:var(--fg);background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:14px;padding:12px 14px;width:100%;outline:none;direction:ltr;text-align:left;transition:border-color .15s,background .15s}
input:focus{border-color:var(--acc);background:rgba(255,255,255,.09)}
input.rtl{direction:rtl;text-align:right}
.wrap{max-width:780px;margin:auto;padding:14px 14px 0}
.muted{color:var(--muted)}small{font-size:12px}
.ic{width:1.25em;height:1.25em;flex:none;vertical-align:-.22em;fill:none;stroke:currentColor}
.ic.lg{width:1.7em;height:1.7em}.ic.xl{width:2.3em;height:2.3em}.ic.c-ton{color:var(--ton)}.ic.c-stars{color:var(--star)}
.money{display:inline-flex;align-items:center;gap:4px;direction:ltr;font-variant-numeric:tabular-nums;white-space:nowrap}
.hero{position:relative;overflow:hidden;border-radius:28px;padding:24px 20px;background:linear-gradient(135deg,#1c3a7a 0%,#3b2b87 55%,#1a2750 100%);box-shadow:0 18px 50px rgba(30,60,160,.35);animation:rise .5s both}
.hero:before{content:"";position:absolute;width:220px;height:220px;border-radius:50%;background:#8b5cf6;opacity:.22;left:-70px;top:-90px;filter:blur(8px)}
.hero:after{content:"";position:absolute;width:160px;height:160px;border-radius:50%;background:#38bdf8;opacity:.16;right:-50px;bottom:-70px;filter:blur(6px)}
.hero>*{position:relative;z-index:1}
.brand{font-size:10.5px;letter-spacing:2.4px;color:#c6d4ff;font-weight:800}
.hello{font-size:24px;font-weight:900;margin:8px 0 2px;display:flex;align-items:center;gap:10px}.sub{color:#d3dbf0;font-size:13px}
.bal{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}
.balbox{background:rgba(255,255,255,.11);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.16);border-radius:18px;padding:13px}
.balbox small{color:#d3dbf0;display:flex;align-items:center;gap:6px}.balbox b{display:block;font-size:24px;margin-top:2px;direction:ltr;text-align:right}
.actions{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}
.act{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:13px 4px;text-align:center;font-size:12.5px;transition:.15s}
.act:active{transform:scale(.95);background:var(--card2)}.act .ic{display:block;margin:0 auto 5px;width:26px;height:26px;color:var(--acc)}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.stat,.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:15px;min-width:0;animation:rise .45s both}
.stat small{display:flex;align-items:center;gap:6px;color:var(--muted)}.stat strong{display:block;font-size:23px;margin-top:3px}
.section{font-weight:800;font-size:15.5px;margin:22px 4px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.section>span{display:flex;align-items:center;gap:8px}.section .ic{color:var(--acc)}
.section a,.link{font-size:12.5px;color:var(--acc);font-weight:700;cursor:pointer}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px solid var(--line)}.row:last-child{border:0}
.row>span{min-width:0}.row b{direction:ltr;text-align:left}.row b.rtl{direction:rtl;text-align:right}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:13px 18px;border-radius:15px;font-weight:700;background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;box-shadow:0 8px 22px rgba(91,140,255,.28);transition:.15s}
.btn:active{transform:scale(.97)}.btn.full{width:100%}.btn.ghost{background:var(--card2);box-shadow:none;border:1px solid var(--line)}
.btn.good{background:linear-gradient(135deg,#1fb98b,#17a2b8)}.btn.bad{background:linear-gradient(135deg,#ff6b81,#e0457b)}.btn.sm{padding:9px 13px;font-size:13px;border-radius:12px}.btn[disabled]{opacity:.45;pointer-events:none}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;padding:3px 10px;border-radius:99px;background:rgba(45,212,160,.16);color:var(--good);font-weight:700;white-space:nowrap}.pill.off{background:rgba(255,255,255,.1);color:var(--muted)}.pill.bad{background:rgba(255,107,129,.16);color:var(--bad)}.pill.warn{background:rgba(255,201,77,.16);color:var(--warn)}
.bot{display:flex;gap:12px;align-items:center;width:100%;text-align:right;background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:14px;margin-bottom:10px;animation:rise .4s both;transition:.15s}
.bot:active{transform:scale(.985)}
.avatar{width:50px;height:50px;border-radius:16px;background:linear-gradient(135deg,rgba(91,140,255,.35),rgba(139,92,246,.35));display:grid;place-items:center;flex:none;color:#dfe8ff}
.avatar .ic{width:26px;height:26px}
.botinfo{min-width:0;flex:1}.botinfo b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.kcard{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:15px 12px;text-align:right;display:block;transition:.15s;min-height:132px;animation:rise .4s both;position:relative;overflow:hidden}
.kcard:active{transform:scale(.97)}.kcard .avatar{width:44px;height:44px;border-radius:14px;margin-bottom:8px}.kcard b{display:block}.kcard small{color:var(--muted);display:block;margin-top:2px}
.kcard .tagp{position:absolute;left:10px;top:10px}
.chips{display:flex;gap:8px;flex-wrap:wrap}.chips.scroll{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px;scrollbar-width:none;margin:0 -14px;padding:0 14px 4px}.chips.scroll::-webkit-scrollbar{display:none}
.chip{display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:99px;background:var(--card2);border:1px solid var(--line);font-weight:700;font-size:13px;white-space:nowrap;transition:.15s}.chip.on{background:linear-gradient(135deg,var(--acc),var(--acc2));border-color:transparent}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:4px;gap:4px;margin:14px 0 4px}
.seg button{padding:10px 6px;border-radius:12px;font-weight:700;font-size:13.5px;color:var(--muted);transition:.2s;display:flex;align-items:center;justify-content:center;gap:6px}
.seg button.on{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;box-shadow:0 6px 16px rgba(91,140,255,.3)}
.search{position:relative;margin:12px 0}.search input{padding-right:42px;direction:rtl;text-align:right}.search .ic{position:absolute;right:14px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.tx{display:flex;gap:11px;align-items:center;padding:11px 0;border-bottom:1px solid var(--line);width:100%;text-align:right}.tx:last-child{border:0}
.tx .ic-b{width:40px;height:40px;border-radius:13px;background:var(--card2);display:grid;place-items:center;flex:none;color:var(--acc)}.tx .m{flex:1;min-width:0}.tx .m small{display:block;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pos{color:var(--good)}.neg{color:var(--bad)}.amt{direction:ltr;font-weight:800;white-space:nowrap}
.codebox{background:rgba(0,0,0,.28);border:1px dashed var(--line);border-radius:12px;padding:10px;direction:ltr;text-align:left;word-break:break-all;font-family:ui-monospace,Menlo,monospace;font-size:12px}
.bottom{position:fixed;inset:auto 0 0 0;z-index:20;display:flex;justify-content:space-around;padding:7px 4px calc(7px + env(safe-area-inset-bottom));background:rgba(10,16,32,.9);backdrop-filter:blur(14px);border-top:1px solid var(--line)}
.bottom button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;color:var(--muted);padding:5px 0;border-radius:14px;position:relative;transition:.2s}.bottom button .ic{width:23px;height:23px}
.bottom button.active{color:#fff}.bottom button.active .ic{color:var(--acc);filter:drop-shadow(0 0 7px rgba(91,140,255,.8))}
.bottom button.active:before{content:"";position:absolute;top:-8px;width:26px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--acc),var(--acc2))}
.sheetbg{position:fixed;inset:0;z-index:50;background:rgba(3,6,14,.62);backdrop-filter:blur(3px);display:flex;align-items:flex-end;animation:fade .2s both}
.sheet{width:100%;max-width:780px;margin:auto;background:#121c35;border:1px solid var(--line);border-radius:28px 28px 0 0;padding:18px 16px calc(20px + env(safe-area-inset-bottom));max-height:90vh;overflow:auto;animation:up .28s both}
.sheet h3{margin:0 0 4px;font-size:18px;display:flex;align-items:center;gap:8px}.sheet .grab{width:42px;height:4px;border-radius:9px;background:var(--line);margin:-6px auto 12px}
.field{margin:13px 0}.field label{display:block;margin-bottom:6px;color:var(--muted);font-size:12.5px}
.err{color:var(--bad);font-size:13px;margin:8px 0;display:flex;gap:6px;align-items:flex-start}
.note{display:flex;gap:9px;align-items:flex-start;background:rgba(91,140,255,.1);border:1px solid rgba(91,140,255,.25);border-radius:14px;padding:11px 13px;font-size:13px;color:#cfdcff;margin:12px 0}.note.warn{background:rgba(255,201,77,.09);border-color:rgba(255,201,77,.3);color:#ffe3a1}.note .ic{margin-top:3px}
.toast{position:fixed;left:50%;bottom:108px;transform:translateX(-50%);z-index:90;background:#1b2747;border:1px solid var(--line);padding:12px 18px;border-radius:15px;max-width:88%;text-align:center;box-shadow:0 12px 34px rgba(0,0,0,.4);animation:up .25s both}
.toast.err{background:#3a1626;border-color:rgba(255,107,129,.4)}
.empty{text-align:center;color:var(--muted);padding:30px 10px}.empty .ic{display:block;margin:0 auto 8px;width:34px;height:34px;opacity:.6}
.error{background:rgba(255,107,129,.12);border:1px solid rgba(255,107,129,.3);border-radius:var(--r);padding:16px;margin-top:14px;line-height:1.9}
.spin{display:inline-block;width:18px;height:18px;border:2.5px solid rgba(255,255,255,.25);border-top-color:#fff;border-radius:50%;animation:sp .7s linear infinite;vertical-align:middle}
.skel{border-radius:var(--r);margin:10px 0;background:linear-gradient(100deg,rgba(255,255,255,.04) 30%,rgba(255,255,255,.1) 50%,rgba(255,255,255,.04) 70%);background-size:300% 100%;animation:shim 1.3s linear infinite}
.bar{height:8px;background:var(--card2);border-radius:9px;overflow:hidden}.bar>div{height:100%;background:linear-gradient(90deg,var(--acc),var(--acc2));border-radius:9px;transition:width .6s}
.back{margin:12px 0 0;color:var(--acc);font-weight:700;display:inline-flex;align-items:center;gap:6px}
.steps{display:flex;gap:6px;margin:14px 0}.steps i{flex:1;height:5px;border-radius:5px;background:var(--card2)}.steps i.on{background:linear-gradient(90deg,var(--acc),var(--acc2))}
.price-t{width:100%;border-collapse:collapse}.price-t td,.price-t th{padding:10px 4px;border-bottom:1px solid var(--line);text-align:right;font-weight:600}.price-t th{color:var(--muted);font-size:12px;font-weight:600}.price-t tr:last-child td{border:0}
.receipt{background:rgba(0,0,0,.22);border:1px dashed rgba(255,255,255,.2);border-radius:18px;padding:16px;margin-top:10px}
.receipt .big{text-align:center;font-size:26px;font-weight:900;margin:6px 0 12px}
.chart{display:flex;align-items:flex-end;gap:3px;height:120px;margin:10px 0 4px;direction:ltr}.chart i{flex:1;min-width:3px;border-radius:4px 4px 0 0;background:linear-gradient(180deg,var(--acc),var(--acc2));opacity:.9;min-height:2px;transition:height .6s}
.chart i.z{opacity:.25}
.flex{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.fade-in{animation:rise .4s both}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes fade{from{opacity:0}to{opacity:1}}@keyframes up{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}@keyframes sp{to{transform:rotate(360deg)}}@keyframes shim{to{background-position:-300% 0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
/* پنل رنگی هر ربات */
.idbox{display:flex;align-items:center;gap:8px;justify-content:space-between;background:var(--card);border:1px dashed var(--line);border-radius:12px;padding:8px 12px;margin:10px 0}.idbox b{flex:1;text-align:left;font-size:13px}
.rxes{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.rxe{min-width:48px;height:48px;border-radius:14px;border:1px solid var(--line);background:var(--card);font-size:22px;position:relative;padding:0 8px}.rxe small{display:block;font-size:10px;color:var(--muted);line-height:1}.rxe.on{border-color:#2aabee;box-shadow:0 0 0 2px #2aabee55}
.kcard{--th:#2aabee;--th2:#229ed9;background:linear-gradient(160deg,color-mix(in srgb,var(--th) 14%,var(--card)),var(--card) 70%);border-color:color-mix(in srgb,var(--th) 35%,var(--line))}.kcard .avatar{background:linear-gradient(135deg,var(--th),var(--th2))!important;color:#fff}
.th-selfbot{--th:#8b5cf6;--th2:#6d28d9}.th-member13{--th:#10b981;--th2:#047857}.th-uploader{--th:#f59e0b;--th2:#d97706}.th-groupmgr{--th:#3b82f6;--th2:#1d4ed8}
.th-saghipool{--th:#ec4899;--th2:#be185d}.th-gifthunter{--th:#ef4444;--th2:#b91c1c}.th-anonbot{--th:#64748b;--th2:#334155}.th-gamebot{--th:#f97316;--th2:#c2410c}
.th-mediabot{--th:#06b6d4;--th2:#0e7490}.th-contest{--th:#eab308;--th2:#a16207}.th-storebuilder{--th:#14b8a6;--th2:#0f766e}.th-ultrabot{--th:#a855f7;--th2:#7e22ce}.th-reactionbot{--th:#f43f5e;--th2:#be123c}

/* ───── v26: تم روز/شب + نوار بالا + برگشت شناور ───── */
:root[data-theme=light]{--bg:#f3f5fb;--bg2:#ffffff;--card:#ffffff;--card2:#eaeef7;--line:rgba(25,40,80,.12);--fg:#141a2b;--muted:#5b6784;--acc:#3b6df0;--acc2:#7c4ddb;--good:#0f9d72;--bad:#d6334f;--warn:#b7791f;--ton:#0b8fcb;--star:#c98a00}
:root[data-theme=light] body{background:radial-gradient(1200px 500px at 85% -10%,rgba(91,140,255,.16),transparent 60%),radial-gradient(900px 500px at -10% 10%,rgba(139,92,246,.10),transparent 60%),var(--bg)}
:root[data-theme=light] input,:root[data-theme=light] select{background:#fff;border-color:rgba(25,40,80,.18)}
:root[data-theme=light] input:focus{background:#fff}
:root[data-theme=light] .bottom{background:rgba(255,255,255,.94)}
:root[data-theme=light] .bottom button.active{color:#141a2b}
:root[data-theme=light] .sheet{background:#fff}
:root[data-theme=light] .sheetbg{background:rgba(20,30,60,.35)}
:root[data-theme=light] .note{color:#27458f}:root[data-theme=light] .note.warn{color:#7a5300;background:rgba(255,201,77,.18)}
:root[data-theme=light] .codebox,:root[data-theme=light] .receipt{background:#f1f4fb;border-color:rgba(25,40,80,.2)}
:root[data-theme=light] .toast{background:#fff;color:#141a2b;box-shadow:0 12px 34px rgba(20,30,60,.2)}
:root[data-theme=light] .toast.err{background:#fff0f3}
:root[data-theme=light] .pill.off{background:rgba(20,30,60,.08)}
:root[data-theme=light] .skel{background:linear-gradient(100deg,rgba(20,30,60,.05) 30%,rgba(20,30,60,.11) 50%,rgba(20,30,60,.05) 70%);background-size:300% 100%}
:root[data-theme=light] .avatar{color:#27458f}
:root[data-theme=light] .spin{border-color:rgba(20,30,60,.2);border-top-color:#3b6df0}
:root[data-theme=light] .btn .spin{border-color:rgba(255,255,255,.4);border-top-color:#fff}
.topbar{position:fixed;top:0;right:0;left:0;z-index:60;height:0;pointer-events:none}
.tbtn{position:fixed;z-index:60;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--card);border:1px solid var(--line);box-shadow:0 6px 18px rgba(0,0,0,.25);pointer-events:auto;color:var(--fg);backdrop-filter:blur(10px)}
.tbtn:active{transform:scale(.92)}.tbtn .ic{width:22px;height:22px}
#themeBtn{top:calc(10px + env(safe-area-inset-top));right:12px}
#backBtn,#closeBtn{bottom:calc(86px + env(safe-area-inset-bottom));left:12px}
#app{max-width:780px;margin:0 auto;padding:calc(58px + env(safe-area-inset-top)) 14px 0}
.tbtn[hidden]{display:none}
.hero{color:#eef2fb}.chip.on{color:#fff}

/* ───── v28: سرگرمی (انفجار) ───── */
.funcard{display:flex;align-items:center;gap:12px;padding:14px;border-radius:20px;background:linear-gradient(135deg,#4a2bd0,#e0436b);color:#fff;margin:14px 0;box-shadow:0 12px 30px rgba(120,50,200,.35)}
.funcard b{font-size:16px}.funcard small{opacity:.9;display:block}.funcard .ic{width:34px;height:34px}.funcard .btn{margin-inline-start:auto;background:#fff;color:#3a1fb0}
.crash{position:relative;height:230px;border-radius:24px;overflow:hidden;background:radial-gradient(600px 220px at 50% 110%,rgba(120,80,255,.35),transparent 70%),#0b1226;border:1px solid var(--line);display:grid;place-items:center;direction:ltr}
:root[data-theme=light] .crash{background:radial-gradient(600px 220px at 50% 110%,rgba(120,80,255,.25),transparent 70%),#1a2146}
.crash .mult{font-size:56px;font-weight:800;color:#fff;letter-spacing:-1px;font-variant-numeric:tabular-nums;z-index:2}
.crash.bust .mult{color:#ff5b7a}.crash.betting .mult{font-size:30px;color:#cfd8ff}
.crash .sub2{position:absolute;bottom:12px;left:0;right:0;text-align:center;color:#aeb9e6;font-size:12px;z-index:2}
.crash .rk{position:absolute;font-size:34px;z-index:1;transition:none;left:6%;bottom:6%;filter:drop-shadow(0 0 12px rgba(255,160,60,.8))}
.crash.bust .rk{filter:none}
.hist{display:flex;gap:6px;overflow-x:auto;padding:10px 0;direction:ltr}
.hist span{flex:none;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(255,91,122,.18);color:#ff7a93;font-variant-numeric:tabular-nums}
.hist span.hi{background:rgba(48,209,160,.18);color:#30d1a0}.hist span.mid{background:rgba(255,201,77,.2);color:#ffc94d}
.bets .row b.win{color:var(--good)}.bets .row b.lose{color:var(--bad)}.bets .me{background:rgba(110,140,255,.14);border-radius:10px}
.coins{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--card2);font-weight:700}
.betbar{display:grid;grid-template-columns:1fr auto;gap:8px;margin:10px 0}

.funrow{display:flex;align-items:center;gap:14px;cursor:pointer;margin:10px 0}.funrow .gic{font-size:34px;width:54px;height:54px;border-radius:16px;background:var(--card2);display:grid;place-items:center}
.dbox{width:100%;max-width:520px;margin:8px auto;border-radius:14px;overflow:hidden;border:2px solid #2a3350;background:#2f8f3e;line-height:0;touch-action:none}.dbox canvas{width:100%;image-rendering:pixelated;display:block}
.dpad{display:flex;justify-content:space-between;align-items:center;margin:10px 4px 14px;direction:ltr;user-select:none;-webkit-user-select:none;touch-action:none}
.dpad button{touch-action:none;-webkit-touch-callout:none;user-select:none;border:0;color:#fff;font-size:22px;border-radius:16px;background:var(--card2);width:64px;height:58px;margin:3px;box-shadow:inset 0 0 0 1px var(--line)}
.dpad .dp{display:flex;flex-direction:column;align-items:center}.dpad .dp>div{display:flex}.dpad button:active{background:var(--acc)}
.dpad .dbomb{width:96px;height:96px;border-radius:50%;font-size:34px;background:linear-gradient(135deg,#ff6b81,#e0457b);display:flex;flex-direction:column;align-items:center;justify-content:center}.dpad .dbomb small{font-size:12px;line-height:1}
:root[data-theme=light] .dpad button{color:#222}:root[data-theme=light] .dpad .dbomb{color:#fff}
/* ───── v30: بازی‌های ۲ نفره ───── */
.pvhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;direction:rtl}
.pchip{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:99px;background:color-mix(in srgb,var(--pc) 18%,transparent);border:1px solid color-mix(in srgb,var(--pc) 55%,transparent);font-weight:700;font-size:13px;max-width:38%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.pchip .ic{color:var(--pc)}.pchip small{opacity:.7;font-weight:600}
.pvt{font-size:20px;font-variant-numeric:tabular-nums;letter-spacing:1px}
.arena{position:relative;width:100%;max-width:520px;margin:0 auto;border-radius:16px;overflow:hidden;border:2px solid rgba(90,140,255,.35);background:#0b1430;line-height:0;touch-action:none;box-shadow:0 10px 30px rgba(20,40,120,.35)}
.arena canvas{display:block;margin:0 auto;max-width:100%}
.pvwarn{position:absolute;left:0;right:0;top:8px;text-align:center;line-height:1.4;font-size:12.5px;font-weight:800;color:#fff;text-shadow:0 1px 6px #000}.pvwarn.hot{color:#ff7a86}
.ctl{display:flex;align-items:center;justify-content:space-between;margin:12px 6px 6px;direction:ltr;user-select:none;-webkit-user-select:none;touch-action:none}
.stats{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--muted);direction:rtl;align-items:flex-start}.stats span{display:flex;gap:5px;align-items:center}.stats .on{color:var(--good)}
.actbtn{width:104px;height:104px;border-radius:50%;border:0;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-weight:800;touch-action:none;-webkit-touch-callout:none;box-shadow:0 10px 26px rgba(224,67,107,.4);flex:none}
.actbtn .ic{width:38px;height:38px}.actbtn small{font-size:12px;line-height:1}.actbtn:active{transform:scale(.94)}
.actbtn.bomb{background:linear-gradient(135deg,#ff8a3d,#e0436b)}.actbtn.fire{background:linear-gradient(135deg,#2fd9a0,#0b86a8);box-shadow:0 10px 26px rgba(20,170,160,.4)}
.potline{display:flex;gap:8px;align-items:center;justify-content:center;margin:10px 0;color:var(--muted);font-size:13px}.potline .ic{color:var(--warn)}.potline b{color:var(--fg);display:inline-flex;gap:3px;align-items:center}
.tkhud{display:flex;align-items:center;justify-content:space-between;margin:0 2px 6px;direction:ltr}.tkp{display:flex;gap:8px;align-items:center}.tkp .pc{display:inline-flex}.tkp .pc .ic{width:15px;height:15px}.bs{display:inline-flex;gap:3px;align-items:center;font-size:12px;color:var(--muted)}.botc{font-size:12px;color:var(--muted);display:inline-flex;gap:4px;align-items:center}
.chwrap{max-width:520px;margin:0 auto}.chbar{display:flex;align-items:center;justify-content:space-between;padding:6px 4px;opacity:.75}.chbar.on{opacity:1}.chbar.on .clk{color:#fff;background:linear-gradient(135deg,var(--acc),var(--acc2))}
.clk{font-variant-numeric:tabular-nums;font-size:18px;padding:3px 12px;border-radius:12px;background:var(--card2)}.clk.low{color:#fff!important;background:#e0436b!important}
.board{display:grid;grid-template-columns:repeat(8,1fr);direction:ltr;border-radius:12px;overflow:hidden;border:2px solid rgba(90,140,255,.35);box-shadow:0 10px 30px rgba(20,40,120,.3);aspect-ratio:1;position:relative;user-select:none;-webkit-user-select:none}
.board::after{content:"3aghi";position:absolute;inset:0;display:grid;place-items:center;font:900 20vw/1 system-ui;color:rgba(255,255,255,.05);pointer-events:none}
.sq{position:relative;border:0;padding:0;display:grid;place-items:center;aspect-ratio:1;touch-action:manipulation}
.sq i{position:absolute;font-size:9px;font-style:normal;font-weight:800;opacity:.6;color:#1b2140;line-height:1}.sq .rk{top:2px;left:3px}.sq .fl{bottom:2px;right:3px}
.sq svg.pc{width:88%;height:88%;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));pointer-events:none}
.promo{display:flex;gap:8px;justify-content:center;margin:8px 0}.promo button{width:58px;height:58px;border-radius:14px;background:#dfe6ff;border:2px solid var(--acc)}.promo svg{width:100%;height:100%}
.chmoves{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;direction:ltr}.chmoves span{background:var(--card2);padding:2px 9px;border-radius:99px;font-size:12px;font-variant-numeric:tabular-nums}
.funrow{width:100%;text-align:right}.funrow .gic{width:58px;height:58px;color:var(--acc);font-size:0}.funrow .entry{display:flex;gap:4px;align-items:center;color:var(--good);margin-top:2px}.funrow .entry .ic{width:15px;height:15px}
.brandline{display:flex;justify-content:center;align-items:center;gap:6px;margin:18px 0 4px;color:var(--muted);font-weight:800;letter-spacing:1px}.brandtag{display:inline-flex;gap:4px;align-items:center;color:var(--muted);font-weight:800;font-size:12px}
.card.result{text-align:center;padding:18px}.card.result .ric{color:var(--muted)}.card.result.win .ric{color:var(--warn)}.card.result.lose .ric{color:var(--bad)}.card.result.burn .ric{color:#ff8a3d}
.prize{display:flex;gap:10px;justify-content:center;font-size:19px;margin-top:8px}.pc{display:inline-flex;gap:4px;align-items:center}
.crash .rk .ic{width:44px;height:44px;color:#ffb36b}.crash.bust .rk .ic{color:#ff5b7a}

/* ───── v30.2: پد صلیبی، شطرنج طلایی/مرواریدی، کاور بازی‌ها ───── */
.pad{position:relative;width:156px;height:156px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:4px;touch-action:none;flex:none;direction:ltr}
.pad .pb{display:grid;place-items:center;border-radius:16px;background:var(--card2);border:1px solid var(--line);box-shadow:0 4px 12px rgba(0,0,0,.25);pointer-events:none;transition:transform .06s,background .06s}
.pad .pb .ar{width:60%;height:60%;fill:currentColor;opacity:.85}
.pad .u{grid-area:1/2}.pad .l{grid-area:2/1}.pad .r{grid-area:2/3}.pad .d{grid-area:3/2}
.pad .l .ar{transform:rotate(-90deg)}.pad .r .ar{transform:rotate(90deg)}.pad .d .ar{transform:rotate(180deg)}
.pad .mid{grid-area:2/2;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.14),transparent 70%);pointer-events:none}
.pad[data-d="up"] .u,.pad[data-d="down"] .d,.pad[data-d="left"] .l,.pad[data-d="right"] .r{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;transform:scale(.93);border-color:transparent}
.sq.lt{background:#e9edf5}.sq.dk{background:#5f7499}
.sq.last{box-shadow:inset 0 0 0 100px rgba(40,210,170,.38)}.sq.sel{box-shadow:inset 0 0 0 3px #19d3a2,inset 0 0 0 100px rgba(40,210,170,.28)}
.sq.tgt::before{content:"";width:30%;height:30%;border-radius:50%;background:rgba(15,25,60,.45);position:absolute}
svg.pc.pw *{fill:url(#gPW);stroke:#1c2a55;stroke-width:1.5;stroke-linejoin:round}svg.pc.pb *{fill:url(#gPB);stroke:#4a2f00;stroke-width:1.5;stroke-linejoin:round}
svg.pc.pw .hl,svg.pc.pb .hl{fill:none;stroke:rgba(255,255,255,.75);stroke-width:1;stroke-linecap:round}svg.pc .cut,svg.pc .cross{fill:none}svg.pc.pw .cut,svg.pc.pw .cross{stroke:#1c2a55}svg.pc.pb .cut,svg.pc.pb .cross{stroke:#4a2f00}svg.pc .eye{stroke:none}svg.pc.pw .eye{fill:#1c2a55}svg.pc.pb .eye{fill:#4a2f00}
.gcard{display:block;width:100%;padding:0;overflow:hidden;text-align:right;margin:12px 0;cursor:pointer;transition:transform .15s}.gcard:active{transform:scale(.985)}
.cover{position:relative;height:138px;overflow:hidden;--cv1:#0f1a36;--cv2:#14224a}.cover svg{width:100%;height:100%;display:block}
.cv-tank{--cv1:#0d1830;--cv2:#13244a}.cv-chess{--cv1:#2a3350;--cv2:#c9d3e6}
:root[data-theme=light] .cover{--cv1:#dfe8ff;--cv2:#cdd9fb}:root[data-theme=light] .cv-tank{--cv1:#e6efe6;--cv2:#d3e2d6}:root[data-theme=light] .cv-chess{--cv1:#6f84ab;--cv2:#eef2fa}
.cvt{position:absolute;inset:auto 0 0 0;padding:26px 14px 10px;background:linear-gradient(0deg,rgba(6,10,26,.82),transparent);color:#fff;font-size:18px;display:flex;justify-content:flex-start}
.gbody{padding:10px 14px 14px}.gbody .entry{display:flex;gap:4px;align-items:center;color:var(--good);margin-top:4px;flex-wrap:wrap}.gbody .entry .ic{width:15px;height:15px}
.gk{display:inline-flex;align-items:center;gap:6px}.gk .ic{width:20px;height:20px}.gk.ok{color:var(--good)}.gk.no{color:var(--bad)}
textarea{font:inherit;color:var(--fg);background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:14px;padding:12px 14px;outline:none}
</style></head><body><svg width="0" height="0" style="position:absolute" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><symbol id="i-home" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M5 10.5 12 4.5l7 6V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M3.8 11.2 12 4l8.2 7.2M9.6 20v-5.2h4.8V20"/></symbol><symbol id="i-wallet" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3" y="6.5" width="18" height="13.5" rx="3.2"/><path d="M5.5 6.5 16.6 4A1.6 1.6 0 0 1 18.6 5.6v.9"/><rect x="3" y="6.5" width="18" height="13.5" rx="3.2"/><path d="M16.8 12.5H21v3.5h-4.2a1.75 1.75 0 0 1 0-3.5z"/></symbol><symbol id="i-store" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M4.5 10h15v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/><path d="M3.6 10 5.2 4.5h13.6L20.4 10M3.6 10a2.8 2.8 0 0 0 5.47 0 2.8 2.8 0 0 0 5.86 0 2.8 2.8 0 0 0 5.47 0M9.6 20v-5h4.8v5"/></symbol><symbol id="i-bot" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="5" y="8.5" width="14" height="11" rx="3.6"/><rect x="5" y="8.5" width="14" height="11" rx="3.6"/><path d="M12 5v3.5M9.4 13.2v1.4M14.6 13.2v1.4M9.4 17.2h5.2M3 12.5v3M21 12.5v3"/><circle cx="12" cy="4.2" r="1.1"/></symbol><symbol id="i-gift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="4" y="10.5" width="16" height="9.5" rx="2"/><path d="M4 10.5h16V20H4zM3.4 7.2h17.2v3.3H3.4zM12 7.2V20M12 7.2C10.6 3.6 6.8 4.2 7.2 6c.2.9 1.8 1.2 4.8 1.2zM12 7.2c1.4-3.6 5.2-3 4.8-1.2-.2.9-1.8 1.2-4.8 1.2z"/></symbol><symbol id="i-crown" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M4.2 8.2 8.4 12 12 5.6 15.6 12l4.2-3.8-1.6 10H5.8z"/><path d="M4.2 8.2 8.4 12 12 5.6 15.6 12l4.2-3.8-1.6 10H5.8zM6.2 21h11.6"/></symbol><symbol id="i-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 3.2 5 6v5.6c0 4.3 2.9 7.5 7 9.2 4.1-1.7 7-4.9 7-9.2V6z"/><path d="M12 3.2 5 6v5.6c0 4.3 2.9 7.5 7 9.2 4.1-1.7 7-4.9 7-9.2V6z"/></symbol><symbol id="i-shield-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 3.2 5 6v5.6c0 4.3 2.9 7.5 7 9.2 4.1-1.7 7-4.9 7-9.2V6z"/><path d="M12 3.2 5 6v5.6c0 4.3 2.9 7.5 7 9.2 4.1-1.7 7-4.9 7-9.2V6zM8.8 12.2l2.2 2.2 4.3-4.4"/></symbol><symbol id="i-ton" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 3.2 4.2 9.4 12 20.8l7.8-11.4z"/><path d="M12 3.2 4.2 9.4 12 20.8l7.8-11.4zM4.2 9.4h15.6M12 3.2v17.6"/></symbol><symbol id="i-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="m12 3.2 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z"/><path d="m12 3.2 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z"/></symbol><symbol id="i-down" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 7.5v8.2M8.6 12.4 12 15.8l3.4-3.4"/></symbol><symbol id="i-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 16.5V8.3M8.6 11.6 12 8.2l3.4 3.4"/></symbol><symbol id="i-swap" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3" y="4.5" width="18" height="15" rx="4.5"/><path d="M7 9h10.5M14.5 6 17.5 9l-3 3M17 15H6.5M9.5 12l-3 3 3 3"/></symbol><symbol id="i-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></symbol><symbol id="i-add" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></symbol><symbol id="i-minus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></symbol><symbol id="i-refresh" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.2A8 8 0 0 0 5.6 7M4 4v3.8h3.8M4 12.8A8 8 0 0 0 18.4 17M20 20v-3.8h-3.8"/></symbol><symbol id="i-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="8.5" y="8.5" width="11.5" height="11.5" rx="3"/><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="3"/><path d="M15.5 8.5v-2a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2"/></symbol><symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="6" cy="12" r="2.6"/><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="18" cy="6" r="2.6"/><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="18" cy="18" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="m8.3 10.8 7.4-3.6M8.3 13.2l7.4 3.6"/></symbol><symbol id="i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.2 13.8a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M13.8 10.2a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1"/></symbol><symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.6 4.4 4.4L19 7.4"/></symbol><symbol id="i-check-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m8 12.4 2.8 2.8L16.2 9.6"/></symbol><symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 6.2l11.6 11.6M17.8 6.2 6.2 17.8"/></symbol><symbol id="i-rocket" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8c3.4 2 5 5.2 5 8.7 0 2-.5 3.6-1.3 5H8.3c-.8-1.4-1.3-3-1.3-5 0-3.5 1.6-6.7 5-8.7z"/><circle cx="12" cy="9.5" r="1.7"/><path d="M8.3 16.5 5.8 19l2.7-.6M15.7 16.5l2.5 2.5-2.7-.6M12 18.5v3"/></symbol><symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></symbol><symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></symbol><symbol id="i-x-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></symbol><symbol id="i-arrow-r" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12h15M13.5 6l6 6-6 6"/></symbol><symbol id="i-chev-l" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></symbol><symbol id="i-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 7.2V12l3.2 2"/></symbol><symbol id="i-hourglass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M7 3.8h10v3.7a5 5 0 0 1-2.6 4.4L12 12l-2.4-.1A5 5 0 0 1 7 7.5z"/><path d="M6.2 3.8h11.6M6.2 20.2h11.6M7 3.8v3.7a5 5 0 0 0 2.6 4.4L12 12l-2.4.1A5 5 0 0 0 7 16.5v3.7M17 3.8v3.7a5 5 0 0 1-2.6 4.4L12 12l2.4.1A5 5 0 0 1 17 16.5v3.7"/></symbol><symbol id="i-users" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="9" cy="8.2" r="3.5"/><circle cx="9" cy="8.2" r="3.5"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M15.6 4.9a3.5 3.5 0 0 1 0 6.6M17.6 14.4A6.2 6.2 0 0 1 21.2 20"/></symbol><symbol id="i-users-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="9" cy="8.2" r="3.5"/><circle cx="9" cy="8.2" r="3.5"/><path d="M2.8 20a6.2 6.2 0 0 1 11.2-3.6M18 9v6M15 12h6"/></symbol><symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="8.2" r="3.8"/><circle cx="12" cy="8.2" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></symbol><symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="11" cy="11" r="6.6"/><circle cx="11" cy="11" r="6.6"/><path d="m16 16 4.6 4.6"/></symbol><symbol id="i-filter" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M4 5.2h16l-6.2 7.4v6.2l-3.6 1.6v-7.8z"/><path d="M4 5.2h16l-6.2 7.4v6.2l-3.6 1.6v-7.8z"/></symbol><symbol id="i-receipt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M6 3.2h12V21l-2.5-1.7L13 21l-2.5-1.7L8 21l-2-1.5z"/><path d="M6 3.2h12V21l-2.5-1.7L13 21l-2.5-1.7L8 21l-2-1.5zM9.2 8h5.6M9.2 12h5.6"/></symbol><symbol id="i-play" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m10.2 8.6 5.2 3.4-5.2 3.4z"/></symbol><symbol id="i-stop" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.5" y="3.5" width="17" height="17" rx="5"/><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><rect x="9" y="9" width="6" height="6" rx="1.4"/></symbol><symbol id="i-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M6.4 7.5h11.2l-.9 12a1.5 1.5 0 0 1-1.5 1.4H8.8a1.5 1.5 0 0 1-1.5-1.4z"/><path d="M4.5 7.5h15M9.5 7.5V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2.5M6.4 7.5l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.9-12M10 11.5v5M14 11.5v5"/></symbol><symbol id="i-edit" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M4 20v-3.6L16.4 4a1.6 1.6 0 0 1 2.2 0l1.4 1.4a1.6 1.6 0 0 1 0 2.2L7.6 20z"/><path d="M4 20v-3.6L16.4 4a1.6 1.6 0 0 1 2.2 0l1.4 1.4a1.6 1.6 0 0 1 0 2.2L7.6 20zM14.4 6l3.6 3.6"/></symbol><symbol id="i-sliders" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3" y="4" width="18" height="16" rx="5"/><path d="M7 8h10M7 12h10M7 16h10"/><circle cx="9" cy="8" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="10" cy="16" r="1.6"/></symbol><symbol id="i-tag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M3.5 12.4V4.6a1 1 0 0 1 1-1h7.8l8.2 8.2a1.6 1.6 0 0 1 0 2.3l-6.2 6.2a1.6 1.6 0 0 1-2.3 0z"/><path d="M3.5 12.4V4.6a1 1 0 0 1 1-1h7.8l8.2 8.2a1.6 1.6 0 0 1 0 2.3l-6.2 6.2a1.6 1.6 0 0 1-2.3 0z"/><circle cx="8" cy="8" r="1.4"/></symbol><symbol id="i-phone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="6.5" y="2.8" width="11" height="18.4" rx="3"/><rect x="6.5" y="2.8" width="11" height="18.4" rx="3"/><path d="M10.5 18h3"/></symbol><symbol id="i-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="5" y="10.5" width="14" height="10" rx="3"/><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5M12 14.5v2.5"/></symbol><symbol id="i-key" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="8" cy="15" r="4.5"/><circle cx="8" cy="15" r="4.5"/><path d="M11.3 11.7 20 3M16 7l2.5 2.5"/></symbol><symbol id="i-bolt" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M13.4 2.8 5 13.2h6l-1.2 8 8.6-10.6h-6.2z"/><path d="M13.4 2.8 5 13.2h6l-1.2 8 8.6-10.6h-6.2z"/></symbol><symbol id="i-bolt-sq" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.8" y="3.8" width="16.4" height="16.4" rx="5"/><rect x="3.8" y="3.8" width="16.4" height="16.4" rx="5"/><path d="M13 7.2 8.8 12.6h3.2l-.8 4.2 4.2-5.4H12.200z"/></symbol><symbol id="i-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M7.8 16.5v-4M12 16.5V8M16.2 16.5v-6.2"/><rect x="3.5" y="3.5" width="17" height="17" rx="4"/></symbol><symbol id="i-info" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.7v.1"/></symbol><symbol id="i-warn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M10.3 4.6 2.9 17.4A2 2 0 0 0 4.6 20.4h14.8a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z"/><path d="M10.3 4.6 2.9 17.4A2 2 0 0 0 4.6 20.4h14.8a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0zM12 9.6v4M12 16.8v.1"/></symbol><symbol id="i-package" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 3 4 7.2v9.6L12 21l8-4.2V7.2z"/><path d="M12 3 4 7.2v9.6L12 21l8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21"/></symbol><symbol id="i-inbox" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M3.5 13.5 6 5.5a1.5 1.5 0 0 1 1.4-1h9.2a1.5 1.5 0 0 1 1.4 1l2.5 8v4.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M3.5 13.5h5l1 2.5h5l1-2.5h5M12 4.5v5.5M9.6 8l2.4 2.4L14.4 8"/></symbol><symbol id="i-send" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M20.5 3.5 3.8 10.3l6 2.4 2.4 6z"/><path d="M20.5 3.5 3.8 10.3l6 2.4 2.4 6zM9.8 12.7l4.4-4.2"/></symbol><symbol id="i-undo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 7.5H15a4.5 4.5 0 0 1 0 9H8M8.5 7.5 11.5 4.5M8.5 7.5l3 3"/></symbol><symbol id="i-percent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M15.4 8.6 8.6 15.4"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/></symbol><symbol id="i-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M3.3 12h17.4M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/></symbol><symbol id="i-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2"/><path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4"/></symbol><symbol id="i-coins" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse fill="currentColor" fill-opacity=".2" stroke="none" cx="12" cy="6.8" rx="7.2" ry="3"/><ellipse cx="12" cy="6.8" rx="7.2" ry="3"/><path d="M4.8 6.8v5.2c0 1.7 3.2 3 7.2 3s7.2-1.3 7.2-3V6.8M4.8 12v5.2c0 1.7 3.2 3 7.2 3s7.2-1.3 7.2-3V12"/></symbol><symbol id="i-film" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.5" y="5" width="17" height="14" rx="3.2"/><rect x="3.5" y="5" width="17" height="14" rx="3.2"/><path d="M7.8 5v14M16.2 5v14M3.5 9.7h4.3M3.5 14.3h4.3M16.2 9.7h4.3M16.2 14.3h4.3"/></symbol><symbol id="i-ghost" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M5 20.5V10a7 7 0 0 1 14 0v10.5l-2.4-1.9-2.3 1.9-2.3-1.9-2.3 1.9-2.4-1.9z"/><path d="M5 20.5V10a7 7 0 0 1 14 0v10.5l-2.4-1.9-2.3 1.9-2.3-1.9-2.3 1.9-2.4-1.9z"/><circle cx="9.6" cy="10.4" r="1.1"/><circle cx="14.4" cy="10.4" r="1.1"/></symbol><symbol id="i-trophy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M8 3.8h8v5.2a4 4 0 0 1-8 0z"/><path d="M8 3.8h8v5.2a4 4 0 0 1-8 0zM8 5.8H5v1.6A3 3 0 0 0 8 10.4M16 5.8h3v1.6a3 3 0 0 1-3 3M12 13v4M9 20.2h6M9.8 17h4.4"/></symbol><symbol id="i-bag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M5.2 8h13.6l-1 12H6.2z"/><path d="M5.2 8h13.6l-1 12H6.2zM9 10.5V7a3 3 0 0 1 6 0v3.5"/></symbol><symbol id="i-bomb" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle fill="currentColor" fill-opacity=".2" stroke="none" cx="10.8" cy="14" r="6.6"/><circle cx="10.8" cy="14" r="6.6"/><path d="M15.4 9.4 17.6 7.2c.9-.9 2.2-.9 3 0M20.6 3.6v1.6M22 4.4h-1.6M18.2 3.2l.8.9M8 12.2a3.4 3.4 0 0 1 2-1.6"/></symbol><symbol id="i-burst" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="m12 2.8 2 4.4 4.7-1.5-1.5 4.7 4.4 2-4.4 2 1.5 4.7-4.7-1.5-2 4.4-2-4.4-4.7 1.5 1.5-4.7-4.4-2 4.4-2-1.5-4.7 4.7 1.5z"/><path d="m12 2.8 2 4.4 4.7-1.5-1.5 4.7 4.4 2-4.4 2 1.5 4.7-4.7-1.5-2 4.4-2-4.4-4.7 1.5 1.5-4.7-4.4-2 4.4-2-1.5-4.7 4.7 1.5z"/></symbol><symbol id="i-tank" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.2" y="13" width="17.6" height="6" rx="3"/><rect x="3.2" y="13" width="17.6" height="6" rx="3"/><path d="M7.6 13v-2.6a1.6 1.6 0 0 1 1.6-1.6h5a1.6 1.6 0 0 1 1.6 1.6V13M15.8 10.2h5.6M7.5 16h.1M12 16h.1M16.5 16h.1"/></symbol><symbol id="i-rook" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M7.2 20h9.6l-.9-8.4H8.1z"/><path d="M7.2 20h9.6l-.9-8.4H8.1zM5.8 20h12.4M8.1 11.6 7.4 8.4h9.2l-.7 3.2M7.4 8.4V4.6h2.3v1.8h1.1V4.6h2.4v1.8h1.1V4.6h2.3v3.8"/></symbol><symbol id="i-flag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M6 4.5h11l-2.6 3.6L17 11.7H6z"/><path d="M6 21V4M6 4.5h11l-2.6 3.6L17 11.7H6"/></symbol><symbol id="i-flame" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 21c-3.6 0-6-2.4-6-5.6 0-3 2.2-4.6 3.4-7 .4 1.6 1.2 2.4 2 2.8C11.2 8 11.8 5.4 13 3c3.6 2.4 5 5.6 5 8.8 0 5.6-2.6 9.2-6 9.2z"/><path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3 2.2-4.6 3.4-7 .4 1.6 1.2 2.4 2 2.8C11.2 8 11.8 5.4 13 3c3.6 2.4 5 5.6 5 8.8 0 5.6-2.6 9.2-6 9.2z"/></symbol><symbol id="i-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 19.8 7.3v9.4L12 21.2 4.2 16.7V7.3z"/><path d="M9 9.4h5.6l-2.8 3c1.8 0 3 1 3 2.4 0 1.5-1.3 2.6-3.1 2.6-1 0-1.9-.3-2.6-.9"/></symbol><symbol id="i-gamepad" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="2.8" y="7" width="18.4" height="11" rx="5.5"/><rect x="2.8" y="7" width="18.4" height="11" rx="5.5"/><path d="M8 10.5v4M6 12.5h4M15.6 11.4v.1M18 13.6v.1"/></symbol><symbol id="i-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M12 20.2S4.5 15.7 4.5 10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.7-7.5 10.2-7.5 10.2z"/><path d="M12 20.2S4.5 15.7 4.5 10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.7-7.5 10.2-7.5 10.2z"/></symbol><symbol id="i-cloud-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M7 18.2a4.6 4.6 0 0 1-.7-9.1A6 6 0 0 1 17.8 8 4.8 4.8 0 0 1 17 18.2z"/><path d="M7 18.2a4.6 4.6 0 0 1-.7-9.1A6 6 0 0 1 17.8 8 4.8 4.8 0 0 1 17 18.2M12 16v-6M9.4 12.4 12 9.8l2.6 2.6"/></symbol><symbol id="i-list" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke="none" x="3.5" y="4" width="17" height="16" rx="4"/><path d="M8 9h8M8 12h8M8 15h5"/><rect x="3.5" y="4" width="17" height="16" rx="4"/></symbol><symbol id="i-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke="none" d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></symbol></defs></svg></svg><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gPW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#aebddc"/></linearGradient><linearGradient id="gPB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".55" stop-color="#e0a21b"/><stop offset="1" stop-color="#8f5a00"/></linearGradient></defs></svg><div id="app" data-loading="1"><div class="skel" style="height:160px;margin:14px"></div></div><nav class="bottom" id="nav"></nav><div id="layer"></div><div class="topbar"><button class="tbtn" id="themeBtn" aria-label="تم"></button><button class="tbtn" id="backBtn" aria-label="بازگشت" hidden></button><button class="tbtn" id="closeBtn" aria-label="بستن" hidden></button></div><script>"use strict";
let tg=window.Telegram&&window.Telegram.WebApp;
function getInit(){try{const w=window.Telegram&&window.Telegram.WebApp;if(w&&w.initData)return w.initData}catch(e){}try{const h=new URLSearchParams(location.hash.slice(1));const d=h.get("tgWebAppData");if(d){try{sessionStorage.setItem("tgi",d)}catch(e){}return d}}catch(e){}try{return sessionStorage.getItem("tgi")||""}catch(e){}return ""}
(function(){let tried=0;function boot(){const s=document.createElement("script");s.src=tried?"https://telegram.org/js/telegram-web-app.js":"/app/tg.js";s.async=true;s.onerror=function(){if(!tried++)boot()};s.onload=function(){tg=window.Telegram&&window.Telegram.WebApp;try{tg&&tg.ready&&tg.ready();tg&&tg.expand&&tg.expand()}catch(e){}try{window.__tgReady&&window.__tgReady()}catch(e){}};document.head.appendChild(s)}boot()})();
window.addEventListener("error",function(e){const a=document.getElementById("app");if(a&&a.dataset.loading)a.innerHTML='<div class="error">خطای جاوااسکریپت: '+String(e.message||e).replace(/</g,"&lt;")+'</div>'});
setTimeout(function(){const a=document.getElementById("app");if(a&&a.dataset.loading)a.innerHTML='<div class="error">پاسخی از سرور نیامد. اینترنت/فیلترشکن را چک کن و دوباره باز کن.</div>'},15000);

/* ───── ثابت‌ها ───── */
const KIND_ICON={member13:"users-plus",selfbot:"bolt-sq",gifthunter:"target",groupmgr:"shield-check",saghipool:"coins",mediabot:"film",anonbot:"ghost",contest:"trophy",storebuilder:"bag",gamebot:"gamepad",ultrabot:"star",reactionbot:"heart",uploader:"cloud-up"};
const TX_LABEL={deposit:"شارژ",referral:"پاداش زیرمجموعه",transfer_in:"انتقال دریافتی",transfer_out:"انتقال ارسالی",purchase:"خرید",withdraw_hold:"درخواست برداشت",withdraw_reject:"بازگشت برداشت",restore:"بازگشت وجه",refund:"بازگشت وجه",admin_add:"شارژ مدیر",admin_sub:"کسر مدیر",commission:"کمیسیون",wide_claim:"درآمد گسترده",game_win:"برد بازی",wide_refund:"بازگشت کمپین"};
const TX_ICON={deposit:"down",referral:"gift",transfer_in:"inbox",transfer_out:"send",purchase:"bag",withdraw_hold:"up",withdraw_reject:"undo",restore:"undo",refund:"undo",admin_add:"plus",admin_sub:"minus",commission:"percent",wide_claim:"globe",game_win:"trophy",wide_refund:"undo"};
const WD_STATUS={pending:["در انتظار","warn"],paid:["پرداخت شد","good"],rejected:["رد شد","bad"]};
const ORD_ST={paid:["در انتظار تحویل","warn"],delivered:["تحویل شد","good"],refunded:["برگشت خورد","off"],failed:["ناموفق","bad"]};
const CN={ton:"تون",stars:"استارز"};
const S={tab:"home",me:null,ov:null,bots:[],wallet:null,wide:null,income:null,admin:null,market:null,amarket:null,billboards:null,bbadmin:null,bbIndex:0,pricing:null,coupons:null,fun:null,duel:null,funadm:null,duelAdm:null,game:null,report:null,aorders:null,kinds:null,
 bsub:"new",bq:"",bflt:"all",kind:null,wz:null,msub:"shop",mq:"",win:null,prod:null,selAcc:null,selTier:"normal",asub:"wd",aoflt:"",aouser:"",rdays:30,rcur:"ton",
 detail:null,lg:null,tcAddr:"",tcBal:null,tcFail:false};
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fa=n=>Number(n||0).toLocaleString("fa-IR");
const tonF=x=>Number(x||0).toLocaleString("en-US",{maximumFractionDigits:3});
const starF=x=>Number(x||0).toLocaleString("en-US");
const noEmoji=s=>String(s==null?"":s).replace(/[\u{1F000}-\u{1FFFF}☀-➿⬀-⯿←-⇿️‍]/gu,"").replace(/\s+/g," ").trim();
const I=(n,c)=>'<svg class="ic '+(c||"")+'" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const kI=(k,c)=>I(KIND_ICON[k]||"bot",c);
const curI=c=>I(c==="ton"?"ton":"star","c-"+c);
const money=(c,x)=>'<span class="money">'+(c==="ton"?tonF(x):starF(x))+curI(c)+'</span>';
const moneyT=(c,x)=>(c==="ton"?tonF(x):starF(x))+" "+CN[c];
const bdi=s=>'<bdi dir="ltr">'+esc(s)+'</bdi>';
const short=a=>a&&a.length>16?a.slice(0,7)+"…"+a.slice(-6):(a||"");
const skel=(n,h)=>Array.from({length:n||3},()=>'<div class="skel" style="height:'+(h||64)+'px"></div>').join("");
const empty=(ic,t)=>'<div class="empty">'+I(ic||"package")+t+'</div>';
function when(s){try{const d=new Date(s);if(isNaN(d))return s||"";return d.toLocaleDateString("fa-IR")+" "+d.toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"})}catch(e){return s||""}}
function dayF(s){try{return new Date(s+"T00:00:00").toLocaleDateString("fa-IR",{month:"numeric",day:"numeric"})}catch(e){return s}}

async function api(path,body){const o={headers:{Authorization:"tma "+getInit()}};if(body!==undefined){o.method="POST";o.headers["Content-Type"]="application/json";o.body=JSON.stringify(body)}const r=await fetch(path,o);let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw Error(j.error||"خطا در ارتباط با سرور");return j}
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
function loadTC(){if(tc||tcLoading)return;tcLoading=true;const s=document.createElement("script");s.src="https://unpkg.com/@tonconnect/ui@2.0.9/dist/tonconnect-ui.min.js";s.async=true;s.onload=initTC;s.onerror=()=>{S.tcFail=true};document.head.appendChild(s)}
function initTC(){try{tc=new TON_CONNECT_UI.TonConnectUI({manifestUrl:location.origin+"/tonconnect-manifest.json",actionsConfiguration:{twaReturnUrl:"https://t.me/"+((S.me&&S.me.mother_username)||"")}});tc.onStatusChange(onWallet)}catch(e){S.tcFail=true}}
async function onWallet(w){if(!w||!w.account)return;let a=w.account.address;try{a=TON_CONNECT_UI.toUserFriendlyAddress(a,w.account.chain==="-3")}catch(e){}S.tcAddr=a;fetchBal(a);if(S.me&&S.me.ton_wallet!==a){try{await api("/api/mini/wallet/address",{address:a});S.me.ton_wallet=a;if(S.wallet)S.wallet.ton_wallet=a;toast("کیف پول متصل شد");render()}catch(e){toast(e.message,1)}}else render()}
async function fetchBal(a){try{const r=await fetch("https://toncenter.com/api/v2/getAddressBalance?address="+encodeURIComponent(a));const j=await r.json();if(j.ok){S.tcBal=Number(j.result)/1e9;render()}}catch(e){}}
function connectWallet(){if(tc){tc.openModal()}else if(S.tcFail){manualAddr()}else{loadTC();toast("در حال آماده‌سازی اتصال…");setTimeout(()=>{if(tc)tc.openModal();else manualAddr()},2500)}}
function manualAddr(){sheet(I("wallet")+"ثبت آدرس کیف پول تون",'<div class="field"><label>آدرس کیف پول (شروع با UQ یا EQ)</label><input id="f_addr" placeholder="UQ…" autocomplete="off"></div><button class="btn full" data-a="saveAddr">ذخیره آدرس</button>','اتصال خودکار در دسترس نیست؛ آدرس را دستی وارد کن.')}
async function disconnectWallet(){try{if(tc&&tc.connected)await tc.disconnect()}catch(e){}try{await api("/api/mini/wallet/address",{address:""});S.me.ton_wallet="";if(S.wallet)S.wallet.ton_wallet="";S.tcAddr="";S.tcBal=null;toast("اتصال قطع شد");render()}catch(e){toast(e.message,1)}}

/* ───── بارگذاری داده ───── */
async function load(){try{const [me,ov,bs]=await Promise.all([api("/api/mini/me"),api("/api/mini/overview"),api("/api/mini/bots")]);S.me=me;S.ov=ov;S.bots=bs.bots;render();loadTC()}catch(e){const a=$("#app");delete a.dataset.loading;a.innerHTML='<div class="error">'+esc(e.message)+'<p class="muted">مینی‌اپ را از دکمهٔ «پنل کارخانه» داخل ربات مادر باز کن.</p></div>'}}
async function ensure(k,url,force){if(S[k]&&!force)return;if(S["_l"+k])return;S["_l"+k]=1;try{S[k]=await api(url);S["_l"+k]=0;render()}catch(e){S["_l"+k]=0;S[k]=null;toast(e.message,1)}}
const LOAD={wallet:()=>ensure("wallet","/api/mini/wallet"),wide:()=>ensure("wide","/api/mini/wide"),income:()=>ensure("income","/api/mini/income"),market:()=>ensure("market","/api/mini/market"),amarket:()=>ensure("amarket","/api/mini/admin/market"),billboards:()=>ensure("billboards","/api/mini/billboards"),bbadmin:()=>ensure("bbadmin","/api/mini/admin/billboards"),admin:()=>ensure("admin","/api/mini/admin"),
 kinds:()=>ensure("kinds","/api/mini/build/kinds"),pricing:()=>ensure("pricing","/api/mini/admin/pricing"),coupons:()=>ensure("coupons","/api/mini/admin/coupons"),funadm:()=>ensure("funadm","/api/mini/admin/fun"),report:()=>ensure("report","/api/mini/admin/report?days="+S.rdays),
 aorders:()=>ensure("aorders","/api/mini/admin/orders?status="+encodeURIComponent(S.aoflt)+"&user="+encodeURIComponent(S.aouser))};
async function reloadMe(){try{S.me=await api("/api/mini/me")}catch(e){}}
async function reloadBots(){try{const [ov,bs]=await Promise.all([api("/api/mini/overview"),api("/api/mini/bots")]);S.ov=ov;S.bots=bs.bots}catch(e){}}
async function afterMoney(){S.wallet=null;S.income=null;await reloadMe();try{S.wallet=await api("/api/mini/wallet")}catch(e){}render()}


/* ───── اجزای مشترک نما ───── */
function balBoxes(){const w=(S.me&&S.me.wallet)||{ton:0,stars:0};return '<div class="bal"><div class="balbox"><small>'+I("ton","c-ton")+'تون</small><b>'+tonF(w.ton)+'</b></div><div class="balbox"><small>'+I("star","c-stars")+'استارز</small><b>'+starF(w.stars)+'</b></div></div>'}
function hero(title,sub,bal,ic){return '<div class="hero"><div class="brand">SAGHI BOT FACTORY</div><div class="hello">'+(ic?I(ic,"lg"):"")+title+'</div><div class="sub">'+(sub||"")+'</div>'+(bal?balBoxes():"")+'</div>'}
function stat(l,v,i){return '<div class="stat"><small>'+(i?I(i):"")+l+'</small><strong>'+fa(v)+'</strong></div>'}
function sec(t,ic,act){return '<div class="section"><span>'+(ic?I(ic):"")+t+'</span>'+(act||"")+'</div>'}
function back(act,t){return '<button class="back" data-a="'+act+'">'+I("arrow-r")+(t||"بازگشت")+'</button>'}
function txRow(t){const pos=t.amount>0,cur=t.cur,v=cur==="ton"?t.amount/1e9:t.amount;return '<button class="tx" data-a="txInfo" data-v="'+t.id+'"><div class="ic-b">'+I(TX_ICON[t.kind]||"receipt")+'</div><div class="m"><b>'+(TX_LABEL[t.kind]||esc(t.kind))+'</b><small>'+esc(noEmoji(String(t.note||"").replace(/<[^>]+>/g,"")))+" "+when(t.created_at)+'</small></div><div class="amt '+(pos?"pos":"neg")+'">'+(pos?"+":"")+money(cur,v)+'</div></button>'}
const stLabel=b=>b.status==="running"?["روشن",""]:b.status==="error"?["خطا","bad"]:["خاموش","off"];
function botCard(b,i){const st=stLabel(b);return '<button class="bot" style="animation-delay:'+Math.min(i||0,8)*40+'ms" data-a="openBot" data-v="'+b.id+'"><div class="avatar">'+kI(b.kind)+'</div><div class="botinfo"><b>'+esc(b.name)+" "+(b.username?bdi("@"+b.username):"")+'</b><small class="muted">#'+b.id+" · "+esc(b.kind_name)+(b.left?" · "+esc(b.left):"")+'</small></div>'+pillF(st[0],st[1])+'</button>'}

function billboardHome(){
 LOAD.billboards();const b=S.billboards;if(!b||!b.items||!b.items.length)return "";
 const i=S.bbIndex%b.items.length,x=b.items[i];
 return sec("تبلیغات","image")+'<div id="billboardSlot"><a href="'+esc(x.target_url)+'" target="_blank" rel="noopener" class="card" style="display:block;padding:0;overflow:hidden"><img src="'+esc(x.image_url)+'" style="width:100%;aspect-ratio:16/5;object-fit:cover"><div style="padding:6px 12px">'+esc(x.title||"تبلیغ")+'</div></a></div><div class="flex" style="justify-content:space-between;margin:6px 2px 12px"><button class="btn sm ghost" data-a="bbPrev">قبلی</button><small id="bbCounter" class="muted">'+(i+1)+' / '+b.items.length+'</small><button class="btn sm ghost" data-a="bbNext">بعدی</button></div>';
}
function vBillboardMarket(){
 LOAD.billboards();const b=S.billboards;if(!b)return hero("بیلبورد","در حال بارگذاری…",false,"image")+skel(2);
 let h=hero("اجارهٔ بیلبورد","تبلیغ در صفحهٔ اصلی مینی‌اپ",false,"image");
 if(!b.enabled)return h+'<div class="card">بازار اجاره فعلاً خاموش است.</div>';
 h+='<div class="card"><div class="field"><label>عنوان تبلیغ</label><input id="bb_title" class="rtl"></div><div class="field"><label>لینک مستقیم تصویر HTTPS</label><input id="bb_image" dir="ltr"></div><div class="field"><label>لینک مقصد HTTPS</label><input id="bb_target" dir="ltr"></div><div class="field"><label>مدت</label><select id="bb_days"><option value="1">۱ روز</option><option value="7">۷ روز</option><option value="30">۳۰ روز</option><option value="90">۹۰ روز</option></select></div><div class="field"><label>ارز</label><select id="bb_cur"><option value="stars">استارز</option><option value="ton">تون</option></select></div><button class="btn full" data-a="bbRent">پرداخت و انتشار تبلیغ</button></div>';
 h+=sec("قیمت اجاره","tag")+'<div class="card">'+[1,7,30,90].map(d=>'<div class="row"><b>'+fa(d)+' روز</b><span>'+fa(b.prices[d].stars)+' ⭐ · '+tonF(b.prices[d].ton)+' TON</span></div>').join("")+'</div>';
 return h;
}
function vAdminBillboards(){
 LOAD.bbadmin();const a=S.bbadmin;let h=hero("مدیریت بیلبوردها","پنل مالک",false,"image");if(!a)return h+skel(3);
 h+='<div class="card"><div class="row"><b>بازار اجاره</b><button class="btn sm" data-a="bbMarketToggle">'+(a.enabled?"روشن":"خاموش")+'</button></div>';
 for(const d of [1,7,30,90])h+='<div class="row"><b>'+fa(d)+' روز</b><input id="bbps'+d+'" placeholder="استارز" value="'+a.prices[d].stars+'"><input id="bbpt'+d+'" placeholder="تون" value="'+a.prices[d].ton+'"></div>';
 h+='<button class="btn full" data-a="bbPrices">ذخیره قیمت‌ها</button></div>';
 h+='<div class="card"><b>افزودن بیلبورد مالک</b><input id="bba_title" class="rtl" placeholder="عنوان"><input id="bba_image" dir="ltr" placeholder="لینک تصویر HTTPS"><input id="bba_target" dir="ltr" placeholder="لینک مقصد HTTPS"><button class="btn full" data-a="bbSave">افزودن بیلبورد</button></div>';
 h+=sec("بیلبوردهای مالک","image")+'<div class="card">'+a.billboards.map(x=>'<div class="row"><b>'+esc(x.title)+'</b><button class="btn sm ghost" data-a="bbToggle" data-v="'+x.id+'">روشن/خاموش</button><button class="btn sm bad" data-a="bbDelete" data-v="'+x.id+'">حذف</button></div>').join("")+'</div>';
 return h;
}
/* ───── خانه (کیف پول هم همین‌جاست؛ تب جدا ندارد) ───── */
function vHome(){LOAD.wallet();LOAD.billboards();const me=S.me,o=S.ov||{},w=S.wallet,addr=me.ton_wallet;
return hero("سلام "+esc(me.first_name||"دوست من"),"موجودی، کیف پول و ربات‌های تو، همه یک‌جا",true,"home")+
billboardHome()+funHomeCard()+'<div class="actions"><button class="act" data-a="dep">'+I("down")+'شارژ</button><button class="act" data-a="xfer">'+I("swap")+'انتقال</button><button class="act" data-a="wd">'+I("up")+'برداشت</button><button class="act" data-a="tab" data-v="build">'+I("plus")+'ساخت ربات</button></div>'+
sec("کیف پول تون من","ton")+'<div class="card">'+(addr?'<div class="row"><span>آدرس متصل</span><b style="font-size:12px">'+esc(short(addr))+'</b></div>'+(S.tcBal!=null?'<div class="row"><span>موجودی کیف پول شخصی</span><b>'+money("ton",S.tcBal)+'</b></div>':"")+'<div class="flex" style="margin-top:10px"><button class="btn sm" data-a="dep" data-v="ton">شارژ از این کیف پول</button><button class="btn sm ghost" data-a="connect">تغییر</button><button class="btn sm ghost" data-a="disc">قطع اتصال</button></div>':'<div class="muted" style="margin-bottom:10px">کیف پولت را وصل کن؛ شارژ تون مستقیم از همان کیف پول انجام می‌شود و برداشت هم به همان برمی‌گردد.</div><button class="btn full" data-a="connect">'+I("link")+'اتصال کیف پول تون</button>')+'</div>'+
'<div class="grid">'+stat("ربات‌های من",o.bots,"bot")+stat("روشن",o.running,"bolt")+stat("گروه‌ها",o.groups,"users")+stat("کاربران",o.users,"user")+'</div>'+
sec("ربات‌های من","bot",'<a data-a="tab" data-v="build">همه</a>')+(S.bots.slice(0,3).map(botCard).join("")||'<div class="card">'+empty("bot","هنوز رباتی نساخته‌ای.")+'<button class="btn full" data-a="tab" data-v="build">'+I("plus")+'ساخت اولین ربات</button></div>')+
sec("دعوت دوستان","gift")+'<div class="card"><div class="row"><span>زیرمجموعه‌ها</span><b>'+fa(me.ref_count)+'</b></div><div class="row"><span>درآمد تا حالا</span><b>'+money("ton",me.ref_earned.ton)+" · "+money("stars",me.ref_earned.stars)+'</b></div><div class="flex" style="margin-top:10px"><button class="btn sm" data-a="copyRef">'+I("copy")+'کپی لینک</button><button class="btn sm ghost" data-a="shareRef">'+I("share")+'اشتراک‌گذاری</button></div><small class="muted" style="display:block;margin-top:8px">با هر شارژ دوستانت '+fa(me.ref_pct)+'٪ پاداش می‌گیری.</small></div>'+
sec("برداشت‌های من","up")+'<div class="card">'+(!w?skel(1,50):((w.withdrawals||[]).map(x=>{const st=WD_STATUS[x.status]||[x.status,"off"];const v=x.cur==="ton"?x.net/1e9:x.net;return '<div class="tx"><div class="ic-b">'+curI(x.cur)+'</div><div class="m"><b>#'+x.id+' · '+money(x.cur,v)+'</b><small>'+when(x.created_at)+'</small></div>'+pillF(st[0],st[1])+'</div>'}).join("")||empty("up","برداشتی ثبت نشده.")))+'</div>'+
sec("تراکنش‌ها","list")+'<div class="card">'+(((w&&w.history)||me.wallet.history||[]).map(txRow).join("")||empty("receipt","هنوز تراکنشی نداری."))+'</div>'}
function vWallet(){return vHome()}

/* ───── ربات‌سازی ───── */
function vBuild(){LOAD.kinds();const o=S.ov||{};
let h=hero("ربات‌سازی","ساخت، تمدید و مدیریت ربات‌های خودت",true,"bot")+seg([["new","ساخت ربات","plus"],["mine","ربات‌های من","bot"]],S.bsub,"bsub");
if(S.bsub==="mine")return h+vMyBots();
const K=S.kinds;if(!K)return h+searchBox("bq",S.bq,"جستجوی نوع ربات…","bq")+'<div class="kgrid">'+skel(6,132)+'</div>';
if(!K.allowed)h+=note("ساخت ربات فعلاً فقط برای افراد مجاز است.",true);if(!K.hosted)h+=note("برای ساخت و اجرای ربات فرزند باید میزبان Cloudflare راه‌اندازی شود؛ Telegram Serverless به‌تنهایی فقط ربات مادر و مینی‌اپ را اجرا می‌کند.",true);h+='<button class="btn ghost full" style="margin:8px 0" data-a="acOpen">'+I("key")+'دریافت API ID و HASH</button>';
if(K.exempt)h+=note("دسترسی ویژه داری؛ ساخت ربات برای تو رایگان است.",0,"crown");
const q=S.bq.trim().toLowerCase();const ks=K.kinds.filter(k=>!q||k.name.toLowerCase().includes(q)||k.desc.includes(q));
return h+searchBox("bq",S.bq,"جستجوی نوع ربات…","bq")+'<div class="kgrid" id="kgrid">'+kgrid(ks)+'</div>'}
function kgrid(ks){return ks.map((k,i)=>{const from=kFrom(k),fr=k.tiers.some(t=>t.free),paid=k.tiers.some(t=>!t.free),ready=k.ready===true;return '<button class="kcard th-'+k.id+'" style="animation-delay:'+Math.min(i,10)*35+'ms"'+(ready?' data-a="kind" data-v="'+k.id+'"':' disabled aria-disabled="true"')+'><div class="avatar">'+kI(k.id)+'</div><b>'+esc(k.name)+'</b><small>'+(ready?(S.kinds.exempt?"رایگان برای تو":fr?(paid&&from!=="رایگان"?"رایگان · پولی "+from:"رایگان"):from):"به‌زودی · نیازمند انتقال")+"</small></button>"}).join("")||empty("search","نتیجه‌ای پیدا نشد.")}
function kFrom(k){const c=[];["ton","stars"].forEach(cu=>{let m=Infinity;k.tiers.forEach(t=>{if(t.free)return;if(t.options.length){t.options.forEach(o=>{if(o[cu]>0)m=Math.min(m,o[cu])})}else if(t.surcharge[cu]>0)m=Math.min(m,t.surcharge[cu])});const v=(k.build[cu]||0)+(m===Infinity?0:m);if(v>0)c.push(moneyT(cu,v))});return c.length?"از "+c.join(" / "):"رایگان"}
function vMyBots(){const bs=S.bots;const fo=S.me.is_factory_owner;
const flt=S.bflt,q=S.bq.trim().toLowerCase();
let list=bs.filter(b=>(flt==="all"||(flt==="on"&&b.status==="running")||(flt==="off"&&b.status!=="running"&&b.status!=="error")||(flt==="err"&&b.status==="error")||(flt==="users"&&!b.mine))&&(!q||(b.name+" "+(b.username||"")+" "+b.kind_name).toLowerCase().includes(q)));
const items=[["all","همه"],["on","روشن"],["off","خاموش"],["err","خطا"]].concat(fo?[["users","کاربران"]]:[]);
return '<div class="grid">'+stat("کل ربات‌ها",(S.ov||{}).bots,"bot")+stat("در حال اجرا",(S.ov||{}).running,"bolt")+'</div>'+searchBox("bq",S.bq,"جستجو بین ربات‌ها…","bq")+chips(items,flt,"bflt",1)+'<div id="blist" style="margin-top:10px">'+(list.map(botCard).join("")||'<div class="card">'+empty("bot","رباتی پیدا نشد.")+'</div>')+'</div>'}
function optTable(t){if(t.free)return '<div class="muted">'+(t.free_days?"رایگان برای "+fa(t.free_days)+" روز؛ بعد باید نسخهٔ پولی بخری.":"رایگان و دائمی.")+'</div>';if(!t.options.length){const sc=[t.surcharge.ton?money("ton",t.surcharge.ton):"",t.surcharge.stars?money("stars",t.surcharge.stars):""].filter(Boolean).join(" · ");return '<div class="muted">'+(sc?"یک‌بار: ":"")+(sc||"بدون اشتراک جداگانه")+'</div>'}return '<table class="price-t"><tr><th>مدت</th><th>تون</th><th>استارز</th></tr>'+t.options.map(p=>'<tr><td>'+fa(p.days)+' روز</td><td>'+(p.ton?money("ton",p.ton):"—")+'</td><td>'+(p.stars?money("stars",p.stars):"—")+'</td></tr>').join("")+'</table>'}
function vKind(){const k=S.kinds.kinds.find(x=>x.id===S.kind);if(!k){S.kind=null;return vBuild()}const ex=S.kinds.exempt;
const needs=["توکن ربات (از BotFather)"].concat(k.needs_api?["API ID و API HASH (از my.telegram.org)"]:[]).concat(k.needs_login?["ورود با شماره‌ی یک اکانت اختصاصی (کد تأیید)"]:[]);
return back("kindBack","همه‌ی ربات‌ها")+hero(esc(k.name),esc(k.desc),false,KIND_ICON[k.id])+(k.ready?"" : note("این نوع هنوز برای اجرای واقعی روی میزبان فعلی آماده نشده است؛ فقط انواع آماده قابل ساخت هستند.",true))+
sec("چه چیزهایی لازم است","list")+'<div class="card">'+needs.map((n,i)=>'<div class="row"><span>'+fa(i+1)+". "+esc(n)+'</span>'+I("check-c")+'</div>').join("")+'</div>'+
sec("نسخه‌ها و قیمت‌ها","tag")+(ex?note("برای تو رایگان است.",0,"crown"):!k.priced?note("مالک هنوز قیمتی تعیین نکرده؛ ساخت پایه رایگان است."):
 '<div class="card">'+((k.build.ton||k.build.stars)?'<div class="row"><span>هزینه‌ی ساخت (یک‌بار)</span><b>'+((k.build.ton?money("ton",k.build.ton):"")+(k.build.ton&&k.build.stars?" · ":"")+(k.build.stars?money("stars",k.build.stars):""))+'</b></div>':"")+
 k.tiers.map(t=>'<div style="margin-top:10px"><div class="row" style="border:0;padding:0"><b class="rtl">'+esc(t.name)+'</b>'+(t.free?pillF("رایگان","good"):"")+'</div>'+(t.info?'<small class="muted" style="display:block;margin:2px 0 6px">'+esc(t.info)+'</small>':"")+optTable(t)+'</div>').join("")+'</div>')+
'<button class="btn full" style="margin-top:16px" data-a="wzStart" '+(S.kinds.allowed&&k.ready?"":"disabled")+'>'+I("plus")+'شروع ساخت</button>'}

/* ───── ویزارد ساخت ───── */
const wzK=()=>S.kinds.kinds.find(x=>x.id===S.wz.kind);
function wzTier(){const k=wzK();return k.tiers.find(x=>x.id===S.wz.tier)||k.tiers[0]}
function wzFixCur(){const t=wzTotals(),o=S.wz.cur==="ton"?"stars":"ton";if(!t[S.wz.cur].ok&&t[o].ok)S.wz.cur=o}
function wzMode(){const k=wzK(),w=S.wz;if(S.kinds.exempt)return"exempt";if(wzTier().free)return"free";if(!k.priced)return"free";return"paid"}
function wzTotals(){const k=wzK(),w=S.wz,t=wzTier(),o={};["ton","stars"].forEach(c=>{let tot=k.build[c]||0,ok=true;if(t.free){o[c]={t:0,ok:true};return}if(t.options.length){const op=t.options.find(x=>x.days===w.days);const p=op?(op[c]||0):0;tot=p;ok=p>0}else if(t.id!=="normal"){const p=t.surcharge[c]||0;tot+=p;ok=p>0}if(w.cpct&&ok&&tot>0){tot=tot-tot*w.cpct/100;if(c==="stars")tot=Math.floor(tot)}o[c]={t:tot,ok}});return o}
function wzSteps(){const k=wzK(),s=[];if(!S.kinds.exempt&&k.priced)s.push("plan");s.push("token");if(k.needs_api)s.push("api");if(k.needs_login)s.push("login");s.push("confirm");return s}
const STEP_T={plan:"پلن و پرداخت",token:"توکن ربات",api:"اطلاعات API",login:"ورود اکانت",confirm:"تأیید و ساخت"};
function wzStart(){const k=S.kinds.kinds.find(x=>x.id===S.kind);const nt=k.tiers.find(t=>t.id==="normal")||k.tiers[0];S.wz={kind:k.id,step:null,tier:nt.id,days:(nt.options[0]||{}).days||0,cur:"ton",token:"",tinfo:null,other:false,owner:"",api_id:"",api_hash:"",busy:false};S.lg=null;wzFixCur();S.wz.step=wzSteps()[0];render();window.scrollTo(0,0)}
function wzOkStep(){const w=S.wz,k=wzK();const s=w.step;if(s==="plan"){if(wzMode()!=="paid")return true;return wzTotals()[w.cur].ok}if(s==="token")return !!w.tinfo;if(s==="api")return /^\d+$/.test(w.api_id.trim())&&/^[0-9a-fA-F]{32}$/.test(w.api_hash.trim());if(s==="login")return !!(S.lg&&S.lg.ctx==="wz"&&S.lg.phase==="done");return true}
function vWizard(){const w=S.wz,k=wzK(),steps=wzSteps(),i=steps.indexOf(w.step);
let h=back("wzBack",i>0?"مرحله‌ی قبل":"انصراف")+hero("ساخت "+esc(k.name),"مرحله "+fa(i+1)+" از "+fa(steps.length)+" — "+STEP_T[w.step],false,KIND_ICON[k.id])+'<div class="steps">'+steps.map((s,j)=>'<i class="'+(j<=i?"on":"")+'"></i>').join("")+'</div>';
h+='<div class="card fade-in" id="wzBody">'+wzBody(w,k)+'</div>';
if(w.step!=="confirm")h+='<button class="btn full" style="margin-top:14px" data-a="wzNext" id="wzNext" '+(wzOkStep()?"":"disabled")+'>ادامه'+I("chev-l")+'</button>';
return h}
function wzBody(w,k){const s=w.step;
if(s==="plan"){const t=wzTotals(),ex=wzMode()==="free";let h="";
 if(k.tiers.length>1)h+='<div class="field"><label>نسخهٔ ربات</label><div class="chips">'+k.tiers.map(x=>'<button class="chip '+(w.tier===x.id?"on":"")+'" data-a="wzTier" data-v="'+x.id+'">'+esc(x.name)+(x.free&&x.name.indexOf("رایگان")<0?" · رایگان":"")+'</button>').join("")+'</div>'+(wzTier().info?'<small class="muted" style="display:block;margin-top:6px">'+esc(wzTier().info)+'</small>':"")+'</div>';
 if(ex)return h+note(wzTier().free&&wzTier().free_days?"این نسخه "+fa(wzTier().free_days)+" روز رایگان است؛ بعد از آن باید به نسخهٔ پولی ارتقا بدهی.":"این نسخه رایگان است و نیاز به پرداخت ندارد.",0,"check-c");
 if(wzTier().options.length)h+='<div class="field"><label>مدت اشتراک</label><div class="chips">'+wzTier().options.map(p=>'<button class="chip '+(w.days===p.days?"on":"")+'" data-a="wzDays" data-v="'+p.days+'">'+fa(p.days)+' روز'+((p.ton||p.stars)?' · '+[p.ton?tonF(p.ton)+" تون":"",p.stars?starF(p.stars)+" استارز":""].filter(Boolean).join(" / "):"")+'</button>').join("")+'</div></div>';
 h+='<div class="field"><label>پرداخت با</label><div class="chips">'+["ton","stars"].map(c=>'<button class="chip '+(w.cur===c?"on":"")+'" data-a="wzCur" data-v="'+c+'" '+(t[c].ok?"":'style="opacity:.45"')+'>'+curI(c)+CN[c]+(t[c].ok?" — "+moneyT(c,t[c].t):" — ندارد")+'</button>').join("")+'</div></div>';
 h+='<div class="field"><label>کد تخفیف (اختیاری)</label>'+(w.cpct?'<div class="row"><span>'+I("check-c")+' کد <b dir="ltr">'+esc(w.coupon)+'</b> — '+fa(w.cpct)+'٪ تخفیف</span><button class="btn sm ghost" data-a="wzCouponClear">حذف</button></div>':'<div style="display:flex;gap:8px"><input id="wz_coupon" data-w="ccode" dir="ltr" placeholder="مثلاً SAGHI20" value="'+esc(w.ccode||"")+'" style="flex:1"><button class="btn sm" data-a="wzCoupon">اعمال</button></div>')+'</div>';
 const bal=(S.me.wallet||{})[w.cur]||0;const need=t[w.cur].t;
 h+='<div class="row"><span>موجودی تو</span><b>'+money(w.cur,bal)+'</b></div><div class="row"><span>مبلغ قابل پرداخت</span><b>'+money(w.cur,need)+'</b></div>';
 if(t[w.cur].ok&&bal<need)h+=note("موجودی کافی نیست؛ بعداً هم می‌توانی کیف پول را شارژ کنی.",true)+'<button class="btn sm ghost" data-a="dep" data-v="'+w.cur+'">'+I("down")+'شارژ کیف پول</button>';
 return h}
if(s==="token"){return '<div class="field"><label>توکن ربات از @BotFather</label><input id="wz_token" data-w="token" placeholder="123456789:AA…" autocomplete="off" autocapitalize="off" spellcheck="false" value="'+esc(w.token)+'"></div><button class="btn sm ghost" data-a="wzCheck">'+I("check")+'بررسی توکن</button><div id="wzTok" style="margin-top:12px">'+(w.tinfo?'<div class="note">'+I("check-c")+'<div>ربات پیدا شد: '+bdi("@"+w.tinfo.username)+(w.tinfo.name?" · "+esc(w.tinfo.name):"")+'</div></div>':"")+'</div>'+note("توکن فقط روی سرور برای ساخت ربات استفاده می‌شود و ذخیره‌ی اضافه یا لاگ نمی‌شود.",0,"lock")+
 '<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="wz_other" style="width:auto" '+(w.other?"checked":"")+' data-a="wzOther"> مالک ربات شخص دیگری باشد</label>'+(w.other?'<div class="field"><label>آیدی عددی مالک</label><input id="wz_owner" data-w="owner" inputmode="numeric" value="'+esc(w.owner)+'"></div>':"")}
if(s==="api")return '<div class="field"><label>API ID</label><input id="wz_aid" data-w="api_id" inputmode="numeric" autocomplete="off" value="'+esc(w.api_id)+'"></div><div class="field"><label>API HASH (۳۲ کاراکتر)</label><input id="wz_ah" data-w="api_hash" type="password" autocomplete="off" autocapitalize="off" value="'+esc(w.api_hash)+'"></div>'+note("این دو مقدار را از my.telegram.org بخش API development tools بگیر. فقط سمت سرور استفاده می‌شوند.",0,"key")+'<button class="btn ghost full" style="margin-top:8px" data-a="acOpenWz">'+I("key")+"دریافت خودکار با شماره‌ی تلگرام</button>";
if(s==="login")return '<div id="lgBox">'+loginUI()+'</div>';
if(s==="confirm"){const m=wzMode(),t=wzTotals();let h='<div class="row"><span>نوع ربات</span><b class="rtl">'+esc(k.name)+'</b></div><div class="row"><span>ربات</span><b>'+bdi("@"+(w.tinfo?w.tinfo.username:""))+'</b></div>';
 if(k.tiers.length>1||w.tier!=="normal"){const tr=wzTier();h+='<div class="row"><span>نسخه</span><b class="rtl">'+esc(tr?tr.name:"پایه")+'</b></div>'}
 if(m==="free"&&wzTier().free_days)h+='<div class="row"><span>مدت رایگان</span><b class="rtl">'+fa(wzTier().free_days)+' روز</b></div>';
 if(w.days&&m==="paid")h+='<div class="row"><span>اشتراک</span><b class="rtl">'+fa(w.days)+' روز</b></div>';
 h+='<div class="row"><span>مالک ربات</span><b>'+esc(w.other&&w.owner?w.owner:"خودت")+'</b></div>';
 h+='<div class="row"><span>پرداخت</span><b>'+(m==="paid"?money(w.cur,t[w.cur].t):"رایگان")+'</b></div>';
 return h+(m==="paid"?note("اگر ساخت ناموفق باشد، مبلغ خودکار به کیف پولت برمی‌گردد.",0,"undo"):"")+'<button class="btn full good" style="margin-top:12px" data-a="wzCreate" '+(w.busy?"disabled":"")+'>'+I("bolt")+(m==="paid"?"پرداخت و ساخت ربات":"ساخت ربات")+'</button>'}
return ""}

/* ───── ورود اکانت (مشترک: سلف و شکارچی) ───── */
function loginUI(){const L=S.lg||{phase:"phone"};const ctxOk=L.ctx===(S.wz&&S.tab==="build"&&S.wz?"wz":"acc");
const e=L.err?'<div class="err">'+I("warn")+'<span>'+esc(L.err)+'</span></div>':"";
if(L.phase==="done")return note("ورود انجام شد"+(L.me?" ("+bdi(L.me.username?"@"+L.me.username:L.me.name||"")+")":"")+".",0,"check-c");
if(L.phase==="code")return '<div class="muted" style="margin-bottom:8px">کد تأیید به تلگرام شماره‌ی '+bdi(L.phone)+' ارسال شد.</div><div class="field"><label>کد تأیید</label><input id="lg_code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="12345"></div>'+note("کد را فقط همین‌جا وارد کن؛ آن را در هیچ چت تلگرامی نفرست.",true,"lock")+e+'<div class="flex"><button class="btn" data-a="lgCode">تأیید کد</button><button class="btn ghost" data-a="lgCancel">انصراف</button></div>';
if(L.phase==="pw")return '<div class="field"><label>رمز دومرحله‌ای (Two-Step)</label><input id="lg_pw" type="password" autocomplete="off"></div>'+e+'<div class="flex"><button class="btn" data-a="lgPw">تأیید رمز</button><button class="btn ghost" data-a="lgCancel">انصراف</button></div>';
return '<div class="field"><label>شماره‌ی اکانت با کد کشور</label><input id="lg_phone" inputmode="tel" placeholder="+989120000000" autocomplete="off"></div>'+e+'<button class="btn full" data-a="lgSend">'+I("phone")+'ارسال کد</button>'}
function renderLg(){const b=$("#lgBox");if(b)b.innerHTML=loginUI();const n=$("#wzNext");if(n&&S.wz)n.disabled=!wzOkStep()}


/* ───── جزئیات ربات ───── */
function vDetail(){const b=S.detail,s=b.stats||{};const run=b.status==="running";const st=stLabel(b);
let exp=0;
return back("closeBot","بازگشت")+hero(esc(b.name),(b.username?bdi("@"+b.username)+" · ":"")+"ربات شماره "+b.id,false,KIND_ICON[b.kind])+
'<div class="card" style="margin-top:12px"><div class="row"><span>وضعیت</span>'+pillF(esc(b.status_label||st[0]),st[1])+'</div><div class="row"><span>اشتراک</span><b class="rtl">'+esc(b.left||"بدون انقضا")+'</b></div>'+
'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px"><button class="btn good sm" data-a="bact" data-v="start" '+(run?"disabled":"")+'>'+I("play")+'روشن</button><button class="btn bad sm" data-a="bact" data-v="stop" '+(run?"":"disabled")+'>'+I("stop")+'خاموش</button><button class="btn ghost sm" data-a="bact" data-v="restart">'+I("refresh")+'ری‌استارت</button></div>'+
(b.tier_name?'<div class="row"><span>نسخه</span><b class="rtl">'+esc(b.tier_name)+(b.free?" · رایگان":"")+'</b></div>':"")+
(b.free?note(b.expired?"مدت رایگان تمام شد و ربات خاموش است؛ برای ادامه نسخهٔ پولی را بخر.":(b.free_days?"این نسخه "+fa(b.free_days)+" روز رایگان است؛ بعد از آن باید به نسخهٔ پولی ارتقا بدهی.":"نسخهٔ رایگان."),!!b.expired,"info"):"")+
(b.plans&&b.plans.length&&!b.free?'<button class="btn full" style="margin-top:10px" data-a="renew">'+I("hourglass")+'تمدید اشتراک</button>':"")+
(b.upgrades&&b.upgrades.length?'<button class="btn full good" style="margin-top:8px" data-a="upgrade">'+I("crown")+(b.free?"خرید نسخهٔ پولی":"ارتقای نسخه")+'</button>':"")+
(b.username?'<button class="btn ghost full" style="margin-top:8px" data-a="openLink" data-v="https://t.me/'+esc(b.username)+'">'+I("send")+'باز کردن ربات در تلگرام</button>':"")+'</div>'+
'<div class="grid">'+stat("کاربران ثبت‌شده",s.users,"user")+stat("گروه‌ها",s.groups,"users")+stat("کانال‌ها",s.channels,"send")+stat(esc(s.members_label||"اعضای چت‌ها"),s.members,"users")+stat("فعالیت/تعامل",s.activity,"chart")+'</div>'+
sec("گزارش اختصاصی "+esc(b.kind_name),"chart")+'<div class="card">'+((s.items||[]).map(x=>'<div class="row"><span>'+esc(x.label)+'</span><b>'+esc(x.value)+'</b></div>').join("")||empty("chart","شاخص اختصاصی در دسترس نیست."))+'</div>'+
((s.groups_list||[]).length?sec("گروه‌ها و کانال‌ها","users")+'<div class="card">'+s.groups_list.map(g=>'<div class="row"><span>'+esc(g.type)+" · "+esc(g.title)+'<small class="muted" style="display:block">'+esc(g.member_label||"")+'</small></span><b>'+fa(g.members)+' عضو</b></div>').join("")+'</div>':"")+
(s.income_note?'<div class="note" style="margin-top:10px">'+I("info")+'<div>'+esc(s.income_note)+'</div></div>':"")}

/* ───── درآمد ───── */
function vEarn(){LOAD.income();LOAD.wide();const me=S.me,i=S.income,wd=S.wide;
let h=hero("درآمد و دعوت","زیرمجموعه‌گیری، لینک گسترده و کیف پول درآمد",false,"gift");
h+=sec("لینک دعوت من","link")+'<div class="card"><div class="codebox">'+esc(me.ref_link||"—")+'</div><div class="flex" style="margin-top:10px"><button class="btn sm" data-a="copyRef">'+I("copy")+'کپی</button><button class="btn sm ghost" data-a="shareRef">'+I("share")+'اشتراک</button></div><div class="row" style="margin-top:8px"><span>زیرمجموعه‌ها</span><b>'+fa(me.ref_count)+'</b></div><div class="row"><span>پاداش هر شارژ دوستانت</span><b>'+fa(me.ref_pct)+'٪</b></div><div class="row"><span>درآمد زیرمجموعه</span><b>'+money("ton",me.ref_earned.ton)+" · "+money("stars",me.ref_earned.stars)+'</b></div></div>';
if(wd&&wd.enabled){const s=wd.stats||{};h+=sec("درآمد گسترده","globe")+'<div class="card"><div class="muted">هر ۱۰۰۰ ممبر ماندگار = <b>'+tonF(wd.rate)+'</b> تون (هر مضرب '+fa(wd.unit)+' جداگانه). مهلت نگه‌داری '+fa(wd.hold)+' ساعت.</div><div class="row"><span>ورودی‌های کل</span><b>'+fa(s.total)+'</b></div><div class="row"><span>ماندگار</span><b>'+fa(s.active)+'</b></div><div class="row"><span>قابل برداشت الان</span><b>'+fa(s.claimable)+'</b></div><div class="row"><span>پرداخت‌شده</span><b>'+fa(s.paid)+'</b></div><div class="flex" style="margin-top:10px"><button class="btn sm" data-a="wlink">'+I("link")+'لینک مخصوص من</button><button class="btn sm good" data-a="wclaim">'+I("ton")+'برداشت درآمد</button></div></div>'}
if(!i)h+=skel(3);else{const L=i.source_labels||{},ks=Object.keys(i.by_source||{});
h+=sec("خلاصه‌ی کیف پول درآمد","wallet")+'<div class="grid"><div class="stat"><small>کل شارژها</small><strong style="font-size:16px">'+money("ton",(i.deposited||{}).ton||0)+'<br>'+money("stars",(i.deposited||{}).stars||0)+'</strong></div><div class="stat"><small>برداشت‌های پرداخت‌شده</small><strong style="font-size:16px">'+money("ton",(i.withdrawn||{}).ton||0)+'<br>'+money("stars",(i.withdrawn||{}).stars||0)+'</strong></div></div><div class="card">'+(ks.map(k=>'<div class="row"><span>'+esc(L[k]||k)+'</span><b>'+money("ton",i.by_source[k].ton||0)+" · "+money("stars",i.by_source[k].stars||0)+'</b></div>').join("")||empty("chart","هنوز درآمدی ثبت نشده."))+'</div>'+sec("واریز و برداشت‌های اخیر","list")+'<div class="card">'+((i.tx||[]).map(txRow).join("")||empty("receipt","خالی است."))+'</div>'}
return h}

/* ───── بازار ───── */
function priceBtns(p){return (p.ton?'<button class="btn sm" data-a="buy" data-v="'+p.id+':ton">'+money("ton",p.ton)+'</button>':"")+(p.stars?'<button class="btn sm ghost" data-a="buy" data-v="'+p.id+':stars">'+money("stars",p.stars)+'</button>':"")}
function vMarket(){if(S.prod)return vProduct();if(S.win!==null)return vWindow();LOAD.market();LOAD.wide();
let h=hero("بازار","محصولات مالک، ممبر و ری‌اکشن؛ پرداخت با کیف پول",true,"store")+seg([["shop","ربات‌ها","bot"],["svc","ممبر و ری‌اکشن","users"],["bill","بیلبورد","image"],["ord","سفارش‌ها","receipt"]],S.msub,"msub");
if(S.msub==="svc")return h+vServices();if(S.msub==="bill")return h+vBillboardMarket();if(S.msub==="ord")return h+vOrders();
const m=S.market;if(!m)return h+searchBox("mq",S.mq,"جستجو در محصولات…","mq")+skel(3);
const q=S.mq.trim().toLowerCase();const ws=m.windows.filter(w=>!q||w.name.toLowerCase().includes(q)||w.products.some(p=>p.title.toLowerCase().includes(q)));
return h+searchBox("mq",S.mq,"جستجو در محصولات…","mq")+'<div class="kgrid" id="wgrid">'+wgrid(ws)+'</div>'}
function idBox(w){return w.username?'<div class="idbox"><span>آیدی ربات</span><b dir="ltr">@'+esc(w.username)+'</b><button class="btn sm" data-a="copyv" data-v="@'+esc(w.username)+'">'+I("copy")+"کپی</button></div>":""}
function wgrid(ws){return ws.map((w,i)=>'<button class="kcard th-'+w.kind+'" style="animation-delay:'+i*40+'ms" data-a="win" data-v="'+w.bot_id+'"><div class="avatar">'+kI(w.kind)+'</div><b>'+esc(w.name)+'</b><small>'+(w.products.length?fa(w.products.length)+" محصول":"به‌زودی")+'</small></button>').join("")||'<div class="card" style="grid-column:1/-1">'+empty("store","محصولی پیدا نشد.")+'</div>'}
function vServices(){const wd=S.wide,rx=S.react;LOAD.react();
let h=sec("ری‌اکشن","heart")+(!rx?skel(1,110):!rx.enabled?'<div class="card muted">این سرویس فعلاً غیرفعال است.</div>':'<div class="kgrid">'+rx.modes.map(m=>'<button class="kcard" data-a="rxOrder" data-v="'+m.id+'"><div class="avatar">'+I(m.id==="auto"?"refresh":m.id==="premium"?"crown":"heart")+'</div><b>'+esc(m.name)+'</b><small>'+(m.per100.ton?tonF(m.per100.ton)+" تون":"")+(m.per100.ton&&m.per100.stars?" / ":"")+(m.per100.stars?starF(m.per100.stars)+" استارز":"")+' برای ۱۰۰ ری‌اکشن</small></button>').join("")+'</div><div class="note">'+I("info")+'<div>ری‌اکشن‌ها از اکانت‌های واقعی ربات‌های سلف‌ساز ('+fa(rx.capacity.accounts)+' اکانت) زده می‌شوند. هر اکانت روی هر پست فقط یک‌بار ری‌اکشن می‌زند.</div></div>'+rxOrders(rx));
h+=sec("ممبر گسترده","users");
if(!wd)h+=skel(2,90);else if(!wd.enabled)h+='<div class="card muted">این سرویس فعلاً توسط مالک غیرفعال است.</div>';
else{h+='<div class="kgrid">'+wd.packs.map(p=>'<button class="kcard" data-a="order" data-v="'+p.n+'"><div class="avatar">'+I("users-plus")+'</div><b>'+fa(p.n)+' ممبر</b><small>'+[p.ton?tonF(p.ton)+" تون":"",p.stars?starF(p.stars)+" استارز":""].filter(Boolean).join(" / ")+'</small></button>').join("")+'</div>'+sec("کمپین‌های من","list")+'<div class="card">'+((wd.campaigns||[]).map(c=>{const pc=c.target?Math.min(100,Math.round(c.delivered*100/c.target)):0;return '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="border:0;padding:0"><b class="rtl">#'+c.id+' '+esc(c.title||"")+'</b>'+pillF(c.status==="active"?"فعال":c.status==="cancelled"?"لغو":"تمام",c.status==="active"?"":"off")+'</div><div class="bar" style="margin:8px 0 3px"><div style="width:'+pc+'%"></div></div><small class="muted">'+fa(c.delivered)+" از "+fa(c.target)+' ممبر</small></div>'}).join("")||empty("users","سفارشی نداری."))+'</div>'}
return h}
function rxOrders(rx){const os=rx.orders||[];if(!os.length)return "";const ML={normal:"ری‌اکشن",premium:"ری‌اکشن پرمیوم",auto:"ری‌اکشن خودکار"};
return sec("سفارش‌های ری‌اکشن من","list")+'<div class="card">'+os.map(o=>{const auto=o.mode==="auto";const tot=auto?o.posts_total:o.count;const dn=auto?o.posts_done:o.done_count;const pc=tot?Math.min(100,Math.round(dn*100/tot)):0;const st=o.status==="active"?["در حال انجام",""]:o.status==="done"?["تمام شد","good"]:o.status==="refunded"?["برگشت خورد","off"]:[o.status,"warn"];
return '<div style="padding:9px 0;border-bottom:1px solid var(--line)"><div class="row" style="border:0;padding:0"><b class="rtl">#'+o.id+' '+ML[o.mode]+'</b>'+pillF(st[0],st[1])+'</div><div class="muted" style="font-size:12px;margin:3px 0">'+bdi(o.target)+(auto?' · '+fa(o.count)+' ری‌اکشن برای هر پست':' · '+fa(o.count)+' ری‌اکشن')+'</div><div class="bar"><div style="width:'+pc+'%"></div></div><small class="muted">'+(auto?fa(dn)+" از "+fa(tot)+" پست":fa(dn)+" از "+fa(tot)+" ری‌اکشن")+' · '+money(o.cur,o.amount)+'</small></div>'}).join("")+'</div>'}
function vOrders(){const m=S.market;if(!m)return skel(3);const os=m.orders||[];return '<div class="card" style="margin-top:12px">'+(os.map(o=>{const st=ORD_ST[o.status]||[o.status,"off"];return '<button class="tx" data-a="receipt" data-v="'+o.id+'"><div class="ic-b">'+I("bag")+'</div><div class="m"><b>'+esc(noEmoji(o.title))+'</b><small>'+when(o.created_at)+'</small></div><div style="text-align:left">'+pillF(st[0],st[1])+'<div class="amt" style="font-size:12px;margin-top:2px">'+money(o.cur,o.amount)+'</div></div></button>'}).join("")||empty("receipt","هنوز سفارشی نداری."))+'</div>'}
function vWindow(){const m=S.market;if(!m)return back("winClose","بازگشت به بازار")+skel(3);const w=m.windows.find(x=>x.bot_id===S.win);if(!w){S.win=null;return vMarket()}
return back("winClose","بازگشت به بازار")+hero(esc(w.name),(w.username?bdi("@"+w.username)+" · ":"")+"محصولات مالک",true,KIND_ICON[w.kind])+idBox(w)+(w.kind==="selfbot"?selfWin(w):prodWin(w))}
function selfWin(w){const m=S.market,accs=w.accounts||[];
const add='<button class="btn full '+(accs.length?"ghost":"")+'" style="margin-top:10px" data-a="accAdd" data-v="'+w.bot_id+'">'+I("phone")+'افزودن اکانت (شماره و کد)</button>';
if(!accs.length)return '<div class="card" style="margin-top:12px"><div>برای خرید اشتراک، اول اکانتت را به سلف‌ساز اضافه کن؛ شماره و کد تأیید را همین‌جا وارد می‌کنی.</div>'+add+'</div>';
const tiers=m.tiers.order.filter(t=>w.products.some(p=>p.tier===t));
if(!tiers.length)return sec("اکانت من","phone")+accChips(accs,m)+'<div class="card empty" style="margin-top:12px">مالک هنوز قیمتی ثبت نکرده.</div>';
if(!accs.find(a=>String(a.id)===String(S.selAcc)))S.selAcc=accs[0].id;if(!tiers.includes(S.selTier))S.selTier=tiers[0];
return sec("اکانت من","phone")+accChips(accs,m)+add+sec("پلن","tag")+chips(tiers.map(t=>[t,esc(m.tiers.fa[t])]),S.selTier,"selTier")+
'<div class="card" style="margin-top:12px">'+w.products.filter(p=>p.tier===S.selTier).sort((a,b)=>a.days-b.days).map(p=>'<div class="row"><b class="rtl">'+fa(p.days)+' روز</b><span class="flex">'+priceBtns(p)+'</span></div>').join("")+'</div><small class="muted" style="display:block;margin:8px 4px">اشتراک روی همان اکانت اعمال می‌شود و بلافاصله فعال است؛ خرید دوباره مدت را اضافه می‌کند.</small>'}
function accChips(accs,m){return '<div class="chips">'+accs.map(a=>'<button class="chip '+(String(a.id)===String(S.selAcc)?"on":"")+'" data-a="selAcc" data-v="'+a.id+'">'+esc(a.username?("@"+a.username):a.phone)+' · '+(a.active?esc(m.tiers.fa[a.tier])+" "+fa(a.days_left)+" روز":"بدون اشتراک")+'</button>').join("")+'</div>'}
function prodWin(w){if(!w.products.length)return '<div class="card empty" style="margin-top:12px">'+empty("package","مالک هنوز محصولی ثبت نکرده.")+'</div>';
const q=S.mq.trim().toLowerCase();const ps=w.products.filter(p=>!q||p.title.toLowerCase().includes(q));
return sec("محصولات","package")+ps.map(p=>'<div class="card" style="margin-bottom:10px"><button style="width:100%;text-align:right" data-a="prod" data-v="'+p.id+'"><b>'+esc(p.title)+'</b>'+(p.descr?'<div class="muted" style="margin:4px 0;font-size:13px">'+esc(p.descr)+'</div>':"")+'</button><div class="flex" style="margin-top:8px">'+priceBtns(p)+'<button class="btn sm ghost" data-a="prod" data-v="'+p.id+'">جزئیات</button></div></div>').join("")+(w.username?'<button class="btn ghost full" data-a="openLink" data-v="https://t.me/'+esc(w.username)+'">'+I("send")+'باز کردن ربات</button>':"")}
function findProd(id){const m=S.market;for(const w of m.windows){const p=w.products.find(x=>String(x.id)===String(id));if(p)return [p,w]}return [null,null]}
function vProduct(){const [p,w]=findProd(S.prod);if(!p){S.prod=null;return vMarket()}
return back("prodBack","بازگشت")+hero(esc(p.title),esc(w.name),false,KIND_ICON[w.kind])+'<div class="card" style="margin-top:12px">'+(p.descr?'<p style="margin:0 0 10px">'+esc(p.descr)+'</p>':"")+'<div class="row"><span>ربات</span><b>'+(w.username?bdi("@"+w.username):esc(w.name))+'</b></div><div class="row"><span>تحویل</span><b class="rtl">'+(w.kind==="selfbot"?"خودکار و فوری":"بعد از تأیید مالک")+'</b></div>'+(p.prompt?'<div class="row"><span>اطلاعات لازم</span><b class="rtl">'+esc(p.prompt)+'</b></div>':"")+'</div><div class="flex" style="margin-top:12px">'+priceBtns(p)+'</div>'}
function buySheet(pid,cur){const [p,w]=findProd(pid);if(!p)return;const b=S.me.wallet||{};const price=cur==="ton"?p.ton:p.stars;const self=w.kind==="selfbot";
const acc=self?(w.accounts||[]).find(a=>String(a.id)===String(S.selAcc)):null;
sheet(I("bag")+"تأیید خرید",'<div class="card"><b>'+esc(noEmoji(p.title))+'</b><div class="row"><span>قیمت</span><b>'+money(cur,price)+'</b></div><div class="row"><span>موجودی تو</span><b>'+money(cur,b[cur])+'</b></div>'+(acc?'<div class="row"><span>اکانت</span><b class="rtl">'+esc(acc.username?("@"+acc.username):acc.phone)+'</b></div>':"")+'</div>'+
(p.prompt?'<div class="field"><label>'+esc(p.prompt)+'</label><input id="f_field" class="rtl" autocomplete="off"></div>':"")+
idBox(w)+(w.kind==="groupmgr"?note("لینک یا یوزرنیم گروهت را بنویس و ربات بالا را در گروه ادمین کن؛ بدون تأیید مالک، خودکار فعال می‌شود.",0,"shield-check"):"")+(!self&&w.kind!=="groupmgr"?'<small class="muted">این محصول بعد از تأیید مالک تحویل داده می‌شود؛ اگر رد شود پولت برمی‌گردد.</small>':"")+
'<button class="btn full" style="margin-top:12px" data-a="doBuy" data-v="'+p.id+':'+cur+'">پرداخت '+money(cur,price)+'</button>')}
function receiptSheet(o){const st=ORD_ST[o.status]||[o.status,"off"];const txt="رسید سفارش #"+o.id+"\n"+noEmoji(o.title)+"\nمبلغ: "+moneyT(o.cur,o.amount)+"\nوضعیت: "+st[0]+"\nتاریخ: "+when(o.created_at)+(o.result?"\nنتیجه: "+o.result:"");
S._rc=txt;sheet(I("receipt")+"رسید خرید",'<div class="receipt"><div class="big">'+money(o.cur,o.amount)+'</div><div class="row"><span>شماره سفارش</span><b>#'+o.id+'</b></div><div class="row"><span>محصول</span><b class="rtl">'+esc(noEmoji(o.title))+'</b></div><div class="row"><span>وضعیت</span>'+pillF(st[0],st[1])+'</div><div class="row"><span>تاریخ</span><b class="rtl">'+when(o.created_at)+'</b></div>'+(o.result?'<div class="row"><span>نتیجه</span><b class="rtl">'+esc(o.result)+'</b></div>':"")+'</div><button class="btn ghost full" style="margin-top:12px" data-a="copyRc">'+I("copy")+'کپی رسید</button>')}

/* ───── مدیریت (مالک) ───── */
function vAdmin(){const a=S.asub;const items=[["wd","برداشت‌ها"],["market","بازار"],["billboard","بیلبوردها"],["aord","سفارش‌ها"],["price","قیمت ربات‌سازی"],["fun","سرگرمی"],["rep","گزارش درآمد"]];
return chips(items,a,"asub",1)+'<div style="height:12px"></div>'+({wd:vAdminWd,market:vAdminMarket,billboard:vAdminBillboards,aord:vAdminOrders,price:vAdminPricing,fun:vAdminFun,rep:vReport}[a]||vAdminWd)()+(a==='price'?vCouponCard():'')+(a==='wd'?vResetCard():'')}
function vCouponCard(){LOAD.coupons();const L=S.coupons&&S.coupons.coupons?S.coupons.coupons:(Array.isArray(S.coupons)?S.coupons:null);
let h='<div class="card" style="margin-top:18px"><div class="row" style="padding-top:0"><b>'+I("tag")+' کدهای تخفیف</b></div><small class="muted" style="display:block;margin-bottom:10px">برای ساخت ربات و اشتراک اولیه؛ هر کاربر هر کد را یک‌بار می‌تواند استفاده کند.</small>';
if(!L)return h+skel(2)+'</div>';
h+=L.length?L.map(c=>'<div class="row"><span dir="ltr"><b>'+esc(c.code)+'</b></span><span>'+fa(c.pct)+'٪ · '+fa(c.used)+(c.max_uses?'/'+fa(c.max_uses):'')+(c.expires_at?' · تا '+esc(c.expires_at.slice(0,10)):'')+'</span><span><button class="btn sm ghost" data-a="cpTog" data-v="'+esc(c.code)+'">'+(c.active?"فعال":"خاموش")+'</button> <button class="btn sm ghost" data-a="cpDel" data-v="'+esc(c.code)+'">'+I("trash")+'</button></span></div>').join(""):'<small class="muted">کدی ساخته نشده.</small>';
h+='<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:6px;margin:10px 0"><input id="cp_code" dir="ltr" placeholder="کد (مثلاً SAGHI20)"><input id="cp_pct" inputmode="numeric" placeholder="درصد"><input id="cp_max" inputmode="numeric" placeholder="سقف تعداد (۰=نامحدود)"></div><input id="cp_exp" dir="ltr" placeholder="انقضا اختیاری: 2026-12-31T23:59:00" style="width:100%;margin-bottom:8px"><button class="btn full" data-a="cpSave">ذخیره / ساخت کد</button></div>';return h}
function vResetCard(){return '<div class="card" style="margin-top:22px;border-color:rgba(255,107,129,.4)"><div class="row" style="padding-top:0"><b>'+I("warn")+' پاک‌سازی آمار آزمایشی</b></div><small class="muted" style="display:block;margin-bottom:10px">قبل از انتشار عمومی: همهٔ تراکنش‌ها، موجودی‌ها، سفارش‌ها و چارت‌ها صفر می‌شود و آمار واقعی از همین لحظه شروع می‌شود. کاربران و ربات‌ها پاک نمی‌شوند. قبلش خودکار بکاپ گرفته می‌شود.</small><button class="btn bad full" data-a="resetStats">'+I("undo")+'صفر کردن همه‌چیز</button></div>'}
function vAdminWd(){LOAD.admin();const a=S.admin;let h=hero("مدیریت کارخانه","فقط برای مالک",false,"crown");if(!a)return h+skel(3);const t=a.totals;
h+='<div class="grid">'+stat("کاربران کیف پول",t.users,"users")+stat("برداشت در انتظار",t.pending,"hourglass")+'<div class="stat"><small>'+curI("ton")+'موجودی کاربران</small><strong>'+tonF(t.ton)+'</strong></div><div class="stat"><small>'+curI("stars")+'موجودی کاربران</small><strong>'+starF(t.stars)+'</strong></div><div class="stat"><small>کل شارژ تون</small><strong>'+tonF(t.dep_ton)+'</strong></div><div class="stat"><small>کل شارژ استارز</small><strong>'+starF(t.dep_stars)+'</strong></div></div>';
h+=sec("قفل برداشت استارز","shield")+'<div class="card"><div class="field"><label>چند روز بعد از شارژ، استارز قابل برداشت شود؟ (۰ = بدون قفل)</label><input id="f_hold" type="number" inputmode="numeric" value="'+esc(a.hold_days)+'"></div><small class="muted">استارز شارژشده در این مدت قابل خرج/بازی/انتقال است ولی برداشت نمی‌شود (جلوگیری از ریفاند تلگرام).</small><button class="btn full" style="margin-top:10px" data-a="setHold">ذخیره</button></div>';
h+=sec("درخواست‌های برداشت","up")+(a.pending.map(w=>'<div class="card" style="margin-bottom:10px"><div class="row"><span><b class="rtl">#'+w.id+'</b> · کاربر <code>'+w.user_id+'</code></span><b>'+money(w.cur,w.net)+'</b></div><div class="row"><span>مبلغ / کمیسیون</span><b>'+money(w.cur,w.amount)+" / "+money(w.cur,w.fee)+'</b></div>'+(w.cur==="ton"?'<div class="codebox" style="margin:6px 0">'+esc(w.address)+'</div><button class="btn sm ghost" data-a="copyv" data-v="'+esc(w.address)+'">'+I("copy")+'کپی آدرس</button>':'<div class="note warn">'+I("gift")+'<div>برداشت گیفتی — گیفت را برای کاربر بفرست</div></div>')+'<details style="margin-top:8px"><summary class="muted">منشأ مبلغ</summary><div class="muted" style="font-size:12px;margin-top:6px">'+w.trace.map(esc).join("<br>")+'</div></details><div class="flex" style="margin-top:10px"><button class="btn good sm" data-a="wdok" data-v="'+w.id+'">'+I("check")+'پرداخت شد</button><button class="btn bad sm" data-a="wdno" data-v="'+w.id+'">'+I("x")+'رد و بازگشت</button></div></div>').join("")||'<div class="card">'+empty("check-c","درخواستی در انتظار نیست.")+'</div>');
return h}
function vAdminMarket(){LOAD.amarket();const a=S.amarket;let h=hero("مدیریت بازار","فقط ربات‌هایی که خودِ تو ساخته‌ای در بازار می‌آیند",false,"store");if(!a)return h+skel(3);
h+=sec("سفارش‌های در انتظار تحویل","hourglass")+(a.orders.map(o=>'<div class="card" style="margin-bottom:10px"><div class="row"><b class="rtl">#'+o.id+' '+esc(noEmoji(o.title))+'</b><b>'+money(o.cur,o.amount)+'</b></div><div class="row"><span>آیدی خریدار</span><b>'+o.user_id+'</b></div>'+(o.field?'<div class="codebox rtl" style="margin:6px 0;direction:rtl;text-align:right">'+esc(o.field)+'</div>':"")+'<div class="flex" style="margin-top:8px"><button class="btn good sm" data-a="ordok" data-v="'+o.id+'">'+I("check")+'تحویل شد</button><button class="btn bad sm" data-a="ordno" data-v="'+o.id+'">'+I("undo")+'رد و بازگشت وجه</button></div></div>').join("")||'<div class="card">'+empty("check-c","سفارش بازی نیست.")+'</div>');
h+=sec("ربات‌های تو","bot");
h+=a.bots.map(b=>'<div class="card" style="margin-bottom:10px"><div class="row" style="padding-top:0"><b class="rtl">'+kI(b.kind)+" "+esc(b.name)+'</b><small class="muted">'+(b.username?bdi("@"+b.username):"")+'</small></div>'+
(b.kind==="selfbot"?'<div class="row"><span>پلن‌های فعال در بازار</span><b>'+fa(Object.keys(b.grid||{}).length)+'</b></div><button class="btn sm" data-a="gridEdit" data-v="'+b.bot_id+'">'+I("tag")+'جدول قیمت سلف (۴ پلن)</button>':
(b.kind==="groupmgr"?'<div class="row"><span>مدت‌های فعال</span><b>'+fa(Object.keys(b.gm||{}).length)+'</b></div><button class="btn sm" data-a="gmEdit" data-v="'+b.bot_id+'">'+I("tag")+'جدول قیمت مدیریت گروه</button>':"")+
b.products.filter(p=>!/^gm:/.test(p.code||"")).map(p=>'<div class="row"><span>'+(p.active?"":"[غیرفعال] ")+esc(p.title)+'<small class="muted" style="display:block">'+(p.ton?tonF(p.ton)+" تون ":"")+(p.stars?starF(p.stars)+" استارز":"")+'</small></span><button class="btn sm ghost" data-a="prodEdit" data-v="'+b.bot_id+':'+p.id+'">'+I("edit")+'</button></div>').join("")+'<button class="btn sm" style="margin-top:8px" data-a="prodEdit" data-v="'+b.bot_id+':0">'+I("add")+'محصول جدید</button>')+'</div>').join("")||'<div class="card">'+empty("bot","رباتی از خودت نساخته‌ای.")+'</div>';
return h}
function vAdminOrders(){LOAD.aorders();const a=S.aorders;let h=hero("سفارش‌های بازار","فیلتر بر اساس وضعیت یا آیدی خریدار",false,"receipt");
h+=chips([["","همه"],["paid","در انتظار"],["delivered","تحویل‌شده"],["refunded","برگشتی"],["failed","ناموفق"]],S.aoflt,"aoflt",1)+'<div class="search"><input id="aouser" inputmode="numeric" placeholder="آیدی عددی خریدار" value="'+esc(S.aouser)+'" data-s="aouser"></div>';
if(!a)return h+skel(3);
return h+'<div class="card">'+(a.orders.map(o=>{const st=ORD_ST[o.status]||[o.status,"off"];return '<div class="row"><span><b class="rtl">#'+o.id+' '+esc(noEmoji(o.title))+'</b><small class="muted" style="display:block">کاربر '+o.user_id+' · '+when(o.created_at)+'</small></span><span style="text-align:left">'+pillF(st[0],st[1])+'<div style="margin-top:3px">'+money(o.cur,o.amount)+'</div></span></div>'}).join("")||empty("receipt","سفارشی نیست."))+'</div>'}
function pv(x){return x?esc(x):""}
function vAdminPricing(){LOAD.pricing();const p=S.pricing;let h=hero("قیمت‌گذاری ربات‌سازی","هر ربات و هر نسخه‌اش مدت و قیمت جدا دارد؛ با دکمه‌های ربات مادر یکی است",false,"tag");if(!p)return h+skel(4);
const cell=(o)=>[o.ton?tonF(o.ton)+" تون":"",o.stars?starF(o.stars)+" استارز":""].filter(Boolean).join(" / ")||"—";
h+=note("برای هر نسخه (رایگان / کاری / سلطنتی …) مدت‌ها و قیمت‌های دلخواه بنویس. قیمت عمومی مشترک بین ربات‌ها دیگر وجود ندارد.",0,"info")+
 '<div class="card" style="margin-bottom:10px"><div class="row" style="padding-top:0"><b>'+I("heart")+' ری‌اکشن (برای ۱۰۰ ری‌اکشن)</b><button class="btn sm" data-a="priceRx">'+I("edit")+'ویرایش</button></div>'+["normal","premium","auto"].map(m=>'<div class="row"><span>'+RX_N[m]+'</span><b class="rtl">'+cell(p.react[m])+'</b></div>').join("")+'</div>';
h+=p.kinds.map(k=>'<div class="card th-'+k.id+'" style="margin-bottom:10px"><div class="row" style="padding-top:0"><b class="rtl">'+kI(k.id)+" "+esc(k.name)+'</b><button class="btn sm" data-a="priceKind" data-v="'+k.id+'">'+I("edit")+'ویرایش</button></div><div class="row"><span>هزینه‌ی ساخت</span><b class="rtl">'+cell(k.build)+'</b></div>'+k.tiers.map(t=>'<div class="row"><span>'+esc(t.name)+'</span><b class="rtl">'+(t.free?(t.free_days?"رایگان "+fa(t.free_days)+" روز":"رایگان دائمی"):t.rows.length?fa(t.rows.length)+" مدت":"تعیین نشده")+'</b></div>').join("")+'</div>').join("");
return h}
const RX_N={normal:"ری‌اکشن",premium:"ری‌اکشن پرمیوم",auto:"ری‌اکشن خودکار"};
function prRow(t,r){r=r||{};return '<div class="prow" style="display:grid;grid-template-columns:54px 1fr 1fr 30px;gap:6px;align-items:center;margin:4px 0" data-tier="'+t+'"><input class="pr_d" inputmode="numeric" placeholder="روز" value="'+pv(r.days)+'"><input class="pr_t" inputmode="decimal" placeholder="تون" value="'+pv(r.ton)+'"><input class="pr_s" inputmode="numeric" placeholder="استارز" value="'+pv(r.stars)+'"><button class="btn sm ghost" data-a="prDel" style="padding:0">×</button></div>'}
function pricingSheet(kind){const p=S.pricing;
if(kind==="_rx")return sheet(I("heart")+"قیمت ری‌اکشن","<div class='muted' style='margin-bottom:6px'>قیمت هر ۱۰۰ ری‌اکشن</div>"+["normal","premium","auto"].map(m=>'<div style="display:grid;grid-template-columns:90px 1fr 1fr;gap:6px;align-items:center;margin:6px 0"><span>'+RX_N[m]+'</span><input id="rx_'+m+'_t" inputmode="decimal" placeholder="تون" value="'+pv(p.react[m].ton)+'"><input id="rx_'+m+'_s" inputmode="numeric" placeholder="استارز" value="'+pv(p.react[m].stars)+'"></div>').join("")+'<small class="muted" style="display:block;margin:8px 0">قیمت ری‌اکشن خودکار هم برای هر ۱۰۰ ری‌اکشنِ زده‌شده است (تعداد در هر پست × تعداد پست).</small><button class="btn full" data-a="savePrice" data-v="_rx">ذخیره</button>');
const k=p.kinds.find(x=>x.id===kind);
sheet(I(KIND_ICON[kind]||"bot")+esc(k.name),'<div class="section" style="margin:6px 0">هزینه‌ی ساخت (فقط برای رباتی که ردیف مدت ندارد؛ با ردیف مدت، ساخت و اشتراک یک قیمت است)</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><input id="pk_b_t" inputmode="decimal" placeholder="تون" value="'+pv(k.build.ton)+'"><input id="pk_b_s" inputmode="numeric" placeholder="استارز" value="'+pv(k.build.stars)+'"></div>'+
k.tiers.map(t=>'<div class="section" style="margin:16px 0 4px">'+esc(t.name)+'</div>'+(t.free?'<div class="field"><label>روزهای رایگان (۰ = دائمی)</label><input id="pk_free_'+t.id+'" inputmode="numeric" value="'+esc(t.free_days)+'"></div><small class="muted">بعد از این مدت ربات خاموش می‌شود و مالک باید نسخهٔ پولی بخرد.</small>':'<small class="muted">هر ردیف: مدت (روز) · قیمت تون · قیمت استارز (قیمت کامل همین نسخه برای همین مدت)</small><div class="prows" data-tier="'+t.id+'">'+t.rows.map(r=>prRow(t.id,r)).join("")+'</div><button class="btn sm ghost" data-a="prAdd" data-v="'+t.id+'">'+I("plus")+'افزودن مدت</button>')).join("")+
'<button class="btn full" style="margin-top:16px" data-a="savePrice" data-v="'+kind+'">ذخیره</button>')}
function vReport(){LOAD.report();const r=S.report;let h=hero("گزارش درآمد","درآمد خالص کارخانه از ساخت، تمدید، بازار و خدمات",false,"chart")+chips([[7,"۷ روز"],[30,"۳۰ روز"],[90,"۹۰ روز"]],S.rdays,"rdays")+'<div style="height:10px"></div>';if(!r)return h+skel(4);
const c=S.rcur;h+=seg([["ton","تون","ton"],["stars","استارز","star"]],c,"rcur")+'<div class="grid"><div class="stat"><small>درآمد خالص</small><strong>'+money(c,r.net[c])+'</strong></div><div class="stat"><small>بازگشت وجه</small><strong>'+money(c,r.refunds[c])+'</strong></div><div class="stat"><small>شارژ کاربران</small><strong>'+money(c,r.deposits[c])+'</strong></div><div class="stat"><small>کاربر جدید</small><strong>'+fa(r.new_users)+'</strong></div></div>';
const mx=Math.max.apply(null,r.series.map(s=>s[c]).concat([0.000001]));
h+=sec("روند روزانه","chart")+'<div class="card"><div class="chart">'+r.series.map(s=>'<i class="'+(s[c]>0?"":"z")+'" style="height:'+Math.max(2,Math.round(Math.max(s[c],0)/mx*100))+'%" title="'+esc(s.day)+'"></i>').join("")+'</div><div class="row" style="border:0;padding:0"><small class="muted">'+dayF(r.series[0].day)+'</small><small class="muted">'+dayF(r.series[r.series.length-1].day)+'</small></div></div>';
const cm=Math.max.apply(null,r.categories.map(x=>x[c]).concat([0.000001]));
h+=sec("به تفکیک منبع","list")+'<div class="card">'+(r.categories.filter(x=>x[c]>0).map(x=>'<div style="padding:7px 0"><div class="row" style="border:0;padding:0"><span>'+esc(x.label)+'</span><b>'+money(c,x[c])+'</b></div><div class="bar" style="margin-top:5px"><div style="width:'+Math.round(x[c]/cm*100)+'%"></div></div></div>').join("")||empty("chart","درآمدی در این بازه نیست."))+'</div>';
if(r.by_kind.length)h+=sec("ساخت ربات به تفکیک نوع","bot")+'<div class="card">'+r.by_kind.filter(x=>x[c]>0).map(x=>'<div class="row"><span>'+esc(x.name)+'</span><b>'+money(c,x[c])+'</b></div>').join("")+'</div>';
if(r.bots_built.length)h+=sec("ربات‌های ساخته‌شده","bolt")+'<div class="card">'+r.bots_built.map(x=>'<div class="row"><span>'+esc(x.name)+'</span><b>'+fa(x.n)+'</b></div>').join("")+'</div>';
const o=r.orders;h+=sec("سفارش‌های بازار","receipt")+'<div class="grid">'+stat("در انتظار",o.paid||0)+stat("تحویل‌شده",o.delivered||0)+stat("برگشتی",o.refunded||0)+stat("ناموفق",o.failed||0)+'</div>';
return h}

/* ───── جدول‌های قیمت بازار ───── */
function gridSheet(bid){const b=S.amarket.bots.find(x=>String(x.bot_id)===String(bid));if(!b)return;const A=S.amarket;
sheet(I("tag")+"جدول قیمت سلف",A.tiers.map(t=>'<div class="section" style="margin:14px 0 4px">'+esc(A.tier_fa[t])+(t==="vip"&&!b.vip_allowed?' <small class="muted">(در این سلف‌ساز مجاز نیست)</small>':"")+'</div>'+A.days.map(d=>{const g=(b.grid||{})[t+":"+d]||{};const sn=(b.snow||{})[t+":"+d]||"";return '<div style="display:grid;grid-template-columns:54px 1fr 1fr 1fr;gap:5px;align-items:center;margin:4px 0"><span>'+fa(d)+' روز</span><input id="g_'+t+'_'+d+'_t" inputmode="decimal" placeholder="تون" value="'+pv(g.ton)+'"><input id="g_'+t+'_'+d+'_s" inputmode="numeric" placeholder="استارز" value="'+pv(g.stars)+'"><input id="g_'+t+'_'+d+'_n" inputmode="numeric" placeholder="برف" value="'+pv(sn)+'"></div>'}).join("")).join("")+'<small class="muted" style="display:block;margin:8px 0">ستون «برف» همان قیمت دکمه‌های داخل خود ربات سلف است؛ با ذخیره، هر دو جا یکی می‌شود. خالی = آن پلن غیرفعال. استارز باید عدد صحیح باشد.</small><button class="btn full" data-a="saveGrid" data-v="'+bid+'">ذخیره جدول قیمت</button>')}
function priceGrid(days,get,pre){return days.map(d=>{const g=get(d)||{};return '<div style="display:grid;grid-template-columns:64px 1fr 1fr;gap:6px;align-items:center;margin:4px 0"><span>'+fa(d)+' روز</span><input id="'+pre+d+'_t" inputmode="decimal" placeholder="تون" value="'+pv(g.ton)+'"><input id="'+pre+d+'_s" inputmode="numeric" placeholder="استارز" value="'+pv(g.stars)+'"></div>'}).join("")}
function gmSheet(bid){const A=S.amarket,b=A.bots.find(x=>String(x.bot_id)===String(bid));if(!b)return;
sheet(I("tag")+"قیمت مدیریت گروه",priceGrid(A.gm_days,d=>(b.gm||{})[d],"gm_")+'<small class="muted" style="display:block;margin:8px 0">خالی = آن مدت فروخته نمی‌شود. کاربر یوزرنیم/آیدی گروه را می‌دهد و ربات مدیریت گروه را ادمین می‌کند؛ اشتراک بدون تأیید تو خودکار فعال می‌شود (تا ۳ روز مهلت؛ بعدش پول برمی‌گردد).</small><button class="btn full" data-a="saveGm" data-v="'+bid+'">ذخیره</button>')}
function prodSheet(bid,pid){const b=S.amarket.bots.find(x=>String(x.bot_id)===String(bid));const p=b&&b.products.find(x=>String(x.id)===String(pid))||{};
sheet(pid&&pid!=="0"?I("edit")+"ویرایش محصول":I("add")+"محصول جدید",'<div class="field"><label>عنوان</label><input id="p_title" class="rtl" value="'+esc(p.title||"")+'"></div><div class="field"><label>توضیح (اختیاری)</label><input id="p_descr" class="rtl" value="'+esc(p.descr||"")+'"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="field"><label>قیمت تون</label><input id="p_ton" inputmode="decimal" value="'+pv(p.ton)+'"></div><div class="field"><label>قیمت استارز</label><input id="p_stars" inputmode="numeric" value="'+pv(p.stars)+'"></div></div><div class="field"><label>چیزی که باید از خریدار بپرسیم (اختیاری؛ مثلاً «لینک گروه»)</label><input id="p_prompt" class="rtl" value="'+esc(p.prompt||"")+'"></div><label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="p_active" style="width:auto" '+(p.active===0?"":"checked")+'> فعال</label><button class="btn full" data-a="saveProd" data-v="'+bid+':'+(pid||0)+'">ذخیره</button>'+(p.id?'<button class="btn bad full" style="margin-top:8px" data-a="delProd" data-v="'+bid+':'+p.id+'">'+I("trash")+'حذف محصول</button>':""),"تحویل این محصول بعد از سفارش با خودِ توست.")}

/* ───── شیت‌های کیف پول و سرویس ───── */
function depSheet(pref){sheet(I("down")+"شارژ کیف پول",'<div class="chips" style="margin:10px 0"><button class="chip '+(pref==="stars"?"":"on")+'" data-a="depTab" data-v="ton">'+curI("ton")+'تون</button><button class="chip '+(pref==="stars"?"on":"")+'" data-a="depTab" data-v="stars">'+curI("stars")+'استارز</button></div><div id="depBody"></div>');depTab(pref==="stars"?"stars":"ton")}
function depTab(k){document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===k));const w=S.wallet,d=(w&&w.deposit)||{};let h="";
if(k==="stars")h='<div class="field"><label>مقدار استارز (عدد صحیح، حداقل '+esc(d.min_stars||1)+')</label><input id="f_amt" type="number" inputmode="numeric" placeholder="50"></div><button class="btn full" data-a="payStars">'+I("star")+'پرداخت با استارز تلگرام</button>';
else if(!d.ton_address)h='<div class="card muted">شارژ با تون هنوز توسط مالک تنظیم نشده است.</div>';
else{const conn=!!(S.tcAddr||S.me.ton_wallet);h='<div class="field"><label>مقدار تون (حداقل '+esc(d.min_ton)+')</label><input id="f_amt" type="number" inputmode="decimal" step="0.01" placeholder="1.5"></div>'+
(conn?'<button class="btn full" data-a="payTon">'+I("link")+'پرداخت از کیف پول متصل</button><small class="muted" style="display:block;margin-top:8px">کیف پول متصل: '+esc(short(S.tcAddr||S.me.ton_wallet))+' — بعد از تأیید، موجودی خودکار اضافه می‌شود.</small>':'<button class="btn full" data-a="connect">'+I("link")+'اتصال کیف پول و پرداخت</button>')+
(S.tcFail?note("اتصال به کیف پول از این اینترنت باز نشد؛ فیلترشکن را روشن کن و دوباره امتحان کن.",true):"")}
$("#depBody").innerHTML=h}
function curChips(act,cur){return '<div class="chips" style="margin:8px 0"><button class="chip '+(cur==="ton"?"on":"")+'" data-a="'+act+'" data-v="ton">'+curI("ton")+'تون</button><button class="chip '+(cur==="stars"?"on":"")+'" data-a="'+act+'" data-v="stars">'+curI("star")+'استارز</button></div>'}
function xferSheet(cur){cur=cur||"ton";const l=(S.wallet||{}).limits||{};sheet(I("swap")+"انتقال به کاربر دیگر",curChips("xcur",cur)+'<div class="field"><label>آیدی عددی تلگرام یا «کد کیف پول» گیرنده</label><input id="f_to" placeholder="123456789 یا SBF-XXXXXX" autocomplete="off"></div><div class="field"><label>مقدار ('+CN[cur]+')</label><input id="f_amt" type="number" inputmode="decimal" placeholder="1"></div><small class="muted">کمیسیون: '+fa(l["xf_fee_"+cur]||0)+'٪ · حداقل: '+esc(l["min_xf_"+cur]||1)+'<br>کد کیف پول تو: <b>'+esc((S.wallet&&S.wallet.memo)||"")+'</b></small><button class="btn full" style="margin-top:12px" data-a="doXfer" data-v="'+cur+'">ارسال</button>')}
function wdSheet(cur){cur=cur||"ton";const l=(S.wallet||{}).limits||{};const w=S.me.wallet||{};const addr=S.me.ton_wallet;
sheet(I("up")+"برداشت",curChips("wcur",cur)+'<div class="muted">موجودی: <b>'+money(cur,w[cur])+'</b></div>'+(cur==="stars"&&l_lock(S.wallet)?note(l_lock(S.wallet),true):"")+(cur==="ton"?(addr?'<div class="codebox" style="margin:8px 0">'+esc(addr)+'</div>':'<div class="card" style="margin:8px 0">برای برداشت تون اول کیف پولت را وصل کن.<br><button class="btn sm" style="margin-top:8px" data-a="connect">'+I("link")+'اتصال کیف پول</button></div>'):note("استارز به‌صورت گیفت تلگرام ارسال می‌شود؛ مالک بعد از تأیید، گیفت را به حساب تو می‌فرستد."))+'<div class="field"><label>مقدار ('+CN[cur]+')</label><input id="f_amt" type="number" inputmode="decimal" placeholder="'+(cur==="ton"?"1":"50")+'"></div><small class="muted">کمیسیون: '+fa(l["wd_fee_"+cur]||0)+'٪ · حداقل: '+esc(l["min_wd_"+cur]||1)+'</small><button class="btn full" style="margin-top:12px" data-a="doWd" data-v="'+cur+'" '+(cur==="ton"&&!addr?"disabled":"")+'>ثبت درخواست برداشت</button>')}
function orderSheet(n){const p=(S.wide.packs||[]).find(x=>String(x.n)===String(n));if(!p)return;const w=S.me.wallet||{};
sheet(I("users-plus")+fa(p.n)+" ممبر گسترده",'<div class="chips" style="margin:8px 0">'+(p.ton?'<button class="chip on" data-a="ocur" data-v="ton">'+tonF(p.ton)+' تون</button>':"")+(p.stars?'<button class="chip '+(p.ton?"":"on")+'" data-a="ocur" data-v="stars">'+starF(p.stars)+' استارز</button>':"")+'</div><div class="muted">موجودی: '+money("ton",w.ton)+" · "+money("stars",w.stars)+'</div><div class="field"><label>کانال/گروه (مثل @mychannel)</label><input id="f_chat" placeholder="@mychannel" autocomplete="off"></div>'+note("تو باید ادمین آن کانال/گروه باشی و ربات مادر هم باید ادمین با دسترسی «دعوت کاربران» باشد.",true)+'<button class="btn full" style="margin-top:12px" data-a="doOrder" data-v="'+p.n+'">تأیید و ثبت سفارش</button>');S._ocur=p.ton?"ton":"stars"}
function renewSheet(){const b=S.detail,w=S.me.wallet||{};sheet(I("hourglass")+"تمدید اشتراک",'<div class="muted" style="margin-bottom:8px">موجودی: '+money("ton",w.ton)+" · "+money("stars",w.stars)+'</div>'+b.plans.map(p=>'<div class="row"><b class="rtl">'+fa(p.days)+' روز</b><span class="flex">'+(p.ton?'<button class="btn sm" data-a="doRenew" data-v="'+p.days+':ton">'+money("ton",p.ton)+'</button>':"")+(p.stars?'<button class="btn sm ghost" data-a="doRenew" data-v="'+p.days+':stars">'+money("stars",p.stars)+'</button>':"")+'</span></div>').join(""))}
function upgradeSheet(){const b=S.detail,w=S.me.wallet||{};sheet(I("crown")+(b.free?"خرید نسخهٔ پولی":"ارتقای نسخه"),'<div class="muted" style="margin-bottom:8px">موجودی: '+money("ton",w.ton)+" · "+money("stars",w.stars)+'</div>'+b.upgrades.map(g=>'<div class="section" style="margin:12px 0 4px">'+esc(g.name)+'</div>'+(g.info?'<small class="muted" style="display:block;margin-bottom:6px">'+esc(g.info)+'</small>':"")+g.options.map(p=>'<div class="row"><b class="rtl">'+(p.days?fa(p.days)+" روز":"یک‌بار")+'</b><span class="flex">'+(p.ton?'<button class="btn sm" data-a="doUp" data-v="'+g.tier+':'+p.days+':ton">'+money("ton",p.ton)+'</button>':"")+(p.stars?'<button class="btn sm ghost" data-a="doUp" data-v="'+g.tier+':'+p.days+':stars">'+money("stars",p.stars)+'</button>':"")+'</span></div>').join("")).join(""))}
function txSheet(t){const v=t.cur==="ton"?t.amount/1e9:t.amount;const txt="تراکنش #"+t.id+"\n"+(TX_LABEL[t.kind]||t.kind)+"\n"+moneyT(t.cur,Math.abs(v))+"\n"+when(t.created_at);S._rc=txt;
sheet(I("receipt")+"جزئیات تراکنش",'<div class="receipt"><div class="big '+(t.amount>0?"pos":"neg")+'">'+(t.amount>0?"+":"")+money(t.cur,v)+'</div><div class="row"><span>نوع</span><b class="rtl">'+(TX_LABEL[t.kind]||esc(t.kind))+'</b></div><div class="row"><span>شرح</span><b class="rtl">'+esc(noEmoji(String(t.note||"")))+'</b></div><div class="row"><span>تاریخ</span><b class="rtl">'+when(t.created_at)+'</b></div><div class="row"><span>شناسه</span><b>#'+t.id+'</b></div></div><button class="btn ghost full" style="margin-top:12px" data-a="copyRc">'+I("copy")+'کپی رسید</button>')}
/* سفارش ری‌اکشن */
function rxSheet(mode){const rx=S.react,m=rx.modes.find(x=>x.id===mode);S.rx={mode,cur:m.per100.ton?"ton":"stars",count:100,posts:10,target:"",info:null,emoji:mode==="auto"?(rx.basic||["👍"])[0]:""};rxDraw()}
function rxKeep(){const R=S.rx;if(!R||!$("#rx_t"))return;R.target=fv("rx_t");if($("#rx_n"))R.count=parseInt(fv("rx_n"))||0;if($("#rx_p"))R.posts=parseInt(fv("rx_p"))||0}
function rxDraw(){const R=S.rx,rx=S.react,mode=R.mode,m=rx.modes.find(x=>x.id===mode),inf=R.info;
const ic=I(mode==="auto"?"refresh":mode==="premium"?"crown":"heart");
let h='<div class="muted" style="margin-bottom:8px">'+esc(m.desc)+'</div><div class="field"><label>'+(mode==="auto"?"کانال (مثل @mychannel)":"لینک پست (مثل https://t.me/mychannel/123)")+'</label><input id="rx_t" placeholder="'+(mode==="auto"?"@mychannel":"https://t.me/mychannel/123")+'" autocomplete="off" value="'+esc(R.target)+'"></div>';
if(mode==="auto"){h+='<div class="field"><label>ری‌اکشن</label><div class="rxes">'+(rx.basic||[]).map(e=>'<button class="rxe '+(R.emoji===e?"on":"")+'" data-a="rxPick" data-v="'+e+'">'+e+'</button>').join("")+'</div></div>'}
else{h+='<button class="btn sm ghost" data-a="rxProbe">'+I("search")+(inf?"بررسی دوباره پست":"بررسی پست و ری‌اکشن‌های آن")+'</button>';
 if(inf){const list=mode==="premium"?inf.custom:inf.plain;
  h+='<div class="note" style="margin-top:10px">'+I("check-c")+'<div>پست پیدا شد. اکانت آنلاین: <b>'+fa(mode==="premium"?inf.premium_accounts:inf.accounts)+'</b>. ری‌اکشنی را که می‌خواهی انتخاب کن:</div></div>';
  h+=list.length?'<div class="rxes">'+list.map(x=>{const id=mode==="premium"?x.id:x.e;return '<button class="rxe '+(R.emoji===id?"on":"")+'" data-a="rxPick" data-v="'+esc(id)+'">'+esc(mode==="premium"?(x.alt||"★"):x.e)+(x.count?'<small>'+fa(x.count)+'</small>':"")+'</button>'}).join("")+'</div>':note("روی این پست هنوز ری‌اکشن پرمیوم نیست؛ اول خودت یکی بزن، بعد دوباره بررسی کن.",true)}}
const show=mode==="auto"||inf;
if(show){h+='<div style="display:grid;grid-template-columns:'+(mode==="auto"?"1fr 1fr":"1fr")+';gap:8px;margin-top:8px"><div class="field"><label>'+(mode==="auto"?"ری‌اکشن برای هر پست":"چند ری‌اکشن اضافه شود؟")+'</label><input id="rx_n" inputmode="numeric" value="'+esc(R.count||100)+'" data-s="rxcalc"></div>'+(mode==="auto"?'<div class="field"><label>تعداد پست‌های جدید</label><input id="rx_p" inputmode="numeric" value="'+esc(R.posts||10)+'" data-s="rxcalc"></div>':"")+'</div><div class="chips" style="margin:6px 0">'+(m.per100.ton?'<button class="chip '+(R.cur==="ton"?"on":"")+'" data-a="rxcur" data-v="ton">'+curI("ton")+'تون</button>':"")+(m.per100.stars?'<button class="chip '+(R.cur==="stars"?"on":"")+'" data-a="rxcur" data-v="stars">'+curI("star")+'استارز</button>':"")+'</div><div class="row"><span>مبلغ</span><b id="rx_price"></b></div><div class="row"><span>موجودی تو</span><b id="rx_bal"></b></div><div class="row"><span>حداکثر هر پست</span><b>'+fa(mode==="premium"?rx.capacity.premium:rx.capacity.accounts)+'</b></div>'+
 (mode==="auto"?note("از لحظه‌ی ثبت سفارش، روی هر پست جدید کانال ری‌اکشن زده می‌شود تا تعداد پست‌ها تمام شود. پست حذف‌شده هم یک پست حساب می‌شود.",0,"info"):note("کانال باید عمومی باشد. هر اکانت روی هر پست فقط یک‌بار ری‌اکشن می‌زند.",0,"info"))+'<button class="btn full" style="margin-top:12px" data-a="doRx" '+(R.emoji?"":"disabled")+'>ثبت سفارش</button>'}
sheet(ic+esc(m.name),h);if(show)rxCalc()}
function rxCalc(){const R=S.rx;if(!R||!$("#rx_n"))return;const m=S.react.modes.find(x=>x.id===R.mode);const n=parseInt($("#rx_n").value)||0,p=R.mode==="auto"?(parseInt(($("#rx_p")||{}).value)||0):1;const tot=n*p;const pr=Math.ceil((m.per100[R.cur]||0)*tot/100*(R.cur==="ton"?1e9:1))/(R.cur==="ton"?1e9:1);R.total=tot;$("#rx_price").innerHTML=money(R.cur,pr)+(R.mode==="auto"?' <small class="muted">('+fa(tot)+' ری‌اکشن)</small>':"");$("#rx_bal").innerHTML=money(R.cur,(S.me.wallet||{})[R.cur])}
/* افزودن اکانت سلف */
function accSheet(bid){S.lg={ctx:"acc",phase:"phone",bot_id:Number(bid)};sheet(I("phone")+"افزودن اکانت سلف",'<div id="lgBox">'+loginUI()+'</div>',"شماره و کد تأیید را همین‌جا وارد کن. سلف فقط روی حساب خودت فعال می‌شود.")}
function doneSheet(r){sheet(I("check-c")+"ربات ساخته شد",'<div class="receipt"><div class="row"><span>ربات</span><b>'+bdi("@"+r.username)+'</b></div><div class="row"><span>وضعیت</span>'+pillF(r.started?"روشن":"ساخته شد؛ روشن‌شدن نیاز به بررسی دارد",r.started?"":"warn")+'</div>'+(r.paid?'<div class="row"><span>پرداخت‌شده</span><b>'+money(r.paid.cur,r.paid.amount)+'</b></div>':"")+'</div>'+(r.message?note(esc(r.message),true):"")+'<button class="btn full" style="margin-top:12px" data-a="gotoBot" data-v="'+r.bot_id+'">'+I("bot")+'مدیریت ربات</button>')}

function l_lock(w){const k=(w||{}).lock;if(!k||!k.locked)return"";let d=k.next_unlock?Math.max(1,Math.ceil((k.next_unlock*1000-Date.now())/864e5)):k.days;return"قابل برداشت الان: "+fa(k.free)+" · قفل‌شده: "+fa(k.locked)+" (اولین بخش حدود "+fa(d)+" روز دیگر آزاد می‌شود). قفل‌شده‌ها برای بازی، ساخت ربات و انتقال قابل استفاده‌اند."}


/* ───── رندر اصلی ───── */
LOAD.react=()=>ensure("react","/api/mini/react");
function tabs(){const t=[["home","خانه","home"],["build","ربات‌سازی","bot"],["market","بازار","store"],...(funTabOn()?[["fun","سرگرمی","rocket"]]:[]),["earn","درآمد","gift"]];if(S.me&&S.me.is_factory_owner)t.push(["admin","مدیریت","crown"]);return t}
function view(){if(S.detail)return vDetail();
switch(S.tab){case"build":return S.wz?vWizard():S.kind?vKind():vBuild();case"market":return vMarket();case"wallet":return vHome();case"earn":return vEarn();case"fun":return vFunHub();case"admin":return S.me.is_factory_owner?vAdmin():vHome();default:return vHome()}}
function render(){const a=$("#app");if(!a||!S.me)return;delete a.dataset.loading;
const ae=document.activeElement;const fid=ae&&ae.id&&ae.tagName==="INPUT"&&!ae.closest(".sheet")?ae.id:null;let ss=0,se=0;try{if(fid){ss=ae.selectionStart;se=ae.selectionEnd}}catch(e){}const y=window.scrollY;
let h;try{h=view()}catch(e){h='<div class="error">خطا در نمایش: '+esc(e.message)+'</div>'}
a.innerHTML=h;
$("#nav").innerHTML=tabs().map(t=>'<button class="'+(S.tab===t[0]&&!(S.detail&&S.tab==="home"&&0)?"active":"")+'" data-a="tab" data-v="'+t[0]+'">'+I(t[2])+t[1]+'</button>').join("");
if(fid){const n=document.getElementById(fid);if(n){n.focus();try{n.setSelectionRange(ss,se)}catch(e){}}}
window.scrollTo(0,y)}

/* ───── اکشن‌ها ───── */
const NUMK=s=>String(s==null?"":s).trim();
const fv=id=>{const e=document.getElementById(id);return e?e.value:""};
const doneM=async()=>{S.market=null;S.react=null;await afterMoney();LOAD.market()};
const ACT={
tab:v=>{if(v==="wallet")v="home";stopAllFun();S.game=null;S.tab=v;S.detail=null;S.win=null;S.prod=null;if(v!=="build"){S.kind=null;S.wz=null}render();window.scrollTo(0,0)},
bg:()=>closeSheet(),
resetStats:(v,b)=>ask("همهٔ تراکنش‌ها، موجودی‌ها، سفارش‌ها و چارت‌ها صفر می‌شود و قابل برگشت نیست (بکاپ گرفته می‌شود). ادامه می‌دهی؟",()=>run(b,async()=>{await api("/api/mini/admin/reset",{confirm:true});S.admin=S.market=S.amarket=S.report=S.aorders=S.wallet=S.income=S.wide=S.react=null;await Promise.all([reloadMe(),reloadBots()]);toast("همه‌چیز صفر شد؛ آمار واقعی از حالا شروع می‌شود");render()})),
bsub:v=>{S.bsub=v;render()},msub:v=>{S.msub=v;S.win=null;S.prod=null;render()},bflt:v=>{S.bflt=v;render()},asub:v=>{S.asub=v;render()},
rdays:v=>{S.rdays=Number(v);S.report=null;render()},rcur:v=>{S.rcur=v;render()},
aoflt:v=>{S.aoflt=v;S.aorders=null;render()},
openLink:v=>{if(tg&&tg.openTelegramLink)tg.openTelegramLink(v);else window.open(v,"_blank")},bbPrev:()=>{const n=S.billboards?.items?.length||0;if(n){S.bbIndex=(S.bbIndex+n-1)%n;render()}},bbNext:()=>{const n=S.billboards?.items?.length||0;if(n){S.bbIndex=(S.bbIndex+1)%n;render()}},
bbRent:(v,b)=>run(b,async()=>{await api("/api/mini/billboards/rent",{title:fv("bb_title"),image_url:fv("bb_image"),target_url:fv("bb_target"),days:Number(fv("bb_days")),cur:fv("bb_cur")});S.billboards=null;await ensure("billboards","/api/mini/billboards",true);toast("تبلیغ منتشر شد");render()}),
bbMarketToggle:(v,b)=>run(b,async()=>{S.bbadmin=await api("/api/mini/admin/billboards",{action:"market_toggle",on:!S.bbadmin.enabled});render()}),
bbPrices:(v,b)=>run(b,async()=>{const prices={};for(const d of [1,7,30,90])prices[d]={stars:fv("bbps"+d),ton:fv("bbpt"+d)};S.bbadmin=await api("/api/mini/admin/billboards",{action:"prices",prices});render()}),
bbSave:(v,b)=>run(b,async()=>{S.bbadmin=await api("/api/mini/admin/billboards",{action:"save",title:fv("bba_title"),image_url:fv("bba_image"),target_url:fv("bba_target")});render()}),
bbToggle:(v,b)=>run(b,async()=>{S.bbadmin=await api("/api/mini/admin/billboards",{action:"toggle",id:Number(v)});render()}),
bbDelete:(v,b)=>run(b,async()=>{S.bbadmin=await api("/api/mini/admin/billboards",{action:"delete",id:Number(v)});render()}),
copyRef:()=>copy(S.me.ref_link),shareRef:()=>share(S.me.ref_link,"با این لینک به کارخانه ربات‌ساز بیا"),copyv:v=>copy(v),sharev:v=>share(v,""),copyRc:()=>copy(S._rc||""),
/* کیف پول */
dep:v=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>depSheet(v))}else depSheet(v)},depTab:v=>depTab(v),
xfer:()=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>xferSheet())}else xferSheet()},xcur:v=>xferSheet(v),
wd:()=>{if(!S.wallet){ensure("wallet","/api/mini/wallet").then(()=>wdSheet())}else wdSheet()},wcur:v=>wdSheet(v),
reloadW:()=>{S.wallet=null;reloadMe().then(render)},connect:()=>{closeSheet();connectWallet()},disc:()=>ask("اتصال کیف پول قطع شود؟",disconnectWallet),
saveAddr:(v,b)=>run(b,async()=>{const a=fv("f_addr").trim();await api("/api/mini/wallet/address",{address:a});S.me.ton_wallet=a;if(S.wallet)S.wallet.ton_wallet=a;closeSheet();toast("ذخیره شد");render()}),
payStars:(v,b)=>run(b,async()=>{const r=await api("/api/mini/deposit/stars",{amount:fv("f_amt")});closeSheet();if(tg&&tg.openInvoice)tg.openInvoice(r.link,st=>{if(st==="paid"){toast("پرداخت موفق؛ موجودی به‌زودی اضافه می‌شود");setTimeout(afterMoney,2500)}else if(st==="failed")toast("پرداخت ناموفق بود",1)});else location.href=r.link}),
payTon:(v,b)=>run(b,async()=>{if(!tc)throw Error("اتصال کیف پول آماده نیست؛ اینترنت/فیلترشکن را چک کن و دوباره امتحان کن.");if(!tc.connected)throw Error("اول کیف پول را وصل کن.");const a=parseFloat(fv("f_amt"));if(!(a>0))throw Error("مقدار را وارد کن.");const d=S.wallet.deposit;if(a<parseFloat(d.min_ton||0))throw Error("کمتر از حداقل شارژ است.");await tc.sendTransaction({validUntil:Math.floor(Date.now()/1000)+600,messages:[{address:d.ton_address,amount:String(Math.round(a*1e9)),payload:commentBoc(S.wallet.memo)}]});closeSheet();toast("تراکنش ارسال شد؛ ۱ تا ۲ دقیقه بعد شارژ می‌شود");[20000,50000,100000,180000].forEach(ms=>setTimeout(afterMoney,ms))}),
doXfer:(v,b)=>run(b,async()=>{const r=await api("/api/mini/transfer",{cur:v,to:fv("f_to"),amount:fv("f_amt")});closeSheet();toast(moneyT(v,r.net)+" ارسال شد");afterMoney()}),
setHold:(v,b)=>run(b,async()=>{await api("/api/mini/admin/hold",{days:fv("f_hold")});S.admin=null;toast("ذخیره شد");render()}),doWd:(v,b)=>run(b,async()=>{const r=await api("/api/mini/withdraw",{cur:v,amount:fv("f_amt")});closeSheet();toast("درخواست #"+r.id+" ثبت شد");afterMoney()}),
txInfo:v=>{const all=((S.wallet&&S.wallet.history)||[]).concat((S.me.wallet&&S.me.wallet.history)||[]).concat((S.income&&S.income.tx)||[]);const t=all.find(x=>String(x.id)===String(v));if(t)txSheet(t)},
/* ممبر گسترده */
order:v=>orderSheet(v),ocur:v=>{S._ocur=v;document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===v))},
doOrder:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/order",{n:v,cur:S._ocur,chat:fv("f_chat")});closeSheet();toast("کمپین #"+r.id+" فعال شد");S.wide=null;await afterMoney();LOAD.wide()}),
wlink:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/link",{});sheet(I("link")+"لینک مخصوص تو",'<div class="codebox">'+esc(r.link)+'</div><div class="flex" style="margin-top:12px"><button class="btn sm" data-a="copyv" data-v="'+esc(r.link)+'">'+I("copy")+'کپی</button><button class="btn sm ghost" data-a="sharev" data-v="'+esc(r.link)+'">'+I("share")+'اشتراک</button></div>',"هر عضوی که از این لینک بیاید و بماند به حساب تو ثبت می‌شود.")}),
wclaim:(v,b)=>run(b,async()=>{const r=await api("/api/mini/wide/claim",{});toast(fa(r.members)+" ممبر · "+tonF(r.ton)+" تون");S.wide=null;await afterMoney();LOAD.wide()}),
/* ری‌اکشن */
rxOrder:v=>{if(!S.react)return toast("در حال دریافت اطلاعات…",1);rxSheet(v)},
rxcur:v=>{S.rx.cur=v;document.querySelectorAll(".sheet .chip").forEach(c=>c.classList.toggle("on",c.dataset.v===v));rxCalc()},
rxPick:v=>{rxKeep();S.rx.emoji=v;rxDraw()},
rxProbe:(v,b)=>run(b,async()=>{rxKeep();const R=S.rx;const r=await api("/api/mini/react/probe",{target:R.target.trim(),mode:R.mode});R.info=r;R.emoji="";const list=R.mode==="premium"?r.custom:r.plain;if(list.length===1)R.emoji=R.mode==="premium"?list[0].id:list[0].e;rxDraw()}),
doRx:(v,b)=>run(b,async()=>{rxKeep();const R=S.rx;if(!R.emoji)throw Error("اول ری‌اکشن را انتخاب کن.");const r=await api("/api/mini/react/order",{mode:R.mode,target:R.target.trim(),count:R.count||0,posts:R.mode==="auto"?(R.posts||0):1,cur:R.cur,emoji:R.emoji});closeSheet();toast("سفارش ری‌اکشن #"+r.id+" ثبت شد");S.react=null;await afterMoney();LOAD.react()}),
/* بازار */
win:v=>{S.win=Number(v);render();window.scrollTo(0,0)},winClose:()=>{S.win=null;S.prod=null;render()},
prod:v=>{S.prod=v;render();window.scrollTo(0,0)},prodBack:()=>{S.prod=null;render()},
selAcc:v=>{S.selAcc=v;render()},selTier:v=>{S.selTier=v;render()},
buy:v=>{const [id,c]=v.split(":");buySheet(id,c)},
doBuy:(v,b)=>{const [id,c]=v.split(":");const [p,w]=findProd(id);run(b,async()=>{const f=document.getElementById("f_field");const r=await api("/api/mini/market/buy",{product_id:id,cur:c,account_id:w&&w.kind==="selfbot"?S.selAcc:null,field:f?f.value:""});closeSheet();toast(r.order.status==="delivered"?"خرید انجام شد و فعال شد":(w&&w.kind==="groupmgr"?"پرداخت شد؛ ربات را در گروه ادمین کن تا خودکار فعال شود":"سفارش ثبت شد؛ بعد از تأیید مالک تحویل می‌شود"));await afterMoney();S.market=await api("/api/mini/market");render();if(r.order)receiptSheet(r.order)})},
receipt:v=>{const o=((S.market||{}).orders||[]).find(x=>String(x.id)===String(v));if(o)receiptSheet(o)},
accAdd:v=>accSheet(v),
/* ربات‌ها */
openBot:async v=>{try{S.detail=await api("/api/mini/bots/"+v);render();window.scrollTo(0,0)}catch(e){toast(e.message,1)}},closeBot:()=>{S.detail=null;render()},
gotoBot:async v=>{closeSheet();S.tab="build";S.bsub="mine";S.kind=null;S.wz=null;await reloadBots();ACT.openBot(v)},
bact:(v,b)=>run(b,async()=>{const r=await api("/api/mini/bots/"+S.detail.id+"/action",{action:v});if(!r.ok)toast(r.message||"انجام نشد",1);else toast("انجام شد");S.detail=await api("/api/mini/bots/"+S.detail.id);const x=S.bots.find(q=>q.id===S.detail.id);if(x)x.status=S.detail.status;render()}),
renew:()=>renewSheet(),upgrade:()=>upgradeSheet(),
doUp:(v,b)=>{const [tier,d,c]=v.split(":");run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/upgrade",{tier,days:Number(d),cur:c});closeSheet();toast("ارتقا انجام شد");S.detail=await api("/api/mini/bots/"+S.detail.id);S.kinds=null;await reloadMe();await reloadBots();render()})},
doRenew:(v,b)=>{const [d,c]=v.split(":");run(b,async()=>{await api("/api/mini/bots/"+S.detail.id+"/renew",{days:d,cur:c});closeSheet();toast("تمدید شد");S.detail=await api("/api/mini/bots/"+S.detail.id);await reloadMe();render()})},
/* ویزارد ساخت */
kind:v=>{S.kind=v;render();window.scrollTo(0,0)},kindBack:()=>{S.kind=null;render()},
wzStart:()=>{const k=S.kinds?.kinds?.find(x=>x.id===S.kind);if(!k?.ready){toast("این نوع ربات هنوز قابل استقرار نیست",1);return}wzStart()},
wzBack:()=>{const st=wzSteps(),i=st.indexOf(S.wz.step);if(i>0){S.wz.step=st[i-1]}else{S.wz=null;S.lg=null}render();window.scrollTo(0,0)},
wzNext:()=>{if(!wzOkStep())return;const st=wzSteps(),i=st.indexOf(S.wz.step);S.wz.step=st[i+1];if(S.wz.step==="login"&&!(S.lg&&S.lg.ctx==="wz"))S.lg={ctx:"wz",phase:"phone"};render();window.scrollTo(0,0)},
wzTier:v=>{S.wz.tier=v;S.wz.days=((wzTier().options||[])[0]||{}).days||0;wzFixCur();render()},wzDays:v=>{S.wz.days=Number(v);wzFixCur();render()},wzCur:v=>{S.wz.cur=v;render()},
wzCoupon:(v,b)=>run(b,async()=>{const w=S.wz,code=(w.ccode||"").trim();if(!code)return;const r=await api("/api/mini/build/quote",{kind:w.kind,tier:w.tier,days:w.days||null,coupon:code});const c=r.quote&&r.quote.coupon;if(!c)throw new Error("کد معتبر نیست");w.coupon=c.code;w.cpct=c.pct;toast("کد تخفیف اعمال شد");render()}),
wzCouponClear:()=>{const w=S.wz;w.coupon="";w.cpct=0;w.ccode="";render()},
cpSave:(v,b)=>run(b,async()=>{const g=id=>($("#"+id)||{}).value||"";const r=await api("/api/mini/admin/coupon",{code:g("cp_code"),pct:g("cp_pct"),max_uses:g("cp_max"),expires_at:g("cp_exp")});S.coupons=r.coupons;toast("کد ذخیره شد");render()}),
cpDel:(v,b)=>ask("این کد تخفیف حذف شود؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/coupon",{code:v,delete:true});S.coupons=r.coupons;render()})),
cpTog:(v,b)=>run(b,async()=>{const c=(S.coupons||[]).find(x=>x.code===v);if(!c)return;const r=await api("/api/mini/admin/coupon",{code:c.code,pct:c.pct,max_uses:c.max_uses,expires_at:c.expires_at,active:!c.active});S.coupons=r.coupons;render()}),
wzOther:(v,b)=>{S.wz.other=b.checked;render()},
wzCheck:(v,b)=>run(b,async()=>{const r=await api("/api/mini/build/token",{token:S.wz.token.trim()});S.wz.tinfo={username:r.username,name:r.name};render()}),
wzCreate:(v,b)=>run(b,async()=>{const w=S.wz,k=wzK();const body={kind:w.kind,token:w.token.trim(),tier:w.tier,days:w.days||null,cur:w.cur};if(w.cpct&&w.coupon)body.coupon=w.coupon;if(w.other&&w.owner.trim())body.owner_id=w.owner.trim();if(k.needs_api){body.api_id=w.api_id.trim();body.api_hash=w.api_hash.trim()}if(k.needs_login&&S.lg&&S.lg.login_id)body.login_id=S.lg.login_id;
 const r=await api("/api/mini/build/create",body);w.token="";w.api_hash="";S.wz=null;S.kind=null;S.lg=null;S.kinds=null;doneSheet(r);await Promise.all([reloadMe(),reloadBots()]);render()}),
/* ورود اکانت */
lgSend:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";const phone=fv("lg_phone").trim();L.phone=phone;try{let r;if(L.ctx==="wz")r=await api("/api/mini/build/hunter/send",{api_id:S.wz.api_id.trim(),api_hash:S.wz.api_hash.trim(),phone});else r=await api("/api/mini/selfacc/send",{bot_id:L.bot_id,phone});L.login_id=r.login_id;L.phone=r.phone||phone;L.phase="code"}catch(e){L.err=e.message}renderLg()}),
lgCode:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";try{const r=await api("/api/mini/login/code",{login_id:L.login_id,code:fv("lg_code").trim()});lgResult(r)}catch(e){L.err=e.message}renderLg()}),
lgPw:(v,b)=>run(b,async()=>{const L=S.lg;L.err="";try{const r=await api("/api/mini/login/password",{login_id:L.login_id,password:fv("lg_pw")});lgResult(r)}catch(e){L.err=e.message}renderLg()}),
lgCancel:async()=>{const L=S.lg;if(L&&L.login_id){try{await api("/api/mini/login/cancel",{login_id:L.login_id})}catch(e){}}if(L&&L.ctx==="acc"){closeSheet();S.lg=null}else S.lg={ctx:"wz",phase:"phone"};renderLg()},
/* مدیریت */
wdok:(v,b)=>ask("پرداخت این برداشت را تأیید می‌کنی؟ (فقط بعد از ارسال واقعی)",()=>run(b,async()=>{await api("/api/mini/admin/withdraw/"+v,{approve:true});toast("ثبت شد");S.admin=null;LOAD.admin()})),
wdno:(v,b)=>ask("رد شود و مبلغ به کاربر برگردد؟",()=>run(b,async()=>{await api("/api/mini/admin/withdraw/"+v,{approve:false});toast("رد شد");S.admin=null;LOAD.admin()})),
ordok:(v,b)=>ask("سفارش تحویل داده شد؟ (خریدار پیام می‌گیرد)",()=>run(b,async()=>{const r=await api("/api/mini/admin/market/order/"+v,{done:true});S.amarket=r.state;S.aorders=null;toast("ثبت شد");render()})),
ordno:(v,b)=>ask("سفارش رد شود و پول به خریدار برگردد؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/market/order/"+v,{done:false});S.amarket=r.state;S.aorders=null;toast("برگشت خورد");render()})),
gridEdit:v=>gridSheet(v),
saveGrid:(v,b)=>run(b,async()=>{const A=S.amarket,grid={};A.tiers.forEach(t=>A.days.forEach(d=>{const p="g_"+t+"_"+d;grid[t+":"+d]={ton:fv(p+"_t"),stars:fv(p+"_s"),snow:fv(p+"_n")}}));const r=await api("/api/mini/admin/market/selfgrid",{bot_id:v,grid});S.amarket=r.state;S.market=null;closeSheet();toast("قیمت‌ها ذخیره شد");render()}),
gmEdit:v=>gmSheet(v),
saveGm:(v,b)=>run(b,async()=>{const A=S.amarket,grid={};A.gm_days.forEach(d=>{grid[d]={ton:fv("gm_"+d+"_t"),stars:fv("gm_"+d+"_s")}});const r=await api("/api/mini/admin/market/daysgrid",{bot_id:v,grid});S.amarket=r.state;S.market=null;closeSheet();toast("قیمت‌ها ذخیره شد");render()}),
prodEdit:v=>{const [b,p]=v.split(":");prodSheet(b,p)},
saveProd:(v,b)=>{const [bid,pid]=v.split(":");run(b,async()=>{const r=await api("/api/mini/admin/market/product",{bot_id:bid,id:pid==="0"?null:pid,title:fv("p_title"),descr:fv("p_descr"),ton:fv("p_ton"),stars:fv("p_stars"),prompt:fv("p_prompt"),active:document.getElementById("p_active").checked});S.amarket=r.state;S.market=null;closeSheet();toast("ذخیره شد");render()})},
delProd:(v,b)=>{const [bid,pid]=v.split(":");ask("این محصول حذف شود؟",()=>run(b,async()=>{const r=await api("/api/mini/admin/market/product",{bot_id:bid,id:pid,delete:true});S.amarket=r.state;S.market=null;closeSheet();toast("حذف شد");render()}))},
priceRx:()=>pricingSheet("_rx"),priceKind:v=>pricingSheet(v),
savePrice:(v,b)=>run(b,async()=>{const p=S.pricing,items=[],plans=[],free_days={};const add=(key,t,s)=>items.push({key,ton:fv(t).trim(),stars:fv(s).trim()});
 if(v==="_rx")["normal","premium","auto"].forEach(m=>add("rx:"+m,"rx_"+m+"_t","rx_"+m+"_s"));
 else{const k=p.kinds.find(x=>x.id===v);add("build:"+v,"pk_b_t","pk_b_s");k.tiers.forEach(t=>{if(t.free){free_days[v]=fv("pk_free_"+t.id).trim()||"0";return}const rows=[];document.querySelectorAll('.prows[data-tier="'+t.id+'"] .prow').forEach(r=>{const d=r.querySelector(".pr_d").value.trim(),tt=r.querySelector(".pr_t").value.trim(),ss=r.querySelector(".pr_s").value.trim();if(d||tt||ss)rows.push({days:d,ton:tt,stars:ss})});plans.push({kind:v,tier:t.id,rows})})}
 const body={items};if(plans.length)body.plans=plans;if(Object.keys(free_days).length)body.free_days=free_days;
 const r=await api("/api/mini/admin/pricing",body);S.pricing=r.state;S.kinds=null;S.react=null;closeSheet();toast("قیمت‌ها ذخیره شد؛ دکمه‌های ربات مادر هم همین قیمت را دارند");render()}),
prAdd:v=>{const box=document.querySelector('.prows[data-tier="'+v+'"]');if(box)box.insertAdjacentHTML("beforeend",prRow(v,{}))},
prDel:(v,b)=>{const r=b&&b.closest(".prow");if(r)r.remove()},
};
function lgResult(r){const L=S.lg;if(r.step==="password"){L.phase="pw";return}
if(r.step==="done"){if(L.ctx==="acc"){closeSheet();S.lg=null;S.selAcc=r.account_id;S.market=null;toast("اکانت اضافه شد؛ حالا پلن را انتخاب کن");LOAD.market();render()}else{L.phase="done";L.me=r.me}}}

/* ───── ورودی‌ها و کلیک ───── */
let _dt=null;const later=(f,ms)=>{clearTimeout(_dt);_dt=setTimeout(f,ms)};
document.addEventListener("input",e=>{const t=e.target;if(!t||!t.tagName)return;
if(t.dataset.w&&S.wz){S.wz[t.dataset.w]=t.value;if(t.dataset.w==="token"){S.wz.tinfo=null;const x=$("#wzTok");if(x)x.innerHTML=""}const n=$("#wzNext");if(n)n.disabled=!wzOkStep();return}
const s=t.dataset.s;if(!s)return;
if(s==="mq"){S.mq=t.value;later(render,160)}else if(s==="bq"){S.bq=t.value;later(render,160)}
else if(s==="aouser"){S.aouser=t.value.trim();later(()=>{S.aorders=null;render()},400)}
else if(s==="rxcalc")rxCalc()});
document.addEventListener("click",e=>{const t=e.target.closest("[data-a]");if(!t)return;if(t.classList.contains("sheetbg")&&e.target!==t)return;const f=ACT[t.dataset.a];if(f){if(t.type!=="checkbox")e.preventDefault();f(t.dataset.v,t)}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSheet()});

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


/* ───── v30: زیرساخت بازی‌های لحظه‌ای (بمب / تانک / شطرنج) + آرنای بمب ─────
   اصل: مینی‌اپ از راه ورکر کلودفلر (هر درخواست = یک اتصال TCP جدید) با سرور حرف می‌زند، پس هر بازیکن فقط ~۳ درخواست در ثانیه می‌فرستد
   (ورودی + دریافت وضعیت در یک درخواست) و بقیه‌اش را مرورگر خودش پیش‌بینی و نرم نمایش می‌دهد. سرور تنها مرجع است. */
S.pv=S.pv||{duel:null,tank:null,chess:null};S.pvAck=S.pvAck||{};S.pvl=S.pvl||null;
const PV_GAMES=["duel","tank","chess"];
const PV_IN={dir:"",seq:0,bomb:null,taps:0,fire:false,unacked:[]};
let PV_T=null,PV_BUSY=false,PV_RAF=0,PV_OFF=0,PV_RTT=300,PV_LAST=0,PV_AGAIN=false,PV_KEY="",PV_SB=null,PV_ST=0,PV_FAIL=0;
const PV_META={duel:{t:"بمب گیم 3aghi",ic:"bomb",d:"آرنای ۲ نفره؛ بمب بگذار، از انفجار فرار کن و حریف را بترکان"},
 tank:{t:"تانک گیم 3aghi",ic:"tank",d:"۲ حریف + تانک‌های ربات؛ ۳ جان و یک پایگاه برای هرکس"},
 chess:{t:"شطرنج گیم 3aghi",ic:"rook",d:"شطرنج کامل با ساعت؛ برنده کل جایزه را می‌برد"}};
const OPP={up:"down",down:"up",left:"right",right:"left"};
function pvActive(){return S.tab==="fun"&&PV_GAMES.indexOf(S.game)>=0}
function pvMe(){const st=S.pv[S.game];return st&&st.me||null}
function pvStop(){clearTimeout(PV_T);PV_T=null;PV_BUSY=false;PV_AGAIN=false;if(PV_RAF){cancelAnimationFrame(PV_RAF);PV_RAF=0}PV_IN.dir="";PV_IN.fire=false;PV_IN.taps=0;PV_IN.bomb=null;PV_IN.unacked=[];PV_KEY=""}
function pvStart(){pvStop();PV_FAIL=0;pvTick();PV_RAF=requestAnimationFrame(pvFrame)}
function pvEnsure(){if(!pvActive())return;if(!PV_RAF)PV_RAF=requestAnimationFrame(pvFrame);if(!PV_T&&!PV_BUSY)pvTick()}
function pvDelay(){const m=pvMe();if(!m)return 1200;if(document.hidden)return m.status==="playing"?1500:2500;if(m.status==="playing"){if(S.game==="chess"){const s=m.snap;return s.turn===m.you?2500:1300}return 300}if(m.status==="queued")return 1500;return 0}
function pvKick(){if(!pvActive())return;if(PV_BUSY){PV_AGAIN=true;return}const w=Date.now()-PV_LAST;clearTimeout(PV_T);if(w<110)PV_T=setTimeout(pvTick,110-w);else pvTick()}
function pvPayload(g){const p={dir:PV_IN.dir,seq:PV_IN.seq,st:PV_IN.unacked.filter(u=>u.k==="s").map(u=>[u.seq,u.dir])};const n=Date.now();PV_IN.unacked.forEach(u=>{if(!u.sentAt)u.sentAt=n});PV_SB=null;
 if(g==="duel"&&PV_IN.bomb){p.bomb=1;p.bx=PV_IN.bomb.x;p.by=PV_IN.bomb.y;PV_SB={bomb:PV_IN.bomb};PV_IN.bomb=null}
 if(g==="tank"){p.fire=PV_IN.fire?1:0;if(PV_IN.taps){p.taps=PV_IN.taps;PV_SB={taps:PV_IN.taps};PV_IN.taps=0}}return p}
async function pvTick(){if(!pvActive()){pvStop();return}if(PV_BUSY)return;PV_BUSY=true;PV_LAST=Date.now();const g=S.game,m=pvMe();let sent=null;
 try{const t0=Date.now();let r;
  if(m&&m.status==="playing"&&g!=="chess"){const x=await api("/api/mini/pvp/"+g+"/act",pvPayload(g));r=x.state;sent=null}
  else r=await api("/api/mini/pvp/"+g+"/state");
  const t1=Date.now();PV_RTT=PV_RTT*.6+(t1-t0)*.4;PV_OFF=r.now-(t0+t1)/2;PV_FAIL=0;PV_SB=null;
  if(S.game===g)pvApply(g,r)}
 catch(e){PV_FAIL++;if(PV_SB){if(PV_SB.bomb&&!PV_IN.bomb)PV_IN.bomb=PV_SB.bomb;if(PV_SB.taps)PV_IN.taps+=PV_SB.taps;PV_SB=null}
  if(PV_FAIL===1)toast(e.message||"ارتباط با سرور بازی برقرار نشد.",1);else if(PV_FAIL===4)toast("ارتباط با سرور ضعیف است…",1)}
 PV_BUSY=false;if(!pvActive())return;let d=pvDelay();if(PV_AGAIN){PV_AGAIN=false;d=Math.min(d||80,80)}if(PV_FAIL)d=Math.max(d,700);if(d){clearTimeout(PV_T);PV_T=setTimeout(pvTick,d)}else PV_T=null}
function pvApply(g,r){const m=r.me||{status:"idle"};const was=S.pv[g]&&S.pv[g].me;S.pv[g]=r;
 if(m.status==="playing"&&m.snap&&m.snap.ack!=null)PV_IN.unacked=PV_IN.unacked.filter(u=>u.seq>m.snap.ack);
 const key=g+"|"+m.status+"|"+(m.mid||"")+"|"+(m.result||"");
 if(key!==PV_KEY){PV_KEY=key;if(m.status==="playing"&&(!was||was.status!=="playing")){PV_IN.dir="";PV_IN.unacked=[];PV_IN.seq=0;PAD.d="";PAD.held=false;clearTimeout(PAD.t);bzReset();tkReset();chReset()}render();if(m.status==="done"){try{tg&&tg.HapticFeedback&&tg.HapticFeedback.notificationOccurred(m.result==="win"?"success":"warning")}catch(e){}}}
 else pvHud()}
function pvHud(){const m=pvMe();if(!m||m.status!=="playing")return;if(S.game==="duel")bzHud(m);else if(S.game==="tank")tkHud(m);else chHud(m)}
function srvNow(){return Date.now()+PV_OFF}
function mmss(sec){sec=Math.max(0,Math.floor(sec));return fa(Math.floor(sec/60))+":"+String(sec%60).padStart(2,"0").replace(/\d/g,d=>fa(d))}
function pvFrame(){PV_RAF=requestAnimationFrame(pvFrame);if(!pvActive())return;const m=pvMe();if(!m||m.status!=="playing")return;
 if(S.game==="duel")bzFrame(m);else if(S.game==="tank")tkFrame(m);else chTick(m)}

/* ───── کنترل: پد گرد (می‌شود انگشت را روی آن کشید) + دکمهٔ عمل + کیبورد ───── */
const ARW='<svg class="ar" viewBox="0 0 24 24"><path d="M12 3.5l8.5 9.5h-5.5v7.500h-6V13H3.500z"/></svg>';
function padHTML(){return '<div class="pad" id="pad" data-d="">'+["u","l","r","d"].map(k=>'<i class="pb '+k+'">'+ARW+'</i>').join("")+'<b class="mid"></b></div>'}
function pvDirFromPad(e,pad){const b=pad.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2,dx=e.clientX-cx,dy=e.clientY-cy;
 if(Math.hypot(dx,dy)<b.width*.1)return"";return Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up")}
function pvMapDir(d){const g=S.game;if(g==="tank"&&S.pv.tank&&S.pv.tank.me&&S.pv.tank.me.you===1&&d)return OPP[d];return d}
/* نگه‌داشتن = حرکت پیوسته؛ یک ضربهٔ کوتاه = دقیقاً یک خانه (قدم) */
function pvSetDir(d){d=pvMapDir(d);if(d===PV_IN.dir)return;PV_IN.dir=d;PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:d,k:"d",sentAt:0});pvKick()}
function pvStep(d){d=pvMapDir(d);if(!d)return;PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:d,k:"s",sentAt:0});pvKick();try{tg&&tg.HapticFeedback&&tg.HapticFeedback.selectionChanged()}catch(e){}}
const PAD={d:"",t:null,held:false};
function pvPress(d){if(d===PAD.d)return;const was=PAD.d;PAD.d=d;clearTimeout(PAD.t);padShow(d);
 if(!d){if(PAD.held){PAD.held=false;pvSetDir("")}return}
 if(was&&PAD.held){pvSetDir(d);return}
 pvStep(d);PAD.t=setTimeout(()=>{if(PAD.d===d){PAD.held=true;pvSetDir(d)}},170)}
function padShow(d){const p=document.getElementById("pad");if(p)p.dataset.d=d||""}
(function(){let padId=null;
 const KM={ArrowUp:"up",ArrowDown:"down",ArrowLeft:"left",ArrowRight:"right",w:"up",s:"down",a:"left",d:"right",W:"up",S:"down",A:"left",D:"right"};let keys=[];
 function inGame(){return pvActive()&&(S.game==="duel"||S.game==="tank")&&pvMe()&&pvMe().status==="playing"}
 document.addEventListener("pointerdown",e=>{if(!inGame())return;const pad=e.target.closest&&e.target.closest("#pad");if(pad){e.preventDefault();padId=e.pointerId;try{pad.setPointerCapture(e.pointerId)}catch(x){}pvPress(pvDirFromPad(e,pad));return}
  const b=e.target.closest&&e.target.closest("[data-act]");if(b){e.preventDefault();pvAction(b.dataset.act,true)}},{passive:false});
 document.addEventListener("pointermove",e=>{if(padId===null||e.pointerId!==padId)return;const pad=document.getElementById("pad");if(!pad)return;e.preventDefault();pvPress(pvDirFromPad(e,pad))},{passive:false});
 const up=e=>{if(padId!==null&&e.pointerId===padId){padId=null;pvPress("")}const b=e.target.closest&&e.target.closest("[data-act]");if(b)pvAction(b.dataset.act,false)};
 document.addEventListener("pointerup",up);document.addEventListener("pointercancel",up);
 document.addEventListener("keydown",e=>{if(!inGame())return;if(e.key===" "||e.key==="Enter"){e.preventDefault();if(!e.repeat)pvAction(S.game==="duel"?"bomb":"fire",true);return}const d=KM[e.key];if(d){e.preventDefault();if(e.repeat)return;keys=keys.filter(k=>k!==d);keys.push(d);pvPress(keys[keys.length-1])}});
 document.addEventListener("keyup",e=>{if(!inGame())return;if(e.key===" "||e.key==="Enter"){pvAction(S.game==="duel"?"bomb":"fire",false);return}const d=KM[e.key];if(d){keys=keys.filter(k=>k!==d);pvPress(keys[keys.length-1]||"")}});
 /* مینی‌اپ را می‌شود وسط بازی پایین آورد (چت با حریف)؛ بازی روی سرور ادامه دارد و با برگشتن همان‌جا هستی */
 document.addEventListener("visibilitychange",()=>{if(document.hidden){keys=[];padId=null;if(PAD.d||PV_IN.dir){PAD.d="";PAD.held=false;clearTimeout(PAD.t);padShow("");if(PV_IN.dir){PV_IN.dir="";PV_IN.seq++;PV_IN.unacked.push({seq:PV_IN.seq,dir:"",k:"d",sentAt:0})}}}
  else if(pvActive()){clearTimeout(PV_T);PV_T=null;pvKick()}})})();
function pvAction(a,down){if(a==="bomb"){if(down)bzBomb()}else if(a==="fire"){if(down){PV_IN.fire=true;PV_IN.taps++;tkMuzzle();pvKick()}else PV_IN.fire=false}}

/* ───── آرنای بمب ───── */
const BW=13,BH=11,BDIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const BCOL=[["#3ee0ff","#0a8fb5"],["#ff5fb0","#b5266e"]];
let BZ=null;
function bzReset(){BZ={disp:[null,null],parts:[],fxSeen:-1,pend:[],spr:null,shake:0,last:0,face:["right","left"],walk:[0,0],ring:0,dead:[false,false]}}
bzReset();
function bzSnap(){const m=pvMe();return m&&m.snap}
function bzAge(s){return Math.max(0,Math.min(1.6,(srvNow()-s.t*1000)/1000))}
function bzFree(s,x,y){if(x<0||y<0||x>=BW||y>=BH)return false;if(s.rows[y][x]!=="0")return false;for(const b of s.bombs)if(b[0]===x&&b[1]===y)return false;return true}
function bzPredict(s,i,age){const p=s.players[i];if(!p.alive)return[p.x,p.y];let x=p.x,y=p.y,dir=p.dir,next=p.nm,tc=0,sq=(p.sq||[]).slice();const dt=.02;
 let ev=[];if(i===s.you){ev=PV_IN.unacked.map(u=>({t:Math.max(0,((u.sentAt||Date.now())+PV_RTT/2+PV_OFF-s.t*1000)/1000),d:u.dir,k:u.k})).sort((a,b)=>a.t-b.t)}
 let ei=0;for(;tc<age;tc+=dt){while(ei<ev.length&&ev[ei].t<=tc){if(ev[ei].k==="s"){if(sq.length<3)sq.push(ev[ei].d)}else dir=ev[ei].d;ei++}
  if(tc>=next){const d0=sq.length?sq.shift():dir;if(d0){const d=BDIR[d0],nx=x+d[0],ny=y+d[1];if(bzFree(s,nx,ny)){x=nx;y=ny;next=tc+p.cd}else next=tc+p.cd*.5}}}
 return[x,y]}
function bzBomb(){const s=bzSnap();if(!s||s.over||!s.players[s.you].alive)return;const t=bzPredict(s,s.you,bzAge(s));
 const mine=s.bombs.filter(b=>b[3]===s.you).length+BZ.pend.length;if(mine>=s.players[s.you].maxb)return;
 for(const b of s.bombs)if(b[0]===t[0]&&b[1]===t[1])return;for(const b of BZ.pend)if(b.x===t[0]&&b.y===t[1])return;
 PV_IN.seq++;PV_IN.bomb={x:t[0],y:t[1]};BZ.pend.push({x:t[0],y:t[1],at:Date.now()});pvKick();try{tg&&tg.HapticFeedback&&tg.HapticFeedback.impactOccurred("light")}catch(e){}}
function bzFlames(s,b,tms){/* پیش‌بینی شعلهٔ بمبی که وقتش رسیده (تا رسیدن وضعیت بعدی سرور) */const out=[[b[0],b[1]]];
 for(const k in BDIR){const d=BDIR[k];for(let r=1;r<=b[5];r++){const x=b[0]+d[0]*r,y=b[1]+d[1]*r;if(x<0||y<0||x>=BW||y>=BH)break;const t=s.rows[y][x];if(t==="1")break;out.push([x,y]);if(t==="2"){if(!b[4])break;continue}if(s.bombs.some(o=>o!==b&&o[0]===x&&o[1]===y))break}}return out}
function vBombPlay(st,m){const me=m.you,opp=m.names[1-me];
 return '<div class="pvhead"><span class="pchip" style="--pc:'+BCOL[me][0]+'">'+I("user")+'تو</span><b id="pvt" class="pvt">'+mmss(m.snap.left)+'</b><span class="pchip" style="--pc:'+BCOL[1-me][0]+'">'+I("user")+esc(opp)+'</span></div>'+
 '<div class="arena"><canvas id="pvcv"></canvas><div class="pvwarn" id="pvw" hidden></div></div>'+
 '<div class="ctl">'+padHTML()+'<div class="stats" id="bzst"></div><button class="actbtn bomb" data-act="bomb" aria-label="بمب">'+I("bomb")+'<small>بمب</small></button></div>'+
 '<div class="potline">'+I("trophy")+'جایزه: '+potHTML(m.pot)+'</div>'}
function potHTML(pot){return Object.keys(pot||{}).map(c=>'<b class="pc">'+I(c==="ton"?"ton":"star",(c==="ton"?"c-ton":"c-stars"))+fa(pot[c])+'</b>').join(" + ")}
function bzHud(m){const s=m.snap;const t=document.getElementById("pvt");if(t){const left=Math.max(0,s.left-Math.floor((Date.now()-(PV_T0||Date.now()))/1000)*0);t.textContent=mmss(Math.max(0,(PV_LEFT_END()-Date.now())/1000))}
 const w=document.getElementById("pvw");if(w){const sd=Math.max(0,s.sd-bzAge(s));if(s.over)w.hidden=true;else if(sd<=0){w.hidden=false;w.textContent="آرنا در حال بسته شدن!";w.className="pvwarn hot"}else if(sd<=12){w.hidden=false;w.textContent="بسته شدن آرنا تا "+fa(Math.ceil(sd))+" ثانیه";w.className="pvwarn"}else w.hidden=true}
 const p=s.players[s.you],st=document.getElementById("bzst");if(st)st.innerHTML='<span>'+I("flame")+fa(p.rng)+'</span><span>'+I("bomb")+fa(p.maxb)+'</span><span>'+I("bolt")+fa(p.spd+1)+'</span>'+(p.sh>0?'<span class="on">'+I("shield")+'</span>':'')+(p.pi>0?'<span class="on">'+I("target")+fa(p.pi)+'</span>':'')}
let PV_T0=0;function PV_LEFT_END(){const m=pvMe();if(!m||!m.snap)return Date.now();if(m._endAt==null||m._endFor!==m.snap.t){m._endAt=Date.now()+m.snap.left*1000;m._endFor=m.snap.t}return m._endAt}

/* ───── رندر بمب ───── */
function bzMk(w,h,dpr,fn){const c=document.createElement("canvas");c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);const x=c.getContext("2d");x.scale(dpr,dpr);fn(x);return c}
function rr(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()}
function bzSprites(cs,dpr){const sp={cs,dpr};
 sp.fa=bzMk(cs,cs,dpr,x=>{x.fillStyle="#0f1a36";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(110,150,255,.07)";x.lineWidth=1;x.strokeRect(.5,.5,cs-1,cs-1);x.fillStyle="rgba(120,170,255,.05)";x.fillRect(cs*.45,cs*.45,cs*.1,cs*.1)});
 sp.fb=bzMk(cs,cs,dpr,x=>{x.fillStyle="#121f40";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(110,150,255,.07)";x.lineWidth=1;x.strokeRect(.5,.5,cs-1,cs-1)});
 sp.wall=bzMk(cs,cs,dpr,x=>{let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#7d8db8");g.addColorStop(1,"#38456c");rr(x,0,0,cs,cs,cs*.14);x.fillStyle=g;x.fill();
  x.fillStyle="rgba(255,255,255,.22)";rr(x,cs*.06,cs*.06,cs*.88,cs*.14,cs*.07);x.fill();x.strokeStyle="rgba(70,225,255,.55)";x.lineWidth=Math.max(1,cs*.05);rr(x,cs*.24,cs*.24,cs*.52,cs*.52,cs*.1);x.stroke();
  x.fillStyle="rgba(10,18,40,.35)";rr(x,cs*.3,cs*.3,cs*.4,cs*.4,cs*.07);x.fill();x.fillStyle="rgba(70,225,255,.9)";x.beginPath();x.arc(cs*.5,cs*.5,cs*.06,0,7);x.fill()});
 sp.crate=bzMk(cs,cs,dpr,x=>{let g=x.createLinearGradient(0,0,0,cs);g.addColorStop(0,"#ffc766");g.addColorStop(1,"#e0702a");rr(x,cs*.04,cs*.04,cs*.92,cs*.92,cs*.16);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(120,50,10,.55)";x.lineWidth=Math.max(1.2,cs*.06);rr(x,cs*.16,cs*.16,cs*.68,cs*.68,cs*.1);x.stroke();x.beginPath();x.moveTo(cs*.2,cs*.2);x.lineTo(cs*.8,cs*.8);x.moveTo(cs*.8,cs*.2);x.lineTo(cs*.2,cs*.8);x.stroke();
  x.fillStyle="rgba(255,255,255,.35)";rr(x,cs*.1,cs*.08,cs*.8,cs*.1,cs*.05);x.fill();x.fillStyle="rgba(255,246,225,.92)";x.font="900 "+Math.floor(cs*.42)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText("3",cs*.5,cs*.54)});
 return sp}
function bzItem(x,cx,cy,r,k,t){const bob=Math.sin(t/260+cx)*r*.12;cy+=bob;const col={f:"#ff8a3d",b:"#4b5578",s:"#2fd9a0",h:"#4ea1ff",p:"#b06bff"}[k];
 {let g=x.createRadialGradient(cx,cy,r*.6,cx,cy,r*1.6);g.addColorStop(0,col+"77");g.addColorStop(1,col+"00");x.fillStyle=g;x.fillRect(cx-r*1.6,cy-r*1.6,r*3.2,r*3.2)}x.fillStyle=col;x.beginPath();x.arc(cx,cy,r,0,7);x.fill();x.fillStyle="rgba(255,255,255,.25)";x.beginPath();x.arc(cx-r*.25,cy-r*.3,r*.5,0,7);x.fill();
 x.fillStyle="#fff";x.strokeStyle="#fff";x.lineWidth=Math.max(1.4,r*.16);x.lineCap="round";x.lineJoin="round";
 if(k==="f"){x.beginPath();x.moveTo(cx,cy-r*.62);x.quadraticCurveTo(cx+r*.7,cy,cx+r*.15,cy+r*.58);x.quadraticCurveTo(cx-r*.7,cy+r*.5,cx-r*.35,cy-r*.05);x.quadraticCurveTo(cx-r*.15,cy+r*.15,cx,cy-r*.62);x.fill()}
 else if(k==="b"){x.beginPath();x.arc(cx-r*.06,cy+r*.12,r*.42,0,7);x.fill();x.beginPath();x.moveTo(cx+r*.2,cy-r*.15);x.lineTo(cx+r*.5,cy-r*.45);x.stroke()}
 else if(k==="s"){x.beginPath();x.moveTo(cx+r*.12,cy-r*.65);x.lineTo(cx-r*.4,cy+r*.1);x.lineTo(cx,cy+r*.1);x.lineTo(cx-r*.12,cy+r*.65);x.lineTo(cx+r*.42,cy-r*.12);x.lineTo(cx,cy-r*.12);x.closePath();x.fill()}
 else if(k==="h"){x.beginPath();x.moveTo(cx,cy-r*.62);x.lineTo(cx+r*.52,cy-r*.32);x.lineTo(cx+r*.42,cy+r*.25);x.lineTo(cx,cy+r*.66);x.lineTo(cx-r*.42,cy+r*.25);x.lineTo(cx-r*.52,cy-r*.32);x.closePath();x.fill()}
 else{x.beginPath();x.moveTo(cx-r*.55,cy);x.lineTo(cx+r*.45,cy);x.moveTo(cx+r*.12,cy-r*.35);x.lineTo(cx+r*.5,cy);x.lineTo(cx+r*.12,cy+r*.35);x.stroke();x.beginPath();x.arc(cx-r*.5,cy,r*.1,0,7);x.fill()}}
function bzRobot(x,cx,cy,r,i,face,walk,t,sh,inv){const c=BCOL[i];const bob=walk?Math.abs(Math.sin(t/90))*r*.12:Math.sin(t/420)*r*.03;cy-=bob;const sw=walk?Math.sin(t/85):0;
 x.fillStyle="rgba(0,0,0,.35)";x.beginPath();x.ellipse(cx,cy+r*1.12+bob,r*.78,r*.24,0,0,7);x.fill();
 const d=BDIR[face]||[0,1],back=face==="up",side=d[0]!==0;
 /* پاها */
 for(const sd of[-1,1]){const ly=cy+r*.62+sd*sw*r*.17;x.fillStyle="#2b3150";rr(x,cx+sd*r*.34-r*.2,ly,r*.4,r*.44,r*.14);x.fill();x.fillStyle="#f4f6ff";rr(x,cx+sd*r*.34-r*.24,ly+r*.3,r*.48,r*.2,r*.1);x.fill()}
 /* دست‌ها (پشت بدن در حالت کنار) */
 const armY=cy+r*.28,ar=r*.2;
 if(!side){for(const sd of[-1,1]){const ay=armY-sd*sw*r*.14;x.fillStyle=c[1];rr(x,cx+sd*r*.78-ar,ay-ar*.4,ar*2,r*.5,ar);x.fill();x.fillStyle="#ffd9b8";x.beginPath();x.arc(cx+sd*r*.78,ay+r*.2,ar*.9,0,7);x.fill()}}
 /* تنه */
 let g=x.createLinearGradient(cx,cy-r*.1,cx,cy+r*.78);g.addColorStop(0,c[0]);g.addColorStop(1,c[1]);x.fillStyle=g;rr(x,cx-r*.62,cy-r*.12,r*1.24,r*.86,r*.3);x.fill();x.strokeStyle="rgba(10,15,40,.55)";x.lineWidth=Math.max(1,r*.07);x.stroke();
 x.fillStyle="rgba(255,255,255,.28)";rr(x,cx-r*.46,cy-r*.04,r*.9,r*.16,r*.08);x.fill();x.fillStyle="#1d2447";x.fillRect(cx-r*.62,cy+r*.5,r*1.24,r*.11);x.fillStyle="#ffd54a";x.fillRect(cx-r*.1,cy+r*.49,r*.2,r*.13);
 if(!back){x.fillStyle="rgba(255,255,255,.9)";x.font="900 "+Math.floor(r*.42)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";if(!side)x.fillText("3",cx,cy+r*.28)}
 if(side){const sd=d[0];x.fillStyle=c[1];rr(x,cx+sd*r*.08-ar,armY-ar*.4,ar*2,r*.5,ar);x.fill();x.fillStyle="#ffd9b8";x.beginPath();x.arc(cx+sd*r*.08,armY+r*.2-sw*r*.05,ar*.9,0,7);x.fill()}
 /* سر */
 const hx=cx+d[0]*r*.07,hy=cy-r*.66,hr=r*.68;x.fillStyle="#ffd9b8";x.beginPath();x.arc(hx,hy,hr,0,7);x.fill();x.strokeStyle="rgba(10,15,40,.55)";x.lineWidth=Math.max(1,r*.07);x.stroke();
 x.fillStyle=i?"#2a1d17":"#4a2b1a";x.beginPath();if(back){x.arc(hx,hy,hr,0,7)}else{x.arc(hx,hy,hr,Math.PI*1.04,Math.PI*1.96);x.quadraticCurveTo(hx+hr*.5,hy-hr*.32,hx-hr*.1+d[0]*hr*.25,hy-hr*.4);x.quadraticCurveTo(hx-hr*.7,hy-hr*.25,hx-hr*.97,hy-hr*.1)}x.fill();
 x.fillStyle=c[0];x.beginPath();x.moveTo(hx-hr*.98,hy-hr*.22);x.quadraticCurveTo(hx,hy-hr*.52,hx+hr*.98,hy-hr*.22);x.lineTo(hx+hr*.93,hy-hr*.02);x.quadraticCurveTo(hx,hy-hr*.3,hx-hr*.93,hy-hr*.02);x.closePath();x.fill();
 if(!back){const ex=side?[d[0]*hr*.42,d[0]*hr*.05]:[-hr*.34,hr*.34];x.fillStyle="#141a33";for(const e of ex){x.beginPath();x.ellipse(hx+e,hy+hr*.22,hr*.1,hr*.15,0,0,7);x.fill()}
  x.fillStyle="rgba(255,120,120,.4)";if(!side){x.beginPath();x.arc(hx-hr*.56,hy+hr*.5,hr*.13,0,7);x.arc(hx+hr*.56,hy+hr*.5,hr*.13,0,7);x.fill()}
  x.strokeStyle="#7a3b2e";x.lineWidth=Math.max(1,r*.06);x.lineCap="round";x.beginPath();x.arc(hx+d[0]*hr*.2,hy+hr*.42,hr*.2,.2,2.9);x.stroke()}
 if(sh>0||inv){x.strokeStyle="rgba(120,200,255,"+(.5+.3*Math.sin(t/120))+")";x.lineWidth=2.2;x.fillStyle="rgba(120,200,255,.14)";x.beginPath();x.arc(cx,cy+r*.1,r*1.45,0,7);x.fill();x.stroke()}}
function bzSpawn(cx,cy,n,cols,sp,life,size){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=(.3+Math.random())*sp;BZ.parts.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:life*(.6+Math.random()*.6),m:life,c:cols[k%cols.length],s:size*(.6+Math.random()*.8)})}}
function bzFx(s,cs){const fx=s.fx||[];if(BZ.fxSeen<0){BZ.fxSeen=fx.length?fx[fx.length-1][0]:0;return}
 for(const f of fx){if(f[0]<=BZ.fxSeen)continue;BZ.fxSeen=f[0];const cx=(f[2]+.5)*cs,cy=(f[3]+.5)*cs;
  if(f[1]==="boom"){bzSpawn(cx,cy,18,["#fff3b0","#ffb347","#ff6a2a"],cs*5,.5,cs*.16);BZ.shake=Math.max(BZ.shake,.25)}
  else if(f[1]==="crate")bzSpawn(cx,cy,10,["#ffc766","#e0702a","#8a3f12"],cs*3.2,.6,cs*.12);
  else if(f[1]==="pick")bzSpawn(cx,cy,12,["#fff","#9ff3ff","#ffd54a"],cs*2.5,.5,cs*.08);
  else if(f[1]==="shield")bzSpawn(cx,cy,14,["#9fd4ff","#fff"],cs*3,.5,cs*.09);
  else if(f[1]==="wall")bzSpawn(cx,cy,8,["#7d8db8","#fff"],cs*1.6,.5,cs*.1)}}
function bzFrame(m){const s=m.snap,cv=document.getElementById("pvcv");if(!cv||!s)return;
 const box=cv.parentElement.clientWidth||320,cs=Math.max(16,Math.floor(box/BW)),dpr=Math.min(window.devicePixelRatio||1,2.5);
 if(!BZ.spr||BZ.spr.cs!==cs||BZ.spr.dpr!==dpr){BZ.spr=bzSprites(cs,dpr)}
 const wpx=cs*BW,hpx=cs*BH;if(cv.width!==Math.ceil(wpx*dpr)){cv.width=Math.ceil(wpx*dpr);cv.height=Math.ceil(hpx*dpr);cv.style.width=wpx+"px";cv.style.height=hpx+"px"}
 const x=cv.getContext("2d"),now=Date.now(),dt=Math.min(.1,(now-(BZ.last||now))/1000);BZ.last=now;const age=bzAge(s);const sp=BZ.spr;
 x.setTransform(dpr,0,0,dpr,0,0);let sx=0,sy=0;if(BZ.shake>0){BZ.shake-=dt;sx=(Math.random()-.5)*cs*.14;sy=(Math.random()-.5)*cs*.14}x.save();x.translate(sx,sy);
 bzFx(s,cs);
 for(let j=0;j<BH;j++)for(let i=0;i<BW;i++){const c=s.rows[j][i];x.drawImage((i+j)%2?sp.fb:sp.fa,i*cs,j*cs,cs,cs);if(c==="1")x.drawImage(sp.wall,i*cs,j*cs,cs,cs);else if(c==="2")x.drawImage(sp.crate,i*cs,j*cs,cs,cs)}
 x.save();x.globalAlpha=.07;x.fillStyle="#9fd4ff";x.font="900 "+Math.floor(cs*1.5)+"px system-ui,sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText("3aghi",wpx/2,hpx/2);x.restore();
 for(const it of s.items)bzItem(x,(it[0]+.5)*cs,(it[1]+.5)*cs,cs*.34,it[2],now);
 const cells=new Set();
 for(const f of s.flames)cells.add(f[0]+","+f[1]);
 const bombsNow=[];for(const b of s.bombs){const rem=b[2]-age;if(rem<=0){for(const c of bzFlames(s,b,age))cells.add(c[0]+","+c[1])}else bombsNow.push([b,rem])}
 for(const p of BZ.pend.slice()){if(now-p.at>2400||s.bombs.some(b=>b[0]===p.x&&b[1]===p.y)){BZ.pend.splice(BZ.pend.indexOf(p),1);continue}bombsNow.push([[p.x,p.y,2.4-(now-p.at)/1000,s.you,0,2],2.4-(now-p.at)/1000])}
 for(const b of bombsNow){const bx=(b[0][0]+.5)*cs,by=(b[0][1]+.5)*cs,rem=b[1],fuse=Math.max(0,Math.min(1,rem/2.4)),pu=1+.09*Math.sin(now/(60+rem*50)),pierce=b[0][4];
  const col=pierce?["#c59bff","#6a2bd6"]:["#5b6aa0","#141a33"];x.fillStyle="rgba(0,0,0,.35)";x.beginPath();x.ellipse(bx,by+cs*.33,cs*.3,cs*.1,0,0,7);x.fill();
  let g=x.createRadialGradient(bx-cs*.1,by-cs*.12,cs*.03,bx,by,cs*.4*pu);g.addColorStop(0,col[0]);g.addColorStop(1,col[1]);x.fillStyle=g;x.beginPath();x.arc(bx,by,cs*.36*pu,0,7);x.fill();
  x.strokeStyle=rem<.8?"#ff5b5b":"#ffb347";x.lineWidth=Math.max(2,cs*.08);x.beginPath();x.arc(bx,by,cs*.43,-1.5708,-1.5708+6.283*fuse);x.stroke();
  x.fillStyle=(now/90|0)%2?"#ffe27a":"#ff7a45";x.beginPath();x.arc(bx+cs*.16,by-cs*.3,cs*.07,0,7);x.fill()}
 cells.forEach(k=>{const [fx,fy]=k.split(",").map(Number),px=(fx+.5)*cs,py=(fy+.5)*cs,fl=.85+.15*Math.sin(now/45+fx*3+fy);
  let g=x.createRadialGradient(px,py,cs*.05,px,py,cs*.62*fl);g.addColorStop(0,"#ffffff");g.addColorStop(.35,"#ffe27a");g.addColorStop(.7,"#ff7a2a");g.addColorStop(1,"rgba(255,60,20,0)");x.fillStyle=g;x.fillRect(px-cs*.7,py-cs*.7,cs*1.4,cs*1.4)});
 for(let i=0;i<2;i++){const p=s.players[i];const tgt=bzPredict(s,i,age);let d=BZ.disp[i];if(!d||Math.abs(d.x-tgt[0])+Math.abs(d.y-tgt[1])>3.2)d=BZ.disp[i]={x:tgt[0],y:tgt[1]};
  const dx=tgt[0]-d.x,dy=tgt[1]-d.y,dist=Math.hypot(dx,dy),spd=(1/p.cd)*1.35,stp=spd*dt;if(dist<=stp||dist<.001){d.x=tgt[0];d.y=tgt[1]}else{d.x+=dx/dist*stp;d.y+=dy/dist*stp}
  const moving=dist>.03;let face=p.face;if(i===s.you&&PV_IN.dir&&p.alive)face=PV_IN.dir;else if(moving&&Math.abs(dx)+Math.abs(dy)>.01)face=Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");BZ.face[i]=face;
  const cx=(d.x+.5)*cs,cy=(d.y+.5)*cs;
  if(!p.alive){if(!BZ.dead[i]){BZ.dead[i]=true;bzSpawn(cx,cy,26,[BCOL[i][0],"#fff","#ffd54a"],cs*5,.8,cs*.14);BZ.shake=.4}x.globalAlpha=.9;x.fillStyle="rgba(255,255,255,.9)";x.font="900 "+Math.floor(cs*.6)+"px system-ui";x.textAlign="center";x.textBaseline="middle";x.fillText("×",cx,cy);x.globalAlpha=1;continue}
  BZ.dead[i]=false;bzRobot(x,cx,cy,cs*.36,i,face,moving,now,p.sh-age,false);
  if(i===s.you){x.fillStyle="#ffd54a";x.beginPath();x.moveTo(cx,cy-cs*.8);x.lineTo(cx-cs*.12,cy-cs*.98);x.lineTo(cx+cs*.12,cy-cs*.98);x.closePath();x.fill()}}
 for(let k=BZ.parts.length-1;k>=0;k--){const q=BZ.parts[k];q.l-=dt;if(q.l<=0){BZ.parts.splice(k,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.93;q.vy*=.93;x.globalAlpha=Math.max(0,q.l/q.m);x.fillStyle=q.c;x.beginPath();x.arc(q.x,q.y,q.s,0,7);x.fill()}x.globalAlpha=1;
 const sd=s.sd-age;if(!s.over&&sd<=0){x.strokeStyle="rgba(255,80,90,"+(.45+.35*Math.sin(now/160))+")";x.lineWidth=cs*.14;x.strokeRect(cs*.07,cs*.07,wpx-cs*.14,hpx-cs*.14)}
 x.restore();
 const t=document.getElementById("pvt");if(t){const v=mmss(Math.max(0,(PV_LEFT_END()-now)/1000));if(t.textContent!==v)t.textContent=v}}

/* ───── v30: نبرد تانک ───── */
const TW=15,TH=15,TDIR={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},TANG={right:0,down:1.5708,left:3.1416,up:-1.5708};
const TCOL=[["#3ee0ff","#0b86a8","#bff6ff"],["#ff5fb0","#a62468","#ffd0ea"],["#9aa7a0","#4b5650","#e5ece8"]];
const TBASE=[[7,14],[7,0]];
let TK=null;
function tkReset(){TK={disp:{},parts:[],fxSeen:-1,last:0,muz:0,shake:0,spr:null,key:""}}
tkReset();
function tkSnap(){const m=pvMe();return m&&m.snap}
function tkAge(s){return Math.max(0,Math.min(1.5,(srvNow()-s.t*1000)/1000))}
function tkSolid(s,x,y){const h=.4;for(const tx of [Math.floor(x-h+1e-6),Math.floor(x+h-1e-6)])for(const ty of [Math.floor(y-h+1e-6),Math.floor(y+h-1e-6)]){
  if(tx<0||ty<0||tx>=TW||ty>=TH||s.rows[ty][tx]!=="0")return true;for(let b=0;b<2;b++)if(s.base[b]>0&&TBASE[b][0]===tx&&TBASE[b][1]===ty)return true}return false}
/* آینهٔ دقیق منطق حرکت «خانه‌به‌خانه»ی سرور: هر قدم = رسیدن به مرکز خانهٔ بعدی؛ نگه‌داشتن = زنجیرهٔ قدم‌ها */
function tkGoal(s,x,y,d){const v=TDIR[d];let gx,gy;
 if(v[0]){const c=Math.floor(x)+.5;gx=v[0]>0?(c>x+.05?c:c+1):(c<x-.05?c:c-1);gy=Math.floor(y)+.5}
 else{const c=Math.floor(y)+.5;gy=v[1]>0?(c>y+.05?c:c+1):(c<y-.05?c:c-1);gx=Math.floor(x)+.5}
 return tkSolid(s,gx,gy)?null:[gx,gy,d]}
function tkSim(s,t,age,mine){let x=t.x,y=t.y,face=t.d,goal=t.gl?t.gl.slice():null,steps=(t.sq||[]).slice(),held=t.hd||"",tc=0;if(!t.al)return[x,y,face];
 let ev=[];if(mine)ev=PV_IN.unacked.map(u=>({t:Math.max(0,((u.sentAt||Date.now())+PV_RTT/2+PV_OFF-s.t*1000)/1000),d:u.dir,k:u.k})).sort((a,b)=>a.t-b.t);let ei=0;
 for(;tc<age;tc+=.05){while(ei<ev.length&&ev[ei].t<=tc){if(ev[ei].k==="s"){if(steps.length<3)steps.push(ev[ei].d)}else held=ev[ei].d;ei++}
  if(!goal){const d=steps.length?steps.shift():held;if(d){face=d;goal=tkGoal(s,x,y,d)}}
  if(goal){const v=TDIR[goal[2]];let rem;if(v[0]){if(Math.abs(y-goal[1])>1e-3){if(tkSolid(s,x,goal[1])){goal=null;continue}y=goal[1]}rem=Math.abs(goal[0]-x)}else{if(Math.abs(x-goal[0])>1e-3){if(tkSolid(s,goal[0],y)){goal=null;continue}x=goal[0]}rem=Math.abs(goal[1]-y)}
   const st=Math.min(2.9*.05,rem),nx=x+v[0]*st,ny=y+v[1]*st;if(tkSolid(s,nx,ny)){goal=null;continue}x=nx;y=ny;if(rem-st<1e-6){if(v[0])x=goal[0];else y=goal[1];goal=null}}}
 return[x,y,face]}
function tkPred(s,t,age,mine){if(!t.al)return[t.x,t.y,t.d];if(t.ty!=="bot")return tkSim(s,t,age,mine);
 let x=t.x,y=t.y;if(!t.mv)return[x,y,t.d];const v=TDIR[t.d],st=1/60;for(let tc=0;tc<age;tc+=st){const nx=x+v[0]*1.7*st,ny=y+v[1]*1.7*st;if(tkSolid(s,nx,ny))break;x=nx;y=ny}return[x,y,t.d]}
function vTankPlay(st,m){const me=m.you,s=m.snap;
 return '<div class="pvhead"><span class="pchip" style="--pc:'+TCOL[me][0]+'">'+I("user")+'تو</span><b id="pvt" class="pvt">'+mmss(s.left)+'</b><span class="pchip" style="--pc:'+TCOL[1-me][0]+'">'+I("user")+esc(m.names[1-me])+'</span></div>'+
 '<div class="tkhud" id="tkh"></div><div class="arena"><canvas id="pvcv"></canvas><div class="pvwarn" id="pvw" hidden></div></div>'+
 '<div class="ctl">'+padHTML()+'<div class="stats" id="bzst"></div><button class="actbtn fire" data-act="fire" aria-label="شلیک">'+I("target")+'<small>شلیک</small></button></div>'+
 '<div class="potline">'+I("trophy")+'جایزه: '+potHTML(m.pot)+'</div>'}
function tkHearts(n,max,c){let h="";for(let i=0;i<max;i++)h+='<span style="color:'+(i<n?c:"rgba(255,255,255,.2)")+'">'+I("heart")+'</span>';return h}
function tkHud(m){const s=m.snap,me=m.you,el=document.getElementById("tkh");
 if(el){const mk=i=>{const t=s.tanks[i];return '<div class="tkp"><span class="pc" style="color:'+TCOL[i][0]+'">'+tkHearts(Math.max(0,t.lv),3,TCOL[i][0])+'</span><span class="bs">'+I("shield")+fa(Math.max(0,s.base[i]))+'</span></div>'};
  const h=mk(me)+'<span class="botc">'+I("tank")+fa(s.bots_left)+' ربات</span>'+mk(1-me);if(el.dataset.h!==h){el.dataset.h=h;el.innerHTML=h}}
 const w=document.getElementById("pvw");if(w){if(s.over)w.hidden=true;else if(s.survive>0){w.hidden=false;w.className="pvwarn hot";w.textContent=s.out[me]?"حذف شدی؛ ربات‌ها تو را زدند":"حریف را ربات‌ها زدند؛ "+fa(Math.ceil(s.survive-tkAge(s)))+" ثانیه زنده بمان"}else w.hidden=true}}
function tkMuzzle(){if(TK)TK.muz=Date.now()}
function tkTile(cs,dpr,kind){return bzMk(cs,cs,dpr,x=>{
 if(kind==="floor"){x.fillStyle="#0d1830";x.fillRect(0,0,cs,cs);x.strokeStyle="rgba(100,160,255,.06)";x.strokeRect(.5,.5,cs-1,cs-1)}
 else if(kind==="steel"){let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#8896b8");g.addColorStop(1,"#3b4668");rr(x,0,0,cs,cs,cs*.1);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(255,255,255,.25)";x.lineWidth=1;x.beginPath();for(let k=.2;k<1;k+=.3){x.moveTo(cs*k,cs*.1);x.lineTo(cs*k-cs*.2,cs*.9)}x.stroke();x.fillStyle="rgba(10,18,40,.6)";for(const [a,b] of [[.14,.14],[.86,.14],[.14,.86],[.86,.86]]){x.beginPath();x.arc(cs*a,cs*b,cs*.05,0,7);x.fill()}}
 else{let g=x.createLinearGradient(0,0,cs,cs);g.addColorStop(0,"#ffcf70");g.addColorStop(1,"#d9631f");rr(x,cs*.03,cs*.03,cs*.94,cs*.94,cs*.12);x.fillStyle=g;x.fill();
  x.strokeStyle="rgba(120,45,5,.55)";x.lineWidth=Math.max(1,cs*.05);x.beginPath();x.moveTo(cs*.5,cs*.08);x.lineTo(cs*.92,cs*.5);x.lineTo(cs*.5,cs*.92);x.lineTo(cs*.08,cs*.5);x.closePath();x.stroke();
  x.fillStyle="rgba(255,255,255,.3)";x.beginPath();x.moveTo(cs*.5,cs*.14);x.lineTo(cs*.8,cs*.45);x.lineTo(cs*.5,cs*.45);x.closePath();x.fill()}})}
function tkSprites(cs,dpr){return{cs,dpr,floor:tkTile(cs,dpr,"floor"),steel:tkTile(cs,dpr,"steel"),crystal:tkTile(cs,dpr,"crystal"),tank:{},base:{},bg:null,bgKey:""}}
function tkDrawTank(x,col,cs,armored,phase){const r=cs*.45;
 x.fillStyle="rgba(0,0,0,.38)";rr(x,-r*.92,-r*.74,r*1.9,r*1.72,r*.3);x.fill();
 for(const sd of[-1,1]){const y0=sd*r*.66-r*.27;x.fillStyle="#141a2c";rr(x,-r*1.02,y0,r*2.04,r*.54,r*.22);x.fill();
  x.strokeStyle="rgba(190,205,235,.38)";x.lineWidth=Math.max(1,r*.06);x.beginPath();for(let k=0;k<9;k++){const px=-r*.95+((k*r*.24+phase*r*.06)%(r*1.9));x.moveTo(px,y0+r*.05);x.lineTo(px,y0+r*.49)}x.stroke();
  x.fillStyle="#3a4568";for(let k=0;k<4;k++){x.beginPath();x.arc(-r*.68+k*r*.45,sd*r*.66,r*.16,0,7);x.fill()}x.fillStyle="rgba(255,255,255,.2)";rr(x,-r*1.0,y0,r*2,r*.08,r*.04);x.fill()}
 let g=x.createLinearGradient(0,-r*.62,0,r*.62);g.addColorStop(0,col[2]);g.addColorStop(.3,col[0]);g.addColorStop(1,col[1]);x.fillStyle=g;
 x.beginPath();x.moveTo(-r*.88,-r*.5);x.lineTo(r*.6,-r*.5);x.lineTo(r*.94,-r*.26);x.lineTo(r*.94,r*.26);x.lineTo(r*.6,r*.5);x.lineTo(-r*.88,r*.5);x.closePath();x.fill();x.strokeStyle="rgba(0,0,0,.55)";x.lineWidth=1.3;x.stroke();
 x.strokeStyle="rgba(0,0,0,.25)";x.lineWidth=1;x.beginPath();x.moveTo(-r*.34,-r*.5);x.lineTo(-r*.34,r*.5);x.moveTo(r*.52,-r*.5);x.lineTo(r*.52,r*.5);x.stroke();
 x.fillStyle="rgba(0,0,0,.34)";for(let k=0;k<3;k++)x.fillRect(-r*.82,-r*.26+k*r*.2,r*.3,r*.09);
 x.fillStyle="rgba(255,255,255,.3)";rr(x,-r*.8,-r*.46,r*1.5,r*.1,r*.05);x.fill();
 if(armored){x.strokeStyle="#ffd54a";x.lineWidth=2;x.beginPath();x.moveTo(-r*.8,-r*.42);x.lineTo(r*.58,-r*.42);x.lineTo(r*.84,-r*.22);x.lineTo(r*.84,r*.22);x.lineTo(r*.58,r*.42);x.lineTo(-r*.8,r*.42);x.closePath();x.stroke()}
 let bg=x.createLinearGradient(0,-r*.12,0,r*.12);bg.addColorStop(0,"#cfd6e6");bg.addColorStop(.5,"#6d7690");bg.addColorStop(1,"#2d344d");x.fillStyle=bg;rr(x,r*.2,-r*.1,r*1.12,r*.2,r*.05);x.fill();x.fillStyle="#222a40";rr(x,r*1.2,-r*.16,r*.22,r*.32,r*.05);x.fill();x.fillStyle="rgba(255,255,255,.55)";x.fillRect(r*1.4,-r*.07,r*.04,r*.14);
 let tg=x.createRadialGradient(-r*.2,-r*.18,r*.05,-r*.05,0,r*.5);tg.addColorStop(0,col[2]);tg.addColorStop(.5,col[0]);tg.addColorStop(1,col[1]);x.fillStyle=tg;x.beginPath();x.moveTo(-r*.5,-r*.2);x.lineTo(-r*.3,-r*.42);x.lineTo(r*.22,-r*.42);x.lineTo(r*.4,-r*.2);x.lineTo(r*.4,r*.2);x.lineTo(r*.22,r*.42);x.lineTo(-r*.3,r*.42);x.lineTo(-r*.5,r*.2);x.closePath();x.fill();x.strokeStyle="rgba(0,0,0,.5)";x.lineWidth=1.2;x.stroke();
 x.fillStyle="rgba(10,15,40,.55)";x.beginPath();x.arc(-r*.12,0,r*.14,0,7);x.fill();x.fillStyle=col[2];x.beginPath();x.arc(-r*.12,0,r*.07,0,7);x.fill()}
function tkTank(x,cx,cy,d,col,cs,t,mv,sh,armored){const sp=TK.spr,ph=mv?Math.floor(t/70)%4:0,k=col[0]+(armored?1:0)+ph;let c=sp.tank[k];
 if(!c){const S=Math.ceil(cs*1.5);c=sp.tank[k]=bzMk(S,S,sp.dpr,q=>{q.translate(S/2,S/2);tkDrawTank(q,col,cs,armored,ph)});c.S=S}
 x.save();x.translate(cx,cy);x.rotate(TANG[d]||0);x.drawImage(c,-c.S/2,-c.S/2,c.S,c.S);x.restore();
 if(sh>0){x.strokeStyle="rgba(130,210,255,"+(.55+.3*Math.sin(t/110))+")";x.fillStyle="rgba(130,210,255,.15)";x.lineWidth=2;x.beginPath();x.arc(cx,cy,cs*.52,0,7);x.fill();x.stroke()}}
function tkBase(x,bx,by,cs,hp,i,t){const cx=(bx+.5)*cs,cy=(by+.5)*cs,r=cs*.42,c=TCOL[i];
 if(hp<=0){x.fillStyle="rgba(255,255,255,.15)";x.beginPath();x.arc(cx,cy,r*.6,0,7);x.fill();return}
 const sp=TK.spr;let b=sp.base[i];
 if(!b){const S=Math.ceil(cs*2.2);b=sp.base[i]=bzMk(S,S,sp.dpr,q=>{q.translate(S/2,S/2);let g=q.createRadialGradient(0,0,r*.5,0,0,r*1.7);g.addColorStop(0,c[0]+"66");g.addColorStop(1,c[0]+"00");q.fillStyle=g;q.fillRect(-S/2,-S/2,S,S);
  q.fillStyle="#0b1430";q.strokeStyle=c[0];q.lineWidth=Math.max(2,cs*.07);q.beginPath();for(let k=0;k<6;k++){const a=k*1.0472-1.5708;q.lineTo(Math.cos(a)*r,Math.sin(a)*r)}q.closePath();q.fill();q.stroke();
  q.fillStyle=c[2];q.font="900 "+Math.floor(cs*.5)+"px system-ui";q.textAlign="center";q.textBaseline="middle";q.fillText("3",0,cs*.02)});b.S=S}
 x.globalAlpha=.85+.15*Math.sin(t/300);x.drawImage(b,cx-b.S/2,cy-b.S/2,b.S,b.S);x.globalAlpha=1;
 for(let k=0;k<3;k++){x.fillStyle=k<hp?c[0]:"rgba(255,255,255,.2)";x.fillRect(cx-cs*.3+k*cs*.22,cy+r*1.05,cs*.18,cs*.07)}}
function tkBg(s,cs,px){const sp=TK.spr,key=s.rows.join("");if(sp.bg&&sp.bgKey===key)return sp.bg;
 sp.bgKey=key;sp.bg=bzMk(px,px,sp.dpr,x=>{for(let j=0;j<TH;j++)for(let i=0;i<TW;i++){x.drawImage(sp.floor,i*cs,j*cs,cs,cs);const c=s.rows[j][i];if(c==="1")x.drawImage(sp.steel,i*cs,j*cs,cs,cs);else if(c==="2")x.drawImage(sp.crystal,i*cs,j*cs,cs,cs)}
  x.globalAlpha=.07;x.fillStyle="#9fd4ff";x.font="900 "+Math.floor(cs*1.7)+"px system-ui";x.textAlign="center";x.textBaseline="middle";x.fillText("3aghi",px/2,px/2);x.globalAlpha=1});return sp.bg}
function tkFx(s,cs){const fx=s.fx||[];if(TK.fxSeen<0){TK.fxSeen=fx.length?fx[fx.length-1][0]:0;return}
 for(const f of fx){if(f[0]<=TK.fxSeen)continue;TK.fxSeen=f[0];const cx=f[2]*cs,cy=f[3]*cs;
  if(f[1]==="tank"){bzSpawnTo(TK,cx,cy,26,["#fff3b0","#ffb347","#ff6a2a"],cs*5,.7,cs*.15);TK.shake=.3}
  else if(f[1]==="brick")bzSpawnTo(TK,cx,cy,10,["#ffcf70","#d9631f"],cs*3,.5,cs*.1);
  else if(f[1]==="base"){bzSpawnTo(TK,cx,cy,16,["#fff","#ffd54a"],cs*4,.5,cs*.1);TK.shake=.25}
  else if(f[1]==="spark")bzSpawnTo(TK,cx,cy,6,["#fff","#9ff3ff"],cs*2.5,.3,cs*.06);
  else if(f[1]==="spawn")bzSpawnTo(TK,cx,cy,10,["#9aa7a0","#fff"],cs*2,.5,cs*.07)}}
function bzSpawnTo(o,cx,cy,n,cols,sp,life,size){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=(.3+Math.random())*sp;o.parts.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:life*(.6+Math.random()*.6),m:life,c:cols[k%cols.length],s:size*(.6+Math.random()*.8)})}}
function tkFrame(m){const s=m.snap,cv=document.getElementById("pvcv");if(!cv||!s)return;const me=m.you;
 const box=cv.parentElement.clientWidth||320,cs=Math.max(14,Math.floor(box/TW)),dpr=Math.min(window.devicePixelRatio||1,2.5);
 if(!TK.spr||TK.spr.cs!==cs||TK.spr.dpr!==dpr)TK.spr=tkSprites(cs,dpr);const sp=TK.spr,px=cs*TW;
 if(cv.width!==Math.ceil(px*dpr)){cv.width=Math.ceil(px*dpr);cv.height=Math.ceil(px*dpr);cv.style.width=px+"px";cv.style.height=px+"px"}
 const x=cv.getContext("2d"),now=Date.now(),dt=Math.min(.1,(now-(TK.last||now))/1000);TK.last=now;const age=tkAge(s);
 x.setTransform(dpr,0,0,dpr,0,0);let sx=0,sy=0;if(TK.shake>0){TK.shake-=dt;sx=(Math.random()-.5)*cs*.12;sy=(Math.random()-.5)*cs*.12}
 x.save();x.translate(sx,sy);if(me===1){x.translate(px,px);x.rotate(Math.PI)}
 tkFx(s,cs);
 x.drawImage(tkBg(s,cs,px),0,0,px,px);
 for(let b=0;b<2;b++)tkBase(x,TBASE[b][0],TBASE[b][1],cs,s.base[b],b,now);
 s.tanks.forEach((t,k)=>{if(!t.al)return;
  const mine=t.ty===me,tg=tkPred(s,t,age,mine);let d=TK.disp[k];if(!d||Math.hypot(d.x-tg[0],d.y-tg[1])>2.2)d=TK.disp[k]={x:tg[0],y:tg[1]};
  const dx=tg[0]-d.x,dy=tg[1]-d.y,dist=Math.hypot(dx,dy),stp=(t.ty==="bot"?1.7:2.9)*1.6*dt;if(dist<=stp)d.x=tg[0],d.y=tg[1];else{d.x+=dx/dist*stp;d.y+=dy/dist*stp}
  const face=tg[2]||t.d;const col=t.ty==="bot"?(t.ar?["#ff8a5c","#a8381a","#ffd1bf"]:TCOL[2]):TCOL[t.ty];
  tkTank(x,d.x*cs,d.y*cs,face,col,cs,now,dist>.02,t.sh-age,t.ar);
  if(mine){x.fillStyle="#ffd54a";x.beginPath();const ux=d.x*cs,uy=d.y*cs-cs*.62;x.moveTo(ux,uy);x.lineTo(ux-cs*.1,uy-cs*.16);x.lineTo(ux+cs*.1,uy-cs*.16);x.closePath();x.fill()}});
 for(const b of s.bul){const v=TDIR[b[2]];const bx=b[0]+v[0]*8.5*age,by=b[1]+v[1]*8.5*age;const tx=Math.floor(bx),ty=Math.floor(by);if(tx<0||ty<0||tx>=TW||ty>=TH||s.rows[ty][tx]==="1"||s.rows[ty][tx]==="2")continue;
  const col=b[3]==="bot"?"#ffb38a":TCOL[b[3]][0];x.save();x.translate(bx*cs,by*cs);x.rotate(Math.atan2(v[1],v[0]));
  let tg=x.createLinearGradient(-cs*.62,0,0,0);tg.addColorStop(0,col+"00");tg.addColorStop(1,col+"bb");x.fillStyle=tg;x.beginPath();x.moveTo(-cs*.62,0);x.lineTo(-cs*.06,-cs*.085);x.lineTo(-cs*.06,cs*.085);x.closePath();x.fill();
  let gl=x.createRadialGradient(0,0,cs*.02,0,0,cs*.3);gl.addColorStop(0,col+"99");gl.addColorStop(1,col+"00");x.fillStyle=gl;x.fillRect(-cs*.3,-cs*.3,cs*.6,cs*.6);
  let sb=x.createLinearGradient(0,-cs*.06,0,cs*.06);sb.addColorStop(0,"#ffffff");sb.addColorStop(.5,"#b9c3d9");sb.addColorStop(1,"#6b7691");x.fillStyle=sb;rr(x,-cs*.17,-cs*.06,cs*.26,cs*.12,cs*.05);x.fill();
  x.fillStyle=col;x.beginPath();x.moveTo(cs*.07,-cs*.06);x.quadraticCurveTo(cs*.24,0,cs*.07,cs*.06);x.closePath();x.fill();x.fillStyle="#ffd54a";x.fillRect(-cs*.1,-cs*.062,cs*.035,cs*.124);x.restore()}
 for(let k=TK.parts.length-1;k>=0;k--){const q=TK.parts[k];q.l-=dt;if(q.l<=0){TK.parts.splice(k,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.93;q.vy*=.93;x.globalAlpha=Math.max(0,q.l/q.m);x.fillStyle=q.c;x.beginPath();x.arc(q.x,q.y,q.s,0,7);x.fill()}x.globalAlpha=1;
 x.restore();
 const t=document.getElementById("pvt");if(t){const v=mmss(Math.max(0,(PV_LEFT_END()-now)/1000));if(t.textContent!==v)t.textContent=v}if(now-(TK.hudT||0)>250){TK.hudT=now;tkHud(m)}}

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
function coverHTML(g,title){return '<div class="cover cv-'+g+'">'+COVER[g]+'<div class="cvt"><b>'+title+'</b></div></div>'}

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
 const l=await api("/api/mini/pvp/lobby");S.pvl=l;if(l.busy){S.tab="fun";S.game=l.busy;S.pv[l.busy]=null;PV_KEY="";render()}else render()}catch(e){toast(e.message||"دریافت فهرست بازی‌ها ناموفق بود؛ دوباره تلاش کن.",1)}}

/* v31: دریافت API ID / API HASH از my.telegram.org */
function acSheet(){const a=S.ac||(S.ac={step:"phone"});let h;
if(a.step==="phone")h='<div class="field"><label>شماره‌ی تلگرام (با کد کشور)</label><input id="ac_phone" dir="ltr" inputmode="tel" autocomplete="off" placeholder="+98912…" value="'+esc(a.phone||"")+'"></div>'+note("تلگرام یک کد (حروف و عدد) داخل خود تلگرام برایت می‌فرستد. شماره و کد ذخیره نمی‌شوند.",0,"key")+'<button class="btn full" style="margin-top:12px" data-a="acSend">'+I("send")+'ارسال کد</button>';
else if(a.step==="code")h=note("کد به تلگرامت (چت «Telegram») ارسال شد. همان را بدون تغییر وارد کن؛ حروف کوچک و بزرگ فرق دارند.",0,"key")+'<div class="field"><label>کد ورود</label><input id="ac_code" dir="ltr" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="مثلاً aB3x9Q"></div><button class="btn full" data-a="acVerify">'+I("check-c")+'تأیید و دریافت</button><button class="btn ghost full" style="margin-top:8px" data-a="acBack">شماره را عوض می‌کنم</button>';
else h='<div class="receipt"><div class="row"><span>API ID</span><b dir="ltr">'+esc(String(a.res.api_id))+'</b><button class="btn sm" data-a="acCopy" data-v="id">کپی</button></div><div class="row"><span>API HASH</span><b dir="ltr" style="word-break:break-all">'+esc(a.res.api_hash)+'</b><button class="btn sm" data-a="acCopy" data-v="hash">کپی</button></div></div>'+note(a.res.created?"برنامه‌ی جدیدی برایت ساخته شد.":"برنامه‌ی قبلی‌ات پیدا شد.",0,"key")+(a.fill?'<button class="btn full" style="margin-top:12px" data-a="acUse">استفاده در ساخت ربات</button>':"");
sheet(I("key")+"دریافت API ID و HASH",h,"بدون نیاز به my.telegram.org")}
function acOpen(fill){S.ac={step:"phone",fill:!!fill};acSheet()}
Object.assign(ACT,{
acOpen:()=>acOpen(false),
acOpenWz:()=>acOpen(true),
acSend:(v,b)=>run(b,async()=>{const phone=fv("ac_phone").trim();await api("/api/mini/apicreds/send",{phone});S.ac.phone=phone;S.ac.step="code";acSheet()}),
acVerify:(v,b)=>run(b,async()=>{const code=fv("ac_code").trim();const r=await api("/api/mini/apicreds/verify",{code});S.ac.res={api_id:r.api_id,api_hash:r.api_hash,created:r.created};S.ac.step="done";acSheet()}),
acBack:()=>{api("/api/mini/apicreds/cancel",{}).catch(()=>{});S.ac.step="phone";acSheet()},
acCopy:v=>copy(v==="id"?String(S.ac.res.api_id):S.ac.res.api_hash),
acUse:()=>{if(S.wz){S.wz.api_id=String(S.ac.res.api_id);S.wz.api_hash=S.ac.res.api_hash}S.ac=null;closeSheet();render()}
});

/* v32: حریف‌های هوش مصنوعی (پنل مالک) */
let _aiLoad=0;
function aiForm(b){const id=b?b.id:"new",G=(S.pvAi||{}).games||{};const P="ai_"+id+"_";
return '<div class="card" style="margin-top:10px"><div class="row" style="padding-top:0"><b>'+(b?esc(b.name):"حریف جدید")+'</b>'+(b?pillF(b.busy?"در بازی":(b.on?"آماده":"خاموش"),b.busy?"warn":(b.on?"on":"off")):"")+'</div>'+
'<div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin:8px 0"><input id="'+P+'n" placeholder="نام (مثل یک کاربر واقعی)" maxlength="24" value="'+(b?esc(b.name):"")+'"><input id="'+P+'s" inputmode="numeric" placeholder="هوش ٪" value="'+(b?b.skill:50)+'"><input id="'+P+'a" inputmode="numeric" placeholder="دقت ٪" value="'+(b?b.acc:50)+'"></div>'+
'<div class="chips" style="margin-bottom:8px">'+Object.keys(G).map(g=>'<label class="chip" style="cursor:pointer"><input type="checkbox" id="'+P+g+'" '+((!b||b.games.includes(g))?"checked":"")+' style="margin-left:4px">'+esc(G[g])+'</label>').join("")+'</div>'+
'<div class="flex"><button class="btn sm" data-a="aiSave" data-v="'+id+'">'+(b?"ذخیره":"افزودن")+'</button>'+(b?'<button class="btn sm ghost" data-a="aiTog" data-v="'+id+'">'+(b.on?"خاموش":"روشن")+'</button><button class="btn sm ghost" data-a="aiDel" data-v="'+id+'">حذف</button>':"")+'</div></div>'}
function vPvpAi(){const A=S.pvAi;if(!A){if(!_aiLoad){_aiLoad=1;api("/api/mini/admin/pvp/ai").then(r=>{S.pvAi=r;_aiLoad=0;render()}).catch(()=>{_aiLoad=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
const pn=A.pnl_raw;
return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("bot")+' حریف‌های هوش مصنوعی</b>'+pillF(A.on?"روشن":"خاموش",A.on?"on":"off")+'</div>'+
'<small class="muted" style="display:block;margin-bottom:8px">وقتی بازیکنی جستجوی حریف می‌زند و کسی نیست، بعد از چند ثانیهٔ تصادفی به یکی از این حریف‌ها وصل می‌شود و کاربر متوجه نمی‌شود. «هوش» قدرت تصمیم و واکنش و «دقت» کم‌اشتباه‌بودن است. ورودی حریف از جیب مالک حساب می‌شود: اگر کاربر ببرد جایزهٔ دو ورودی را می‌گیرد، اگر ببازد ورودی‌اش برای تو می‌ماند. وقتی بازیکن واقعی زیاد شد، حریف‌ها را حذف کن.</small>'+
'<div class="row"><span>سود/زیان خانه از حریف‌ها</span><b>'+fa(pn.stars)+' '+CUR_IC("stars")+' · '+fa(pn.ton/1e9)+' '+CUR_IC("ton")+'</b></div>'+
'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0"><input id="ai_wmin" inputmode="numeric" placeholder="کمترین انتظار (ثانیه)" value="'+esc(A.wait_min)+'"><input id="ai_wmax" inputmode="numeric" placeholder="بیشترین انتظار (ثانیه)" value="'+esc(A.wait_max)+'"></div>'+
'<div class="flex"><button class="btn sm" data-a="aiSet">ذخیره</button><button class="btn sm ghost" data-a="aiSet" data-v="toggle">'+(A.on?"خاموش کردن همه":"روشن کردن همه")+'</button><button class="btn sm ghost" data-a="aiPnl">صفر کردن سود/زیان</button></div></div>'+
A.bots.map(aiForm).join("")+aiForm(null)+(A.bots.length?'<button class="btn ghost full" style="margin-top:10px" data-a="aiDelAll">حذف همهٔ حریف‌ها</button>':"")}
function aiBody(id){const P="ai_"+id+"_";const G=Object.keys((S.pvAi||{}).games||{});return {name:fv(P+"n").trim(),skill:fv(P+"s"),acc:fv(P+"a"),games:G.filter(g=>{const e=document.getElementById(P+g);return e&&e.checked})}}
async function aiPost(body){S.pvAi=await api("/api/mini/admin/pvp/ai",body);toast("انجام شد");render()}
Object.assign(ACT,{
aiSave:(v,b)=>run(b,async()=>{const body=aiBody(v);body.action="save";if(v!=="new"){body.id=Number(v);const it=S.pvAi.bots.find(x=>x.id===Number(v));body.on=it?it.on:true}await aiPost(body)}),
aiTog:(v,b)=>run(b,async()=>{const it=S.pvAi.bots.find(x=>x.id===Number(v));if(!it)return;await aiPost({action:"save",id:it.id,name:it.name,skill:it.skill,acc:it.acc,games:it.games,on:!it.on})}),
aiDel:(v,b)=>run(b,async()=>aiPost({action:"delete",id:Number(v)})),
aiDelAll:()=>ask("همهٔ حریف‌های هوش مصنوعی حذف شوند؟",async()=>aiPost({action:"delete_all"})),
aiSet:(v,b)=>run(b,async()=>aiPost({action:"settings",on:v==="toggle"?!S.pvAi.on:S.pvAi.on,wait_min:fv("ai_wmin"),wait_max:fv("ai_wmax")})),
aiPnl:(v,b)=>run(b,async()=>aiPost({action:"reset_pnl"}))
});

/* ───── v30: سرگرمی — هاب، انفجار (سکهٔ سرگرمی)، لابی بازی‌های ۲ نفره، تب مدیریت ───── */
let FUN_T=null,FUN_RAF=0,FUN_OFF=0,FUN_LAST=null;
const CUR_IC=c=>I(c==="ton"?"ton":"star",c==="ton"?"c-ton":"c-stars");
const REASON={kill:"نابودی حریف",timeout:"پایان زمان",both:"هر دو هم‌زمان نابود شدند",mate:"کیش‌ومات",resign:"تسلیم",time:"اتمام زمان",stalemate:"پات",agreed:"توافق مساوی",material:"مادهٔ ناکافی",fifty:"قانون ۵۰ حرکت",repeat:"تکرار سه‌باره",bots:"ربات‌ها هر دو را نابود کردند",survive:"زنده ماندن تا پایان",mutual:"نابودی هم‌زمان"};
function funEnsure(){if(S.fun!==null&&S.pvl!==null)return;if(S._lfunh)return;S._lfunh=1;
 Promise.all([api("/api/mini/fun/state").catch(()=>({enabled:false})),api("/api/mini/pvp/lobby").catch(()=>({games:{}}))]).then(r=>{S.fun=r[0];S.pvl=r[1];S._lfunh=0;render()})}
function pvOn(){return Object.values((S.pvl&&S.pvl.games)||{}).some(g=>g.enabled)}
function funTabOn(){funEnsure();return true}
function funHomeCard(){funEnsure();if(!S.fun)return"";const on=(S.fun&&S.fun.enabled)||pvOn();if(!on)return"";
 return '<div class="funcard">'+I("gamepad","lg")+'<div><b>سرگرمی</b><small>دوئل بمب، نبرد تانک، شطرنج و انفجار</small></div><button class="btn sm" data-a="tab" data-v="fun">بازی کن</button></div>'}
function stopAllFun(){const m=pvMe();if(pvActive()&&m&&m.status==="queued"){try{api("/api/mini/pvp/"+S.game+"/cancel",{})}catch(e){}S.pv[S.game]=null}funStop();pvStop()}

/* ───── انفجار ───── */
function funStart(){funStop();funPoll();FUN_T=setInterval(funPoll,1000);FUN_RAF=requestAnimationFrame(funFrame)}
function funStop(){if(FUN_T){clearInterval(FUN_T);FUN_T=null}if(FUN_RAF){cancelAnimationFrame(FUN_RAF);FUN_RAF=0}}
async function funPoll(){if(!(S.tab==="fun"&&S.game==="crash")){funStop();return}try{const t0=Date.now();const r=await api("/api/mini/fun/state");FUN_OFF=r.now-(t0+Date.now())/2;const sig=JSON.stringify([r.phase,r.round,r.bets,r.coins,r.my,r.next,r.history&&r.history[0]]);if(r.note)toast(r.note,1);S.fun=r;if(sig!==FUN_LAST){FUN_LAST=sig;const a=document.activeElement;if(a&&a.id&&a.id.indexOf("fun_")===0){const ctl=document.getElementById("fnext");}render()}}catch(e){}}
function funMult(r){if(!r)return 1;if(r.phase==="crashed")return r.crash||r.mult||1;if(r.phase!=="flying")return 1;const t=(Date.now()+FUN_OFF-r.fly_start)/1000;return Math.floor(Math.exp(0.12*Math.max(0,t))*100)/100}
function funFrame(){FUN_RAF=requestAnimationFrame(funFrame);const r=S.fun;if(!(S.tab==="fun"&&S.game==="crash")||!r)return;const el=document.getElementById("fm");if(!el)return;
 let m=funMult(r);if(r.phase==="flying"&&r.crash&&m>=r.crash)m=r.crash;
 if(r.phase==="betting"){const left=Math.max(0,(r.bet_end-(Date.now()+FUN_OFF))/1000);el.textContent="شروع تا "+fa(Math.ceil(left))+" ثانیه"}else el.textContent="×"+m.toFixed(2);
 const rk=document.getElementById("frk");if(rk){const p=r.phase==="betting"?0:Math.min(1,Math.log(m)/Math.log(50));rk.style.left=(6+p*76)+"%";rk.style.bottom=(6+p*58)+"%";const want=r.phase==="crashed"?"b":"r";if(rk.dataset.k!==want){rk.dataset.k=want;rk.innerHTML=I(want==="b"?"burst":"rocket","xl")}}
 const mb=document.getElementById("fbtn");if(mb&&r.my&&r.phase==="flying"&&r.my.cash==null){mb.textContent="برداشت  ×"+m.toFixed(2)+"  ("+fa(Math.floor(r.my.amount*m))+" سکه)"}}
function betFields(id){return '<div class="betbar"><input id="'+id+'amt" inputmode="numeric" placeholder="مبلغ شرط (سکه)" value="'+esc(S.funAmt||"")+'"><input id="'+id+'auto" inputmode="decimal" dir="ltr" placeholder="برداشت خودکار ×" value="'+esc(S.funAuto||"")+'" style="width:130px"></div><div class="chips">'+[10,50,100,500].map(x=>'<button class="chip" data-a="funAmt" data-v="'+x+'">'+fa(x)+'</button>').join("")+'<button class="chip" data-a="funAmt" data-v="max">همه</button></div>'}
function vCrash(){const r=S.fun;if(!r){funStart();return hero("انفجار","در حال اتصال…",false,"burst")+skel(3)}
 if(!FUN_T)funStart();
 if(!r.enabled)return hero("سرگرمی","فعلاً خاموش است؛ به‌زودی دوباره باز می‌شود.",false,"burst")+'<div class="card">'+empty("burst","انفجار الان فعال نیست.")+'</div>';
 const ph=r.phase,my=r.my;
 let h='<div class="flex" style="justify-content:space-between;margin:6px 0"><b style="font-size:18px">'+I("burst")+' انفجار</b><span class="coins">'+I("coins")+fa(r.coins||0)+' سکه</span></div>';
 h+='<div class="crash '+ph+(ph==="crashed"?" bust":"")+'"><div class="rk" id="frk" data-k="'+(ph==="crashed"?"b":"r")+'">'+I(ph==="crashed"?"burst":"rocket","xl")+'</div><div class="mult" id="fm">×1.00</div><div class="sub2">'+(ph==="betting"?"شرط‌بندی باز است":ph==="flying"?"موشک در حال پرواز":"ترکید! راند بعدی به‌زودی")+'</div></div>';
 h+='<div class="hist">'+(r.history||[]).map(x=>'<span class="'+(x>=10?"hi":x>=2?"mid":"")+'">×'+x.toFixed(2)+'</span>').join("")+'</div>';
 let ctl="";
 if(ph==="betting"){ctl=my?note("شرطت ثبت شد: "+fa(my.amount)+" سکه"+(my.auto?" · برداشت خودکار ×"+my.auto:"")+"؛ منتظر شروع پرواز…",0,"check-c"):
  '<div class="field"><label>مبلغ شرط — حداکثر '+fa(r.max_bet)+' سکه</label>'+betFields("fun_")+'</div><button class="btn full" data-a="funBet">'+I("burst")+'شرط می‌بندم</button>'}
 else if(ph==="flying"){ctl=my&&my.cash==null?'<button class="btn full" id="fbtn" data-a="funCash">برداشت</button>':note(my?(my.cash!=null?"برداشت کردی: ×"+my.cash:""):"این راند شرط نبستی؛ برای راند بعد همین حالا شرط بگذار.",0,"info")}
 else{const w=my&&my.cash!=null;ctl=my?note(w?"برنده شدی: ×"+my.cash+" (+"+fa(Math.floor(my.amount*my.cash)-my.amount)+" سکه)":"موشک ترکید و شرطت سوخت.",!w,w?"check-c":"warn"):note("راند تمام شد؛ شرط بعدی تا چند لحظه دیگر باز می‌شود.",0,"info")}
 h+=ctl;
 if(ph!=="betting"||my){h+='<div class="card" id="fnext" style="margin-top:12px"><div class="row" style="padding-top:0"><b>'+I("clock")+' شرط راند بعد</b>'+(r.next?pillF("ثبت شد","on"):"")+'</div>'+
  (r.next?'<div class="row"><span>مبلغ</span><b>'+fa(r.next.amount)+' سکه'+(r.next.auto?' · ×'+r.next.auto:'')+'</b></div><button class="btn sm ghost" data-a="funNextX">لغو شرط راند بعد</button>':
  '<small class="muted" style="display:block;margin-bottom:8px">همین حالا شرط راند بعد را تنظیم کن؛ با شروع راند بعدی خودکار ثبت می‌شود.</small>'+betFields("fun_n")+'<button class="btn full" style="margin-top:10px" data-a="funNext">'+I("check-c")+'ثبت برای راند بعد</button>')+'</div>'}
 h+='<div class="card bets" style="margin-top:12px"><div class="row" style="padding-top:0"><b>شرط‌بندهای این راند</b><small class="muted">'+fa(r.bettors||0)+' نفر</small></div>'+((r.bets||[]).length?r.bets.map(b=>'<div class="row '+(b.me?"me":"")+'"><span>'+(b.me?"تو":esc(b.name))+'</span><span>'+fa(b.amount)+' سکه</span><b class="'+(b.status==="won"?"win":b.status==="lost"?"lose":"")+'">'+(b.status==="won"?"×"+b.cash+"  +"+fa(b.profit):b.status==="lost"?fa(b.profit):"…")+'</b></div>').join(""):'<small class="muted">هنوز کسی شرط نبسته.</small>')+'</div>';
 h+=note("«سکهٔ سرگرمی» فقط برای بازی است: ارزش پولی ندارد، خریدنی و برداشت‌شدنی نیست و به تون/استارز تبدیل نمی‌شود. نتیجهٔ هر راند پیش از شروع قطعی می‌شود"+(r.hash?" (hash: "+esc(r.hash.slice(0,12))+"…"+(r.seed?"؛ seed: "+esc(r.seed.slice(0,12))+"…":"")+")":"")+".",0,"info");
 return h}
Object.assign(ACT,{
 funAmt:(v)=>{const r=S.fun||{};const x=v==="max"?Math.min(r.coins||0,r.max_bet||0):Number(v);S.funAmt=String(x);document.querySelectorAll('[id$="amt"][id^="fun_"]').forEach(i=>i.value=S.funAmt)},
 funBet:(v,b)=>run(b,async()=>{const amt=fv("fun_amt").trim(),auto=fv("fun_auto").trim();S.funAmt=amt;S.funAuto=auto;const r=await api("/api/mini/fun/bet",{amount:amt,auto:auto||null});S.fun=r.state;FUN_LAST=null;render()}),
 funNext:(v,b)=>run(b,async()=>{const amt=fv("fun_namt").trim(),auto=fv("fun_nauto").trim();S.funAmt=amt;S.funAuto=auto;const r=await api("/api/mini/fun/next",{amount:amt,auto:auto||null});S.fun=r.state;FUN_LAST=null;toast("برای راند بعد ثبت شد");render()}),
 funNextX:(v,b)=>run(b,async()=>{const r=await api("/api/mini/fun/next",{cancel:true});S.fun=r.state;FUN_LAST=null;render()}),
 funCash:(v,b)=>run(b,async()=>{const r=await api("/api/mini/fun/cashout",{});S.fun=r.state;FUN_LAST=null;toast("برداشت شد: ×"+r.mult);render()}),
 funAdm:(v,b)=>run(b,async()=>{const body={action:v};if(v==="event"){body.grant=fv("fa_grant");body.max_bet=fv("fa_max")}if(v==="toggle")body.on=!(S.funadm&&S.funadm.enabled);S.funadm=await api("/api/mini/admin/fun",body);S.fun=null;S._lfunh=0;toast("انجام شد");render()}),
 funReset:(v,b)=>ask("همهٔ سکه‌های سرگرمی همهٔ کاربران صفر می‌شود و هدیهٔ بعدی هم متوقف می‌شود. ادامه می‌دهی؟",()=>run(b,async()=>{S.funadm=await api("/api/mini/admin/fun",{action:"reset"});S.fun=null;toast("سکه‌ها صفر شد");render()}))});

/* ───── هاب ───── */
function vFunHub(){funEnsure();if(S.game==="chal"){const gt=gateBlocked();return gt?vGate(gt):vChal()}if(S.game==="crash"||PV_GAMES.indexOf(S.game)>=0){const gt=gateBlocked();if(gt)return vGate(gt)}if(S.game==="crash")return vCrash();if(PV_GAMES.indexOf(S.game)>=0)return vPvp(S.game);
 const L=(S.pvl&&S.pvl.games)||{},sy=(S.pvl&&S.pvl.sys)||{};let h=hero("سرگرمی","بازی کن و برنده شو",false,"gamepad"),c="";
 PV_GAMES.forEach(g=>{const G=L[g];if(!G||!G.enabled)return;const m=PV_META[g];const pr=Object.keys(G.prices||{}).map(k=>fa(G.prices[k])+" "+CUR_IC(k)).join(" یا ");
  const info=(sy.queue_on?'ورودی: '+(pr||"—")+(G.waiting?' · '+fa(G.waiting)+' نفر در انتظار':''):'')+(sy.queue_on&&sy.link_on?' · ':'')+(sy.link_on?'بازی با لینک (شرط دلخواه)':'');
  c+='<button class="card gcard" data-a="game" data-v="'+g+'">'+coverHTML(g,m.t)+'<div class="gbody"><small class="muted" style="display:block">'+m.d+'</small><small class="entry">'+info+'</small></div></button>'});
 if(S.fun&&S.fun.enabled)c+='<button class="card funrow" data-a="game" data-v="crash"><div class="gic">'+I("burst","xl")+'</div><div><b>انفجار</b><small class="muted" style="display:block">موشک را قبل از ترکیدن برداشت کن · با سکهٔ سرگرمی، بدون هزینه</small></div></button>';
 if(!c)c='<div class="card">'+empty("gamepad","فعلاً بازی فعالی نیست؛ به‌زودی.")+'</div>';
 return h+c+'<div class="brandline">'+I("brand")+'<span>3aghi Games</span></div>'}

/* ───── لابی و نتیجهٔ بازی‌های ۲ نفره ───── */
function vPvp(g){const st=S.pv[g],meta=PV_META[g];if(!st){pvStart();return pvTop(g)+skel(3)}
 pvEnsure();const m=st.me||{status:"idle"};
 if(!st.enabled&&m.status!=="playing"&&m.status!=="done")return pvTop(g)+'<div class="card">'+empty(meta.ic,"این بازی الان خاموش است.")+'</div>';
 if(m.status==="link")return vLinkWait(g,m);
 if(m.status==="queued")return pvTop(g)+'<div class="card" style="text-align:center;padding:26px"><div class="spin" style="margin:0 auto 12px"></div><b>در انتظار حریف…</b><small class="muted" style="display:block;margin:8px 0 14px">به‌محض اینکه نفر بعدی وارد شود وصل می‌شوی (حریف می‌تواند با تون یا استارز آمده باشد). می‌توانی مینی‌اپ را پایین بیاوری و در تلگرام چت کنی؛ در صف می‌مانی (تا ۲ دقیقه بدون باز بودن مینی‌اپ).</small><button class="btn ghost" data-a="pvCancel">'+I("undo")+'لغو و بازگشت ورودی</button></div>';
 if(m.status==="playing")return ({duel:vBombPlay,tank:vTankPlay,chess:vChessPlay})[g](st,m);
 let h=pvTop(g);
 if(m.status==="done"&&S.pvAck[g]!==m.mid){const R=m.result;const pr=Object.keys(m.prize||{}).map(c=>'<b class="pc">'+CUR_IC(c)+fa(m.prize[c])+'</b>').join(" + ");const tx=Object.keys(m.tax||{}).filter(c=>Number(m.tax[c])>0).map(c=>fa(m.tax[c])+" "+CUR_IC(c)).join(" + ");
  const ttl=R==="win"?"بردی!":R==="draw"?"مساوی؛ ورودی برگشت":R==="burn"?"ورودی هر دو سوخت":"باختی";const ic=R==="win"?"trophy":R==="draw"?"swap":R==="burn"?"flame":"x-c";
  h+='<div class="card result '+R+'"><div class="ric">'+I(ic,"xl")+'</div><b style="font-size:20px">'+ttl+'</b>'+(R==="win"&&pr?'<div class="prize">'+pr+'</div>':'')+(R==="win"&&tx?'<small class="muted" style="display:block;margin-top:6px">مالیات: '+tx+'</small>':'')+(R==="burn"?'<small class="muted" style="display:block;margin-top:6px">ربات‌ها هر دو بازیکن را نابود کردند.</small>':'')+(m.reason?'<small class="muted" style="display:block;margin-top:6px">'+(REASON[m.reason]||"")+'</small>':'')+'<button class="btn sm" style="margin-top:12px" data-a="pvAgain" data-v="'+m.mid+'">'+I("refresh")+'بازی دوباره</button></div>'}
 const bal=st.bal||{},sy=st.sys||{},pr=sy.queue_on?(st.prices||{}):{};const btns=Object.keys(pr).map(c=>{const need=c==="ton"?Math.round(parseFloat(pr[c])*1e9):Number(pr[c]);const ok=(bal[c]||0)>=need;
  return '<button class="btn full" style="margin-bottom:8px" data-a="pvJoin" data-v="'+c+'"'+(ok?"":" disabled")+'>'+CUR_IC(c)+'ورود با '+fa(pr[c])+' '+CN[c]+(ok?"":" (موجودی کم است)")+'</button>'}).join("");
 const how={duel:"بمب بگذار، از شعله‌ها فرار کن و حریف را بترکان. آیتم‌ها را جمع کن: برد انفجار، بمب اضافه، سرعت، سپر و بمب نافذ. در ثانیه‌های آخر آرنا بسته می‌شود.",tank:"هر بازیکن یک تانک با ۳ جان و یک پایگاه دارد. حریف یا پایگاهش را نابود کن؛ مراقب تانک‌های ربات باش. اگر ربات‌ها هر دو بازیکن را نابود کنند ورودی هر دو می‌سوزد.",chess:"شطرنج استاندارد؛ هر بازیکن "+fa(Math.round(st.secs/60))+" دقیقه زمان دارد (+۳ ثانیه بعد هر حرکت). رنگ‌ها تصادفی است."}[g];
 h+='<div class="card"><small class="muted" style="display:block;margin-bottom:12px">'+how+'</small>'+(sy.queue_on?(btns||'<small class="muted">هیچ ارزی برای ورود تنظیم نشده.</small>'):'<small class="muted">حریف‌یابی خودکار فعلاً خاموش است؛ با «بازی با لینک» برای دوستت بازی بساز.</small>')+'<small class="muted" style="display:block;margin-top:6px">'+I("swap")+' بازیکنی که با تون وارد می‌شود و بازیکنی که با استارز وارد می‌شود با هم بازی می‌کنند؛ برنده هر دو ارز را (منهای مالیات '+fa(st.tax)+'٪) می‌برد. مساوی = بازگشت ورودی'+(st.waiting?' · '+fa(st.waiting)+' نفر در انتظار':'')+'.</small></div>';
 return h+vLinkMake(st,g)}
function pvTop(g){const m=PV_META[g];return '<div class="flex" style="justify-content:space-between;margin:6px 0 10px"><b style="font-size:18px">'+I(m.ic)+' '+m.t+'</b><span class="brandtag">'+I("brand")+'3aghi</span></div>'}
Object.assign(ACT,{
 game:async(v)=>{pvStop();S.game=v;if(PV_GAMES.indexOf(v)>=0)S.pv[v]=null;if(v==="crash")S.fun=null;PV_KEY="";if(!S.pvl){try{S.pvl=await api("/api/mini/pvp/lobby")}catch(e){}}render();window.scrollTo(0,0)},
 pvJoin:(v,b)=>run(b,async()=>{const r=await api("/api/mini/pvp/"+S.game+"/join",{cur:v});S.pvAck[S.game]=null;pvApply(S.game,r.state);pvEnsure();pvKick()}),
 pvCancel:(v,b)=>run(b,async()=>{const r=await api("/api/mini/pvp/"+S.game+"/cancel",{});toast("لغو شد؛ ورودی برگشت");pvApply(S.game,r.state)}),
 pvAgain:(v)=>{S.pvAck[S.game]=Number(v);render()},
 pvAdm:(v,b)=>run(b,async()=>{const [g,a]=v.split(":");const body={game:g,action:a};if(a==="set"){body.price_stars=fv("pa_"+g+"_ps");body.price_ton=fv("pa_"+g+"_pt");body.tax=fv("pa_"+g+"_tax");body.secs=fv("pa_"+g+"_secs")}if(a==="toggle")body.on=!(S.pvAdm&&S.pvAdm.games[g]&&S.pvAdm.games[g].enabled);const r=await api("/api/mini/admin/pvp",body);S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("انجام شد");render()}),
 pvSys:(v,b)=>run(b,async()=>{const body={game:"sys",action:v};const A=S.pvAdm.sys;if(v==="set"){body.link_tax=fv("ps_tax");body.link_min_stars=fv("ps_ms");body.link_min_ton=fv("ps_mt")}if(v==="toggle_queue")body.on=!A.queue_on;if(v==="toggle_link")body.on=!A.link_on;const r=await api("/api/mini/admin/pvp",body);S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("انجام شد");render()}),
 pvGate:(v,b)=>run(b,async()=>{const r=await api("/api/mini/admin/pvp",{game:"gate",channels:fv("pg_ch"),tag:fv("pg_tag")});S.pvAdm=r;S.pvl=null;S._lfunh=0;toast("ذخیره شد");render()})});

/* ───── مدیریت: تب «سرگرمی» ───── */
function vFunAdmin(){LOAD.funadm();const f=S.funadm;let h='<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("burst")+' انفجار (با سکهٔ سرگرمی)</b>'+(f?pillF(f.enabled?"روشن":"خاموش",f.enabled?"on":"off"):"")+'</div>';
 if(!f)return h+skel(2)+'</div>';
 h+='<small class="muted" style="display:block;margin-bottom:10px">بازی با «سکهٔ سرگرمی» است، نه تون/استارز. رویداد را شروع کن تا همه هدیهٔ رایگان بگیرند؛ بعد از پایان، سکه‌ها را صفر و بازی را خاموش کن.</small>'+
 '<div class="row"><span>بازیکن‌ها</span><b>'+fa(f.players)+'</b></div><div class="row"><span>مجموع سکهٔ در گردش</span><b>'+fa(f.circulation)+'</b></div><div class="row"><span>هدیهٔ فعلی برای هر نفر</span><b>'+fa(f.grant)+'</b></div>'+
 '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0"><input id="fa_grant" inputmode="numeric" placeholder="هدیه برای هر نفر (سکه)" value="'+esc(f.grant||"")+'"><input id="fa_max" inputmode="numeric" placeholder="سقف شرط" value="'+esc(f.max_bet)+'"></div>'+
 '<button class="btn full" data-a="funAdm" data-v="event">'+I("gift")+'شروع رویداد و هدیه به همه</button><div class="flex" style="margin-top:8px"><button class="btn sm ghost" data-a="funAdm" data-v="toggle">'+(f.enabled?"خاموش کردن":"روشن کردن")+'</button><button class="btn sm bad" data-a="funReset">'+I("undo")+'صفر کردن همهٔ سکه‌ها</button></div></div>';return h}
let _padm=0;
function vPvpAdmin(){const A=S.pvAdm;if(!A){if(!_padm){_padm=1;api("/api/mini/admin/pvp").then(r=>{S.pvAdm=r;_padm=0;render()}).catch(()=>{_padm=0})}return '<div class="card" style="margin-top:14px">'+skel(3)+'</div>'}
 return vPvpSys(A)+PV_GAMES.map(g=>{const f=A.games[g];if(!f)return"";const m=PV_META[g];const tx=["stars","ton"].filter(c=>Number(f.tax_total[c])>0).map(c=>fa(f.tax_total[c])+" "+CUR_IC(c)).join(" + ")||"۰";const P="pa_"+g+"_";
 return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I(m.ic)+' '+m.t+'</b>'+pillF(f.enabled?"روشن":"خاموش",f.enabled?"on":"off")+'</div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">ورودی هر بازی را با هر دو ارز تنظیم کن (۰ = آن ارز غیرفعال). بازیکن تون و بازیکن استارز با هم حریف می‌شوند و برنده هر دو ارز را منهای مالیات می‌برد؛ مالیات به حساب تو می‌رود.</small>'+
 '<div class="row"><span>بازی‌های انجام‌شده</span><b>'+fa(f.matches)+'</b></div><div class="row"><span>در صف / در حال بازی</span><b>'+fa(f.waiting)+' / '+fa(f.playing)+'</b></div>'+(g==="tank"?'<div class="row"><span>سوخته (ربات‌ها بردند)</span><b>'+fa(f.burned)+'</b></div>':'')+'<div class="row"><span>مجموع مالیات دریافتی</span><b>'+tx+'</b></div>'+
 '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0"><input id="'+P+'ps" inputmode="numeric" placeholder="ورودی استارز" value="'+esc(f.price_stars)+'"><input id="'+P+'pt" inputmode="decimal" placeholder="ورودی تون (۰=غیرفعال)" value="'+esc(f.price_ton)+'"><input id="'+P+'tax" inputmode="decimal" placeholder="مالیات ٪" value="'+esc(f.tax)+'"><input id="'+P+'secs" inputmode="numeric" placeholder="'+esc(f.secs_label)+'" value="'+esc(f.secs)+'"></div>'+
 '<div class="flex"><button class="btn sm" data-a="pvAdm" data-v="'+g+':set">ذخیره</button><button class="btn sm ghost" data-a="pvAdm" data-v="'+g+':toggle">'+(f.enabled?"خاموش کردن":"روشن کردن")+'</button></div></div>'}).join("")}
function vPvpSys(A){const y=A.sys,gt=A.gate||{};const er=Object.keys(gt.errors||{});
 return '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("swap")+' حریف‌یابی عمومی و بازی با لینک</b></div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">«حریف‌یابی عمومی» همان دکمهٔ ورود با قیمت هر بازی است. «بازی با لینک»: کاربر خودش ارز و مبلغ را تعیین می‌کند و لینک می‌دهد. وقتی بازیکن کم است حریف‌یابی را خاموش و فقط لینک را روشن بگذار. مالیات و حداقل مبلغ لینک جدا از مالیات بازی‌هاست.</small>'+
 '<div class="row"><span>حریف‌یابی عمومی</span>'+pillF(y.queue_on?"روشن":"خاموش",y.queue_on?"on":"off")+'<button class="btn sm ghost" data-a="pvSys" data-v="toggle_queue">'+(y.queue_on?"خاموش":"روشن")+'</button></div>'+
 '<div class="row"><span>بازی با لینک</span>'+pillF(y.link_on?"روشن":"خاموش",y.link_on?"on":"off")+'<button class="btn sm ghost" data-a="pvSys" data-v="toggle_link">'+(y.link_on?"خاموش":"روشن")+'</button></div>'+
 '<div class="row"><span>لینک‌های باز الان</span><b>'+fa(y.links_open)+'</b></div>'+
 '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:10px 0"><input id="ps_tax" inputmode="decimal" placeholder="مالیات لینک ٪" value="'+esc(y.link_tax)+'"><input id="ps_ms" inputmode="numeric" placeholder="حداقل استارز" value="'+esc(y.link_min_stars)+'"><input id="ps_mt" inputmode="decimal" placeholder="حداقل تون" value="'+esc(y.link_min_ton)+'"></div><button class="btn sm" data-a="pvSys" data-v="set">ذخیره</button></div>'+
 '<div class="card" style="margin-top:14px"><div class="row" style="padding-top:0"><b>'+I("shield-check")+' جوین اجباری و تگ</b>'+pillF((gt.channels||gt.tag)?"فعال":"بدون شرط",(gt.channels||gt.tag)?"on":"off")+'</div>'+
 '<small class="muted" style="display:block;margin-bottom:8px">کاربر برای ورود به کل بخش سرگرمی باید عضو کانال‌ها باشد و/یا تگ را در نام یا نام‌خانوادگی اکانتش بگذارد. هر کانال در یک خط: <b dir="ltr">@channel</b> (ربات مادر باید ادمین کانال باشد). هر کدام را خالی بگذاری آن شرط اعمال نمی‌شود. مالک شرط ندارد.</small>'+
 '<textarea id="pg_ch" rows="3" dir="ltr" placeholder="@channel1&#10;@channel2" style="width:100%;margin-bottom:6px">'+esc(gt.channels||"")+'</textarea><input id="pg_tag" dir="ltr" placeholder="@mr3gi (تگ لازم در نام)" value="'+esc(gt.tag||"")+'">'+
 (er.length?note("ربات نتوانست عضویت این کانال‌ها را بررسی کند (باید ادمین باشد)؛ فعلاً برای آن‌ها شرط اعمال نمی‌شود: "+er.map(esc).join("، "),1):"")+'<button class="btn sm" style="margin-top:8px" data-a="pvGate">ذخیره</button></div>'}
function vAdminFun(){return hero("سرگرمی","روشن/خاموش، قیمت ورودی (تون و استارز) و مالیات هر بازی",false,"gamepad")+vPvpAdmin()+vPvpAi()+vFunAdmin()}
load();pvBoot();if(!window.__bbTicker){window.__bbTicker=1;setInterval(()=>{if(S.tab==="home"&&S.billboards&&S.billboards.items&&S.billboards.items.length>1){S.bbIndex=(S.bbIndex+1)%S.billboards.items.length;const el=$("#billboardSlot");if(el){const x=S.billboards.items[S.bbIndex];el.innerHTML='<a href="'+esc(x.target_url)+'" target="_blank" rel="noopener" class="card" style="display:block;padding:0;overflow:hidden"><img src="'+esc(x.image_url)+'" style="width:100%;aspect-ratio:16/5;object-fit:cover"><div style="padding:6px 12px">'+esc(x.title||"تبلیغ")+"</div></a>";const c=$("#bbCounter");if(c)c.textContent=(S.bbIndex+1)+" / "+S.billboards.items.length}}},5000)}
</script></body></html>"""

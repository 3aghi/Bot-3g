// PVP Mini App API wrappers; game actions bypass wallet 40/min limiter and use 40/10s game limiter.
import { guard,err,ownerOnly } from './guard.js';
import { checkGate } from './fun_admin.js';
import * as P from './pvp_engine.js';
import { adminGet,adminPost,adminAiGet,adminAiPost } from './pvp_admin.js';
async function auth(ctx,write=false,allowBlocked=false){const {u,uid}=await guard(ctx,false);const g=await checkGate(uid,u);if(!g.ok&&!allowBlocked)err('برای ورود به سرگرمی: '+[g.channels?.some(x=>!x.joined)?'عضو کانال‌های اجباری شو':'',g.tag&&!g.tag_ok?'تگ '+g.tag+' را در نام اکانتت بگذار':''].filter(Boolean).join(' و ')+'.',403);if(write)await P.rateLimit(uid);return {u,uid,gate:g};}
export async function pvpLobbyRoute(ctx){const {uid,gate}=await auth(ctx,false,true);return {...await P.pvpLobby(uid),gate};}
export async function pvpStateRoute(ctx,_q,_b,params){const {uid}=await auth(ctx);try{return await P.state(uid,String(params.game||''));}catch(e){err(e.message);}}
export async function pvpJoinRoute(ctx,_q,b,params){const {u,uid}=await auth(ctx,true);try{const game=String(params.game||'');const result=await P.join(uid,u.first_name||u.username,game,String(b.cur||''));return {...result,state:await P.state(uid,game)};}catch(e){err(e.message);}}
export async function pvpActRoute(ctx,_q,b,params){const {uid}=await auth(ctx,true);try{const result=await P.act(uid,b||{});const game=String(params.game||'');return {...result,state:await P.state(uid,game)};}catch(e){err(e.message);}}
export async function pvpCancelRoute(ctx,_q,_b,params){const {uid}=await auth(ctx,true);try{const result=await P.cancel(uid);const game=String(params.game||'');return {...result,state:await P.state(uid,game)};}catch(e){err(e.message);}}
export async function pvpLinkCreateRoute(ctx,_q,b,params){const {u,uid}=await auth(ctx,true);try{const game=String(params.game||'');const result=await P.createLink(uid,u.first_name||u.username,game,String(b.cur||''),b.amount);return {...result,state:await P.state(uid,game)};}catch(e){err(e.message);}}
export async function pvpLinkInfoRoute(ctx,_q,_b,params){const {uid}=await auth(ctx);const x=await P.linkInfo(String(params.code||''));if(!x)err('این لینک بازی معتبر نیست.',404);return x;}
export async function pvpLinkJoinRoute(ctx,_q,_b,params){const {u,uid}=await auth(ctx,true);try{const result=await P.joinLink(uid,u.first_name||u.username,String(params.code||''));return {...result,state:await P.state(uid,String(result.game||''))};}catch(e){err(e.message);}}

export async function pvpAdminGet(ctx){const {uid}=await guard(ctx);ownerOnly(uid);return adminGet();}
export async function pvpAdminPost(ctx,_q,b){const {uid}=await guard(ctx,true);ownerOnly(uid);try{return {ok:true,...await adminPost(uid,b||{})};}catch(e){err(e.message);}}
export async function pvpAiGet(ctx){const {uid}=await guard(ctx);ownerOnly(uid);return adminAiGet();}
export async function pvpAiPost(ctx,_q,b){const {uid}=await guard(ctx,true);ownerOnly(uid);try{return await adminAiPost(uid,b||{});}catch(e){err(e.message);}}

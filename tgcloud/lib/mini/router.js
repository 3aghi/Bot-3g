// مسیریاب مینی‌اپ: رابط v32 همان مسیرهای /api/mini/... را صدا می‌زند؛ این‌جا به توابع Serverless نگاشت می‌شوند.
import { err, guard } from './guard.js';
import * as WR from './wallet_routes.js';
import * as FA from './fun_admin.js';
import * as PA from './pvp_routes.js';
import * as BR from './build_routes.js';
import * as MB from './bot_routes.js';
import * as IR from './income_routes.js';
import * as WD from './wide_routes.js';
import * as RX from './react_routes.js';
import * as LDR from './linkdoni_routes.js';
import * as USR from './users_routes.js';
import * as PR from './pricing_routes.js';
import * as RR from './report_routes.js';
import * as BB from './billboard_routes.js';
import * as GF from '../gifts.js';
import * as SH from './shop_routes.js';
import * as WH from './wheel_routes.js';
import * as NOTICES from '../notices.js';
import { ownerOnly } from './guard.js';
import { settleDue } from './stake_routes.js';
const NT = {
  async noticeGet(ctx) { const { uid } = await guard(ctx); ownerOnly(uid); try { await settleDue(uid, 5); } catch { /* اختیاری */ } return { items: await NOTICES.listNotices() }; },
  async noticePost(ctx, _q, b) { const { uid } = await guard(ctx, true); ownerOnly(uid); if (String(b?.action) !== 'clear') err('عمل نامعتبر.'); await NOTICES.clearNotices(); return { items: [] }; }
};
import * as TK from './task_routes.js';
import * as BO from './boost_routes.js';
import * as AP from './apicreds_routes.js';
import * as AIR from './ai_routes.js';
import * as SK from './stake_routes.js';
import * as GT from './gate_routes.js';
import * as AS from './admin_settings_routes.js';

// [method, pattern, handler]. بخش‌های منتقل‌نشده صریحاً NOT_PORTED برمی‌گردانند (نه داده‌ی جعلی).
const ROUTES = [
  ['GET', '/api/mini/me', WR.me],
  ['GET', '/api/mini/gate', GT.gateStatus],
  ['GET', '/api/mini/gate/captcha', GT.gateCaptcha],
  ['POST', '/api/mini/gate/answer', GT.gateAnswer],
  ['GET', '/api/mini/overview', MB.overview],
  ['GET', '/api/mini/bots', MB.bots],
  ['GET', '/api/mini/admin/tg', MB.tgList],
  ['POST', '/api/mini/admin/tg', MB.tgAction],
  ['GET', '/api/mini/income', IR.income],
  ['GET', '/api/mini/checks', GT.checksGet],
  ['POST', '/api/mini/checks/create', GT.checkCreate],
  ['POST', '/api/mini/checks/claim', GT.checkClaim],
  ['POST', '/api/mini/checks/cancel', GT.checkCancel],
  ['POST', '/api/mini/checks/verify', GT.checkVerify],
  ['POST', '/api/mini/checks/link', GT.checkLink],
  ['POST', '/api/mini/checks/ticket', GT.checkTicket],
  ['GET', '/api/mini/checks/pending', GT.checkPending],
  ['POST', '/api/mini/ticket', GT.ticketSend],
  ['GET', '/api/mini/stake', SK.stakeGet],
  ['POST', '/api/mini/stake/open', SK.stakeOpen],
  ['POST', '/api/mini/stake/claim', SK.stakeClaim],
  ['GET', '/api/mini/admin/stake', SK.stakeAdminGet],
  ['POST', '/api/mini/admin/stake', SK.stakeAdminPost],
  ['GET', '/api/mini/wide', WD.wideGet],
  ['GET', '/api/mini/react', RX.reactGet],
  ['POST', '/api/mini/admin/user/find', USR.userFind],
  ['POST', '/api/mini/admin/user/adjust', USR.userAdjust],
  ['GET', '/api/mini/linkdoni', LDR.ldGet],
  ['POST', '/api/mini/linkdoni/register', LDR.ldRegister],
  ['GET', '/api/mini/admin/linkdoni', LDR.ldAdminGet],
  ['POST', '/api/mini/admin/linkdoni', LDR.ldAdminSave],
  ['POST', '/api/mini/admin/linkdoni/emojitest', LDR.ldEmojiTest],
  ['POST', '/api/mini/react/probe', RX.reactProbe],
  ['POST', '/api/mini/react/order', RX.reactOrder],
  ['POST', '/api/mini/wide/link', WD.wideLink],
  ['POST', '/api/mini/wide/claim', WD.wideClaim],
  ['POST', '/api/mini/wide/order', WD.wideOrder],
  ['GET', '/api/mini/boost', BO.boostGet],
  ['POST', '/api/mini/boost/order', BO.boostOrder],
  ['POST', '/api/mini/boost/cancel', BO.boostCancel],
  ['POST', '/api/mini/boost/claim', BO.boostClaim],
  ['GET', '/api/mini/admin/boost', BO.boostAdminGet],
  ['POST', '/api/mini/admin/boost', BO.boostAdminPost],
  ['GET', '/api/mini/tasks', TK.tasksGet],
  ['POST', '/api/mini/tasks/open', TK.taskOpen],
  ['POST', '/api/mini/tasks/claim', TK.taskClaim],
  ['GET', '/api/mini/g3', TK.g3Get],
  ['POST', '/api/mini/g3/claim', TK.g3Claim],
  ['GET', '/api/mini/admin/g3', TK.g3AdminGet],
  ['POST', '/api/mini/admin/g3', TK.g3AdminPost],
  ['GET', '/api/mini/admin/tasks', TK.taskAdminGet],
  ['POST', '/api/mini/admin/tasks', TK.taskAdminPost],
  ['GET', '/api/mini/wheel', WH.wheelGet],
  ['POST', '/api/mini/wheel/spin', WH.wheelSpin],
  ['POST', '/api/mini/wheel/shared', WH.wheelShared],
  ['POST', '/api/mini/wheel/share', WH.wheelShareMsg],
  ['POST', '/api/mini/wheel/use', WH.wheelUse],
  ['GET', '/api/mini/admin/notices', NT.noticeGet],
  ['POST', '/api/mini/admin/notices', NT.noticePost],
  ['GET', '/api/mini/admin/wheel', WH.wheelAdminGet],
  ['POST', '/api/mini/admin/wheel', WH.wheelAdminPost],
  ['GET', '/api/mini/market', SH.marketGet],
  ['POST', '/api/mini/market/buy', SH.marketBuy],
  ['GET', '/api/mini/admin/market', SH.adminMarketGet],
  ['POST', '/api/mini/admin/market/product', SH.adminProduct],
  ['POST', '/api/mini/admin/market/uploader-wide', SH.adminUploaderWide],
  ['POST', '/api/mini/admin/market/uploader-config', SH.adminUploaderConfig],
  ['POST', '/api/mini/admin/market/selfgrid', SH.adminSelfGrid],
  ['POST', '/api/mini/admin/market/stickergrid', SH.adminStickerGrid],
  ['POST', '/api/mini/admin/market/selfon', SH.adminSelfOn],
  ['GET', '/api/mini/admin/settings', AS.settingsGet],
  ['POST', '/api/mini/admin/settings', AS.settingsSet],
  ['GET', '/api/mini/admin/gate', AS.gateAdmGet],
  ['POST', '/api/mini/admin/gate', AS.gateAdmSet],
  ['POST', '/api/mini/admin/gate/channel', AS.gateAdmChannel],
  ['POST', '/api/mini/admin/market/daysgrid', SH.adminDaysGrid],
  ['POST', '/api/mini/admin/market/window', SH.adminWindow],
  ['POST', '/api/mini/admin/market/seed', SH.adminSeed],
  ['POST', '/api/mini/admin/market/order/:oid', SH.adminOrderDecide],
  ['GET', '/api/mini/admin/orders', SH.adminOrders],
  ['GET', '/api/mini/gifts', GF.giftsGet],
  ['POST', '/api/mini/gifts', GF.giftsPost],
  ['POST', '/api/mini/admin/gifts', GF.giftsAdmin],
  ['GET', '/api/mini/billboards', BB.billboardPublic],
  ['POST', '/api/mini/billboards/rent', BB.billboardRent],
  ['GET', '/api/mini/admin/billboards', BB.billboardAdminGet],
  ['POST', '/api/mini/admin/billboards', BB.billboardAdminPost],
  ['GET', '/api/mini/bots/:bot_id', MB.botDetail],
  ['POST', '/api/mini/bots/:bot_id/action', MB.botAction],
  ['POST', '/api/mini/bots/:bot_id/renew', MB.botRenew],
  ['POST', '/api/mini/bots/:bot_id/upgrade', MB.botUpgrade],
  ['POST', '/api/mini/bots/:bot_id/account', MB.botAccount],
  ['POST', '/api/mini/support', AIR.supportChat],
  ['GET', '/api/mini/admin/ai', AIR.aiGet],
  ['POST', '/api/mini/admin/ai', AIR.aiPost],
  ['POST', '/api/mini/apicreds/send', AP.apiCredsSend],
  ['POST', '/api/mini/apicreds/verify', AP.apiCredsVerify],
  ['POST', '/api/mini/apicreds/create', AP.apiCredsCreate],
  ['GET', '/api/mini/admin/apicreds', AP.apiSharedGet],
  ['POST', '/api/mini/admin/apicreds', AP.apiSharedPost],
  ['GET', '/api/mini/wallet', WR.walletGet],
  ['POST', '/api/mini/wallet/address', WR.walletAddress],
  ['POST', '/api/mini/transfer', WR.transfer],
  ['POST', '/api/mini/deposit/stars', WR.depositStars],
  ['POST', '/api/mini/deposit/check', WR.depositCheck],
  ['POST', '/api/mini/deposit/intent', WR.depositIntent],
  ['POST', '/api/mini/deposit/chain', WR.chainIntent],
  ['POST', '/api/mini/withdraw', WR.withdraw],
  ['POST', '/api/mini/convert', WR.convert],
  ['GET', '/api/mini/rates', WR.rates],
  ['GET', '/api/mini/admin', WR.adminGet],
  ['POST', '/api/mini/admin/hold', WR.adminHold],
  ['POST', '/api/mini/admin/wallet', WR.adminWalletCfg],
  ['POST', '/api/mini/admin/withdraw/:wid', WR.adminDecide],
  ['POST', '/api/mini/admin/import', WR.adminImport],
  ['GET', '/api/mini/fun/state', FA.funStateRoute],
  ['POST', '/api/mini/fun/bet', FA.funBetRoute],
  ['POST', '/api/mini/fun/next', FA.funNextRoute],
  ['POST', '/api/mini/fun/cashout', FA.funCashRoute],
  ['GET', '/api/mini/admin/fun', FA.adminGet],
  ['POST', '/api/mini/admin/fun', FA.adminPost],
  ['GET', '/api/mini/pvp/lobby', PA.pvpLobbyRoute],
  ['GET', '/api/mini/pvp/:game/state', PA.pvpStateRoute],
  ['POST', '/api/mini/pvp/:game/join', PA.pvpJoinRoute],
  ['POST', '/api/mini/pvp/:game/act', PA.pvpActRoute],
  ['POST', '/api/mini/pvp/:game/cancel', PA.pvpCancelRoute],
  ['POST', '/api/mini/pvp/:game/link', PA.pvpLinkCreateRoute],
  ['GET', '/api/mini/pvp/link/:code', PA.pvpLinkInfoRoute],
  ['POST', '/api/mini/pvp/link/:code/join', PA.pvpLinkJoinRoute],
  ['GET', '/api/mini/admin/pvp', PA.pvpAdminGet],
  ['POST', '/api/mini/admin/pvp', PA.pvpAdminPost],
  ['GET', '/api/mini/admin/pvp/ai', PA.pvpAiGet],
  ['POST', '/api/mini/admin/pvp/ai', PA.pvpAiPost],
  ['GET', '/api/mini/build/kinds', MB.kinds],
  ['POST', '/api/mini/build/quote', BR.quotePost],
  ['POST', '/api/mini/build/token', MB.buildToken],
  ['POST', '/api/mini/build/create', MB.buildCreate],
  ['POST', '/api/mini/build/managed', MB.buildManaged],
  ['GET', '/api/mini/admin/report', RR.report],
  ['GET', '/api/mini/admin/finance', RR.finance],
  ['GET', '/api/mini/admin/reqstats', RR.reqStats],
  ['GET', '/api/mini/admin/node', RR.nodeInfo],
  ['POST', '/api/mini/admin/node', RR.nodeAct],
  ['POST', '/api/mini/admin/restore', RR.restoreChunk],
  ['POST', '/api/mini/admin/keys', RR.keysExport],
  ['POST', '/api/mini/admin/reset', RR.wipeAll],
  ['POST', '/api/mini/lang', RR.langSave],
  ['POST', '/api/mini/admin/theme', RR.themeSave],
  ['GET', '/api/mini/admin/pricing', PR.pricingGet],
  ['POST', '/api/mini/admin/pricing', PR.pricingPost],
  ['GET', '/api/mini/admin/coupons', BR.couponsGet],
  ['POST', '/api/mini/admin/coupon', BR.couponPost]
];
const compiled = ROUTES.map(([m, p, h]) => ({ m, h, names: [...p.matchAll(/:(\w+)/g)].map(x => x[1]), re: new RegExp('^' + p.replace(/:\w+/g, '([^/]+)') + '$') }));

export async function dispatch(ctx, method, path, query, body) {
  for (const r of compiled) {
    if (r.m !== method) continue;
    const m = r.re.exec(path);
    if (!m) continue;
    const params = Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
    await GT.enforce(ctx, path);
    return r.h(ctx, query || {}, body && typeof body === 'object' ? body : {}, params);
  }
  err('این بخش هنوز آماده نیست و به نسخهٔ Serverless منتقل نشده است.', 501);
}

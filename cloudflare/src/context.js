// زمینهٔ هر درخواست (کدام ربات، کدام دیتابیس). با AsyncLocalStorage تا ربات‌های هم‌زمان قاطی نشوند.
import { AsyncLocalStorage } from 'node:async_hooks';
export const als = new AsyncLocalStorage();
export const current = () => { const s = als.getStore(); if (!s) throw new Error('no bot context'); return s; };
globalThis.__saghiOwnerId = () => als.getStore()?.ownerId;
globalThis.__saghiHost = () => als.getStore()?.host || null;
globalThis.__saghiGj = uid => als.getStore()?.gj?.(uid) ?? null;
globalThis.__saghiTier = () => als.getStore()?.tier;
globalThis.__saghiRx = () => als.getStore()?.rx || null;
// فقط ربات‌های سلف‌سازِ ساختهٔ مالک اصلی کارخانه (برای فهرست اکانت‌ها و کد ورود)
globalThis.__saghiFactory = () => !!als.getStore()?.factory;
// موتور مستقل هر اکانتِ شماره‌ای: DO جدا با شمارهٔ aid (0 = ربات اصلی)؛ me = آیدی تلگرام خودِ اکانت؛ subApi = مدیریت موتورها از ربات اصلی
globalThis.__saghiSub = () => als.getStore()?.sub || 0;
globalThis.__saghiMe = () => als.getStore()?.acctMe || 0;
globalThis.__saghiSubApi = () => als.getStore()?.subApi || null;
globalThis.__saghiAd = () => als.getStore()?.ad?.() ?? null;

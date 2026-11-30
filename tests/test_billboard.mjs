import assert from 'node:assert/strict';
import { rmSync, existsSync } from 'node:fs';
import { openDb } from './mock-sdk.mjs';
import * as W from '../tgcloud/lib/wallet/core.js';

const path='/tmp/saghi-mini-billboards.db';
for(const s of ['', '-wal','-shm'])if(existsSync(path+s))rmSync(path+s);
openDb(path);
const mini=(await import('../tgcloud/endpoints/mini.js')).default;
const OWNER=7535343420, USER=44444444;
const ctx=id=>({initData:{user:{id,first_name:'Test'}}});
const call=(id,m,p,b)=>mini({m,p,b},ctx(id));
await W.ensureUser(OWNER);await W.ensureUser(USER);
await W.deposit(USER,'stars',100,'billboard-seed');

await call(OWNER,'POST','/api/mini/admin/billboards',{action:'prices',prices:[{days:1,stars:'5',ton:'0'},{days:7,stars:'20',ton:'0'},{days:30,stars:'50',ton:'0'},{days:90,stars:'100',ton:'0'}]});
await call(OWNER,'POST','/api/mini/admin/billboards',{action:'save',title:'Owner banner',image_url:'https://cdn.example.com/owner.jpg',target_url:'https://t.me/demo'});
let list=await call(USER,'GET','/api/mini/billboards');
assert.equal(list.items.length,1);assert.equal(list.items[0].title,'Owner banner');
const beforeUser=await W.balance(USER,'stars'),beforeOwner=await W.balance(OWNER,'stars');
const paid=await call(USER,'POST','/api/mini/billboards/rent',{title:'User ad',image_url:'https://cdn.example.com/user.webp',target_url:'https://t.me/userchannel',days:1,cur:'stars'});
assert.equal(paid.ok,true);
assert.equal(await W.balance(USER,'stars'),beforeUser-5);
assert.equal(await W.balance(OWNER,'stars'),beforeOwner+5);
list=await call(USER,'GET','/api/mini/billboards');
assert.equal(list.items.length,2);assert.ok(list.items.some(x=>x.title==='User ad'&&x.kind==='rental'));
await call(OWNER,'POST','/api/mini/admin/billboards',{action:'market_toggle',on:false});
await assert.rejects(()=>call(USER,'POST','/api/mini/billboards/rent',{title:'Nope',image_url:'https://cdn.example.com/no.jpg',target_url:'https://t.me/no',days:1,cur:'stars'}),/غیرفعال/);
console.log('Billboard owner controls, public display, rental charge, owner credit and market toggle OK');

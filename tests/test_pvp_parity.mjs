// Deep gameplay regressions translated from legacy-v32/tests/offline_test_pvp.py.
import assert from 'node:assert/strict';
import {BombGame,GW,GH,FUSE} from '../tgcloud/lib/mini/pvp_bomb.js';
import {TankGame,W,H,BASE,SURVIVE,BOT_MAX_ALIVE} from '../tgcloud/lib/mini/pvp_tank.js';
import {ChessGame,Position,idx} from '../tgcloud/lib/mini/pvp_chess.js';

// Bomb: symmetric/safe map, tap queue, continuous input, bomb placement and real elimination.
for(let seed=0;seed<20;seed++){
 const g=new BombGame(0,150,String(seed));
 for(let y=0;y<GH;y++)for(let x=0;x<GW;x++)assert.equal(g.tiles[y][x],g.tiles[GH-1-y][GW-1-x]);
 for(const [x,y] of [[1,1],[2,1],[1,2],[GW-2,GH-2],[GW-3,GH-2],[GW-2,GH-3]])assert.equal(g.tiles[y][x],0);
}
{
 const g=new BombGame(100,150,'tap');
 for(let x=2;x<=6;x++)g.tiles[1][x]=0;
 g.act(0,{st:[[1,'right']],seq:1,dir:''},100);g.stepTo(101);
 assert.equal(g.p[0].x,2,'one tap moves exactly one tile');
 g.act(0,{st:[[1,'right'],[2,'right']],seq:2,dir:''},101);g.stepTo(102);
 assert.equal(g.p[0].x,3,'replayed tap sequence is ignored');
 g.act(0,{dir:'right',seq:3},102);g.stepTo(102.5);assert.ok(g.p[0].x>=5,'held direction keeps moving');
 g.act(0,{dir:'',seq:4},102.5);const x=g.p[0].x;g.act(0,{dir:'left',seq:2},102.6);g.stepTo(103.5);
 assert.equal(g.p[0].x,x,'stale direction packet cannot reverse movement');
}
{
 const g=new BombGame(0,150,'kill');g.p[1].x=2;g.p[1].y=1;g.tiles[1][2]=0;for(let y=2;y<=5;y++)g.tiles[y][1]=0;
 g.act(0,{bomb:true,bx:1,by:1},0.05);assert.equal(g.bombs.length,1);
 g.act(0,{dir:'down',seq:1},0.1);g.stepTo(0.9);assert.ok(g.p[0].y>1);
 g.stepTo(FUSE+0.5,1000);assert.equal(g.over,true);assert.equal(g.winner,0);assert.equal(g.reason,'kill');
}
{
 const g=new BombGame(0,150,'items');g.items={'2,1':'f','3,1':'b','4,1':'s','5,1':'h','6,1':'p'};
 for(let x=2;x<=6;x++)g.tiles[1][x]=0;
 g.act(0,{dir:'right',seq:1},0);g.stepTo(2.2,1000);
 assert.equal(g.p[0].rng,2);assert.equal(g.p[0].maxb,2);assert.equal(g.p[0].spd,1);
 assert.ok(g.p[0].shield>g.t);assert.equal(g.p[0].pierce,1);
}
{
 const g=new BombGame(0,30,'timeout');g.sd_start=1000;g.stepTo(31,1000);assert.equal(g.over,true);assert.equal(g.reason,'timeout');
}

// Tank: map, bot spawn cap, elimination, timeout scoring and JSON recovery.
{
 const g=new TankGame(0,150,'map');
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)assert.equal(g.tiles[y][x],g.tiles[H-1-y][W-1-x]);
 g.stepTo(40,1000);assert.ok(g.bots.length>0);assert.ok(g.bots.length<=BOT_MAX_ALIVE);
 const restored=TankGame.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
 assert.deepEqual(restored.snapshot(0,40),g.snapshot(0,40));
}
{
 const g=new TankGame(0,150,'base');
 for(let n=0;n<3;n++)g._hitBase(1,0);
 assert.equal(g.over,true);assert.equal(g.winner,0);assert.equal(g.reason,'kill');
}
{
 const g=new TankGame(0,30,'timeout');g.spawned=16;g.base[0]=3;g.base[1]=2;g.stepTo(31,1000);
 assert.equal(g.over,true);assert.equal(g.winner,0);assert.equal(g.reason,'timeout');
 const d=new TankGame(0,30,'draw');d.spawned=16;d.stepTo(31,1000);assert.equal(d.winner,-1);
}
{
 const g=new TankGame(0,150,'burn');g._hitBase(0,'bot');g._hitBase(0,'bot');g._hitBase(0,'bot');
 assert.equal(g.over,false);assert.ok(g.cap_at!==null);
 g._hitBase(1,'bot');g._hitBase(1,'bot');g._hitBase(1,'bot');
 assert.equal(g.over,true);assert.equal(g.winner,2);assert.equal(g.reason,'bots');
}

// Chess: legal rules, mate, clock, castling, en-passant, promotion, repetition and draw.
{
 const g=new ChessGame(0,600),moves=['f2f3','e7e5','g2g4','d8h4'];let t=0;
 for(const move of moves){t++;g.act(g.side(),{move},t);}
 assert.equal(g.over,true);assert.equal(g.winner,1);assert.equal(g.reason,'mate');
 assert.throws(()=>new ChessGame(0,600).act(0,{move:'e2e5'},1),/قانونی نیست/);
 const wrong=new ChessGame(0,600);assert.throws(()=>wrong.act(1,{move:'e7e5'},1),/نوبت تو نیست/);
}
{
 const g=new ChessGame(0,600);let t=0;
 for(const m of ['e2e4','a7a6','g1f3','a6a5','f1c4','a5a4','e1g1'])g.act(g.side(),{move:m},++t);
 assert.equal(g.pos.b[idx('g1')],'K');assert.equal(g.pos.b[idx('f1')],'R');
 const ep=new ChessGame(0,600);t=0;
 for(const m of ['e2e4','a7a6','e4e5','d7d5','e5d6'])ep.act(ep.side(),{move:m},++t);
 assert.equal(ep.pos.b[idx('d6')],'P');assert.equal(ep.pos.b[idx('d5')],'.');
 const promo=new ChessGame(0,600),p=promo.pos;p.b=Array(64).fill('.');p.b[idx('a1')]='K';p.b[idx('h8')]='k';p.b[idx('a7')]='P';p.turn='w';p.castle.clear();p.ep=null;p.rep.clear();p._count();promo._legal=null;
 promo.act(0,{move:'a7a8n'},1);assert.equal(promo.pos.b[idx('a8')],'N');
}
{
 const g=new ChessGame(0,10);g.stepTo(11);assert.equal(g.over,true);assert.equal(g.winner,1);assert.equal(g.reason,'time');
 const d=new ChessGame(0,600);d.act(0,{draw:'offer'},1);assert.throws(()=>d.act(0,{draw:'accept'},1.2),/پیشنهاد مساوی/);d.act(1,{draw:'accept'},1.5);assert.equal(d.over,true);assert.equal(d.winner,-1);assert.equal(d.reason,'agreed');
 const rep=new ChessGame(0,600);let t=0;for(const m of ['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8'])rep.act(rep.side(),{move:m},++t);assert.equal(rep.over,true);assert.equal(rep.reason,'repeat');
}
{
 const p=new Position();p.b=Array(64).fill('.');p.b[4]='k';p.b[60]='K';p.b[idx('c3')]='N';p.castle.clear();p.rep.clear();p._count();assert.equal(p.insufficient(),true);
}
console.log('PVP parity gameplay: bomb, tank and chess mechanics, match endings, recovery and legal rules OK');

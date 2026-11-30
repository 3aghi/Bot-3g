// JavaScript port of legacy-v32/pvp_chess.py — full legal move rules and server-authoritative clocks.
export const INC=3,KN=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]],KG=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]],BD=[[-1,-1],[-1,1],[1,-1],[1,1]],RD=[[-1,0],[1,0],[0,-1],[0,1]];
export const sq=i=>'abcdefgh'[i%8]+String(8-Math.floor(i/8));
export function idx(s){if(!/^[a-h][1-8]$/.test(String(s)))throw new Error('square');return (8-Number(s[1]))*8+'abcdefgh'.indexOf(s[0]);}
const white=p=>p!=='.'&&p===p.toUpperCase();
export class Position{
 constructor(){this.b=[];for(const row of 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'.split('/'))for(const ch of row)this.b.push(...(ch>='1'&&ch<='8'?Array(Number(ch)).fill('.'):ch));this.turn='w';this.castle=new Set('KQkq');this.ep=null;this.half=0;this.full=1;this.rep=new Map();this._count();}
 key(){return this.b.join('')+'|'+this.turn+'|'+[...this.castle].sort().join('')+'|'+(this.ep??'-');}
 _count(){const k=this.key();this.rep.set(k,(this.rep.get(k)||0)+1);}
 copyBoard(){return [...this.b];}
 attacked(s,byWhite){const b=this.b,r=Math.floor(s/8),c=s%8,pw=byWhite?'P':'p',pr=r+(byWhite?1:-1);
  for(const dc of [-1,1])if(pr>=0&&pr<8&&c+dc>=0&&c+dc<8&&b[pr*8+c+dc]===pw)return true;
  const nn=byWhite?'N':'n';for(const [dr,dc] of KN){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&b[rr*8+cc]===nn)return true;}
  const kk=byWhite?'K':'k';for(const [dr,dc] of KG){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&b[rr*8+cc]===kk)return true;}
  const bq=byWhite?['B','Q']:['b','q'],rq=byWhite?['R','Q']:['r','q'];
  for(const [dirs,pcs] of [[BD,bq],[RD,rq]])for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const p=b[rr*8+cc];if(p!=='.'){if(pcs.includes(p))return true;break;}rr+=dr;cc+=dc;}}
  return false;
 }
 kingSq(w){const i=this.b.indexOf(w?'K':'k');if(i<0)throw new Error('king missing');return i;}
 inCheck(w=this.turn==='w'){return this.attacked(this.kingSq(w),!w);}
 pseudo(){const out=[],b=this.b,w=this.turn==='w';for(let s=0;s<64;s++){const p=b[s];if(p==='.'||white(p)!==w)continue;const r=Math.floor(s/8),c=s%8,t=p.toUpperCase();
  if(t==='P'){const d=w?-1:1,start=w?6:1,last=w?0:7,r1=r+d;if(r1>=0&&r1<8&&b[r1*8+c]==='.'){this._pm(out,s,r1*8+c,r1===last);if(r===start&&b[(r+2*d)*8+c]==='.')out.push([s,(r+2*d)*8+c,null]);}
   for(const dc of [-1,1]){const cc=c+dc;if(r1>=0&&r1<8&&cc>=0&&cc<8){const to=r1*8+cc,q=b[to];if(q!=='.'&&white(q)!==w)this._pm(out,s,to,r1===last);else if(to===this.ep)out.push([s,to,null]);}}
  }else if(t==='N'||t==='K'){for(const [dr,dc] of (t==='N'?KN:KG)){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8){const q=b[rr*8+cc];if(q==='.'||white(q)!==w)out.push([s,rr*8+cc,null]);}}if(t==='K')this._castle(out,s,w);
  }else{const dirs=t==='B'?BD:t==='R'?RD:[...BD,...RD];for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const q=b[rr*8+cc];if(q==='.')out.push([s,rr*8+cc,null]);else{if(white(q)!==w)out.push([s,rr*8+cc,null]);break;}rr+=dr;cc+=dc;}}}
 }return out;}
 _pm(out,s,to,promo){if(promo)for(const pc of 'qrbn')out.push([s,to,pc]);else out.push([s,to,null]);}
 _castle(out,s,w){const b=this.b,row=w?7:0;if(s!==row*8+4||this.inCheck(w))return;const k=w?'K':'k',q=w?'Q':'q',rook=w?'R':'r';
  if(this.castle.has(k)&&b[row*8+5]==='.'&&b[row*8+6]==='.'&&b[row*8+7]===rook&&!this.attacked(row*8+5,!w)&&!this.attacked(row*8+6,!w))out.push([s,row*8+6,null]);
  if(this.castle.has(q)&&b[row*8+3]==='.'&&b[row*8+2]==='.'&&b[row*8+1]==='.'&&b[row*8]===rook&&!this.attacked(row*8+3,!w)&&!this.attacked(row*8+2,!w))out.push([s,row*8+2,null]);
 }
 apply(m){const [s,to,promo]=m,b=this.b,p=b[s],w=white(p),cap=b[to],saved=[this.turn,new Set(this.castle),this.ep,this.half,this.full];let epSq=null,epP=null;
  if(p.toUpperCase()==='P'&&to===this.ep&&cap==='.'){epSq=to+(w?8:-8);epP=b[epSq];b[epSq]='.';}
  b[to]=promo?(w?promo.toUpperCase():promo):p;b[s]='.';let rook=null;
  if(p.toUpperCase()==='K'&&Math.abs(to-s)===2){const row=Math.floor(s/8)*8;rook=to>s?[row+7,row+5]:[row,row+3];b[rook[1]]=b[rook[0]];b[rook[0]]='.';}
  if(p==='K'){this.castle.delete('K');this.castle.delete('Q');}else if(p==='k'){this.castle.delete('k');this.castle.delete('q');}
  for(const [sq0,flag] of [[63,'K'],[56,'Q'],[7,'k'],[0,'q']])if(s===sq0||to===sq0)this.castle.delete(flag);
  this.ep=p.toUpperCase()==='P'&&Math.abs(to-s)===16?(s+to)/2:null;
  this.half=(p.toUpperCase()==='P'||cap!=='.'||epSq!==null)?0:this.half+1;if(this.turn==='b')this.full++;this.turn=this.turn==='w'?'b':'w';
  return {m,cap,saved,epSq,epP,rook};
 }
 undo(u){const {m,cap,saved,epSq,epP,rook}=u,[s,to,promo]=m,b=this.b;let p=b[to];if(promo)p=white(p)?'P':'p';b[s]=p;b[to]=cap;if(epSq!==null)b[epSq]=epP;if(rook){b[rook[0]]=b[rook[1]];b[rook[1]]='.';}[this.turn,this.castle,this.ep,this.half,this.full]=saved;}
 legal(){const out=[],w=this.turn==='w';for(const m of this.pseudo()){const u=this.apply(m),ok=!this.attacked(this.kingSq(w),!w);this.undo(u);if(ok)out.push(m);}return out;}
 insufficient(){const pcs=this.b.filter(p=>!['.','K','k'].includes(p));if(!pcs.length)return true;if(pcs.length===1&&'NB'.includes(pcs[0].toUpperCase()))return true;if(pcs.length===2&&pcs.every(p=>p.toUpperCase()==='B')){const bs=this.b.map((p,i)=>p.toUpperCase()==='B'?i:-1).filter(i=>i>=0);return (Math.floor(bs[0]/8)+bs[0]%8)%2===(Math.floor(bs[1]/8)+bs[1]%8)%2;}return false;}
 toJSON(){return {b:this.b,turn:this.turn,castle:[...this.castle],ep:this.ep,half:this.half,full:this.full,rep:[...this.rep]};}
 static fromJSON(s){const p=Object.create(Position.prototype);p.b=[...s.b];p.turn=s.turn;p.castle=new Set(s.castle);p.ep=s.ep;p.half=s.half;p.full=s.full;p.rep=new Map(s.rep||[]);return p;}
}
export class ChessGame{
 constructor(t0,secs=600,seed=null){this.t0=this.t=t0;this.pos=new Position();this.clock=[Number(secs),Number(secs)];this.turn_t=t0;this.over=false;this.winner=null;this.reason='';this.last=null;this.moves=[];this.draw_by=null;this.seen=[t0,t0];this.deadline=t0+secs*2+3600;this._legal=null;this.brains={};}
 side(){return this.pos.turn==='w'?0:1;}
 legal(){if(!this._legal)this._legal=this.pos.legal();return this._legal;}
 stepTo(now){if(this.over)return;const i=this.side(),left=this.clock[i]-(now-this.turn_t);this.t=now;if(left<=0){this.over=true;this.winner=1-i;this.reason='time';this.clock[i]=0;}}
 act(i,a={},now){this.stepTo(now);if(this.over)return;this.seen[i]=now;
  if(a.resign){this.over=true;this.winner=1-i;this.reason='resign';return;}
  const dr=a.draw;if(dr==='offer'){this.draw_by=i;return;}if(dr==='accept'){if(this.draw_by!==null&&this.draw_by!==i){this.over=true;this.winner=-1;this.reason='agreed';return;}throw new Error('پیشنهاد مساوی‌ای وجود ندارد.');}if(dr==='decline'){if(this.draw_by!==null&&this.draw_by!==i)this.draw_by=null;return;}
  if(a.move==null)return;if(i!==this.side())throw new Error('نوبت تو نیست.');
  let mv=String(a.move),fr,to,promo;try{fr=idx(mv.slice(0,2));to=idx(mv.slice(2,4));promo=mv.length>4?mv[4].toLowerCase():null;}catch{throw new Error('حرکت نامعتبر است.');}
  let move=null;for(const m of this.legal())if(m[0]===fr&&m[1]===to&&((m[2]||null)===(promo||null)||(m[2]==='q'&&!promo))){move=m;break;}
  if(!move)throw new Error('این حرکت قانونی نیست.');
  this.clock[i]=this.clock[i]-(now-this.turn_t)+INC;this.turn_t=now;this.pos.apply(move);this.pos._count();this._legal=null;this.last=[move[0],move[1]];this.moves.push(sq(move[0])+sq(move[1])+(move[2]||''));this.draw_by=null;this._status();
 }
 _status(){const p=this.pos,leg=this.legal();if(!leg.length){this.over=true;if(p.inCheck()){this.winner=1-this.side();this.reason='mate';}else{this.winner=-1;this.reason='stalemate';}}
  else if(p.insufficient()){this.over=true;this.winner=-1;this.reason='material';}else if(p.half>=100){this.over=true;this.winner=-1;this.reason='fifty';}else if((p.rep.get(p.key())||0)>=3){this.over=true;this.winner=-1;this.reason='repeat';}}
 snapshot(you,now){this.stepTo(now);const i=this.side(),rem=[...this.clock];if(!this.over)rem[i]=Math.max(0,rem[i]-(now-this.turn_t));const legal=!this.over&&you===i?this.legal().map(m=>sq(m[0])+sq(m[1])+(m[2]||'')):[];let check=-1;if(!this.over||this.reason==='mate')if(this.pos.inCheck())check=this.pos.kingSq(this.pos.turn==='w');
  return {k:'chess',t:Math.round(now*1000)/1000,board:this.pos.b.join(''),turn:i,you,legal,last:this.last,check,clock:rem.map(x=>Math.trunc(x*1000)),over:this.over,winner:this.winner,reason:this.reason,draw:this.draw_by,moves:this.moves.slice(-14),n:this.moves.length,left:0};
 }
 toJSON(){return {t0:this.t0,t:this.t,pos:this.pos.toJSON(),clock:this.clock,turn_t:this.turn_t,over:this.over,winner:this.winner,reason:this.reason,last:this.last,moves:this.moves,draw_by:this.draw_by,seen:this.seen,deadline:this.deadline};}
 static fromJSON(s){const g=Object.create(ChessGame.prototype);Object.assign(g,s);g.pos=Position.fromJSON(s.pos);g._legal=null;g.brains={};return g;}
}

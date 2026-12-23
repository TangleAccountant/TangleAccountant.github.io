// Pure decision functions. Only a public snapshot, difficulty and scores enter.
// No dealer, storage, access to the UI, or memory of a previous request.
import {START,table,track,publicView,beats,effective,strength,PLAY_TO} from './rules.js';

function visibleRandom(view){
 // This is for exploring possibilities only. No seed from the real shuffle.
 let n=17;
 for(const x of [...view.cards,...view.plays,view.trump,view.caller,view.target]){
  n=Math.imul(n^(x===null?31:x),16777619);
 }
 return ()=>{
  n=(n+0x6D2B79F5)|0;
  let x=Math.imul(n^n>>>15,n|1);
  x^=x+Math.imul(x^x>>>7,x|61);
  return ((x^x>>>14)>>>0)/4294967296;
 };
}

function* possibilities(view,count){
 const unseen=[],positions=[];
 for(let c=0;c<24;c++){
  if(!view.cards.includes(c))unseen.push(c);
  if(view.cards[c]===null)positions.push(c);
 }
 if(positions.length!==unseen.length)throw Error('Invalid public table');
 const fill=()=>{
  const a=view.cards.slice();
  positions.forEach((pos,i)=>a[pos]=unseen[i]);
  return a;
 };
 // Enumerate remaining layouts exactly when there are few enough.
 function* permute(i){
  if(i>=unseen.length-1){yield fill();return}
  for(let j=i;j<unseen.length;j++){
   [unseen[i],unseen[j]]=[unseen[j],unseen[i]];
   yield* permute(i+1);
   [unseen[i],unseen[j]]=[unseen[j],unseen[i]];
  }
 }
 if(unseen.length<=3 || (unseen.length===4&&count>=24)){
  yield* permute(0);return;
 }
 const random=visibleRandom(view);
 for(let k=0;k<count;k++){
  for(let i=unseen.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [unseen[i],unseen[j]]=[unseen[j],unseen[i]];
  }
  yield fill();
 }
}

export function botBid(view,mode,points){
 const sums=Array.from({length:4},()=>({seven:0,nine:0,total:0}));
 const count={easy:5,club:14,expert:36}[mode];
 let n=0;
 for(const cards of possibilities(view,count)){
  n++;
  for(let t=0;t<4;t++){
   const taken=12-table(cards,t).value(START,0);
   sums[t].total+=taken;
   if(taken>=7)sums[t].seven++;
   if(taken>=9)sums[t].nine++;
  }
 }
 const bids=[];
 for(let t=0;t<4;t++){
  const v=sums[t],edge=v.total/n;
  // The defender earns two for a failed bid. Late in a match, give more
  // weight to a chance of winning now and never risk 9 at match point.
  const risk=points[1]>=PLAY_TO-1?1:3;
  bids.push({t,target:7,worth:risk*v.seven/n+.065*edge,p:v.seven/n});
  if(points[1]<PLAY_TO-1){
   const reward=points[1]>=4&&points[0]>=5?5.5:4.8;
   bids.push({t,target:9,worth:reward*v.nine/n+.065*edge,p:v.nine/n});
  }
 }
 const b=bids.sort((a,b)=>b.worth-a.worth)[0];
 if(view.first===1 && b.p<(b.target===7?.51:.32))return null;
 return [b.t,b.target];
}

function compare(view,s,count){
 const summary=s.legal.map(i=>({i,total:0,wins:0}));
 const player=s.turn;
 let n=0;
 for(const cards of possibilities(view,count)){
  const e=table(cards,view.trump);
  const options=e.evaluate(s.h,s.p,s.first);
  const left=s.h[0]+s.h[1]+s.h[2];
  for(const option of options){
   const r=summary.find(r=>r.i===option.i);
   const taken=player===0?option.v:left-option.v;
   r.total+=taken;
   if(taken+s.score[player]>=s.needs[player])r.wins++;
  }
  n++;
 }
 for(const r of summary)r.quality=(r.total+3*r.wins)/n;
 return summary.sort((a,b)=>b.quality-a.quality);
}

export function botPlay(view,mode){
 const t=view.trump, e=table(view.cards,t), s=track(e,view);
 if(s.turn!==1||s.winner>=0)throw Error('Not Jester’s turn');
 if(s.legal.length===1)return s.legal[0];
 const simple=mode==='easy'?.73:mode==='club'?.18:0;
 if(visibleRandom(view)()<simple){
  const lead=s.first<0?null:e.peek(s.h,s.first);
  const power=c=>strength(c,t)+(effective(c,t)===t?10:0);
  function priority(i){
   const c=e.peek(s.h,i);
   if(lead!==null)return (beats(lead,c,t)?50:0)-power(c);
   const next=s.h[i]>1?view.cards[i*4+s.h[i]-2]:null;
   return power(c)+(next===null?0:power(next)*.3);
  }
  return s.legal.slice().sort((a,b)=>priority(b)-priority(a))[0];
 }
 return compare(view,s,{easy:4,club:14,expert:48}[mode])[0].i;
}

// Replay the human's information at each decision. A card revealed later is
// masked again before evaluating earlier alternatives, even for a replay.
export function review(view){
 let best=null, firstChoice=null;
 for(let offset=0;offset<view.plays.length;offset++){
  const before=publicView({...view,plays:view.plays.slice(0,offset)});
  const e=table(before.cards,before.trump), s=track(e,before);
  if(s.turn!==0||s.legal.length<2)continue;
  const actual=view.plays[offset];
  const scores=compare(before,s,20);
  const gap=scores[0].quality-scores.find(x=>x.i===actual).quality;
  const entry={n:Math.floor(offset/2)+1,offset,actual:e.peek(s.h,actual),
    other:e.peek(s.h,scores.find(x=>x.i!==actual).i),gap,hidden:before.cards.filter(c=>c===null).length};
  if(!firstChoice)firstChoice=entry;
  if(gap>.24&&(!best||gap>best.gap))best=entry;
 }
 return best||firstChoice;
}

export function decide({kind,view,mode,points}){
 if(kind==='bid')return botBid(view,mode,points);
 if(kind==='play')return botPlay(view,mode);
 if(kind==='review')return review(view);
 throw Error('Unknown request');
}

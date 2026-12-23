/* Cards run from 9 to ace in each of hearts, diamonds, clubs, spades. */
export const SUITS = ['Hearts','Diamonds','Clubs','Spades'];
export const RANK = ['9','10','J','Q','K','A'];
export const face = c => RANK[c % 6];
export const suit = c => Math.floor(c / 6);
export const left = t => 6*(t^1)+2;
export const right = t => 6*t+2;
export const effective = (card,t) => card === left(t) ? t : suit(card);
export const strength = (card,t) => card === right(t) ? 7 : card === left(t) ? 6 : card%6;
export function beats(a,b,t){
  const lead=effective(a,t), follow=effective(b,t);
  return lead===follow ? strength(b,t)>strength(a,t) : follow===t;
}
// The dealer fixes all positions up front, independently of the Jester's
// sampling. Do not expose a reproducible deal seed to a player or the bot.
export function shuffle(){
 const cards=Array.from({length:24},(_,i)=>i);
 const bits=new Uint32Array(1);
 for(let i=23;i>0;i--){
  const limit=4294967296-(4294967296%(i+1));
  do{crypto.getRandomValues(bits)}while(bits[0]>=limit);
  const j=bits[0]%(i+1);
  [cards[i],cards[j]]=[cards[j],cards[i]];
 }
 return cards;
}

// The top two rows in a column start face down. A play of the bottom card
// exposes the next one immediately, even when the other side has yet to reply.
// Retain played cards for counting. Use an explicit allowlist and copy both
// arrays to avoid leaking the original deal through a reference.
export function publicView(hand){
 const {first,caller,trump,target,skipped}=hand;
 const plays=hand.plays.slice();
 const height=START.slice();
 for(const col of plays)height[col]--;
 const cards=Array.from({length:24},(_,pos)=>{
  const row=pos%4, col=Math.floor(pos/4);
  return row>=2 || row>=height[col]-1 ? hand.cards[pos] : null;
 });
 return {cards,first,caller,trump,target,skipped,plays};
}
// 0 = human (left), 1 = Jester (right). Indices point into six piles.
export const PLAY_TO=7;
export const START=[4,4,4,4,4,4];
export function table(cards,t) {
 const tr=Array.from({length:24},(_,c)=>effective(c,t));
 const peek=(h,i)=>cards[i*4+h[i]-1];
 const remove=(h,i)=>{let n=h.slice();n[i]--;return n};
 function choices(h,p,lead=-1){
  let all=[],follow=[];
  for(let i=p*3;i<p*3+3;i++){
   if(h[i]===0)continue;
   all.push(i);
   if(lead>=0&&tr[peek(h,i)]===tr[lead])follow.push(i);
  }
  return follow.length?follow:all;
 }
 function trick(h,p,i,j){
  const a=peek(h,i),b=peek(h,j);
  const winner=beats(a,b,t)?1-p:p;
  const after=remove(h,i);after[j]--;
  return {after,leader:p,winner,played:p===0?[a,b]:[b,a],moves:p===0?[i,j]:[j,i]};
 }
 // For a single hypothetical layout, compute the number of tricks left
 // can force under perfect play. Only evaluate filled-in samples.
 const memo=new Map();
 function value(h,p){
  const n=h[0]+h[1]+h[2];
  if(n===0)return 0;
  let k=p;for(const x of h)k=k*5+x;
  if(memo.has(k))return memo.get(k);
  let best=p?n:0;
  for(const i of choices(h,p)){
   let reply=p?0:n;
   for(const j of choices(h,1-p,peek(h,i))){
    const add=pairValue(h,p,i,j);
    reply=p?Math.max(reply,add):Math.min(reply,add);
    if(p?reply>=best:reply<=best)break;
   }
   best=p?Math.min(best,reply):Math.max(best,reply);
   if(best===(p?0:n))break;
  }
  memo.set(k,best);return best;
 }
 function pairValue(h,p,i,j){
  const o=trick(h,p,i,j);
  return (o.winner===0?1:0)+value(o.after,o.winner);
 }
 // h is always the height array BEFORE the trick starts.
 function evaluate(h,p,first=-1){
  const results=[];
  if(first<0){
   for(const i of choices(h,p)){
    const replies=choices(h,1-p,peek(h,i)).map(j=>pairValue(h,p,i,j));
    results.push({i,v:p?Math.max(...replies):Math.min(...replies)});
   }
  }else{
   for(const j of choices(h,1-p,peek(h,first)))results.push({i:j,v:pairValue(h,p,first,j)});
  }
  return results.sort((a,b)=>((first<0?p:1-p)?1:-1)*(a.v-b.v));
 }
 return {cards,t,peek,remove,choices,trick,value,evaluate};
}
export function makeHand(cards,first){
 return {cards,first,caller:null,trump:-1,target:0,skipped:false,plays:[]};
}
export function begin(hand,caller,trump,target){
 hand.caller=caller;hand.trump=trump;hand.target=target;
}
export function track(engine,hand){
 let h=START,p=1-hand.caller;
 const tricks=[],score=[0,0], needs=hand.caller===0?[hand.target,13-hand.target]:[13-hand.target,hand.target];
 for(let k=0;k+1<hand.plays.length;k+=2){
  const r=engine.trick(h,p,hand.plays[k],hand.plays[k+1]);
  tricks.push(r);score[r.winner]++;h=r.after;p=r.winner;
 }
 const first=hand.plays.length%2?hand.plays.at(-1):-1;
 const turn=first<0?p:1-p;
 const legal=engine.choices(h,turn,first<0?-1:engine.peek(h,first));
 const winner=score.findIndex((v,i)=>v>=needs[i]);
 const points=winner===-1?0:winner!==hand.caller?2:hand.target===7?1:3;
 return {h,p,turn,legal,tricks,score,needs,first,winner,points};
}

import {SUITS,face,suit,left,right,effective,table,START,makeHand,track,begin,shuffle,publicView,PLAY_TO} from './rules.js';
const $=id=>document.getElementById(id);
const glyph=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
const pip=(t,cls='')=>'<svg aria-hidden="true" class="suit '+cls+'"><use href="#s'+t+'"/></svg>';
const color=t=>t<2?'red':'black';
const mini=c=>'<span class="mini '+color(suit(c))+'" aria-label="'+name(c)+'">'+face(c)+pip(suit(c))+'</span>';
const name=c=>face(c)+' of '+SUITS[suit(c)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const board=$('board'),sheet=$('sheet');

const key='faceoff-hidden-v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
const stored=read();
let sound=stored.sound!==false,audio;
const save=()=>{
  try{localStorage.setItem(key,JSON.stringify({sound,match,stats}))}
  catch{
    if(!$('storage-warning')){
      const info=document.createElement('p');
      info.id='storage-warning';
      info.setAttribute('role','status');
      info.textContent='Storage unavailable. Your match will stay in this tab only.';
      document.querySelector('main').append(info);
    }
  }
};
function chime(notes){
  if(!sound)return;
  try{
    if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();
    if(audio.state==='suspended')audio.resume();
    notes.forEach((hz,i)=>{
      const at=audio.currentTime+.082*i, o=audio.createOscillator(), g=audio.createGain();
      o.type='sine';o.frequency.value=hz;
      g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.053,at+.009);
      g.gain.exponentialRampToValueAtTime(.0001,at+.24);
      o.connect(g);g.connect(audio.destination);o.start(at);o.stop(at+.25);
    })
  }catch{}
}
function soundIcon(){
  $('sound').innerHTML=glyph(sound?'soundIcon':'muteIcon');
  $('sound').setAttribute('aria-label',sound?'Mute sound':'Turn on sound');
}
$('sound').onclick=()=>{sound=!sound;soundIcon();save();chime([524,660]);};
function art(c){
 const r=face(c);
 if(!'KQJ'.includes(r))return pip(suit(c),'pip');
 const head=r==='K'?'<path fill="#e6b652" d="m13 22-4-17 12 8L28 2l7 11 12-8-4 17Z"/><path fill="currentColor" d="m25 14 3-5 3 5-3 4Z"/>':
 r==='Q'?'<path fill="#e6b652" d="m12 22 2-14 6 5 8-9 8 9 6-5 2 14Q28 10 12 22Z"/><circle cx="28" cy="13" r="3" fill="currentColor"/><circle cx="28" cy="4" r="2.5" fill="currentColor"/>':
 '<path fill="currentColor" d="M11 21C0 8 18 3 28 9 40 1 54 11 45 21Z"/><path fill="#ffdf90" d="M19 18Q7 5 4 6Q4 17 19 18Z"/>';
 return '<svg aria-hidden="true" viewBox="0 0 56 62"><g stroke="#253143" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'+
 '<path fill="#253143" d="M14 18Q5 24 10 34L6 45 28 49 50 45 46 34Q52 19 40 18Z"/>'+
 '<path fill="currentColor" d="M3 60Q5 45 22 44L28 49 34 44Q51 45 53 60Z"/><path fill="#ffdc7b" d="M12 48 27 60 17 60 8 51ZM44 48 29 60 39 60 48 51Z"/>'+
 '<path fill="#ffdcae" d="M15 21H41V33Q40 41 28 48 16 41 15 33Z"/><path stroke-width="2.6" d="M19 28h4m10 0h4"/><path fill="none" d="M28 28l-2 6h3m-5 4q4 2 8 0"/>'+
 (r==='K'?'<path fill="#283343" d="M15 30Q15 37 23 36L28 34 33 36Q41 37 41 30V41L28 54 15 41Z"/><path stroke="#ffd798" d="M25 40h6"/>':r==='Q'?'<g fill="#f1c658"><circle cx="12" cy="36" r="3.5"/><circle cx="44" cy="36" r="3.5"/><path d="M24 50 28 46 32 50 28 55Z"/></g>':'<path fill="#263242" d="M14 20 38 21 19 26v5l-5-4Z"/>')+
 head+'<path fill="#eabb55" d="M12 18Q28 14 44 18V23Q28 19 12 23Z"/></g></svg>';
}

const panel=$('panel'),levels={easy:'Casual',club:'Club',expert:'Expert'};
const badge=t=>'<span class="sigil '+color(t)+'">'+pip(t)+'</span>';
const newMatch=(mode='easy')=>({points:[0,0],mode,no:1,hand:makeHand(shuffle(),0),saved:[],paid:false});
const stats=stored.stats||[0,0];
let match=stored.match||newMatch(), hand=match.hand, engine, status;
let preview=0,phase='',timer,pending=null,practiceAt=null,toastTimer;
let worker, nextID=0, generation=0;
const waiting=new Map();
function failover(){
 worker?.terminate();worker=null;
 for(const resolve of waiting.values())resolve(null);
 waiting.clear();
}
try{
 worker=new Worker(new URL('./jester.js',import.meta.url),{type:'module'});
 worker.onmessage=({data:{id,choice}})=>{
  waiting.get(id)?.({choice});waiting.delete(id);
 };
 worker.onerror=worker.onmessageerror=failover;
}catch{worker=null}
async function ask(kind){
 // Never spread match or hand here. The worker and local fallback use the
 // same data, stripped of face-down identities before crossing this boundary.
 const request={kind,view:publicView(hand),mode:match.mode,points:match.points.slice()};
 if(worker){
  const id=++nextID;
  const result=await new Promise(resolve=>{
   waiting.set(id,resolve);
   try{worker.postMessage({id,request})}catch{failover()}
  });
  if(result)return result.choice;
 }
 const {decide}=await import('./bot.js');
 return decide(request);
}
// Keep animations at a readable pace, even if a choice is immediate. A
// superseded hand (new match or exit from practice) ignores late messages.
function think(kind,ms,done){
 const token=++generation, start=performance.now();
 ask(kind).then(answer=>{
  if(token===generation)schedule(()=>done(answer),Math.max(0,ms-(performance.now()-start)));
 });
}
function syncTable(){
 const view=publicView(hand);
 engine=table(view.cards,hand.trump<0?0:hand.trump);
 status=hand.caller===null?null:track(engine,view);
}
const player=p=>p?'Jester':'You';
function schedule(fn,ms){
 clearTimeout(timer);pending=fn;
 timer=setTimeout(()=>{if(!sheet.open){pending=null;fn()}},ms)
}
function resume(){
 if(pending)schedule(pending,280)
}
function reset(){
 generation++;clearTimeout(timer);pending=null;practiceAt=null;hand=match.hand;preview=0;
 syncTable();
 if(hand.caller===null){
  if((hand.first===1)!==hand.skipped){askBid(true);return}
  phase='bid';paint(true);save();
 }else{
  if(status.winner>=0)finish();
  else advance(true);
 }
}
function askBid(dealing){
 phase='thinking';paint(dealing);save();
 think('bid',610,bid=>{
  if(bid){declare(1,...bid);return}
  hand.skipped=true;phase='bid';paint();save();
 });
}
function declare(p,t,n){
 begin(hand,p,t,n);syncTable();
 save();chime([330,494]);
 advance(false,true);
}
function scoreLine(){
 const side=p=>'<div class="side"><b>'+player(p)+' <em>'+match.points[p]+'</em></b><span aria-hidden="true">'+Array.from({length:7},(_,i)=>'<i class="'+(i<match.points[p]?'filled':'')+'"></i>').join('')+'</span></div>';
 $('score').innerHTML=side(0)+'<div class="matchmid">'+(practiceAt!==null?'<b>Practice</b>Unscored':'<b>Hand '+match.no+'</b>First to 7')+'</div>'+side(1);
 $('options').textContent=practiceAt===null?levels[match.mode]+' · Settings':'Exit practice';
 $('options').setAttribute('aria-label',practiceAt===null?'Match settings':'Exit practice');
}
function cardHTML(c,r,i,last,extra='',tag='div'){
 const t=suit(c),index='<b>'+face(c)+'</b>'+pip(t);
 const ten=face(c)==='10'?' ten':'';
 const tr=hand.trump===-1?preview:hand.trump;
 const switched=c===left(tr)&&hand.trump!==-1;
 const foot=switched?'<span class="plays-as" aria-hidden="true">→ '+pip(tr)+'</span>':
  '<span class="index foot'+ten+'" aria-hidden="true">'+index+'</span>';
 const label=name(c)+(c===left(tr)?', left bower of '+SUITS[tr]:c===right(tr)?', right bower':'');
 return '<'+tag+' class="card '+color(t)+(last?'':' covered')+extra+'" style="--row:'+r+';--delay:'+((i+r)*22)+'ms" aria-label="'+(i<0?'':(i<3?'Your':'Jester')+' column '+(i%3+1)+', ')+label+(last?'':' covered')+'" data-col="'+i+'"><span class="index'+ten+'">'+index+'</span>'+(last?'<span class="art">'+art(c)+'</span>'+foot:'')+'</'+tag+'>';
}
function drawBoard(dealing){
 const h=status?status.h.slice():START.slice();
 if(status&&status.first!==-1) h[status.first]--;
 board.classList.toggle('dealing',dealing);
 const t=hand.trump===-1?preview:hand.trump;
 board.innerHTML=h.map((n,i)=>{
  let inner='';
  for(let r=0;r<n;r++){
   const c=engine.cards[4*i+r],last=r===n-1;
   if(c===null){
    inner+='<div role="img" class="card covered face-down" aria-label="'+(i<3?'Your':'Jester')+' column '+(i%3+1)+', face down" style="--row:'+r+';--delay:'+((i+r)*22)+'ms" data-col="'+i+'"></div>';
    continue;
   }
   let style=effective(c,t)===t?' is-trump':'';
   if(c===left(t)||c===right(t))style+=' bower';
   const active=i<3&&last&&phase==='human';
   const playable=active&&status.legal.includes(i);
   if(active)style+=playable?' playable':' blocked';
   inner+=cardHTML(c,r,i,last,style,playable?'button':'div');
  }
  return (i===3?'<div class="split" aria-hidden="true"><i></i></div>':'')+'<div class="col">'+inner+'</div>';
 }).join('');
}
function bidPanel(){
 const pick=[0,3,1,2].map(t=>'<button class="'+color(t)+'" aria-pressed="'+(preview===t)+'" data-suit="'+t+'">'+pip(t)+SUITS[t]+(preview===t?'<span class="tick">'+glyph('check')+'</span>':'')+'</button>').join('');
 return '<div class="callline"><h3>'+(hand.skipped?'Jester passed':'Choose trump')+'</h3><span class="kicker">Bowers</span>'+mini(right(preview))+mini(left(preview))+'</div>'+
 '<div class="row pick" aria-label="Choose the trump suit">'+pick+'</div>'+
 '<nav class="row"><button class="bid gold" data-call="7">Take 7<small>Win 1 point</small></button><button class="bid" data-call="9">Take 9<small>Win 3 points</small></button>'+
 (hand.skipped?'':'<button class="utility" data-pass>Pass</button>')+'</nav>'+
 '<div class="sub" id="bidmsg">'+(hand.skipped?'You must call. ':'')+'Miss your call and the Jester gets 2.'+
 '<span class="twist">Play a bottom card on the left, as in solitaire. Both players see what you uncover.</span></div>';
}
function handcall(){
 const t=hand.trump;
 return '<div class="handcall"><strong class="trump-label">'+badge(t)+'<span><small>Trump</small>'+SUITS[t]+'</span></strong>'+
  '<span class="bower-pair" title="Right bower, then left bower">'+mini(right(t))+mini(left(t))+'</span>'+
  '<i></i><b>'+player(hand.caller)+' called '+hand.target+'</b></div>'
}
function livePanel(){
 const s=status,reveal=phase==='reveal',last=s.tricks.at(-1);
 const scores=s.score.slice();
 if(reveal)scores[last.winner]--;
 const played=reveal?last.played:[null,null];
 if(!reveal&&s.first!==-1)played[s.p]=engine.peek(s.h,s.first);
 function tally(p){
  return '<div class="tally" id="side'+p+'"><span class="kicker">'+player(p)+'</span><strong>'+scores[p]+'<small> / '+s.needs[p]+'</small></strong><span>tricks</span></div>';
 }
 const slot=p=>'<div class="slot" id="slot'+p+'">'+(played[p]===null?'':cardHTML(played[p],0,-1,true,reveal&&last.winner===p?' win':''))+'</div>';
 let a,b;
 if(reveal){
  a=(last.winner?'Jester takes':'You take')+' trick '+s.tricks.length;
  b=s.winner>=0?'Hand complete.':last.winner?'Jester leads next.':'You lead next.';
 }else if(phase==='bot'){
  a=s.first<0?'Jester leads':'Jester is playing…';
  b=s.tricks.length===0&&s.first<0?'The defender leads first.':'Trick '+(s.tricks.length+1)+' of 12';
 }else if(s.first===-1){
  a='Your lead';b='Play a bottom card from your three columns.';
 }else{
  const c=played[1],suitLed=effective(c,hand.trump);
  const follows=s.legal.some(i=>effective(engine.peek(s.h,i),hand.trump)===suitLed);
  a='Jester led '+mini(c);
  b=c===left(hand.trump)?'Left bower counts as '+SUITS[hand.trump].toLowerCase()+'. '+(follows?'Follow trump.':'Play any bottom card.'):(follows?'Follow '+SUITS[suitLed].toLowerCase()+' from your side.':'No '+SUITS[suitLed].toLowerCase()+' exposed. Play any bottom card.');
 }
 return handcall()+'<div class="live">'+tally(0)+slot(0)+slot(1)+tally(1)+'</div>'+
 '<div class="prompt"><h3>'+a+'</h3><div class="sub" id="guide">'+b+'</div></div>';
}
function endPanel(){
 const {winner,points,score}=status;
 if(practiceAt!==null)return '<div class="summary"><span class="kicker">Practice complete</span><h3>'+(winner===0?'You won':'Jester won')+' the replay</h3>'+handcall()+
 '<div class="sub">Tricks '+score[0]+'–'+score[1]+'. Your match score is unchanged.</div></div>'+
 '<nav class="row"><button class="utility" data-again>Try again</button><button class="gold" data-return>Back to match</button></nav>';
 const end=match.points[winner]>=PLAY_TO;
 let title=winner===0?'You win the '+(end?'match!':'hand!'):'Jester wins the '+(end?'match':'hand');
 let line=winner===hand.caller?player(winner)+' made the call.':player(hand.caller)+' missed the call.';
 return '<div class="summary"><span class="kicker">'+(end?'Match complete':'Hand complete')+' &nbsp; · &nbsp; '+player(winner)+' +'+points+'</span><h3>'+title+'</h3>'+handcall()+
 '<div class="sub">Tricks '+score[0]+'–'+score[1]+'. '+line+'</div></div>'+
 '<nav class="row"><button class="utility" data-review>Review</button><button class="gold" data-next>'+(end?'New match':'Next hand')+'</button></nav>';
}
function paint(dealing=false){
 clearTimeout(toastTimer);scoreLine();drawBoard(dealing);
 panel.innerHTML=phase==='thinking'?'<div class="thinking"><img src="hidden-card.svg" alt=""><h3>Jester is bidding…</h3><div class="sub">You both see the same cards.</div></div>':phase==='bid'?bidPanel():phase==='end'?endPanel():livePanel();
}
function advance(dealing=false,justCalled=false){
 phase=status.turn===0?'human':'bot';
 paint(dealing);
 if(phase==='bot')think('play',justCalled?780:570,play);
}
function floatCard(el,box,out=false){
 if(!el||!el.animate||reduced||!box)return;
 const rect=el.getBoundingClientRect(),fly=document.createElement('div');
 fly.className='col flying';
 fly.setAttribute('aria-hidden','true');fly.inert=true;
 fly.style.cssText='position:fixed;pointer-events:none;z-index:9;top:'+rect.y+'px;left:'+rect.x+'px;width:'+rect.width+'px;height:'+rect.height+'px;--height:'+rect.height+'px;--step:'+getComputedStyle(el.querySelector('.index')).height;
 const copy=el.cloneNode(true);
 copy.classList.remove('win','playable');copy.style.setProperty('--row',0);fly.appendChild(copy);document.body.append(fly);
 const dx=box.x+box.width/2-rect.x-rect.width/2,dy=box.y+box.height/2-rect.y-rect.height/2;
 const dest='translate('+dx+'px,'+dy+'px) scale('+(out?.33:box.width/rect.width)+') rotate('+(out?8:0)+'deg)';
 const anim=fly.animate([{transform:'none',opacity:1},{transform:dest,opacity:out?0:.97}],{duration:out?235:215,easing:'cubic-bezier(.21,.68,.36,1)',fill:'forwards'});
 anim.onfinish=()=>fly.remove();
}
function play(i){
 if(!['human','bot'].includes(phase)||!status.legal.includes(i))return;
 const who=status.turn;
 floatCard(board.querySelector('.card[data-col="'+i+'"]:last-child'),$('slot'+who).getBoundingClientRect());
 const old=status.first;
 const flip=status.h[i]===2||status.h[i]===3;
 hand.plays.push(i);syncTable();save();
 if(old===-1){
  chime(who?[349]:[440]);advance();
 }else{
  phase='reveal';paint();
  const w=status.tricks.at(-1).winner;
  chime(w?[370,294]:[523,659]);
  schedule(()=>{
   const target=$('side'+w).getBoundingClientRect();
   for(const p of [0,1])floatCard($('slot'+p).firstElementChild,target,true);
   if(status.winner!==-1)finish();else advance();
  },1050);
 }
 if(flip&&!reduced){
  const shown=board.querySelector('.card[data-col="'+i+'"]:last-child');
  shown.classList.add('flipping');
  shown.addEventListener('animationend',()=>shown.classList.remove('flipping'),{once:true});
 }
 if(!reduced)$('slot'+who).firstElementChild?.animate([{opacity:0},{opacity:0,offset:.89},{opacity:1}],{duration:220});
}
function finish(){
 phase='end';
 const w=status.winner;
 if(practiceAt===null&&!match.paid){
  match.paid=true;
  match.points[w]+=status.points;
  match.saved.push({winner:w,points:status.points,trump:hand.trump,caller:hand.caller,target:hand.target});
  if(match.points[w]>=PLAY_TO)stats[w]++;
  save();chime(w?[392,330,294]:[392,523,659,784]);
 }
 paint();
}
function tip(line){
 const el=$('guide')||$('bidmsg');
 if(!el)return;
 clearTimeout(toastTimer);el.textContent=line;el.style.color='#ffdf97';
 toastTimer=setTimeout(()=>{if(el.isConnected)panel.innerHTML=phase==='bid'?bidPanel():livePanel();},1900);
}
board.addEventListener('click',e=>{
 const c=e.target.closest('[data-col]');if(!c)return;
 const i=+c.dataset.col;
 if(c.classList.contains('face-down')&&(phase==='bid'||phase==='human')){
  tip('Neither player sees this card until it flips.');return
 }
 if(phase==='bid'){tip('Choose a suit, then commit to 7 or 9 tricks.');return}
 if(phase!=='human')return;
 if(i>=3){tip('Your cards are in the three columns on the left.');return}
 if(c.classList.contains('covered')){tip('Play the bottom card to free this one.');return}
 if(!status.legal.includes(i)){
  const led=effective(engine.peek(status.h,status.first),hand.trump);
  const changed=engine.peek(status.h,i)===left(hand.trump)||status.legal.some(j=>engine.peek(status.h,j)===left(hand.trump));
  tip((changed?'The left bower counts as '+SUITS[hand.trump].toLowerCase()+'. ':'')+'Follow '+SUITS[led].toLowerCase()+'.');return
 }
 play(i);
});
panel.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(phase==='bid'){
  if(b.hasAttribute('data-suit')){
   preview=+b.dataset.suit;paint();panel.querySelector('[data-suit="'+preview+'"]')?.focus({preventScroll:true});chime([392]);
  }else if(b.dataset.call)declare(0,preview,+b.dataset.call);
  else if(b.hasAttribute('data-pass')&&!hand.skipped){
   hand.skipped=true;askBid(false);
  }
 }else if(phase==='end'){
  if(b.hasAttribute('data-again'))practice(practiceAt);
  else if(b.hasAttribute('data-return'))reset();
  else if(b.hasAttribute('data-review'))popup('review');
  else if(b.hasAttribute('data-next')){
   if(match.points.some(n=>n>=PLAY_TO))match=newMatch(match.mode);
   else{match.no++;match.paid=false;match.hand=makeHand(shuffle(),1-hand.first)}
   reset();chime([392,523]);
  }
 }
};
const title=t=>'<h2 id="sheetTitle">'+t+'</h2>';
const btn=(label,doit,cls='primary')=>'<button data-act="'+doit+'" class="'+cls+'">'+label+'</button>';
// Keep practice moves out of the scored hand. Reopen at the human decision,
// preserving Jester's lead when the human was responding.
function practice(offset){
 clearTimeout(timer);pending=null;practiceAt=offset;
 hand={...match.hand,plays:match.hand.plays.slice(0,offset)};
 syncTable();advance();
}
function handReview(){
 const token=++reviewID;
 ask('review').then(choice=>{
  if(token!==reviewID||!sheet.open)return;
  const offset=choice?choice.offset:status.tricks[0].leader;
  const button='<button class="primary" data-act="practice" data-offset="'+offset+'">'+(choice?'Practice from trick '+choice.n:'Practice this hand')+'</button>';
  let lesson='Every play was forced by the suit led and the available cards.';
  if(choice){
   const {n,hidden,actual,other,gap}=choice;
   const detail=hidden===0?'All cards were known.':hidden===1?'One card was still face down.':hidden+' cards were still face down.';
   const alternative=gap>.24
    ?(hidden>1?mini(other)+' looked stronger across possible deals.':mini(other)+' offered a better result against perfect play.')
    :'Try '+mini(other)+' and see how the rest of the hand changes.';
   lesson='<h4>Trick '+n+'</h4>'+detail+' You played '+mini(actual)+'. '+alternative;
  }
  const shown=engine.cards.filter((c,i)=>i%4<2&&c!==null);
  const trumps=shown.filter(c=>effective(c,hand.trump)===hand.trump);
  const flipped=shown.length?'You and the Jester uncovered '+shown.length+' of the 12 hidden cards.':'All 12 hidden cards stayed face down.';
  const extras=trumps.length?'<p>Trump cards revealed</p>'+trumps.map(mini).join(' '):' No new trumps appeared.';
  $('contents').innerHTML=title('Hand review')+'<p>'+player(hand.caller)+' called '+hand.target+' in '+SUITS[hand.trump].toLowerCase()+'. You won '+status.score[0]+' tricks.</p>'+
   '<div class="rulebox">'+lesson+button+'</div>'+
   '<div class="rulebox"><h4>Under the cards</h4>'+flipped+extras+'</div>'+
   '<p class="reviewnote">The review uses only what was visible at the time. Practice keeps the same deal and leaves your score alone.</p>'+
   btn('Try a different trick','history','secondary')+btn('Back to table','close');
  sheet.scrollTop=0;
 });
 return title('Hand review')+'<p>Looking back at your choices…</p>';
}
let reviewID=0;
// Each log entry uses only cards played in that trick. The first player to
// act on our side is at offset 2*i or 2*i+1, depending on who led.
function trickReason(o){
 const t=hand.trump, won=o.played[o.winner], lost=o.played[1-o.winner];
 if(won===right(t))return 'Right bower beats every card.';
 if(won===left(t))return 'Left bower counts as '+SUITS[t].toLowerCase()+'.';
 if(effective(won,t)!==effective(lost,t)){
  return o.winner!==o.leader?'Trump beats the suit led.':'An off-suit discard can’t win.';
 }
 return 'Higher '+(effective(won,t)===t?'trump':SUITS[effective(won,t)].toLowerCase().slice(0,-1))+' wins.';
}
function log(){
 const replay=phase==='end'&&practiceAt===null;
 const rows=status?.tricks.map((o,i)=>{
  const play=p=>'<td class="'+(p===o.winner?'won':'')+'">'+mini(o.played[p])+(o.leader===p?' •':'')+'</td>';
  const tryIt=replay?'<td><button data-act="practice" data-offset="'+(2*i+o.leader)+'" aria-label="Practice trick '+(i+1)+'">Try</button></td>':'';
  return '<tr><td>'+(i+1)+'</td>'+play(0)+play(1)+'<td>'+player(o.winner)+'</td>'+tryIt+'</tr>'+
   '<tr><td class="reason" colspan="'+(replay?5:4)+'">'+trickReason(o)+'</td></tr>';
 }).join('');
 const last=match.saved.map((d,i)=>'<tr><td>'+(i+1)+'</td><td>'+player(d.caller)+' '+d.target+' '+badge(d.trump)+'</td><td>'+player(d.winner)+' +'+d.points+'</td></tr>').join('');
 return title('Hand log')+
 (rows?'<p>The dot marks who led. '+(replay?'Try any trick again without changing the score.':'')+'</p><table class="log tricks"><tr><th>Trick</th><th>You</th><th>Jester</th><th>Won</th>'+(replay?'<th>Replay</th>':'')+'</tr>'+rows+'</table>':'<p>No tricks played yet this hand.</p>')+
 (last?'<h3>Match</h3><table class="log"><tr><th>Hand</th><th>Call</th><th>Score</th></tr>'+last+'</table>':'')+
 (replay?btn('Review hand','review','secondary'):'')+btn('Back to table','close');
}
const help=()=>title('How to play')+
 '<p>Win tricks against the Jester, your computer opponent. First to 7 match points wins.</p>'+
 '<div class="rulebox"><h4>The solitaire twist</h4>Your hand is laid out in the three columns on the left. The Jester plays the three on the right. Each column starts with two face-down cards above two face-up cards.<p>Only the bottom card is free to play. For example, if an ace sits behind a nine, play the nine to free the ace. Play the ace and the next card flips immediately, even before your opponent replies.</p></div>'+
 '<div class="rulebox"><h4>What can the Jester see?</h4>Exactly what you see. The deal is fixed before bidding. Neither player can see a face-down card, even in their own columns. Both see each flip and can count cards already played.</div>'+
 '<div class="rulebox"><h4>Call trump</h4>Choose a suit and commit to winning at least 7 of the 12 tricks for 1 point, or 9 tricks for 3 points. Miss your call and the defender gets 2 points.<p>First call alternates. If you pass, the Jester must call. If the Jester passes, you must call.</p></div>'+
 '<div class="rulebox"><h4>Play a trick</h4>The defender leads first. Each side plays one exposed bottom card, uncovering the next. Gold outlines show your legal cards.<p>Follow the suit led if you can. Otherwise play any exposed card. Highest trump wins, then highest card of the suit led. The winner leads next.</p>The hand ends when the caller makes the target or can no longer reach it.</div>'+
 '<div class="rulebox"><h4>The bowers</h4>The jack of trump ranks first. The other same-color jack ranks second and belongs to trump. Both have a green stripe. Once trump is set, the arrow on the left bower shows the suit it follows. Other trumps have gold stripes.<p>With hearts trump, high to low</p>'+[2,8,5,4,3,1,0].map(mini).join(' ')+
 '<p>Other suits follow A, K, Q, J, 10, 9, skipping the left bower.</p></div>'+btn('Back to table','close');
let chosen;
function options(){
 const options=Object.keys(levels).map(l=>'<button data-level="'+l+'" class="secondary" aria-pressed="'+(l===chosen)+'">'+levels[l]+'</button>').join('');
 const info={easy:'Often takes the immediate trick.',club:'Weighs possible deals and plans ahead.',expert:'Tests more possible deals and counts every card played.'};
 return title('Match settings')+'<p>Matches won '+stats[0]+' &nbsp; · &nbsp; Lost '+stats[1]+'</p><h3>Jester skill</h3><div class="row">'+options+'</div><p>'+info[chosen]+' Hidden cards stay hidden at every level.</p>'+
 '<div class="sub" style="color:#486358">A new match replaces the current score.</div>'+btn('Start new match','replace')+btn('Keep playing','close','secondary');
}
function popup(k){
 reviewID++;
 $('contents').innerHTML=({review:handReview,history:log,help,options})[k]();
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}
$('options').onclick=()=>{
 if(practiceAt!==null){reset();return}
 chosen=match.mode;popup('options');
};
$('history').onclick=()=>popup('history');
$('help').onclick=()=>popup('help');
$('close').onclick=()=>sheet.close();
sheet.onclose=resume;
sheet.onclick=e=>{
 if(e.target===sheet){sheet.close();return}
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.level){chosen=b.dataset.level;popup('options');return}
 switch(b.dataset.act){
  case 'practice':
   if(phase==='end'&&practiceAt===null){sheet.close();practice(+b.dataset.offset)}
   break;
  case 'replace':sheet.close();match=newMatch(chosen);reset();break;
  case 'close':sheet.close();break;
  case 'review':popup('review');break;
  case 'history':popup('history');break;
 }
};
document.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||sheet.open)return;
 if(phase==='human'&&/^[123]$/.test(e.key)&&status.legal.includes(+e.key-1))play(+e.key-1);
});
soundIcon();reset();

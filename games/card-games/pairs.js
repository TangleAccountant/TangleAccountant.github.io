/* Two-player games. Index 0 is the person, 1 the computer.
   State consists of JSON values only, including the seed for later deals. */
(() => {
'use strict';
const T = window.Table;
const gin = T.id === 'gin-rummy';
const target = gin ? 100 : 121;
const who = p => p ? 'Computer' : 'You';
const whose = p => p ? 'Computer’s' : 'Your';
const rank = c => T.rank(c) === 14 ? 1 : T.rank(c);
const value = c => Math.min(rank(c), 10);
const suit = T.suit;
const pip = c => ['','A','2','3','4','5','6','7','8','9','10','J','Q','K'][rank(c)] + '♣♦♥♠'[suit(c)];
const alpha = (a,b) => rank(a)-rank(b) || suit(a)-suit(b);
const suited = (a,b) => suit(a)-suit(b) || rank(a)-rank(b);
const points = cards => cards.reduce((n,c) => n+value(c),0);
const without = (cards,others) => cards.filter(c => !others.includes(c));
const all = Array.from({length:52},(_,c) => c);
const top = cards => cards[cards.length-1];
const scoreText = s => s.score[0]+'–'+s.score[1];

function start(rng) {
    const s = {seed:Math.floor(rng()*4294967296), score:[0,0], previous:[0,0], number:0, dealer:1};
    if (!gin) s.dealer = T.random(s) < .5 ? 0 : 1;
    deal(s);
    return s;
}
function deal(s) {
    if (s.number>0) s.dealer = 1-s.dealer;
    s.number++;
    const deck = T.deck(() => T.random(s));
    const size = gin ? 10 : 6;
    s.hands = [deck.splice(0,size), deck.splice(0,size)];
    s.turn = 1-s.dealer;
    s.selected = [];
    s.message = '';
    if (gin) {
        s.draw = deck;
        s.pile = [s.draw.pop()];
        s.phase = 'offer';
        s.blocked = null;
        s.known = [];
        s.publicTakes = [];
        s.report = null;
        s.bySuit = s.bySuit !== false;
        delete s.order;
    } else {
        s.starter = deck.pop();
        s.phase = 'toss';
        s.crib = cribChoice(s.hands[1],s.dealer===1);
        s.hands[1] = without(s.hands[1],s.crib);
        s.kept = null;
        s.run = [];
        s.played = [];
        s.passed = null;
        s.show = [];
        s.tally = [0,0];
        s.hands[0].sort(alpha);
    }
}
function award(s,p,n) {
    if (!n) return;
    s.previous[p] = s.score[p];
    s.score[p] += n;
    if (!gin) {
        s.tally[p] += n;
        s.score[p]=Math.min(target,s.score[p]);
    }
    if (s.score[p] >= target) s.phase = 'end';
}
function result(s) {
    if (s.phase !== 'end') return null;
    return {win:s.score[0]>=target,summary:scoreText(s)+' in '+s.number+(s.number===1?' hand.':' hands.')};
}

// Gin. Every valid sub-run matters. The end of a long run may instead
// belong to a set. Enumerate disjoint melds with a bit per card.
function melds(cards) {
    const groups = [];
    const add = a => groups.push({a,mask:a.reduce((m,c)=>m | (1<<cards.indexOf(c)),0), pts:points(a)});
    for (let n=1;n<=13;n++) {
        const same = cards.filter(c=>rank(c)===n);
        if (same.length>=3) add(same);
        if (same.length===4) for (const c of same) add(without(same,[c]));
    }
    const sorted = cards.slice().sort(suited);
    for (let i=0;i<sorted.length-2;i++) {
        for (let j=i+1;j<sorted.length && suit(sorted[j])===suit(sorted[i]) && rank(sorted[j])===rank(sorted[i])+j-i;j++) {
            if (j>=i+2) add(sorted.slice(i,j+1));
        }
    }
    return groups;
}
function attach(cards,groups) {
    // Try all orders. A 4 can unlock a 3 at one end of a 5-6-7 run.
    let best = {loose:cards,dead:points(cards),laid:[]};
    const seen = new Set();
    function tryMore(left,targets,laid,dead) {
        if (dead<best.dead) best = {loose:left,dead,laid};
        if (!best.dead) return;
        const key = targets.map(a=>a.join(',')).join('|');
        if (seen.has(key)) return;
        seen.add(key);
        for (const c of left) {
            for (const [i,a] of targets.entries()) {
                let extended;
                if (rank(a[0])===rank(a[1])) {
                    if (rank(c)===rank(a[0]) && a.length<4) extended = a.concat(c);
                } else if (suit(c)===suit(a[0])) {
                    if (rank(c)===rank(a[0])-1) extended = [c,...a];
                    if (rank(c)===rank(top(a))+1) extended = a.concat(c);
                }
                if (!extended) continue;
                const next = targets.slice();
                next[i] = extended;
                tryMore(without(left,[c]),next,laid.concat(c),dead-value(c));
            }
        }
    }
    tryMore(cards,groups,[],best.dead);
    return best;
}
function ginCount(cards,targets=[]) {
    const groups = melds(cards);
    let best = null;
    const seen = new Set();
    function search(i,used,dead,chosen) {
        if (!best || dead < best.dead || targets.length) {
            if (!seen.has(used)) {
                seen.add(used);
                const loose = cards.filter((_,j)=>!(used & (1<<j)));
                const option = targets.length ? attach(loose,targets) : {loose,dead,laid:[]};
                if (!best || option.dead < best.dead || (option.dead===best.dead && option.laid.length<best.laid.length)) {
                    best = {...option,groups:chosen};
                }
            }
        }
        if (!best.dead && !best.laid.length) return;
        for (let j=i;j<groups.length;j++) {
            const g = groups[j];
            if (!(used & g.mask)) search(j+1,used|g.mask,dead-g.pts,[...chosen,g.a]);
        }
    }
    search(0,0,points(cards),[]);
    return best;
}
function settleGin(s,caller) {
    const hands = s.hands.map(h=>ginCount(h));
    s.phase = 'between';
    if (caller===null) {
        s.report = {hands,title:'Hand drawn',detail:'Two cards remain in the stock. No points this hand.'};
        return;
    }
    const opp = 1-caller;
    const a = hands[caller].dead;
    if (a) hands[opp] = ginCount(s.hands[opp],hands[caller].groups);
    const b = hands[opp].dead;
    const under = a>0 && b<=a;
    const winner = under ? opp : caller;
    const kind = a===0 ? 'Gin' : under ? 'Undercut' : 'Knock';
    const bonus = a===0 || under ? 25 : 0;
    const amount = Math.abs(a-b)+bonus;
    s.report = {hands, title:kind+' · '+who(winner)+' +'+amount,
        detail:who(caller)+(a?' knocked with '+a+'. ':' went gin. ')+
        Math.abs(a-b)+' deadwood difference'+(bonus?' + 25 bonus':'')+' = '+amount+' points.'};
    award(s,winner,amount);
}
function drawGin(s,source) {
    const c = source==='pile' ? s.pile.pop() : s.draw.pop();
    s.hands[s.turn].push(c);
    if (!s.turn && s.order) s.order.push(c);
    s.blocked = source==='pile' ? c : null;
    if (source==='pile') {
        if (s.turn===0) s.known.push(c);
        else (s.publicTakes??=[]).push(c);
    }
    s.phase = 'discard';
    s.message = source==='pile' ? who(s.turn)+' took '+pip(c)+(s.turn?'.':'. Keep it this turn.')
        : s.turn===1 ? 'Computer drew from the stock.' : 'You drew '+pip(c)+' from the stock.';
}
function discardGin(s,c,knock) {
    const p=s.turn;
    s.hands[p] = without(s.hands[p],[c]);
    if (!p && s.order) s.order=without(s.order,[c]);
    s.pile.push(c);
    s.selected = [];
    s.known = without(s.known,[c]);
    s.publicTakes = without(s.publicTakes||[],[c]);
    s.blocked = null;
    if (knock) return settleGin(s,p);
    if (s.draw.length<=2) return settleGin(s,null);
    s.message = (p ? s.message+' ' : '')+who(p)+' discarded '+pip(c)+'.';
    s.turn = 1-p;
    s.phase = 'draw';
}
// The bot weighs deadwood, pairs and connectors. The only opponent
// cards considered are still-held public picks from the discard pile.
function affinity(a,b) {
    const gap = Math.abs(rank(a)-rank(b));
    return gap===0 ? 1.9 : suit(a)!==suit(b) ? 0 : gap===1 ? 2.4 : gap===2 ? 1 : 0;
}
function flexibility(loose) {
    let score=0;
    for (let i=0;i<loose.length;i++) {
        for (let j=0;j<i;j++) score+=affinity(loose[i],loose[j]);
    }
    return score;
}
function ginChoice(cards,blocked,known) {
    let best=null;
    for (const c of cards) {
        if (c===blocked) continue;
        const h=ginCount(without(cards,[c]));
        const risk=known.reduce((n,k)=>n+affinity(c,k),0);
        const cost=h.dead-(h.dead>10 ? flexibility(h.loose) : 0)+risk*.85;
        const priority=h.dead===0 ? -200 : h.dead<=10 ? h.dead-100 : cost;
        if (!best || priority<best.priority) best={c,dead:h.dead,priority,cost};
    }
    return best;
}
// Keep the player's view separate from the hand used by the scorer and
// the hint engine. A rearrangement cannot break a meld or change a tie.
const ginOrder=s=>s.order || s.hands[0].slice().sort(s.bySuit?suited:alpha);
function moveCard(s,action) {
    const {cards,held}=s.layout;
    const from=cards.indexOf(held);
    if (action==='finish-order' || action==='cancel-order') {
        const old=ginOrder(s);
        if (action==='finish-order' && cards.some((c,i)=>c!==old[i])) s.order=cards;
        delete s.layout;
        return 'select';
    }
    let to;
    const shift=action==='left' || action==='right';
    if (shift) {
        if (from<0) return false;
        to=from+(action==='left'?-1:1);
        if (to<0 || to>=cards.length) return false;
    } else {
        if (!/^place[0-9]+$/.test(action)) return false;
        const c=Number(action.slice(5));
        to=cards.indexOf(c);
        if (to<0) return false;
        if (held===null || held===c) {
            s.layout.held=held===c?null:c;
            return 'select';
        }
        s.layout.held=null;
    }
    cards.splice(from,1);
    cards.splice(to,0,held);
    return 'select';
}
function playGin(s,action) {
    const p=s.turn;
    if (s.layout) return moveCard(s,action);
    if (action==='organize' && !p) {
        s.layout={cards:ginOrder(s).slice(),held:null};
        return 'select';
    }
    if (action==='arrange' && !s.report) {
        delete s.order;
        s.bySuit=!s.bySuit;
        return 'select';
    }
    if (p===1) {
        if (action!=='computer') return false;
        if (s.phase==='discard') {
            const move=ginChoice(s.hands[1],s.blocked,s.known);
            return discardGin(s,move.c,move.dead<=10);
        }
        if (s.phase==='forced') return drawGin(s,'stock');
        const up=top(s.pile), current=ginCount(s.hands[1]);
        const choice=ginChoice([...s.hands[1],up],up,s.known);
        action=choice.dead<=Math.min(10,current.dead) || choice.cost<current.dead-flexibility(current.loose)-1
            ? 'pile' : s.phase==='offer' ? 'pass' : 'stock';
    }
    switch (s.phase) {
    case 'offer':
        if (action==='pass') {
            s.message=who(p)+' passed.';
            if (p===s.dealer) s.phase='forced';
            s.turn=1-p;
            return;
        }
        if (action==='pile') return drawGin(s,'pile');
        break;
    case 'forced':
    case 'draw':
        if (action==='stock' || (action==='pile' && s.phase==='draw')) return drawGin(s,action);
        break;
    case 'discard': {
        const c = selectedCard(s,action);
        if (c!==null && c!==s.blocked) {
            s.selected=s.selected.includes(c)?[]:[c];
            return 'select';
        }
        if (s.selected.length && (action==='out' || action==='knock')) {
            const count=ginCount(without(s.hands[0],s.selected));
            if (action==='knock' && count.dead>10) return false;
            return discardGin(s,s.selected[0],action==='knock');
        }
        break;
    }
    }
    return false;
}

// Cribbage. Every distinct combination contributes. A double run
// scores twice, but shorter runs inside it never score separately.
function countHand(hand,starter=null,crib=false) {
    const cards=starter===null ? hand : hand.concat(starter);
    const count=Array(14).fill(0), sums=Array(16).fill(0);
    sums[0]=1;
    let pairs=0;
    for (const c of cards) {
        pairs+=2*count[rank(c)]++;
        for (let i=15;i>=value(c);i--) sums[i]+=sums[i-value(c)];
    }
    let run=0,len=0,mult=1;
    for (let i=1;i<=13;i++) {
        if (!count[i]) {len=0;mult=1;continue;}
        len++;
        mult*=count[i];
        if (len>=3) run=len*mult;
    }
    const flush=hand.every(c=>suit(c)===suit(hand[0])) ?
        (starter!==null && suit(starter)===suit(hand[0])?5:crib?0:4) : 0;
    const nobs=starter!==null && hand.some(c=>rank(c)===11 && suit(c)===suit(starter))?1:0;
    const fifteens=sums[15]*2;
    return {fifteens,pairs,run,flush,nobs,total:fifteens+pairs+run+flush+nobs};
}
function cribChoice(cards,owns,lock=null) {
    // Compare all 15 discards across all 46 possible starters. Estimate
    // the other two crib cards from balanced samples of the unseen deck.
    const unseen=without(all,cards);
    let best=-Infinity, choice;
    for (let i=0;i<5;i++) for (let j=i+1;j<6;j++) {
        const toss=[cards[i],cards[j]];
        if (lock!==null && !toss.includes(lock)) continue;
        const keep=without(cards,toss);
        let sum=0;
        for (const [k,c] of unseen.entries()) {
            sum+=countHand(keep,c).total;
            for (const [u,v] of [[1,17],[11,32],[27,5],[36,21],[19,8],[3,39]]) {
                const crib=[...toss,unseen[(k+u)%46],unseen[(k+v)%46]];
                sum+=(owns?1:-1)*countHand(crib,c,true).total/6;
            }
        }
        if (sum>best) {best=sum;choice=toss;}
    }
    return choice;
}
function pegScore(run,c) {
    const cards=run.concat(c), next=points(cards);
    const tally=next===15 || next===31 ? 2 : 0;
    let same=1;
    for (let i=run.length-1;i>=0 && rank(run[i])===rank(c);i--) same++;
    const pairs=same*(same-1);
    let streak=0;
    const ranks=new Set();
    for (let i=cards.length-1;i>=0;i--) {
        const n=rank(cards[i]);
        if (ranks.has(n)) break;
        ranks.add(n);
        if (ranks.size>=3 && Math.max(...ranks)-Math.min(...ranks)+1===ranks.size) streak=ranks.size;
    }
    return {next,tally,pairs,streak,total:tally+pairs+streak};
}
function legal(s,p) {
    return s.hands[p].filter(c=>points(s.run)+value(c)<=31);
}
function pegChoice(s,p) {
    // Each player knows their own two discards, never the other pair.
    const ownToss=p===1 ? s.crib.slice(0,2) : s.crib.slice(2);
    const known=[...s.kept[p],...ownToss,s.starter,...s.played];
    const unknown=without(all,known);
    let best=-Infinity, move;
    for (const c of legal(s,p)) {
        const r=pegScore(s.run,c);
        if (r.total+s.score[p]>=target) return c;
        const next=s.run.concat(c);
        let risk=0,extra=0;
        if (s.passed===1-p || !s.hands[1-p].length) {
            for (const other of s.hands[p]) {
                if (c!==other && points(next)+value(other)<=31) extra=Math.max(extra,pegScore(next,other).total);
            }
        } else {
            for (const other of unknown) {
                if (points(next)+value(other)<=31) risk+=pegScore(next,other).total;
            }
        }
        const worth=r.total+extra-risk*Math.min(2,s.hands[1-p].length)/Math.max(1,unknown.length)
            -(r.next===5 ? .6 : 0)+value(c)*.005;
        if (worth>best) {best=worth;move=c;}
    }
    return move;
}
function beginPeg(s) {
    s.kept=s.hands.map(cards=>cards.slice());
    s.phase='peg';
    if (rank(s.starter)===11) {
        s.message='Jack turned up. '+who(s.dealer)+' +2 for heels.';
        award(s,s.dealer,2);
    } else s.message='Starter card · '+pip(s.starter)+'.';
}
function endCount(s,last,hit31) {
    if (!hit31) {
        const reason = s.played.length===8 ? 'last card' : 'go';
        s.message+=' '+who(last)+' +1 for '+reason+'.';
        award(s,last,1);
    }
    if (s.phase==='end') return;
    s.turn=s.hands[1-last].length ? 1-last : last;
    s.phase=s.played.length===8 ? 'show' : 'reset';
}
function peg(s,c) {
    const p=s.turn;
    if (c===null) {
        s.message=who(p)+' said go.';
        if (s.passed!==null) return endCount(s,1-p,false);
        s.passed=p;
        s.turn=1-p;
        if (!legal(s,s.turn).length) return endCount(s,s.turn,false);
        return;
    }
    const r=pegScore(s.run,c);
    s.hands[p]=without(s.hands[p],[c]);
    s.run.push(c);
    s.played.push(c);
    s.message=who(p)+' played '+pip(c)+'.';
    if (r.tally) s.message+=' '+r.next+' for 2.';
    if (r.pairs) s.message+=' '+({2:'Pair',6:'Three of a kind',12:'Four of a kind'})[r.pairs]+' for '+r.pairs+'.';
    if (r.streak) s.message+=' Run of '+r.streak+' for '+r.streak+'.';
    award(s,p,r.total);
    if (s.phase==='end') return;
    if (r.next===31 || s.played.length===8) return endCount(s,p,r.next===31);
    if (s.passed===1-p || !s.hands[1-p].length) {
        if (!legal(s,p).length) return endCount(s,p,false);
    } else s.turn=1-p;
}
function nextCount(s) {
    const crib=s.show.length===2;
    const p=s.show.length ? s.dealer : 1-s.dealer;
    return {p,crib,title:whose(p)+(crib?' crib':' hand')};
}
function showNext(s) {
    const {p,crib}=nextCount(s);
    const cards=crib?s.crib:s.kept[p];
    const breakdown=countHand(cards,s.starter,crib);
    const row={p,crib,breakdown};
    if (s.countEntry) row.guess=Number(s.countEntry);
    delete s.countEntry;
    s.show.push(row);
    s.message=whose(p)+(crib?' crib':' hand')+' scores '+breakdown.total+'.';
    if (crib) s.phase='between';
    award(s,p,breakdown.total);
}
function selectedCard(s,action) {
    if (!/^pick\d+$/.test(action)) return null;
    const c=Number(action.slice(4));
    return s.hands[0].includes(c)?c:null;
}
function playCrib(s,action) {
    const c=selectedCard(s,action);
    switch (s.phase) {
    case 'toss':
        if (c!==null) {
            if (s.selected.includes(c)) s.selected=without(s.selected,[c]);
            else if (s.selected.length<2) s.selected.push(c);
            else return false;
            return 'select';
        }
        if (action==='toss' && s.selected.length===2) {
            s.crib.push(...s.selected);
            s.hands[0]=without(s.hands[0],s.selected);
            s.selected=[];
            return beginPeg(s);
        }
        break;
    case 'peg': {
        const can=legal(s,s.turn);
        if (s.turn===1) {
            if (action==='computer') return peg(s,can.length ? pegChoice(s,1) : null);
        } else {
            if (action==='go' && !can.length) return peg(s,null);
            if (can.includes(c)) return peg(s,c);
        }
        break;
    }
    case 'reset':
        if (action==='reset') {
            s.run=[];
            s.passed=null;
            s.phase='peg';
            s.message='Count reset to zero.';
            return;
        }
        break;
    case 'show':
        if (action==='show') return showNext(s);
        if (action==='count-self' && s.countEntry===undefined) {
            s.countEntry='';
            return 'select';
        }
        if (s.countEntry===undefined) return false;
        if (action==='count-clear' && s.countEntry) s.countEntry='';
        else if (action==='count-cancel') delete s.countEntry;
        else if (/^digit[0-9]$/.test(action) && s.countEntry.length<2)
            s.countEntry=String(Number(s.countEntry+action.slice(5)));
        else return false;
        return 'select';
    }
    return false;
}
function act(s,action) {
    if (s.phase==='end') return false;
    if (s.phase==='between') {
        if (action!=='deal') return false;
        return deal(s);
    }
    return gin?playGin(s,action):playCrib(s,action);
}
function auto(s) {
    const computer=gin ? ['offer','forced','draw','discard'].includes(s.phase) : s.phase==='peg';
    if (computer && s.turn===1) return {action:'computer',delay:800};
    return null;
}

// Hints make recommendations only from what a player can see.
// In particular, the hidden starter never participates in a toss decision.
const pointLabel = n => n+' point'+(n===1?'':'s');
function ginHint(s) {
    if (s.layout) return 'Choose a card and then its new place. Try grouping equal ranks and consecutive cards of one suit. Done saves this order for the hand.';
    if (s.turn===1) return 'Watch the discard. If the computer takes it, avoid giving it nearby cards in that suit.';
    const hand=s.hands[0];
    if (s.phase==='forced') return 'Draw from the stock. Both players passed, so the opening discard is off limits this turn.';
    const drawing=s.phase!=='discard';
    const up=drawing ? top(s.pile) : s.blocked;
    const move=ginChoice(drawing?[...hand,up]:hand,up,s.publicTakes||[]);
    const after=ginCount(without(drawing?[...hand,up]:hand,[move.c]));
    const take=drawing?'Take '+pip(up)+', then ':'';
    if (drawing) {
        const now=ginCount(hand);
        const skip=s.phase==='offer'?'Pass':'Draw from the stock';
        if (move.dead>now.dead || (move.dead===now.dead && move.dead>10 &&
            move.cost>=now.dead-flexibility(now.loose)-1)) {
            return skip+'. Taking '+pip(up)+' and discarding '+pip(move.c)+' leaves '+move.dead+' deadwood. You have '+now.dead+' now.';
        }
    }
    const ready=!drawing && s.selected[0]===move.c;
    if (move.dead===0) return (ready?'Go gin with '+pip(move.c)+' selected':take+(drawing?'select ':'Select ')+pip(move.c)+' and go gin')+'. Your ten cards all fit melds, earning a 25-point bonus.';
    if (move.dead<=10) return (ready?'Knock now':take+(drawing?'select ':'Select ')+pip(move.c)+' and knock')+' with '+move.dead+' deadwood. A tie gives the computer an undercut.';
    const discard=take+(drawing?'discard ':'Discard ')+pip(move.c)+'. ';
    const newMeld=drawing && after.groups.find(a=>a.includes(up));
    if (newMeld) return discard+names(newMeld)+' makes a meld and leaves '+after.dead+' deadwood.';
    const pair=after.loose.find(c=>after.loose.some(k=>k!==c && rank(k)===rank(c)));
    if (pair!==undefined) return discard+'Keep '+names(after.loose.filter(c=>rank(c)===rank(pair)))+' to build a set. You’ll have '+after.dead+' deadwood.';
    return discard+'That leaves '+after.dead+' deadwood. Aim for 10 or less to knock.';
}
// Add only certain go or last-card points. Even if no opponent reply
// exists, that fact stays hidden until a go is declared.
function pegPreview(s,c) {
    const r=pegScore(s.run,c);
    if (r.next===31 || s.score[0]+r.total>=target) return r;
    if (s.played.length===7) r.bonus='last card';
    else if ((s.passed===1 || !s.hands[1].length) &&
        !s.hands[0].some(k=>k!==c && r.next+value(k)<=31)) r.bonus='go';
    if (r.bonus) r.total++;
    return r;
}
function pegReasons(r) {
    const parts=[];
    if (r.tally) parts.push('a total of '+r.next);
    if (r.pairs) parts.push(({2:'a pair',6:'three of a kind',12:'four of a kind'})[r.pairs]);
    if (r.streak) parts.push('a run of '+r.streak);
    if (r.bonus) parts.push(r.bonus);
    return parts.join(' and ');
}
function cribHint(s) {
    if (s.phase==='toss') {
        const toss=cribChoice(s.hands[0],!s.dealer,s.selected.length===1?s.selected[0]:null);
        const keep=without(s.hands[0],toss);
        const avg=without(all,s.hands[0]).reduce((n,c)=>n+countHand(keep,c).total,0)/46;
        const owner=s.dealer?'while limiting the computer’s crib':'plus a chance to score in your crib';
        const change=s.selected.length===2 && toss.some(c=>!s.selected.includes(c));
        return (change?'Switch to ':'Send ')+names(toss)+(change?' for':' to')+' the crib. Your four cards average '+avg.toFixed(1)+' points across possible starters, '+owner+'.';
    }
    if (s.phase==='reset') return 'Clear the count. The player who did not play last leads if they still have cards.';
    if (s.phase==='show') {
        if (s.countEntry!==undefined) return 'Start with groups totaling 15, then pairs, the longest runs, a flush and finally nobs. Include the starter. Each pair and each fifteen scores 2.';
        if (s.show.length===2) return 'Count '+(s.dealer?'the computer’s':'your')+' crib next. A crib flush needs all five cards, including the starter.';
        const p=s.show.length===1?s.dealer:1-s.dealer;
        return 'Count '+(p?'the computer’s':'your')+' hand with the starter. The nondealer scores first, then the dealer.';
    }
    if (s.turn===1) return 'Watch the running count. Scoring 15 or 31 earns 2 points, and a matching rank can make a pair.';
    const can=legal(s,0);
    if (!can.length) return 'Say Go. Every card in your hand would put the count over 31.';
    const c=pegChoice(s,0);
    const r=pegPreview(s,c);
    const lead='Play '+pip(c)+'. ';
    if (r.total) return lead+'You score '+pointLabel(r.total)+' for '+pegReasons(r)+'.';
    if (can.length===1) return lead+'It’s the only card you can add without going past 31.';
    if (s.passed===1 || !s.hands[1].length) return lead+'The count reaches '+r.next+'. You can keep playing while your cards fit.';
    return lead+'It brings the count to '+r.next+' and limits likely scoring replies from the remaining cards.';
}
function hint(s) {
    if (s.phase==='end') return 'The match is complete. Start a new game to play again.';
    if (s.phase==='between') return 'Deal the next hand. '+(s.dealer?'You deal':'The computer deals')+' next.';
    return gin ? ginHint(s) : cribHint(s);
}

const ginRules = `
<p>Reach 100 points before the computer. Each player gets ten cards. Collect sets of three or four of a kind and runs of three or more consecutive cards in one suit. Aces are low. A card can belong to only one meld.</p>
<h3>Draw and discard</h3>
<p>You get first choice of the opening discard in hand one. The deal alternates after that. If the nondealer passes, the dealer can take it. If both pass, the nondealer draws from the stock.</p>
<p>On each later turn, take the top discard or draw a hidden card from the stock. Select one of your eleven cards to discard. The gold arrow marks your new card. A face-up card you just took must stay in your hand for this turn.</p>
<p>Choose Arrange, select a card, then select its new position or use the move buttons. Done keeps your order and adds new draws on the right. Sorting restores automatic order. The arrangement never changes your score.</p>
<h3>Knock or go gin</h3>
<p>Unmatched cards are deadwood. Aces count 1, face cards 10 and other cards their number. Matching bars mark cards in a meld. The table automatically finds your lowest deadwood. With a discard selected, you see the points that would remain.</p>
<p>At 10 or fewer, knock to discard and end the hand. The defender can add loose cards to the knocker’s melds, called laying off. The table chooses the best defense automatically. Zero deadwood is gin and prevents layoffs.</p>
<h3>Score the hand</h3>
<p>A successful knock scores the difference in deadwood. If the defender ties or beats a regular knock, they get the difference plus 25 for an undercut. Gin scores the opponent’s deadwood plus 25. If two stock cards remain after a discard without a knock, the hand is drawn. This version uses no big gin or end-of-match bonuses.</p>`;
const cribRules = `
<p>First to 121 wins immediately, even during a count. The two pegs on each track mark your current and previous scores. The first dealer is chosen at random. The deal then alternates.</p>
<h3>Build the crib</h3>
<p>Both players get six cards. Choose two to contribute to the dealer’s extra hand, the crib. Select two cards to preview what your other four score before the starter is turned up. A jack gives the dealer 2 points for heels.</p>
<h3>Peg up to 31</h3>
<p>The nondealer plays first. Take turns adding a card to the running count without going over 31. Aces count 1, faces 10, all others their number. The numbers under your cards preview the new count and any guaranteed points for that play. You must play if you can. Say Go if you cannot. Your opponent keeps playing until both sides are stuck or the count reaches 31.</p>
<p>Make 15 or 31 for 2 points. Match the previous rank for 2, make three of a kind for 6 or four for 12. Score the length of the longest run ending in your play, at least three consecutive ranks in any order. Aces are low. For instance, 4, 6, 5 gives 3 for the run and 2 for fifteen.</p>
<p>The final player in a sequence gets 1 point for go or last card, unless the count is exactly 31. Clear the count. The other player leads if they still have cards.</p>
<h3>Count the hands</h3>
<p>Once all eight cards have been played, count the nondealer’s hand, dealer’s hand and then the crib, each with the starter. The table counts automatically when you turn over each hand. Open the score breakdown to see the individual combinations. Choose Count myself to enter your own total before checking. The full score always counts. After all three hands are scored, compare your toss with the other possible choices.</p>
<p>Score every combination totaling 15 for 2, every pair for 2, and every longest run of at least three for its length. Duplicate ranks can make multiple runs. Four cards of a suit in your hand score 4, or 5 if the starter matches. A crib flush requires all five cards. A jack in your hand or crib matching the starter’s suit scores 1 for nobs.</p>`;

const buttons = (...actions) => '<div class="pair-actions">'+actions.join('')+'</div>';
const backs = n => '<div class="pair-backs" aria-hidden="true">'+T.hand(Array(n).fill(-1))+'</div>';
function scoreboard(s) {
    const side = p => '<div class="pair-tally"><span>'+who(p)+'</span><b>'+s.score[p]+'</b></div>';
    const tracks = s.score.map((pts,p)=>{
        const at=v=>Math.min(100,v*100/target).toFixed(3)+'%';
        return '<div class="pair-track" style="--total:'+at(pts)+';--prior:'+at(s.previous[p])+'"></div>';
    }).join('');
    return `<div class="pair-score">
        ${side(0)}
        <div class="pair-goal"><b>Hand ${s.number}</b><span>First to ${target}</span></div>
        ${side(1)}
    </div>
    <div class="pair-tracks" aria-hidden="true">${tracks}</div>`;
}
const pack = (caption,contents) =>
    '<div class="pair-pack"><div>'+contents+'</div><span class="pair-label">'+caption+'</span></div>';
const line = (caption,other='') => '<div class="pair-line"><span>'+caption+'</span>'+other+'</div>';
const log = text => '<div class="pair-log">'+T.inlineCards(text)+'</div>';
const prompt = (s,title) => '<div class="pair-prompt">'+(s.message ? log(s.message):'')+T.note(title)+'</div>';
const names = a => a.map(pip).join(' ');
const sets = h => h.groups.map(names).join(' · ');
const nextButton = s => s.phase==='between' ? buttons(T.button('Deal next hand','deal')) : '';

// The short bars stay visible even when eleven cards overlap on a phone.
function ginHand(cards,h,discarding=false,selected=null,blocked=null,fresh=null,editing=false) {
    const faces=cards.map((c,i)=>{
        const group=h.groups.findIndex(a=>a.includes(c));
        const laid=h.laid.includes(c);
        const role=laid?'laid off':group!==-1?'meld '+(group+1):c===selected&&!editing?'discard':value(c)+' deadwood';
        const place=editing?', position '+(i+1)+(selected===null?', select to move':c===selected?', release':', move here'):'';
        const marker=laid?'gin-laid':group===-1?'':'gin-fit gin-fit-'+group;
        return T.card(c,editing?'place'+c:discarding?'pick'+c:null,{
            selected:c===selected,disabled:!editing && c===blocked,
            label:T.name(c)+', '+role+place+(c===blocked?', must keep':c===fresh?', just drawn':''),
            cls:marker+(c===fresh?' gin-fresh':'')
        });
    });
    return '<div class="hand" style="--count:'+cards.length+'">'+faces.join('')+'</div>';
}
function ginReport(s) {
    const r=s.report;
    const rows=r.hands.map((h,p) => {
        const lay=h.laid.length?'Laid off '+names(h.laid):'';
        return `<section class="pair-reveal">
            ${line(whose(p)+' hand','<b>'+h.dead+' deadwood</b>')}
            ${ginHand([...h.groups.flat(),...h.laid,...h.loose],h)}
            ${log([sets(h) || 'No melds',lay].filter(Boolean).join(' · '))}
        </section>`;
    }).join('');
    return T.note(r.title)+log(r.detail)+rows+nextButton(s);
}
function ginTable(s) {
    if (s.report) return ginReport(s);
    const up=top(s.pile), busy=s.turn===1, pick=s.phase==='discard'&&!busy;
    const editing=!!s.layout;
    const selected=editing?undefined:s.selected[0];
    const after=ginCount(editing?s.hands[0]:without(s.hands[0],s.selected));
    const stock=!busy && !editing && ['draw','forced'].includes(s.phase);
    const discard=!busy && !editing && ['offer','draw'].includes(s.phase);
    const piles=pack('Stock · '+s.draw.length,T.card(-1,stock?'stock':null,{label:'Draw from the stock',cls:'pair-stock'}))+
        pack('Discard',up===undefined ? '<span class="pair-empty"></span>' :
            T.card(up,discard?'pile':null,{label:(discard?'Take ':'')+T.name(up)}));
    const cards=editing?s.layout.cards:ginOrder(s);
    const held=editing?s.layout.held:null;
    const controls=editing?
        T.button('Cancel','cancel-order','secondary')+T.button('Done','finish-order'):
        T.button(s.bySuit?'Sort by rank':'Sort by suit','arrange','secondary')+
        T.button('Arrange','organize','secondary',busy);
    let tip,actions='';
    if (editing) {
        const i=cards.indexOf(held);
        tip=held===null?'Choose a card to move.':pip(held)+' in slot '+(i+1)+'. Choose its new position.';
        actions=buttons(T.button('Move left','left','secondary',i<=0),
            T.button('Move right','right','secondary',i<0 || i===cards.length-1));
    } else if (busy) tip=s.phase==='discard'?'Computer is discarding…':'Computer is choosing…';
    else if (pick) {
        const close=after.dead===0?'Go gin':'Knock';
        const canKnock=selected!==undefined && after.dead<=10;
        if (selected===undefined) {
            const best=ginChoice(s.hands[0],s.blocked,[]).dead;
            tip=best===0?'Gin is possible. Select a discard.':
                best<=10?'You can knock. Select a discard.':'Select a discard. Knock at 10 or less.';
        } else if (canKnock) {
            tip=s.draw.length===2?'Discard means a draw. '+close+' to settle.':
                (after.dead?'Knocking':'Going gin')+' ends the hand. Discard plays on.';
        } else {
            tip=s.draw.length===2?'Over 10. Discard ends in a draw.':
                'Knock needs 10 or less. You’re '+(after.dead-10)+' over.';
        }
        actions=buttons(T.button('Discard'+(selected===undefined?'':' '+pip(selected)),'out',canKnock?'secondary':'',selected===undefined),
            T.button(close,'knock',canKnock?'':'secondary',!canKnock));
    } else {
        tip=s.phase==='offer'?'Take '+pip(up)+' or pass. Build sets and runs.':
            s.phase==='forced'?'Both passed. Draw from the stock.':'Draw a card to start your turn.';
        actions=buttons(stock ? T.button('Draw stock','stock'):'',
            discard ? T.button('Take '+pip(up),'pile',stock?'secondary':''):'',
            s.phase==='offer'?T.button('Pass','pass','secondary'):'');
    }
    return `<div class="pair-field">${scoreboard(s)}<div class="pair-opponent">
        ${backs(s.hands[1].length)}
        <span class="pair-label">Computer · ${s.hands[1].length} cards</span>
    </div>
    <div class="pair-piles">${piles}</div></div>
    <div class="pair-console">${editing?T.note(tip):prompt(s,tip)}
    <div class="pair-player">
        ${line(editing?'Arrange':'Your hand','<div class="gin-tools">'+controls+'</div>')}
        ${ginHand(cards,after,pick,editing?held:selected,pick?s.blocked:null,pick?top(s.hands[0]):null,editing)}
        <div class="pair-melds"><b>${selected===undefined?'':ginCount(cards).dead+' → '}${after.dead} deadwood</b><span>${after.groups.map((a,i)=>'<span class="gin-meld gin-fit-'+i+'">'+names(a)+'</span>').join(' ') || 'No melds yet'}</span></div>
    </div>${actions}</div>`;
}
function countDetails(b) {
    const parts = [['Fifteens',b.fifteens],['Pairs',b.pairs],['Runs',b.run],['Flush',b.flush],['Nobs',b.nobs]];
    return parts.filter(([,n])=>n).map(([name,n])=>name+' +'+n).join(' · ') || 'No scoring combinations';
}
// Count the individual combinations for the player to inspect. This is
// only for exposed hands. Toss analysis uses the faster aggregate counter.
function explainCount(hand,starter,b,finished) {
    if (!b.total) return log(countDetails(b));
    const cards=hand.concat(starter).sort(alpha);
    const fifteens=[],pairs=[];
    let runs=[],longest=2;
    for (let mask=1;mask<32;mask++) {
        const combo=cards.filter((_,i)=>mask & (1<<i));
        if (points(combo)===15) fifteens.push(names(combo));
        if (combo.length===2 && rank(combo[0])===rank(combo[1])) pairs.push(names(combo));
        if (combo.length<3 || combo.length<longest || !combo.every((c,i)=>!i || rank(c)===rank(combo[i-1])+1)) continue;
        if (combo.length>longest) runs=[];
        longest=combo.length;
        runs.push(names(combo));
    }
    const item=(title,items,pts)=>items.length?
        '<li><b>'+title+' · '+items.length+' × '+pts+'</b> '+items.join(' · ')+'</li>':'';
    const breakdown='<ul>'+item('Fifteens',fifteens,2)+item('Pairs',pairs,2)+item('Runs',runs,longest)+
        (b.flush?'<li><b>Flush</b> '+b.flush+' cards in '+ '♣♦♥♠'[suit(hand[0])]+'</li>':'')+
        (b.nobs?'<li><b>Nobs</b> J'+'♣♦♥♠'[suit(starter)]+' matches the starter’s suit.</li>':'')+'</ul>';
    return '<details class="pair-detail"'+(finished?' open':'')+'><summary>'+countDetails(b)+'</summary>'+breakdown+'</details>';
}
const countedCards=(s,p,crib)=>`<div class="pair-counted">
    ${T.hand((crib?s.crib:s.kept[p]).slice().sort(alpha))}
    ${pack('Starter',T.card(s.starter))}
</div>`;
const countActions=()=>buttons(T.button('Auto-count','show'),T.button('Count myself','count-self','secondary'));
function practiceCount(s) {
    const {p,crib,title}=nextCount(s);
    const entry=s.countEntry;
    const keys=[1,2,3,4,5,6,7,8,9,0].map(n=>T.button(n,'digit'+n,'secondary',entry.length===2)).join('');
    return `<section class="pair-practice">
        <div>
            ${T.note(title+' · Include the starter')}
            ${countedCards(s,p,crib)}
            ${log('Practice only. Full points always count.')}
        </div>
        <div>
            <div class="pair-entry">
                <output aria-live="polite">Your count <b>${entry || '–'}</b></output>
                ${T.button('Clear','count-clear','secondary',!entry)}
            </div>
            <div class="pair-keys" role="group" aria-label="Enter your count">${keys}</div>
            ${buttons(T.button(entry?'Check count':'Auto-count','show'),T.button('Cancel','count-cancel','secondary'))}
        </div>
    </section>`;
}
function countFeedback(guess,total) {
    if (guess===undefined) return '';
    const d=guess-total;
    const result=d===0?'Exactly right':Math.abs(d)+(d<0?' short':' over');
    return '<div class="pair-feedback" role="status">You counted '+guess+' · <b>'+result+'</b></div>';
}
// Hindsight only. Neither the opponent's toss nor the crib score is
// available for comparison until the actual crib has been counted.
function compareTosses(s) {
    if (s.show.length!==3) return '';
    const tossed=s.crib.slice(2), other=s.crib.slice(0,2);
    const six=s.kept[0].concat(tossed).sort(alpha);
    const rows=[];
    for (let i=0;i<5;i++) for (let j=i+1;j<6;j++) {
        const pair=[six[i],six[j]];
        const actual=pair.every(c=>tossed.includes(c));
        const hand=countHand(without(six,pair),s.starter).total;
        const crib=countHand(other.concat(pair),s.starter,true).total;
        rows.push({pair,actual,hand,crib,net:hand+(s.dealer?-crib:crib)});
    }
    rows.sort((a,b)=>b.net-a.net || b.actual-a.actual);
    const how=s.dealer?'Subtract the computer’s crib.':'Add your crib.';
    const body=rows.map(r=>`<tr${r.actual?' class="pair-actual"':''}>
        <th scope="row">${names(r.pair)}${r.actual?' · You':''}</th>
        <td>${r.hand}</td><td>${r.crib}</td><td>${r.net}</td>
    </tr>`).join('');
    return `<details class="pair-detail pair-tosses"${s.phase==='end'?' open':''}>
        <summary>Compare all 15 tosses</summary>
        <table>
            <caption>With starter ${pip(s.starter)} and the computer’s ${names(other)}. ${how} Pegging excluded.</caption>
            <thead><tr><th scope="col">Toss</th><th scope="col">Hand</th><th scope="col">Crib</th><th scope="col">Net</th></tr></thead>
            <tbody>${body}</tbody>
        </table>
    </details>`;
}
function countTable(s) {
    const rows=s.show.map(({p,crib,breakdown:b,guess},i) => `
        <section class="pair-reveal">
            ${line(whose(p)+(crib?' crib':' hand'),'<b>+'+b.total+'</b>')}
            ${countedCards(s,p,crib)}
            ${countFeedback(guess,b.total)}
            ${explainCount(crib?s.crib:s.kept[p],s.starter,b,s.phase==='end'||(guess!==undefined && i===s.show.length-1))}
        </section>`).join('');
    const more=s.phase==='show' ? T.note('Next · '+nextCount(s).title)+countActions() : nextButton(s);
    const tally='This deal · You +'+s.tally[0]+' · Computer +'+s.tally[1];
    return T.note(tally)+rows+compareTosses(s)+more;
}
function pegHand(s,choices) {
    return '<div class="pair-pegs">'+s.hands[0].map(c=>{
        const valid=choices.includes(c);
        const r=valid?pegPreview(s,c):null;
        const count=r?'count '+r.next+(r.total?', score '+pointLabel(r.total)+' for '+pegReasons(r):''):'over 31';
        const face=T.card(c,'pick'+c,{disabled:!valid,label:T.name(c)+', '+count});
        const preview=r?r.next+(r.total?' <b>+'+r.total+'</b>':''):'Over';
        return '<div>'+face+'<span aria-hidden="true">'+preview+'</span></div>';
    }).join('')+'</div>';
}
function cribTable(s) {
    if (s.countEntry!==undefined) return practiceCount(s);
    if (s.show.length) return countTable(s);
    const tossing=s.phase==='toss', playing=s.phase==='peg' && s.turn===0;
    const choices=playing?legal(s,0):[];
    const cribLabel=whose(s.dealer)+' crib';
    const crib=pack(cribLabel,backs(s.crib.length));
    const opponent=pack('Computer',s.hands[1].length?backs(s.hands[1].length):'<span class="pair-empty"></span>');
    const starter=pack('Starter',T.card(tossing?-1:s.starter));
    const tally=points(s.run);
    let actions='',tip;
    if (tossing) {
        tip=s.dealer?'Computer’s crib. Give away two cards.':'Your crib. Choose two cards to score later.';
        actions=buttons(T.button('Send to crib · '+s.selected.length+'/2','toss','',s.selected.length!==2));
    } else if (s.phase==='reset') {
        tip='New count. '+(s.turn?'Computer leads.':'You lead.');
        actions=buttons(T.button('Clear the count','reset'));
    } else if (s.phase==='show') {
        tip=nextCount(s).title+' counts first.';
        actions=countActions();
    } else if (s.phase==='end') tip=who(s.score[0]>=121?0:1)+' reached 121.';
    else if (playing) {
        tip=choices.length ? (s.passed===1?'Computer cannot play. ':'')+
            (tally>21?'Play a card worth '+(31-tally)+' or less.':'Play a card. Stay at 31 or below.'):'No card fits. Say go.';
        if (!choices.length) actions=buttons(T.button('Go','go'));
    } else tip='Computer is playing…';
    const table=tossing ? '' : `<div class="pair-count">
        <div class="pair-total"><span>Count</span><b>${tally}</b></div>
        ${s.run.length?T.hand(s.run):'<span class="pair-log">Play up to 31</span>'}
    </div>`;
    const cards=s.hands[0];
    const legalCards=tossing?(s.selected.length===2?s.selected:cards):choices;
    const countPreview=playing && choices.length;
    let caption=cards.length===1?'1 card':cards.length+' cards';
    if (tossing) {
        caption=s.selected.length===2 ? pointLabel(countHand(without(cards,s.selected)).total)+' before starter' : 'Keep four';
    } else if (countPreview) caption='New count · +points';
    return `<div class="pair-field">${scoreboard(s)}
        <div class="pair-rack">${opponent}${starter}${crib}</div>${table}</div>
        <div class="pair-console">${prompt(s,tip)}
        <div class="pair-player">
            ${line('Your hand','<b>'+caption+'</b>')}
            ${countPreview?pegHand(s,choices):cards.length?T.hand(cards,tossing||playing?'pick':null,{selected:s.selected,legal:legalCards}):log('All four cards played')}
        </div>${actions}</div>`;
}
function render(s) {
    const recap=gin ? s.report : s.show.length || s.countEntry!==undefined;
    return '<div class="pair-table '+(gin?'pair-gin':'pair-crib')+(recap?' pair-recap':'')+'">'+
        (recap ? scoreboard(s):'')+(gin?ginTable(s):cribTable(s))+'</div>';
}
window.cardGame = {rules:gin?ginRules:cribRules,start,act,render,auto,result,hint,canUndo:false};
})();

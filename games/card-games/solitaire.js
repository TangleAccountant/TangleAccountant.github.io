// A pile's last card is the exposed end. A choice identifies a pile and
// a suffix length, so even identical Spider cards have distinct actions.
(() => {
    'use strict';
    const {id, deck, shuffle, rank, suit, name, card, button, note} = window.Table;
    const spider = id === 'spider', free = id === 'freecell', klondike = id === 'klondike';
    const width = spider ? 10 : free ? 8 : 7;
    const suits = ['clubs', 'diamonds', 'hearts', 'spades'];
    const symbols = ['♣', '♦', '♥', '♠'];
    const modes = spider ? {one: '1 suit', two: '2 suits', four: '4 suits'}
        : klondike ? {one: 'Draw 1', three: 'Draw 3'} : undefined;
    const rightStock = () => klondike && document.body.dataset.stock === 'right';
    const quickMoves = () => !spider && document.body.dataset.quick === 'on';
    const top = a => a[a.length - 1];
    const value = c => rank(c) === 14 ? 1 : rank(c);
    const red = c => suit(c) === 1 || suit(c) === 2;
    const piles = n => Array.from({length:n}, () => []);
    const columns = Array.from({length:width}, (_, i) => 't' + i);
    const cells = free ? ['r0','r1','r2','r3'] : [];
    const homes = spider ? [] : ['f0','f1','f2','f3'];
    const targets = [...columns, ...cells, ...homes];
    const sources = [...columns, ...cells, ...(klondike ? ['w', ...homes] : [])];

    function start(rng, mode) {
        mode = modes && Object.hasOwn(modes, mode) ? mode : 'one';
        const span = 13 * ({one:1, two:2, four:4}[mode]);
        const cards = spider ? shuffle(Array.from({length:104}, (_, i) => 51 - i % span), rng) : deck(rng);
        const table = piles(width);
        if (klondike) {
            for (let row = 0; row < width; row++)
                for (let i = row; i < width; i++) table[i].push(cards.pop());
        } else {
            const n = spider ? 54 : 52;
            for (let i = 0; i < n; i++) table[i % width].push(cards.pop());
        }
        return {
            mode, table, down:table.map(col => free ? 0 : col.length - 1),
            stock:cards, waste:[], reserve:piles(cells.length), foundations:piles(homes.length),
            runs:[], moves:0, pick:null, tip:null, last:null, message:''
        };
    }

    const index = key => Number(key.slice(1));
    function pile(s, key) {
        if (key === 'w') return s.waste;
        return ({t:s.table, r:s.reserve, f:s.foundations})[key[0]][index(key)];
    }
    function location(key) {
        if (key === 'w') return 'the waste';
        const i = index(key);
        if (key[0] === 'f') return 'the ' + suits[i] + ' foundation';
        return (key[0] === 't' ? 'column ' : 'cell ') + (i + 1);
    }
    const follows = (a,b) => value(a) === value(b) + 1 &&
        (spider ? suit(a) === suit(b) : red(a) !== red(b));

    function available(s, key) {
        const a = pile(s,key);
        if (!a.length) return 0;
        if (key[0] !== 't') return 1;
        let i = a.length - 1;
        while (i > s.down[index(key)] && follows(a[i-1],a[i])) i--;
        return a.length - i;
    }

    // A destination column cannot also serve as a staging column.
    function capacity(s, to = null) {
        const spaces = s.reserve.filter(a => !a.length).length;
        const empty = s.table.filter((a,i) => !a.length && columns[i] !== to).length;
        return (spaces + 1) * 2 ** empty;
    }
    function accepts(s, p, to) {
        if (p.key === to) return false;
        const a = pile(s,to), c = pile(s,p.key).at(-p.n);
        if (to[0] === 'r') return !a.length && p.n === 1;
        if (to[0] === 'f') return p.n === 1 && suit(c) === index(to) && value(c) === a.length + 1;
        if (free && p.n > capacity(s,to)) return false;
        if (!a.length) return !klondike || value(c) === 13;
        return value(top(a)) === value(c) + 1 && (spider || red(top(a)) !== red(c));
    }
    function* moves(s) {
        for (const key of sources) {
            for (let n = available(s,key); n > 0; n--) {
                const p = {key,n};
                for (const to of targets) {
                    if (accepts(s,p,to)) yield {p,to};
                }
            }
        }
    }

    function expose(s, key) {
        if (key[0] !== 't') return;
        const i = index(key), a = s.table[i];
        if (s.down[i] && s.down[i] === a.length) s.down[i]--;
        while (spider && available(s,key) === 13) {
            s.runs.push(suit(top(a)));
            a.length -= 13;
            if (s.down[i] && s.down[i] === a.length) s.down[i]--;
        }
    }

    function complete(s) {
        return spider ? s.runs.length === 8 : s.foundations.every(a => a.length === 13);
    }
    function record(s, p, to, message) {
        s.moves++;
        delete s.manual;
        s.last = p ? {from:p.key, n:p.n, to} : null;
        s.pick = s.tip = null;
        s.message = message;
        return true;
    }
    function move(s, p, to) {
        const a = pile(s,p.key), b = pile(s,to);
        const oldRuns = s.runs.length;
        const flipped = p.key[0] === 't' && a.length > p.n && a.length - p.n === s.down[index(p.key)];
        b.push(...a.splice(-p.n));
        expose(s,p.key);
        expose(s,to);
        const msg = oldRuns < s.runs.length ? 'Run cleared. ' + s.runs.length + ' of 8 complete.'
            : flipped ? 'Uncovered the ' + name(top(a)) + '.' : '';
        return record(s,p,to,msg);
    }

    const drawSize = s => s.mode === 'three' ? 3 : 1;
    function canDraw(s) {
        if (klondike) return !!(s.stock.length || s.waste.length);
        return spider && s.stock.length >= width && s.table.every(a => a.length);
    }
    function explain(s, message) {
        s.message = message;
        return 'select';
    }
    function draw(s) {
        if (!canDraw(s)) {
            if (spider && s.stock.length) return explain(s, 'Fill every empty column before dealing another row.');
            return false;
        }
        if (spider) {
            const n = s.runs.length;
            for (const key of columns) {
                pile(s,key).push(s.stock.pop());
                expose(s,key);
            }
            return record(s,null,null,n === s.runs.length ? 'Dealt one card to each column.' : 'Run cleared.');
        }
        if (!s.stock.length) {
            s.stock = s.waste.reverse();
            s.waste = [];
            return record(s,null,null,'Stock turned over. Tap the stack to draw.');
        }
        const count = Math.min(drawSize(s), s.stock.length);
        for (let i = 0; i < count; i++) s.waste.push(s.stock.pop());
        return record(s,null,null,'Drew the ' + name(top(s.waste)) + '.');
    }

    // In draw-one, each waste/stock card is reachable on a fresh pass. With
    // descending open columns the lowest remaining rank is always playable.
    // Offer Finish on that proof alone, without inspecting any stock identity.
    function finish(s, apply = false) {
        if (spider || s.down.some(Boolean) || complete(s)) return false;
        const cycle = klondike && drawSize(s) === 1 && (s.stock.length || s.waste.length);
        if (cycle) {
            const total = [...s.table,...s.foundations,s.stock,s.waste].reduce((n,a) => n+a.length,0);
            if (total !== 52 || !s.table.every(a => a.every((c,i) => !i || follows(a[i-1],c)))) return false;
            if (!apply) return true;
        } else if (s.stock.length) return false;
        const stock = s.stock.slice(), waste = s.waste.slice();
        const from = [...s.table, ...s.reserve].map(a => a.slice()).concat([waste]);
        const foundations = s.foundations.map(a => a.slice());
        let moved, skipped = 0;
        do {
            moved = false;
            for (const a of from) {
                if (!a.length) continue;
                const b = foundations[suit(top(a))];
                if (value(top(a)) !== b.length + 1) continue;
                b.push(a.pop());
                moved = true;
            }
            if (moved) skipped = 0;
            else if (cycle && skipped++ <= stock.length + waste.length && (stock.length || waste.length)) {
                if (stock.length) waste.push(stock.pop());
                else while (waste.length) stock.push(waste.pop());
                moved = true;
            }
        } while (moved);
        if (stock.length || !foundations.every(a => a.length === 13) || from.some(a => a.length)) return false;
        if (!apply) return true;
        s.foundations = foundations;
        for (const a of [...s.table, ...s.reserve, s.stock, s.waste]) a.length = 0;
        return record(s,null,null,'All four foundations are complete.');
    }

    const safeHome = (levels,c) => value(c) <= 2 || levels.every((level,i) =>
        ([1,2].includes(i) === red(c)) || level >= value(c)-1);

    // A card can be retired when both opposite-color cards that might
    // need it have already gone home. Stop at the edge of visible information.
    function homePlan(s) {
        if (spider) return [];
        const levels = s.foundations.map(a => a.length);
        const plan = [];
        const piles = [...columns,...cells,...(klondike ? ['w'] : [])].map(key => ({
            key, cards:pile(s,key), end:pile(s,key).length,
            stop:key[0] === 't' ? s.down[index(key)] : key === 'w' ? Math.max(0,s.waste.length-1) : 0
        }));
        let added;
        do {
            added = false;
            for (const a of piles) {
                if (a.end <= a.stop) continue;
                const c = a.cards[a.end-1];
                if (levels[suit(c)]+1 !== value(c) || !safeHome(levels,c)) continue;
                plan.push(a.key);
                levels[suit(c)]++;
                a.end--;
                added = true;
            }
        } while (added);
        return plan;
    }
    function sendHome(s) {
        const plan = homePlan(s);
        if (!plan.length) return false;
        for (const key of plan) {
            const c = pile(s,key).pop();
            s.foundations[suit(c)].push(c);
            expose(s,key);
        }
        return record(s,null,null,plan.length === 1 ? 'One card sent home.' : plan.length + ' cards sent home.');
    }

    // Selecting the full movable run from the large end card is easier
    // than tapping a narrow, overlapping strip on a phone.
    function longerRun(s, pick = s.pick) {
        if (!pick || pick.key[0] !== 't') return null;
        const {key} = pick;
        for (let n = available(s,key); n > pick.n; n--) {
            const p = {key,n};
            if (columns.some(to => accepts(s,p,to))) return p;
        }
        return null;
    }

    function quickDestination(s, p) {
        if (!quickMoves() || s.manual || s.pick || s.tip || p.key[0] === 'f' || longerRun(s,p)) return null;
        const options = [...columns,...homes].filter(to => accepts(s,p,to) && meaningful(s,p,to));
        if (options.length !== 1) return null;
        const to = options[0];
        if (to[0] === 'f' && !safeHome(s.foundations.map(a => a.length), top(pile(s,p.key)))) return null;
        return to;
    }

    function act(s, action) {
        if (complete(s)) return false;
        if (quickMoves() && action === 'manual') {
            s.manual = !s.manual;
            return 'select';
        }
        if (free && action === 'find') {
            s.find = s.find == null ? 0 : null;
            return 'select';
        }
        if (free && s.find != null && /^rank-(?:[1-9]|1[0-3])$/.test(action)) {
            const rank = Number(action.slice(5));
            s.find = rank === s.find ? 0 : rank;
            return 'select';
        }
        if (action === 'play-hint') {
            if (!s.tip) return false;
            const {p,to} = s.tip;
            if (to === 'draw') return draw(s);
            if (!sources.includes(p?.key) || !targets.includes(to) || p.n < 1 ||
                p.n > available(s,p.key) || !accepts(s,p,to)) return false;
            return move(s,p,to);
        }
        if (action === 'home') return sendHome(s);
        if (action === 'extend') {
            const p = longerRun(s);
            if (!p) return false;
            s.pick = p;
            return explain(s,'');
        }
        const guided = !!s.tip;
        s.tip = null;
        if (action === 'draw') return draw(s);
        if (action === 'finish') return finish(s,true);
        const match = /^([trf]\d|w):(\d{1,2})$/.exec(action);
        if (!match) return false;
        const [,key,count] = match, n = Number(count), p = s.pick;
        if (!targets.includes(key) && !(klondike && key === 'w')) return false;
        const a = pile(s,key);
        if (n > a.length || (!n && a.length)) return false;
        if (p && key !== 'w' && n <= 1 && accepts(s,p,key)) return move(s,p,key);
        if (p && key === p.key && p.n === n) {
            const home = 'f' + suit(top(a));
            if (!spider && n === 1 && accepts(s,p,home)) return move(s,p,home);
            s.pick = null;
            return explain(s,'');
        }
        if (p && free && key[0] === 't' && n <= 1 && p.key !== key && p.n > capacity(s,key)
            && (!n || follows(top(a),pile(s,p.key).at(-p.n)))) {
            const limit = capacity(s,key);
            return explain(s, 'The limit here is ' + limit + (limit === 1 ? ' card.' : ' cards.') + ' Free another cell or column.');
        }
        if (!n || !sources.includes(key)) {
            if (key[0] === 'f') return explain(s, 'Build each suit from ace to king, one card at a time.');
            if (key[0] === 'r') return explain(s, 'Select one exposed card for this cell.');
            return explain(s, klondike ? 'Only a king or a run starting with a king can fill a space.'
                : 'Select a card or run first.');
        }
        if (n > available(s,key)) {
            return explain(s, spider ? 'Move a descending run of one suit, or select a single exposed card.'
                : 'Select a descending run of alternating colors, or a single exposed card.');
        }
        const choice = {key,n};
        const to = !guided && quickDestination(s,choice);
        if (to) return move(s,choice,to);
        s.pick = choice;
        delete s.manual;
        return explain(s,'');
    }

    // Compare public moves only. Never look at the next stock card or a
    // covered card, and avoid suggesting a direct reversal when possible.
    function priority(s, p, to) {
        const a = pile(s,p.key), b = pile(s,to), c = a.at(-p.n);
        const t = p.key[0] === 't', n = a.length - p.n;
        const flips = t && n > 0 && n === s.down[index(p.key)];
        let score = flips ? 46 : 0;
        if (s.last && s.last.to === p.key && s.last.from === to && s.last.n === p.n) score -= 90;
        if (p.key[0] === 'f') return -120;
        if (to[0] === 'f') {
            const safe = safeHome(s.foundations.map(f => f.length), c);
            return score + (safe ? 82 : 12);
        }
        if (to[0] === 'r') score -= 22;
        if (p.key === 'w' || p.key[0] === 'r') score += 25;
        if (t && !n) score += 18;
        if (t && n && !flips && follows(a[n-1],c)) score -= 26;
        if (t && n && !flips && !spider && s.foundations[suit(a[n-1])].length + 1 === value(a[n-1])) score += 32;
        if (spider && b.length && suit(top(b)) === suit(c)) {
            score += available(s,to) + p.n === 13 ? 130 : 30;
        }
        return score + (b.length ? p.n + 5 : -4);
    }

    // Moving a whole column to an empty one, or swapping free cells,
    // just exchanges identical spaces.
    function meaningful(s,p,to) {
        return !(to[0] === 'r' && p.key[0] === 'r') &&
            !(to[0] === 't' && p.key[0] === 't' && !pile(s,to).length && p.n === pile(s,p.key).length);
    }
    function clearSelection(s) {
        s.pick = s.tip = null;
        delete s.manual;
        s.message = '';
    }
    function reason(s,p,to) {
        if (to === 'draw') return spider ? 'A fresh row gives you ten new cards to build on.'
            : s.stock.length ? 'Look for a new play from the stock.' : 'Try another pass through the waste.';
        const a = pile(s,p.key), b = pile(s,to);
        const n = a.length - p.n, c = a[n];
        if (spider && b.length && suit(top(b)) === suit(c) && available(s,to) + p.n === 13)
            return 'This clears a complete suited run.';
        if (p.key[0] === 't' && n && n === s.down[index(p.key)]) return 'This uncovers a face-down card.';
        if (to[0] === 'f') return safeHome(s.foundations.map(f => f.length),c)
            ? 'This card is safe to send home.' : 'This advances the foundation but removes a landing place.';
        if (p.key[0] === 'r') return 'An extra free cell lets you move longer runs.';
        if (p.key === 'w') return s.mode === 'three' ? 'This can change the groups on your next pass.' : 'This takes a card out of the stock cycle.';
        if (p.key[0] === 'f') return 'Bring this card back as a landing place.';
        if (!n) return klondike ? 'Make room for a king.' : 'An empty column gives you more room to maneuver.';
        if (!spider && s.foundations[suit(a[n-1])].length + 1 === value(a[n-1]))
            return 'This exposes a card you can send home.';
        if (spider && b.length && suit(top(b)) === suit(c)) return 'These cards can travel together as one run.';
        if (spider && !b.length && s.stock.length) return 'Fill empty columns to unlock the next deal.';
        return 'This uncovers the ' + name(a[n-1]) + '.';
    }
    function hint(s) {
        const previous = s.tip?.index;
        clearSelection(s);
        if (finish(s)) return 'Choose Finish to send all remaining cards to their foundations.';
        const options = [], seen = new Set();
        for (const {p,to} of moves(s)) {
            if (!meaningful(s,p,to)) continue;
            const dest = pile(s,to).length || to[0] === 'f' ? to : to[0];
            const unique = p.key + ':' + p.n + ':' + dest;
            if (seen.has(unique)) continue;
            seen.add(unique);
            options.push({p,to,score:priority(s,p,to)});
        }
        if (canDraw(s)) options.push({to:'draw',score:0});
        if (!options.length) return 'No useful moves remain. Undo a move or start another deal.';
        options.sort((a,b) => b.score - a.score);
        const index = ((previous ?? -1) + 1) % options.length;
        const {p,to} = options[index];
        s.tip = {p,to,index,count:options.length};
        if (!p) return spider ? 'Deal another row.' : s.stock.length ? 'Draw from the stock.' : 'Turn over the waste pile.';
        const what = p.n === 1 ? name(top(pile(s,p.key))) : p.n + '-card run';
        return 'Move the ' + what + ' from ' + location(p.key) + ' to ' + location(to) + '.';
    }

    function result(s) {
        if (complete(s)) return {win:true, summary:spider ? 'Eight runs cleared.' : 'Four foundations built.'};
        if (spider ? canDraw(s) : s.stock.length) return null;
        for (const {p,to} of moves(s)) if (meaningful(s,p,to)) return null;
        // With an empty stock, another Klondike pass can help only when
        // one of its exposed cards will play. A previous discard may have
        // shifted the groups of three. The final waste card was tested above.
        if (klondike) {
            const step = drawSize(s);
            for (let i = step; i < s.waste.length; i += step) {
                const next = {...s, waste:s.waste.slice(0,i)};
                if (targets.some(to => accepts(next,{key:'w',n:1},to))) return null;
            }
        }
        return {win:false, summary:'No further moves are available.'};
    }

    // Numbers on the table match those in hints and accessible labels.
    function tile(s, key, n, blank) {
        const p = s.pick, a = pile(s,key), action = key + ':' + n;
        const selected = p?.key === key && n <= p.n;
        const target = n <= 1 && p && key !== 'w' && accepts(s,p,key);
        const suggested = s.tip?.p?.key === key && s.tip.p.n >= n;
        const destination = s.tip?.to === key && n <= 1;
        const landed = !p && !s.tip && s.last?.to === key && n === 1;
        let cls = (target || destination ? ' sol-target' : '') + (suggested ? ' sol-hint' : '') +
            (landed ? ' sol-landed' : '');
        let label = location(key) + (target ? ', move here' : '');
        if (!n) {
            return '<button type="button" class="sol-blank' + cls + '" data-act="' + action +
                '" aria-label="Empty ' + label + '">' + blank + '</button>';
        }
        const c = a.at(-n);
        if (free && s.find && value(c) === s.find) {
            cls += ' sol-found';
            label += ', matching rank';
        }
        if (spider) {
            const run = available(s,key);
            if (n > run) cls += ' sol-covered';
            else if (run > 1) {
                cls += ' sol-linked';
                label += ', part of a ' + run + '-card suited run';
            }
            if (target || destination) {
                const source = target ? p : s.tip.p;
                const suited = suit(c) === suit(pile(s,source.key).at(-source.n));
                cls += suited ? ' sol-suited' : ' sol-mixed';
                label += suited ? ', same suit' : ', different suit, can stack but cannot move together';
            }
        }
        const selectable = sources.includes(key) && n <= available(s,key);
        const auto = selectable && quickDestination(s,{key,n});
        if (auto) label += ', tap to move ' + (n > 1 ? n + ' cards ' : '') + 'to ' + location(auto);
        else if (n > 1) label += selectable ? ', select ' + n + ' cards' : ', covered';
        return card(c,action,{selected, cls, label:name(c) + ', ' + label});
    }

    function foundations(s) {
        return homes.map((key,i) => {
            const a = s.foundations[i];
            return tile(s,key,Number(!!a.length),'<span class="sol-suit">' + symbols[i] + '</span>');
        }).join('');
    }

    function tray(s) {
        const hint = s.tip?.to === 'draw' ? ' sol-hint' : '';
        if (free) {
            return cells.map((key,i) => tile(s,key,s.reserve[i].length,'<span>+</span>')).join('') + foundations(s);
        }
        if (spider) {
            const rows = s.stock.length / 10;
            const draw = rows ? '<button type="button" class="sol-deal" data-act="draw" aria-label="Deal a row, ' +
                rows + (rows === 1 ? ' row' : ' rows') + ' left">' + card(-1,null,{cls:hint}) +
                '<span class="sol-count">' + rows + '</span></button>' :
                '<span class="sol-blank" aria-label="No deals left">–</span><span class="sol-count">0</span>';
            const runs = Array.from({length:8}, (_,i) => i < s.runs.length
                ? card(13 * s.runs[i] + 11,null,{label:'Cleared run of ' + suits[s.runs[i]]})
                : '<span class="sol-blank sol-run" aria-hidden="true">' + (i+1) + '</span>');
            return draw + runs.join('');
        }
        const stock = s.stock.length ? card(-1,'draw',{cls:hint, label:'Draw ' + (s.mode === 'three' ? 'three' : 'one') +
            ', ' + s.stock.length + ' left'}) : s.waste.length ?
            '<button type="button" class="sol-blank sol-turn' + hint + '" data-act="draw" aria-label="Recycle waste">↻</button>'
            : '<span class="sol-blank" aria-label="Stock empty">–</span>';
        const fan = s.waste.slice(-3);
        const offset = rightStock() ? 3 - fan.length : 0;
        const waste = fan.length ? fan.map((c,i) => '<div class="sol-leaf" style="--i:' + (i+offset) + '">' +
            (i === fan.length-1 ? tile(s,'w',1) : card(c,null,{cls:'sol-buried',label:name(c) + ', covered'})) +
            '</div>').join('') : '<span class="sol-blank" aria-label="Waste empty">↓</span>';
        const spread = '<div class="sol-fan">' + waste + '</div>';
        return rightStock() ? foundations(s) + spread + stock : stock + spread + foundations(s);
    }

    function lane(s, col, i) {
        const key = columns[i];
        const number = '<span class="sol-number" aria-hidden="true">' + (i+1) + '</span>';
        const stack = col.map((_,j) => {
            if (j < s.down[i]) return '<div class="sol-cover">' + card(-1,null) + '</div>';
            const n = col.length - j;
            const html = tile(s,key,n);
            return n === 1 ? html : '<div class="sol-over">' + html + '</div>';
        }).join('');
        const steps = Math.max(1,col.length - s.down[i] - 1);
        return '<div class="sol-lane" style="--steps:' + steps + ';--backs:' + s.down[i] + '">' +
            number + (stack || tile(s,key,0,klondike ? 'K' : '+')) + '</div>';
    }

    function instruction(s, ready) {
        if (s.tip) return reason(s,s.tip.p,s.tip.to);
        if (quickMoves() && s.manual) return 'Tap a card, then choose its destination for this move.';
        if (s.message) return s.message;
        if (s.pick) {
            const p = s.pick, a = pile(s,p.key);
            const what = p.n === 1 ? name(top(a)) : p.n + '-card run';
            if (spider) {
                const matches = [], mixed = [], spaces = [];
                for (const to of columns) {
                    if (!accepts(s,p,to)) continue;
                    const b = pile(s,to);
                    const group = !b.length ? spaces : suit(top(b)) === suit(a.at(-p.n)) ? matches : mixed;
                    group.push(index(to)+1);
                }
                const choices = [matches.length && 'Same suit in ' + matches.join(', '),
                    mixed.length && 'Mixed in ' + mixed.join(', '),spaces.length && 'Space in ' + spaces.join(', ')];
                if (choices.some(Boolean)) return what + ' selected. ' + choices.filter(Boolean).join(' · ') + '.';
            }
            return what + (targets.some(to => accepts(s,p,to)) ?
                ' selected. Tap a mint outline to move.' : ' has no destination. Choose another card.');
        }
        if (ready) return 'Every card can go home. Choose Finish to complete this deal.';
        if (quickMoves()) return 'One tap moves a card with a single clear destination. Use Manual for more control.';
        if (spider) {
            const spaces = s.table.filter(a => !a.length).length;
            if (spaces && s.stock.length) return 'Fill ' + (spaces === 1 ? 'the empty column' :
                'all ' + spaces + ' empty columns') + ' to deal another row.';
            return s.stock.length ? 'Move one card or a suited run. Tap the stock for a new row.'
                : 'No more deals. Build each suit from king to ace to clear it.';
        }
        if (free) return document.body.dataset.ink === 'four' ?
            'Build down, alternating ♣ or ♠ with ♦ or ♥.' : 'Build down in alternating colors. Park one card in each free cell.';
        return 'Tap the stock to draw, or select a card and its destination.';
    }

    function shortcut(s,ready) {
        if (ready) return button('Finish','finish');
        if (s.tip) return button('Play hint','play-hint');
        if (s.pick) {
            const run = longerRun(s);
            return run ? button('Select ' + run.n + '-card run','extend','secondary') : '';
        }
        const count = homePlan(s).length;
        return count ? button('Send ' + count + ' home','home','secondary') : '';
    }

    function limits(s) {
        if (!free) return '';
        const open = columns.find(k => !pile(s,k).length);
        const limit = Math.min(12,capacity(s));
        const empty = open ? Math.min(13,capacity(s,open)) : 0;
        return '<div class="sol-limit">Run limit · <strong>' + limit + '</strong> onto a card' +
            (open ? ' · <strong>' + empty + '</strong> into a space' : '') + '</div>';
    }

    function rankPicker(s) {
        if (!free || s.find == null) return '';
        const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
        const visible = [...s.table.flat(), ...s.reserve.flat(), ...s.foundations.filter(a=>a.length).map(top)];
        const count = visible.filter(c => value(c) === s.find).length;
        const list = ranks.map((r,i) => '<button type="button" data-act="rank-' + (i+1) +
            '" aria-pressed="' + (s.find === i+1) + '">' + r + '</button>').join('');
        return '<div class="sol-picker"><div class="sol-ranks" role="group" aria-label="Highlight a rank">' + list + '</div>' +
            '<div class="sol-find-count" role="status">' +
            (s.find ? ranks[s.find-1] + ' · ' + count + ' visible' : 'Choose a rank to highlight it.') + '</div></div>';
    }

    function tools(s,ready) {
        let html = shortcut(s,ready);
        if (quickMoves() && !s.pick && !s.tip) {
            html += button(s.manual ? 'Cancel manual' : 'Manual','manual','secondary');
        }
        if (free) html += '<button type="button" class="action secondary" data-act="find" aria-expanded="' +
            (s.find != null) + '">' + (s.find == null ? 'Find rank' : 'Close search') + '</button>';
        return html ? '<div class="sol-tools">' + html + '</div>' + rankPicker(s) : '';
    }

    function render(s) {
        const ready = finish(s);
        const left = spider ? 'Deals left' : free ? 'Free cells · ' + s.reserve.filter(a=>!a.length).length :
            'Stock · ' + s.stock.length;
        const done = spider ? s.runs.length : s.foundations.reduce((sum,a) => sum + a.length, 0);
        const count = done + (spider ? ' / 8 runs' : ' / 52 home');
        const moveCount = window.Table.moves ?? s.moves;
        const progress = moveCount + (moveCount === 1 ? ' move' : ' moves');
        return '<div class="sol sol-' + id + (rightStock() ? ' sol-stock-right' : '') + '" style="--cols:' + width + ';--progress:' + (100*done/(spider?8:52)) + '%">' +
            '<div class="sol-meter"><span>' + (rightStock() ? count : left) + '</span><span>' + progress +
            '</span><span>' + (rightStock() ? left : count) + '</span></div>' +
            '<div class="sol-tray">' + tray(s) + '</div>' +
            '<div class="sol-grid">' + s.table.map((col,i) => lane(s,col,i)).join('') + '</div>' +
            '<div class="sol-tip">' + limits(s) + note(instruction(s,ready)) +
            tools(s,ready) + '</div></div>';
    }

    const controls = '<h3>Move a card</h3><p>Tap a face-up card, then a highlighted destination. ' +
        'To move a run, tap its highest rank first. Gold marks your selection. Tap a different card to change it.' +
        (spider ? ' Tap your selection again to cancel.' : ' Tap a single card twice to send it straight to a foundation when legal.') + '</p>' +
        '<h3>Shortcuts</h3><p>Tap the bottom card and use Select run to expand your selection. Tap Hint again for another idea, or Play hint to try the move.</p>' +
        (spider ? '' : '<p>Send home moves cards that are safe to retire. Finish completes the deal when all remaining cards can go home. Each shortcut counts as one move. During play, Undo reverses the whole move.</p>' +
        '<p>In Table settings, turn on one-tap moves to use a single clear destination automatically. If you have several choices, choose the destination yourself. Use Manual to choose for one move. One-tap moves never fill a free cell or send an unsafe card home.</p>');
    const build = '<p>Build each foundation by suit from ace through king. In the columns, build down one rank at a time in alternating colors. Clubs and spades alternate with diamonds and hearts, even with the four-color deck. For example, put the seven of hearts on the eight of clubs.</p>';
    const rules = spider ?
        '<p>Clear eight runs of thirteen cards. A complete run descends from king to ace in the same suit and leaves the table automatically.</p>' + controls +
        '<h3>Build a run</h3><p>Place a card on the next higher rank of any suit. Only consecutive cards of the same suit can move together. A green edge marks these runs. Solid green destinations continue your suit. Dashed blue destinations accept your card but split the suits. An empty column takes any card or suited run.</p>' +
        '<h3>Deal a row</h3><p>Fill all empty columns first. Tap the stock to add a face-up card to every column. You have five deals. One suit is easiest, four suits the most challenging.</p>'
        : free ? build + controls +
        '<h3>Use the four free cells</h3><p>Each cell holds one exposed card. Move it back into a column or up to a foundation. Cards stay on foundations once played. Any card can fill an empty column.</p>' +
        '<h3>Plan a longer move</h3><p>You can move a run only if you could move it one card at a time. With two free cells you can move three cards. Each empty column other than the destination doubles that limit. The run limit updates as you play.</p>' +
        '<p>Use Find rank to highlight matching visible cards, including cards under a stack. Tap the same rank again to clear the highlights.</p>'
        : build + controls +
        '<h3>Draw and reveal</h3><p>Tap the face-down stock to draw one or three cards. Change the stock side in Table settings. Only the rightmost waste card is free to play. Tap the circular arrow to turn the waste back into stock, as often as needed. In Draw 1, Finish can cycle the stock once every column is face up.</p>' +
        '<h3>Open a space</h3><p>Uncovered cards turn face up automatically. Only a king or a run starting with a king can fill an empty column. You can bring a foundation card back into play.</p>';

    window.cardGame = {rules, modes, start, render, act, hint, result, clearSelection, canUndo:true};
})();

// Four seats clockwise from the player. Partners sit opposite. All deals,
// including the next hand of a saved match, come from the saved random stream.
(() => {
    'use strict';
    const { id, deck, random, rank, suit, name, card, button, note } = window.Table;
    const hearts = id === 'hearts', spades = id === 'spades', euchre = id === 'euchre';
    const seats = [0, 1, 2, 3], names = ['You', 'West', 'North', 'East'];
    const teams = ['You & North', 'West & East'];
    const suits = ['Clubs', 'Diamonds', 'Hearts', 'Spades'], pips = ['♣', '♦', '♥', '♠'];
    const partner = p => (p + 2) % 4;
    const sameTeam = (p, q) => p % 2 === q % 2;
    const is = (c, a, r) => suit(c) === a && rank(c) === r;
    const penalty = c => is(c, 3, 12) ? 13 : suit(c) === 2 ? 1 : 0;
    const total = a => a.reduce((n, v) => n + v, 0);
    const four = value => seats.map(() => value);
    const signed = n => n > 0 ? '+' + n : String(n);
    const bidName = n => n === 0 ? 'Nil' : String(n);
    const goal = hearts ? 100 : spades ? 500 : 10;
    const short = c => (['J','Q','K','A'][rank(c) - 11] || rank(c)) + pips[suit(c)];
    const noun = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
    const lower = a => suits[a].toLowerCase();
    const wonBy = p => p ? names[p] + ' wins' : 'You win';
    const passSteps = [1, 3, 2, 0], passDir = ['keep', 'left', 'across', 'right'];
    const next = (s, p) => (p + 1) % 4 === s.out ? partner(p) : (p + 1) % 4;

    // A bower changes both rank and suit. Use the effective suit for sorting,
    // checking a follow, comparing tricks and inferring voids.
    function effective(c, trump) {
        return euchre && trump >= 0 && is(c, 3 - trump, 11) ? trump : suit(c);
    }
    function high(c, trump) {
        if (euchre && rank(c) === 11 && effective(c, trump) === trump) return suit(c) === trump ? 16 : 15;
        return rank(c);
    }
    function sortHand(cards, t) {
        return cards.sort((a, b) => effective(a, t) - effective(b, t) || high(a, t) - high(b, t));
    }
    function trickValue(c, led, t) {
        const a = effective(c, t);
        return a === t ? 20 + high(c, t) : a === led ? high(c, t) : 0;
    }
    function winning(s) {
        const led = effective(s.table[0].c, s.trump);
        const strength = x => trickValue(x.c, led, s.trump);
        return s.table.reduce((a, b) => strength(b) > strength(a) ? b : a);
    }
    function legal(s) {
        const h = s.hands[s.turn], t = s.trump;
        if (s.table.length) {
            const led = effective(s.table[0].c, t);
            const follow = h.filter(c => effective(c, t) === led);
            if (follow.length) return follow;
            if (hearts && !s.taken.length) {
                const clean = h.filter(c => !penalty(c));
                if (clean.length) return clean;
            }
        } else {
            if (hearts && !s.taken.length) return h.filter(c => is(c, 0, 2));
            if (!s.broken && !euchre) {
                const plain = h.filter(c => suit(c) !== (hearts ? 2 : 3));
                if (plain.length) return plain;
            }
        }
        return h.slice();
    }
    function leadClubs(s) {
        s.phase = 'play';
        s.turn = s.hands.findIndex(h => h.some(c => is(c, 0, 2)));
    }
    function deal(s) {
        const d = deck(() => random(s)).filter(c => !euchre || rank(c) >= 9);
        const size = euchre ? 5 : 13;
        s.round++;
        s.dealer = (s.round + 2) % 4;
        s.turn = (s.dealer + 1) % 4;
        s.phase = hearts ? 'pass' : spades ? 'bid' : 'call';
        s.trump = spades ? 3 : -1;
        s.hands = seats.map(i => sortHand(d.slice(i * size, (i + 1) * size), s.trump));
        s.tricks = four(0);
        s.penalties = four(0);
        s.bids = four(null);
        s.voids = seats.map(() => four(false));
        s.broken = false;
        s.table = [];
        s.taken = [];
        s.up = euchre ? d[20] : null;
        s.callRound = 1;
        s.maker = s.out = -1;
        s.alone = false;
        s.selection = [];
        s.received = [];
        s.exchange = null;
        s.step = passSteps[(s.round - 1) % 4];
        s.message = '';
        if (hearts) {
            s.turn = 0;
            if (!s.step) leadClubs(s);
        }
    }
    function start(rng) {
        const s = { seed: Math.floor(rng() * 4294967296), round: 0,
            points: hearts ? four(0) : [0, 0], bags: [0, 0] };
        deal(s);
        return s;
    }

    // Choose all four passes before moving any of the cards.
    function cpuPass(h) {
        const count = a => h.filter(c => suit(c) === a).length;
        const guards = h.filter(c => suit(c) === 3 && rank(c) < 12).length;
        function risk(c) {
            const a = suit(c), r = rank(c);
            if (a === 3) {
                if (r < 12) return -1;
                return guards >= 4 ? r - 2 : r + (r === 12 ? 11 : 7);
            }
            return r + (a === 2 ? 0 : Math.max(0, 3 - count(a)) * 4);
        }
        return h.slice().sort((a, b) => risk(b) - risk(a)).slice(0, 3);
    }
    function passCards(s) {
        const sends = s.hands.map((h, p) => p ? cpuPass(h) : s.selection);
        s.hands = s.hands.map((h, p) => {
            const incoming = sends[(p + 4 - s.step) % 4];
            if (p === 0) s.received = incoming;
            return sortHand(h.filter(c => !sends[p].includes(c)).concat(incoming), -1);
        });
        s.exchange = {sent:s.selection.slice(), received:s.received.slice()};
        s.selection = [];
        leadClubs(s);
    }

    // Bids use the bidder’s own hand and public bids.
    function cpuBid(s, p) {
        const h = s.hands[p];
        const lengths = seats.map(a => h.filter(c => suit(c) === a).length);
        const trumps = lengths[3];
        let estimate = 0, safeNil = trumps <= 3;
        for (const c of h) {
            const a = suit(c), r = rank(c), n = lengths[a];
            if (a === 3) {
                estimate += r >= 13 ? .98 : r === 12 ? .8 : r === 11 ? .53 : .1;
                if (r > 10) safeNil = false;
            } else {
                if (r === 14) estimate += n > 5 ? .72 : .95;
                if (r === 13 && n >= 2) estimate += n > 5 ? .42 : .62;
                if (r === 12 && n >= 3) estimate += .21;
                if (r >= 13 && n <= 3 || r >= 11 && n <= 2 || r === 14 && n <= 4) safeNil = false;
            }
        }
        const shortages = lengths.slice(0, 3).reduce((k, n) => k + Math.max(0, 2 - n), 0);
        estimate += Math.min(shortages, trumps) * .48 + Math.max(0, trumps - 3) * .57;
        if (safeNil && estimate < 1.45 && s.bids[partner(p)] !== 0) return 0;
        const partnerBid = s.bids[partner(p)] || 0;
        // An unbroken run from the ace of spades guarantees that many
        // tricks. Never turn a partner’s bid of 13 into an impossible 14.
        let sure = 0;
        while (sure < 13 && h.some(c => is(c, 3, 14 - sure))) sure++;
        return Math.min(13 - partnerBid, Math.max(1, sure, Math.round(estimate)));
    }
    function bid(s, n) {
        s.bids[s.turn] = n;
        s.turn = next(s, s.turn);
        if (!s.bids.includes(null)) s.phase = 'play';
    }

    // Evaluate the best five cards after a pickup. Prefer to make a void
    // while keeping side aces and both bowers.
    function discardChoice(h, t) {
        const keep = c => {
            if (effective(c, t) === t) return 30 + high(c, t);
            if (rank(c) === 14) return 25;
            const singleton = h.filter(k => effective(k, t) === suit(c)).length === 1;
            return rank(c) - (singleton ? 5 : 0);
        };
        return h.reduce((x, y) => keep(y) < keep(x) ? y : x);
    }
    function callStrength(s, p, t) {
        let h = s.hands[p], bonus = 0;
        if (s.callRound === 1) {
            if (p === s.dealer) {
                const six = h.concat(s.up);
                const drop = discardChoice(six, t);
                h = six.filter(c => c !== drop);
            } else {
                const benefit = high(s.up, t) === 16 ? .92 : high(s.up, t) >= 14 ? .59 : .35;
                bonus = p === partner(s.dealer) ? benefit : -benefit;
            }
        }
        const trump = h.filter(c => effective(c, t) === t);
        const side = h.filter(c => effective(c, t) !== t);
        const lengths = seats.map(a => side.filter(c => suit(c) === a).length);
        let value = total(trump.map(c => ({16: 1.26, 15: 1.08, 14: .92, 13: .71, 12: .57, 10: .46, 9: .4})[high(c, t)]));
        for (const c of side) {
            if (rank(c) === 14) value += .83;
            if (rank(c) === 13 && lengths[suit(c)] > 1) value += .29;
        }
        if (trump.length >= 3) value += .36;
        if (trump.length >= 2 && lengths.filter(Boolean).length <= 1) value += .27;
        const lone = value >= 4.24 && trump.length >= 3 && s.points[p % 2] < 8;
        return { t, value: value + bonus, lone };
    }
    const choices = s => seats.filter(a => (a === suit(s.up)) === (s.callRound === 1));
    const forced = s => s.callRound === 2 && s.turn === s.dealer;
    function cpuCall(s) {
        const best = choices(s).map(t => callStrength(s, s.turn, t)).sort((a, b) => b.value - a.value)[0];
        if (!forced(s) && best.value < (s.callRound === 1 ? 2.78 : 2.53)) return 'pass';
        return 'call:' + best.t + (best.lone ? ':alone' : '');
    }
    function euchreLead(s) {
        s.phase = 'play';
        s.turn = next(s, s.dealer);
    }
    function call(s, t, alone) {
        s.maker = s.turn;
        s.trump = t;
        s.out = alone ? partner(s.maker) : -1;
        if (s.callRound === 1) {
            s.turn = s.dealer;
            s.hands[s.dealer].push(s.up);
            s.phase = 'discard';
        } else euchreLead(s);
        for (const h of s.hands) sortHand(h, t);
    }

    // Card play uses legal options, cards already played, announced bids and
    // observed voids. No strategy needs to inspect another player's cards.
    function cpuHearts(s, options) {
        const queen = options.find(c => is(c, 3, 12));
        const byRank = options.slice().sort((a, b) => rank(a) - rank(b));
        if (!s.table.length) {
            const hunt = !s.taken.some(c => is(c, 3, 12)) && !s.hands[s.turn].some(c => is(c, 3, 12));
            const low = byRank.filter(c => suit(c) === 3 && rank(c) < 12);
            if (hunt && low.length) return low[0];
            return byRank[0];
        }
        const top = winning(s), lead = suit(top.c);
        if (suit(options[0]) !== lead) {
            if (queen !== undefined) return queen;
            const risk = c => rank(c) + (suit(c) === 3 && rank(c) > 12 ? 6 : penalty(c) * 3);
            return options.reduce((a, b) => risk(b) > risk(a) ? b : a);
        }
        const under = byRank.filter(c => rank(c) < rank(top.c));
        if (queen !== undefined && under.includes(queen)) return queen;
        const pot = total(s.table.map(x => penalty(x.c)));
        const clean = byRank.filter(c => !penalty(c));
        // When one rival holds every point so far, try to stop a moon
        // by taking a small heart trick rather than feeding another one.
        if (pot > 0 && pot < 13 && s.penalties[top.p] >= 13 &&
            s.penalties[top.p] === total(s.penalties) && rank(byRank.at(-1)) > rank(top.c)) return byRank.at(-1);
        if (clean.length && (!s.taken.length || (!pot && s.table.length === 3))) return clean.at(-1);
        if (under.length) return under.at(-1);
        if (s.table.length === 3) return clean.at(-1) ?? byRank.at(-1);
        return byRank[0];
    }
    function cpuTeam(s, options) {
        const p = s.turn, mate = partner(p), t = s.trump;
        const nil = q => spades && s.bids[q] === 0 && s.tricks[q] === 0;
        const cover = nil(mate);
        const power = c => high(c, t) + (effective(c, t) === t ? 20 : 0);
        const sorted = options.slice().sort((a, b) => power(a) - power(b));
        const trump = sorted.filter(c => effective(c, t) === t);
        const plain = sorted.filter(c => effective(c, t) !== t);
        const fulfilled = spades && s.tricks[p] + s.tricks[mate] >= s.bids[p] + s.bids[mate];
        if (!s.table.length) {
            if (nil(p)) return sorted[0];
            if (euchre && sameTeam(p, s.maker) && trump.length &&
                (p !== s.maker || trump.length > 1 || high(trump.at(-1), t) >= 15)) return trump.at(-1);
            const ace = plain.find(c => rank(c) === 14 && !seats.some(q => !sameTeam(q, p) && s.voids[q][suit(c)]));
            if (cover) return ace ?? sorted.at(-1);
            if (spades && (nil((p + 1) % 4) || nil((p + 3) % 4) || fulfilled)) return sorted[0];
            if (ace !== undefined) return ace;
            if (spades && trump.length >= 4 && high(trump.at(-1), t) >= 13) return trump.at(-1);
            const safe = plain.filter(c => !seats.some(q => !sameTeam(q, p) && s.voids[q][suit(c)]));
            return safe.at(-1) ?? plain.at(-1) ?? sorted.at(-1);
        }
        const top = winning(s), led = effective(s.table[0].c, t);
        const winners = sorted.filter(c => trickValue(c, led, t) > trickValue(top.c, led, t));
        const losers = sorted.filter(c => !winners.includes(c));
        const last = s.table.length === (s.out < 0 ? 3 : 2);
        if (nil(p)) return losers.at(-1) ?? sorted[0];
        if (top.p === mate && !cover) {
            if (last || !winners.length || effective(top.c, t) === t || rank(top.c) >= 13) return sorted[0];
            // Do not spend a trump over a partner who is already ahead.
            const strong = winners.filter(c => effective(c, t) !== t && rank(c) >= 13);
            return strong.at(-1) ?? sorted[0];
        }
        if (!winners.length) return sorted[0];
        if (!cover && losers.length && (nil(top.p) || fulfilled && s.bags[p % 2] >= 6)) return losers.at(-1);
        if (last || effective(winners[0], t) === t && led !== t) return winners[0];
        return winners.at(-1);
    }

    function play(s, c) {
        const p = s.turn, h = s.hands[p], t = s.trump;
        h.splice(h.indexOf(c), 1);
        if (p === 0) s.received = [];
        if (s.table.length) {
            const a = effective(s.table[0].c, t);
            if (effective(c, t) !== a) s.voids[p][a] = true;
        }
        if (!euchre && suit(c) === (hearts ? 2 : 3)) s.broken = true;
        s.table.push({ p, c });
        if (s.table.length < (s.out < 0 ? 4 : 3)) s.turn = next(s, p);
        else {
            s.turn = winning(s).p;
            s.phase = 'trick';
        }
    }
    function clearTrick(s) {
        const cards = s.table.map(x => x.c);
        s.tricks[s.turn]++;
        if (hearts) s.penalties[s.turn] += total(cards.map(penalty));
        s.taken.push(...cards);
        s.table = [];
        if (total(s.tricks) === (euchre ? 5 : 13)) score(s);
        else s.phase = 'play';
    }
    function score(s) {
        s.phase = 'score';
        if (hearts) {
            const moon = s.penalties.indexOf(26);
            s.delta = moon < 0 ? s.penalties.slice() : seats.map(p => p === moon ? 0 : 26);
            s.message = moon < 0 ? 'Each heart costs 1 point. The queen of spades costs 13.' : names[moon] + ' shot the moon! Everyone else gets 26.';
        } else if (spades) {
            const report = [];
            s.delta = [0, 1].map(i => {
                const target = s.bids[i] + s.bids[i + 2], made = s.tricks[i] + s.tricks[i + 2];
                let n = -10 * target;
                if (made >= target) {
                    const extras = made - target;
                    n = 10 * target + extras;
                    s.bags[i] += extras;
                    if (s.bags[i] >= 10) {
                        n -= Math.floor(s.bags[i] / 10) * 100;
                        s.bags[i] %= 10;
                        report.push(teams[i] + ' lost 100 per ten bags.');
                    }
                }
                for (const p of [i, i + 2]) if (s.bids[p] === 0) {
                    const bonus = s.tricks[p] ? -100 : 100;
                    n += bonus;
                    report.push(names[p] + ' · Nil ' + signed(bonus));
                }
                return n;
            });
            s.message = report.join(' ');
        } else {
            const makers = s.maker % 2, n = s.tricks[makers] + s.tricks[makers + 2];
            const winner = n < 3 ? 1 - makers : makers;
            s.delta = [0, 0];
            s.delta[winner] = n < 3 ? 2 : n < 5 ? 1 : s.out < 0 ? 2 : 4;
            s.message = teams[winner] + (n < 3 ? ' euchred the makers.' : n < 5 ? ' made the call.' : ' swept all five tricks.');
        }
        s.points = s.points.map((v, i) => v + s.delta[i]);
        s.records ||= [];
        s.records.push({round:s.round, points:s.points.slice(), change:s.delta.slice(),
            bags:spades ? s.bags.slice() : null, detail:spades ? {bids:s.bids.slice(), tricks:s.tricks.slice(), delta:s.delta.slice()} : null});
        const max = Math.max(...s.points), min = Math.min(...s.points);
        if (max >= goal || spades && min <= -200) {
            const best = hearts ? min : max;
            if (s.points.filter(n => n === best).length === 1) {
                s.phase = 'done';
                s.winner = s.points.indexOf(best);
            }
        }
    }
    function result(s) {
        if (s.phase !== 'done') return null;
        const summary = hearts ? names.map((a, i) => a + ' ' + s.points[i]).join(' · ')
            : 'You & North ' + s.points[0] + ' · West & East ' + s.points[1];
        return { win: s.winner === 0, summary };
    }

    // Rebuild the public record from cards stored in play order. Work
    // backwards, as each winner became the next leader. This also supports
    // previously saved games without recording any additional private data.
    const reviewCount = s => total(s.tricks) + (s.phase === 'trick' ? 1 : 0);
    function history(s) {
        const size = s.out < 0 ? 4 : 3;
        const entries = [];
        let winner = s.table.length ? s.table[0].p : s.turn;
        for (let end = s.taken.length; end >= size; end -= size) {
            const cards = s.taken.slice(end - size, end);
            const table = cards.map((c, i) => ({c, p:i}));
            const index = winning({ table, trump:s.trump }).p;
            let first = winner;
            for (let k = index; k < size; k++) first = next(s, first);
            let p = first;
            for (const row of table) {
                row.p = p;
                p = next(s, p);
            }
            entries.unshift({table, winner, best:cards[index]});
            winner = first;
        }
        // During the brief reveal, the newest complete trick is still on
        // the felt. Include it in review before the score ticks up.
        if (s.phase === 'trick') entries.push({table:s.table, winner:s.turn, best:winning(s).c});
        return entries;
    }
    function recap(s, entry) {
        const {table, winner, best} = entry;
        const led = effective(table[0].c, s.trump);
        const reason = euchre && high(best, s.trump) === 16 ? 'the right bower' :
            euchre && high(best, s.trump) === 15 ? 'the left bower, which counts as ' + lower(s.trump) :
            effective(best, s.trump) === s.trump ? 'the highest trump played' :
            'the highest ' + lower(led).slice(0, -1) + ' played';
        const pts = total(table.map(x => penalty(x.c)));
        const extra = hearts ? ' That costs ' + noun(pts, 'point') + '.' :
            spades && s.bids[winner] === 0 ? ' Taking a trick breaks Nil.' : '';
        return wonBy(winner) + ' with ' + short(best) + ', ' + reason + '.' + extra;
    }
    function follows(s,c) {
        return euchre && s.trump >= 0 && high(c,s.trump) === 15 ? s.trump : null;
    }
    function review(s, last = false) {
        const entries = history(s);
        if (!entries.length) return '';
        const n = last ? entries.length : s.review;
        const entry = entries[n - 1];
        const line = entry.table.map(({ p, c }, i) =>
            '<div' + (entry.winner === p ? ' class="tt-won"' : '') + '><b>' + names[p] +
            '</b>' + card(c, null, {follows:follows(s,c), cls: euchre && high(c, s.trump) > 14 ? 'tt-bower' : ''}) +
            '<small>' + (!i ? 'Led' : '') + (!i && entry.winner === p ? ' · ' : '') +
            (entry.winner === p ? 'Won' : '') + '</small></div>').join('');
        const buttons = button('Earlier', 'review:prev', 'secondary', n === 1) +
            button(s.phase === 'score' ? 'Back to score' : 'Resume', 'review:close') +
            button('Later', 'review:next', 'secondary', n === entries.length);
        return '<section class="tt-recap"><h2>' + (last ? 'Final trick' : 'Trick ' + n + ' of ' + entries.length) +
            '</h2><div class="tt-line">' + line + '</div>' + note(recap(s, entry)) +
            (last ? '' : '<div class="tt-actions">' + buttons + '</div>') + '</section>';
    }

    function auto(s) {
        if (s.review) return null;
        if (s.phase === 'trick') return { action: 'take', delay: 1250 };
        if (!s.turn || !['play', 'call', 'discard', 'bid'].includes(s.phase)) return null;
        return { action: 'cpu', delay: s.phase === 'play' ? 530 : 675 };
    }
    function act(s, action) {
        if (s.phase === 'done') return false;
        if (s.review) {
            if (action === 'review:close') delete s.review;
            else if (action === 'review:prev' && s.review > 1) s.review--;
            else if (action === 'review:next' && s.review < reviewCount(s)) s.review++;
            else return false;
            return 'select';
        }
        if (action === 'review:open' && reviewCount(s)) {
            s.review = reviewCount(s);
            return 'select';
        }
        if (s.phase === 'score') {
            if (action !== 'deal') return false;
            deal(s);
        } else if (s.phase === 'trick') {
            if (action !== 'take') return false;
            clearTrick(s);
        } else {
            // Delayed callbacks carry no card identities. Recheck the current
            // phase and choose from the options that are legal at that point.
            if (s.turn !== 0) {
                if (action !== 'cpu') return false;
                if (s.phase === 'bid') action = 'bid:' + cpuBid(s, s.turn);
                if (s.phase === 'call') action = cpuCall(s);
                if (s.phase === 'discard') action = 'card:' + discardChoice(s.hands[s.turn], s.trump);
                if (s.phase === 'play') action = 'card:' + (hearts ? cpuHearts : cpuTeam)(s, legal(s));
            }
            if (s.phase === 'pass' && action === 'send' && s.selection.length === 3) {
                passCards(s);
            } else if (s.phase === 'bid' && /^bid:(?:[0-9]|1[0-3])$/.test(action)) {
                bid(s, Number(action.slice(4)));
            } else if (s.phase === 'call') {
                if (action === 'pass' && !forced(s)) {
                    s.turn = next(s, s.turn);
                    if (s.turn === next(s, s.dealer)) s.callRound++;
                    s.alone = false;
                } else if (action === 'solo' && s.callRound === 2) {
                    s.alone = !s.alone;
                    return 'select';
                } else if (/^call:[0-3](:alone)?$/.test(action) && choices(s).includes(Number(action[5]))) {
                    call(s, Number(action[5]), s.alone || action.endsWith(':alone'));
                } else return false;
            } else if (/^card:\d+$/.test(action)) {
                const c = Number(action.slice(5));
                const h = s.hands[s.turn];
                if (!h.includes(c)) return false;
                if (s.phase === 'pass') {
                    if (s.selection.includes(c)) s.selection.splice(s.selection.indexOf(c), 1);
                    else if (s.selection.length < 3) s.selection.push(c);
                    else return false;
                    return 'select';
                } else if (s.phase === 'discard') {
                    h.splice(h.indexOf(c), 1);
                    euchreLead(s);
                } else if (s.phase === 'play' && legal(s).includes(c)) play(s, c);
                else return false;
            } else return false;
        }
        return true;
    }

    // The coach borrows the same public strategies as the other seats,
    // but evaluates ONLY the human seat and never simulates a hidden reply.
    function hint(s) {
        if (s.review) return recap(s, history(s)[s.review - 1]);
        if (s.phase === 'score' || s.phase === 'done') return s.message || 'Compare tricks won with the team bid before the next deal.';
        if (s.phase === 'trick') return recap(s, {table:s.table, winner:s.turn, best:winning(s).c});
        if (s.turn) return s.out === 0 && s.phase !== 'discard' ? 'North is going alone. Watch how North uses trump without a partner.' :
            'It’s ' + names[s.turn] + '’s turn. Ask for a hint when you’re up.';
        const h = s.hands[0], t = s.trump;
        if (s.phase === 'pass') {
            const send = cpuPass(h);
            const danger = send.some(c => is(c, 3, 12)) ? 'The queen alone costs 13. Keep low spades to duck later tricks.' :
                send.some(c => suit(c) === 3 && rank(c) >= 13) ? 'A high spade can get stuck taking the queen for 13 points.' :
                send.some(c => h.filter(k => suit(k) === suit(c)).every(k => send.includes(k))) ?
                    'Clearing a suit can give you a chance to discard points later.' :
                    'High cards are harder to play safely once points are on the table.';
            return 'Try passing ' + send.map(short).join(', ') + '. ' + danger;
        }
        if (s.phase === 'bid') {
            const n = cpuBid(s, 0), a = h.filter(c => suit(c) === 3).length;
            if (s.bids[2] === 13) return 'Bid Nil. North already promised all 13 tricks, so any higher team bid is impossible.';
            if (!n) return 'Consider Nil. With few strong winners, you may dodge every trick. One win costs 100 points.';
            const aces = h.filter(c => rank(c) === 14).length;
            const partnerText = s.bids[2] === null ? '' : ' That makes your team target ' + (n + s.bids[2]) + '.';
            return 'Try ' + noun(n, 'trick') + '. You have ' + noun(a, 'spade') + ' and ' + noun(aces, 'ace') +
                '. Count high cards first, then chances to trump.' + partnerText;
        }
        if (s.phase === 'call') {
            const advice = cpuCall(s);
            if (advice === 'pass') return s.callRound === 1 && s.dealer % 2 === 1 ?
                'Pass. Ordering up gives ' + names[s.dealer] + ' the ' + short(s.up) + ', an extra trump for the other team.' :
                'Pass. None of these calls looks strong enough to risk two points on winning three tricks.';
            const a = Number(advice[5]), lone = advice.endsWith(':alone');
            const own = h.filter(c => effective(c, a) === a);
            const aces = h.filter(c => rank(c) === 14 && !own.includes(c));
            const take = s.dealer === 0 && s.callRound === 1;
            const description = 'You hold ' + (own.length ? own.map(short).join(', ') + ' in trump' : 'no trump') +
                (take ? ' and can pick up ' + short(s.up) : '') + (aces.length ? ' plus ' + noun(aces.length, 'side ace') : '') + '.';
            return (forced(s) ? 'You must call. Try ' : 'Try ') + lower(a) + (lone ? ' alone. ' : ' with North. ') + description;
        }
        if (s.phase === 'discard') {
            const c = discardChoice(h, t);
            const why = effective(c, t) === t ? 'Keep your strongest trumps.' :
                h.filter(k => effective(k, t) === suit(c)).length === 1 ?
                    'It clears ' + lower(suit(c)) + ', so you can trump that suit later.' :
                    'Keep your trumps and stronger side cards.';
            return 'Discard ' + short(c) + '. ' + why;
        }
        const options = legal(s);
        const c = (hearts ? cpuHearts : cpuTeam)(s, options);
        const lead = !s.table.length;
        const advice = (lead ? 'Lead ' : 'Play ') + short(c) + '. ';
        const led = lead ? -1 : effective(s.table[0].c, t);
        if (hearts && lead && !s.taken.length) return advice + 'The two of clubs always opens the hand.';
        if (euchre && high(c, t) === 15 && led === t) return advice + 'The left bower belongs to ' + lower(t) + '. Only the right bower beats it.';
        if (options.length === 1) {
            if (h.length === 1) return advice + 'That’s your last card.';
            if (!lead && effective(c, t) === led) return advice + 'It’s your only card in ' + lower(led) + ', so you must follow suit.';
            if (lead) return advice + 'You can’t lead ' + (hearts ? 'hearts' : 'spades') + ' until they’re broken.';
            return advice + 'You have to avoid point cards on the first trick if possible.';
        }
        const nil = p => spades && s.bids[p] === 0 && s.tricks[p] === 0;
        if (lead) {
            if (hearts) return advice + (suit(c) === 3 && rank(c) < 12 && !s.taken.includes(49) && !h.includes(49) ?
                'A low spade can draw out the queen without costing you 13 points.' :
                'Lead low so someone else is more likely to take the trick.');
            if (nil(0)) return advice + 'Lead low to protect your Nil.';
            if (nil(2)) return advice + 'A strong lead can help North avoid taking a trick.';
            if (nil(1) || nil(3)) return advice + 'A low lead puts pressure on the other team’s Nil bid.';
            if (euchre && effective(c, t) === t && sameTeam(s.maker, 0)) return advice + 'Drawing out opposing trumps helps your side cards win later.';
            if (spades && s.tricks[0] + s.tricks[2] >= s.bids[0] + s.bids[2]) return advice + 'Your team has made its bid. Extra tricks add bags.';
            if (rank(c) === 14 && effective(c, t) !== t) return advice + 'An ace can win before opponents run out of its suit and start trumping.';
            return advice + 'Try to keep the lead with a strong card.';
        }
        const current = winning(s);
        const beats = x => trickValue(x, led, t) > trickValue(current.c, led, t);
        if (hearts) {
            if (penalty(c) === 13 && !beats(c)) return advice + 'Give the 13-point queen to someone else.';
            if (effective(c, t) !== led) return advice + 'You’re out of ' + lower(led) + '. This card can’t win the trick.';
            if (!beats(c)) return advice + 'It stays under ' + short(current.c) + ' and gets a card out safely.';
            if (!s.taken.length) return advice + 'Use a high club while others must avoid throwing points if they can.';
            if (s.table.length === 3 && !penalty(c) && !s.table.some(x => penalty(x.c))) return advice + 'You’re last, so taking this trick costs nothing.';
            if (s.penalties[current.p] >= 13 && s.penalties[current.p] === total(s.penalties)) return advice + 'Taking a point blocks ' + names[current.p] + ' from shooting the moon.';
            return advice + 'You can’t duck the lead. Use a card that limits the damage.';
        }
        if (nil(0)) return advice + (beats(c) ? 'Every legal card beats the current winner. Your Nil is at risk.' : 'It keeps you under ' + short(current.c) + ' and protects Nil.');
        if (!beats(c)) {
            if (current.p === 2 && !nil(2)) return advice + 'North is winning. Save your stronger cards.';
            if (nil(current.p) && current.p !== 2) return advice + 'Leave the opposing Nil bidder in front.';
            if (options.some(beats)) return advice + 'Your team has enough tricks. Another bag moves you closer to a 100-point penalty.';
            return advice + 'Nothing legal beats ' + short(current.c) + '. Save your stronger cards.';
        }
        if (nil(2)) return advice + 'Taking the lead can protect North’s Nil bid.';
        if (effective(c, t) === t && t !== led) return advice + 'You can’t follow ' + lower(led) + ', so use trump to beat ' + short(current.c) + '.';
        if (current.p === 2) return advice + 'North is ahead, but a stronger card makes the last reply harder.';
        return advice + 'It beats ' + short(current.c) + (s.table.length === (s.out < 0 ? 3 : 2) ? ' and secures this trick.' : ' and puts your team ahead in this trick.');
    }

    // Round totals are separate from each seat's trick counter.
    const reviewButton = () => '<button type="button" data-act="review:open" class="tt-history">Last trick</button>';
    function liveBags(s,i) {
        if (s.phase !== 'play' && s.phase !== 'trick') return '';
        const extra = s.tricks[i] + s.tricks[i+2] - s.bids[i] - s.bids[i+2];
        if (extra <= 0) return '';
        const penalty = Math.floor((s.bags[i] + extra) / 10) * 100;
        return ' + ' + extra + ' this hand' + (penalty ? ' (−' + penalty + ' at scoring)' : '');
    }
    function scoreSheet(s) {
        const players = hearts ? names : teams;
        const current = players.map((who,i) => '<div><b>' + who + '</b> ' + s.points[i] +
            (spades ? ' · ' + noun(s.bags[i], 'bag') + liveBags(s,i) : '') + '</div>').join('');
        const lines = ['<div class="tt-totals">' + current + '</div>'];
        if (euchre) lines.push(contract(s,true));
        if (hearts && s.exchange) {
            const namesOf = cards => window.Table.inlineCards(cards.map(short).join(' · '));
            lines.push('<h3>Hand ' + s.round + ' · Pass ' + passDir[s.step] + '</h3><p>To ' +
                names[s.step] + ' · ' + namesOf(s.exchange.sent) + '<br>From ' + names[4-s.step] + ' · ' +
                namesOf(s.exchange.received) + '</p>');
        }
        if (spades && !['score','done'].includes(s.phase)) {
            lines.push('<h3>Hand ' + s.round + ' · Bid and tricks</h3>');
            lines.push(seats.map(p => '<div class="tt-player-row"><b>' + names[p] + '</b><span>' +
                (s.bids[p] === null ? 'To bid' : s.bids[p] ? 'Bid ' + s.bids[p] :
                s.tricks[p] ? 'Nil broken' : 'Nil') + '</span><span>' + noun(s.tricks[p],'trick') + '</span></div>').join(''));
            lines.push('<p>Each extra trick adds a bag. Ten bags cost 100 points. Nil scores separately.</p>');
        }
        if (!s.records?.length) return lines.join('') + '<p>Hand totals will appear here after scoring.</p>';
        lines.push('<h3>Completed hands</h3><table class="tt-log"><thead><tr><th>Hand</th>' +
            players.map(who => '<th>' + who + '</th>').join('') + '</tr></thead><tbody>');
        for (const row of s.records.slice().reverse()) {
            lines.push('<tr><th>' + row.round + '</th>' + row.points.map((v,i) =>
                '<td><b>' + v + '</b><small>' + signed(row.change[i]) +
                (row.bags ? ' · ' + noun(row.bags[i],'bag') : '') + '</small></td>').join('') + '</tr>');
            if (row.detail) lines.push('<tr><td colspan="3"><details><summary>How hand ' +
                row.round + ' scored</summary>' + breakdown(row.detail) + '</details></td></tr>');
        }
        return lines.join('') + '</tbody></table>';
    }
    function scores(s) {
        const cells = s.points.map((v, i) => {
            let detail = '';
            const won = s.tricks[i] + (hearts ? 0 : s.tricks[i + 2]);
            if (spades) {
                const target = s.bids[i] + s.bids[i + 2];
                const live = s.phase === 'play' || s.phase === 'trick';
                const bags = s.bags[i] + (live ? Math.max(0, won - target) : 0);
                const progress = live ? won + '/' + target + ' tricks · ' : '';
                const watch = bags >= 8 ? ' class="tt-watch"' : '';
                detail = '<small' + watch + '>' + progress + noun(bags, 'bag') + '</small>' +
                    '<i class="tt-bags" aria-hidden="true" style="--bags:' + Math.min(10, bags) + '"></i>';
                const nil = [i,i+2].filter(p => s.bids[p] === 0);
                if (live && nil.length) detail += '<small class="tt-nil">' +
                    nil.map(p => names[p] + ' · Nil ' + (s.tricks[p] ? 'lost' : 'safe')).join(' / ') + '</small>';
            } else if (euchre && s.maker >= 0) {
                detail = '<small>' + (s.maker % 2 === i ? 'Called' : 'Defend') + ' · ' + noun(won, 'trick') + '</small>';
            }
            if (euchre && s.maker < 0) detail = '<small>' + (i ? 'First to 10' : 'Hand ' + s.round) + '</small>';
            return '<span>' + (hearts ? names : teams)[i] + ' <b>' + v + '</b>' + detail + '</span>';
        });
        return '<button type="button" data-cmd="scores" class="tt-scores" title="View scorecard">' +
            cells.join('') + '<span class="tt-score-icon" aria-label="View scorecard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16v18H4zM4 9h16M4 15h16M11 9v12"/></svg></span></button>';
    }
    // Suit tokens sit on paper so the same ink as the deck stays legible on felt.
    const ink = a => '<svg class="tt-suit" data-suit="' + a + '" aria-hidden="true" viewBox="0 0 32 32">' +
        '<use href="#s' + [2,1,0,3][a] + '"/></svg>';
    const tile = (rank,a) => '<i class="tt-token" data-suit="' + a + '" role="img" aria-label="' +
        (rank === 'J' ? 'Jack of ' : rank === 'Q' ? 'Queen of ' : '') + suits[a] + '">' + rank + ink(a) + '</i>';
    function contract(s, compact = false) {
        const called = s.maker >= 0, trump = called ? s.trump : suit(s.up);
        const second = !called && s.callRound === 2;
        const title = called ? 'Trump' : second ? 'Turned down' : 'Up for bid';
        const owner = called ? names[s.maker] + ' called' : 'Dealer · ' + names[s.dealer];
        const detail = called ? (s.out >= 0 ? 'Going alone' : 'With ' + (partner(s.maker) ? names[partner(s.maker)] : 'you')) :
            'Round ' + s.callRound + ' of 2';
        const order = second ? '' : '<div class="tt-bowers" aria-label="Right and left bowers">' +
            tile('J',trump) + tile('J',3-trump) + '</div>';
        return '<div class="tt-contract" aria-live="polite">' +
            '<div class="tt-trump' + (second ? ' tt-down' : '') + '">' + ink(trump) +
            '<div><small>' + title + '</small><strong>' + suits[trump] + '</strong></div></div>' +
            '<div class="tt-caller"><b>' + owner + '</b><small>' + detail + '</small></div>' +
            order + (!compact && reviewCount(s) ? reviewButton() : '') + '</div>';
    }
    function context(s) {
        if (euchre) return contract(s);
        const live = s.phase === 'play' || s.phase === 'trick';
        const info = ['Hand ' + s.round];
        if (hearts) {
            if (s.phase === 'pass') info.push('Low wins at 100', tile('Q',3) + ' costs 13');
            else {
                info.push(tile('',2) + (s.broken ? ' broken' : ' unbroken'));
                if (s.taken.includes(49)) {
                    const owner = history(s).find(x => x.table.some(row => row.c === 49)).winner;
                    info.push(tile('Q',3) + ' · ' + names[owner]);
                } else info.push(tile('Q',3) + (s.table.some(x => x.c === 49) ? ' played' : ' live'));
            }
        } else if (spades) {
            info.push(live ? 'Trick ' + (total(s.tricks) + 1) : 'First to 500', tile('',3) + (s.broken ? ' broken' : ' unbroken'));
        }
        if (live && hearts) info.shift();
        return '<div class="tt-round">' + info.map(a => '<span>' + a + '</span>').join('') +
            (reviewCount(s) ? reviewButton() : '') + '</div>';
    }
    function seat(s, p) {
        let detail = '';
        if (s.phase === 'discard' && p === s.dealer) detail = 'Discarding';
        else if (s.out === p) detail = 'Sitting out';
        else if (hearts) detail = s.penalties[p] + ' pts';
        else if (spades) {
            detail = s.bids[p] === null ? 'To bid' : s.phase === 'bid' ? 'Bid ' + bidName(s.bids[p]) :
                s.bids[p] === 0 ? (s.tricks[p] ? 'Nil lost' : 'Nil safe') : s.tricks[p] + ' / ' + s.bids[p];
        } else if (s.phase === 'call') {
            if (s.dealer === p) detail = p === s.turn ? 'To call' : 'Calls last';
            else if ((p - s.dealer + 3) % 4 < (s.turn - s.dealer + 3) % 4) detail = 'Passed';
            else detail = p === 2 ? 'Partner' : 'To call';
        } else detail = s.tricks[p] + (s.tricks[p] === 1 ? ' trick' : ' tricks');
        const dealer = euchre && s.dealer === p;
        const caller = euchre && s.maker === p;
        const flags = (dealer ? '<em class="tt-dealer">Dealer</em>' : '') +
            (caller ? '<em class="tt-maker">' + ink(s.trump) + (s.out >= 0 ? 'Alone' : 'Caller') + '</em>' : '');
        return '<div class="tt-seat tt-p' + p + (s.turn === p && s.phase !== 'pass' ? ' tt-active' : '') +
            (caller ? ' tt-called' : '') + '"><b>' + names[p] + '</b><span>' + detail + '</span>' +
            (flags ? '<div class="tt-flags">' + flags + '</div>' : '') + '</div>';
    }
    function field(s) {
        let center = '';
        if (s.phase === 'pass') {
            const tray = [0, 1, 2].map(i => {
                const c = s.selection[i];
                return c === undefined ? '<span aria-hidden="true">' + (i + 1) + '</span>' :
                    card(c, 'card:' + c, {label: 'Remove ' + name(c) + ' from pass'});
            }).join('');
            center = '<div class="tt-tray"><b>To ' + names[s.step] + '</b><div>' + tray + '</div></div>';
        } else if (s.phase === 'call') {
            center = '<div class="tt-up">' + card(s.callRound === 1 ? s.up : -1) +
                '<span>' + (s.callRound === 1 ? 'Upcard' : 'New suit') + '</span></div>';
        } else if (s.phase === 'bid' || s.phase === 'discard') {
            center = s.phase === 'bid' ? '<div class="tt-caption"><b>' + total(s.bids) +
                ' / 13 bid</b>North is your partner</div>' :
                '<div class="tt-caption"><b>Discard</b>' + names[s.dealer] + ' picked up ' + name(s.up) + '</div>';
        } else if (!s.table.length) {
            center = '<div class="tt-caption"><b>Trick ' + (total(s.tricks) + 1) + '</b>of ' + (euchre ? 5 : 13) + '</div>';
        } else {
            center = s.table.map(({ p, c }, i) => {
                const win = s.phase === 'trick' && p === s.turn;
                const bower = euchre && high(c, s.trump) >= 15;
                return '<div class="tt-played tt-p' + p + (win ? ' tt-won' : '') +
                    (i === s.table.length - 1 ? ' tt-new' : '') + '">' + card(c, null, {
                        cls: bower ? 'tt-bower' : '',
                        follows:follows(s,c),
                        label: names[p] + (i === 0 ? ' led ' : ' played ') + name(c) +
                            (follows(s,c) != null ? ', left bower of ' + suits[s.trump] : '')
                    }) + '</div>';
            }).join('');
        }
        return '<div class="tt-field">' + seats.map(p => seat(s, p)).join('') + center + '</div>';
    }
    function controls(s) {
        const p = s.turn;
        if (s.phase === 'pass') return note(s.selection.length === 3 ? 'Ready to pass? Tap a card to change it.' : 'Choose three cards to pass ' + passDir[s.step] + '.') +
            button('Pass ' + passDir[s.step] + ' · ' + s.selection.length + ' / 3', 'send', '', s.selection.length !== 3);
        if (s.phase === 'bid') {
            if (p) return note(names[p] + ' is bidding…');
            const target = s.bids[2] === null ? 'How many tricks? Nil means none.' :
                s.bids[2] === 0 ? 'North bid Nil. Try to cover your partner.' : 'Your bid adds to North’s ' + s.bids[2] + '. Nil means none.';
            return note(target) +
                '<div class="tt-bids">' + Array.from({ length: 14 }, (_, n) => button(bidName(n), 'bid:' + n, n ? '' : 'secondary')).join('') + '</div>';
        }
        if (s.phase === 'call') {
            if (p) return note(names[p] + ' is deciding on trump…');
            const pass = forced(s) ? '' : button('Pass', 'pass', 'secondary');
            if (s.callRound === 1) {
                const a = suit(s.up);
                const prompt = p === s.dealer ? 'Pick up the ' + name(s.up) + ' to make ' + lower(a) + ' trump?' :
                    'Make ' + lower(a) + ' trump? ' + names[s.dealer] + ' picks up the ' + name(s.up) + '.';
                return note(prompt) +
                    '<div class="tt-actions">' + button(p === s.dealer ? 'Pick up' : 'Order up', 'call:' + a) +
                    button('Go alone', 'call:' + a + ':alone', 'secondary') + pass + '</div>';
            }
            const prompt = forced(s) ? 'You deal. Choose trump.' : 'Choose trump or pass.';
            const calls = choices(s).map(a => button(ink(a) + suits[a], 'call:' + a, 'tt-suit-choice')).join('');
            return note(prompt + (s.alone ? ' Going alone.' : ' With North.')) +
                '<div class="tt-actions">' + calls + '</div><div class="tt-actions">' +
                button(s.alone ? 'Play with North' : 'Go alone', 'solo', 'secondary') + pass + '</div>';
        }
        if (s.phase === 'discard') return note(p ? names[p] + ' is discarding…' : 'Choose one of your six cards to discard face down.');
        if (s.phase === 'trick') {
            const pts = total(s.table.map(x => penalty(x.c)));
            const queen = hearts && s.table.some(x => penalty(x.c) === 13);
            return note(names[p] + (p ? ' takes' : ' take') + (queen ? ' the queen of spades' : ' the trick') +
                (hearts && pts ? ' · ' + noun(pts,'point') : '') + '.') +
                (window.Table.hold ? '<button type="button" class="action" data-cmd="collect">Collect trick</button>' : '');
        }
        if (p) return note(names[p] + (s.table.length ? ' is playing…' : ' leads…'));
        if (!s.table.length) {
            if (hearts && !s.taken.length) return note('Lead the two of clubs.');
            if (spades && !s.broken && s.hands[0].some(c => suit(c) !== 3)) return note('Your lead. Save spades until they’re broken.');
            if (hearts && !s.broken && s.hands[0].some(c => suit(c) !== 2)) return note('Your lead. Hearts haven’t been broken yet.');
            return note('Your lead. Choose a card.');
        }
        const led = effective(s.table[0].c, s.trump);
        const follows = s.hands[0].some(c => effective(c, s.trump) === led);
        const leader = names[s.table[0].p];
        const first = s.table[0].c;
        const bower = euchre && high(first, s.trump) === 15;
        const source = bower ? short(first) + ' counts as ' + lower(led) + '.' : leader + ' led ' + short(first) + '.';
        const aim = follows ? 'Follow ' + lower(led) + '.' : 'Choose any outlined card.';
        return note(source + ' ' + aim);
    }
    function myCards(s) {
        const active = !s.turn && ['pass', 'discard', 'play'].includes(s.phase);
        const options = active && s.phase === 'play' ? legal(s) : s.phase === 'pass' && s.selection.length === 3 ?
            s.selection : s.hands[0];
        const label = s.received.length ? 'From ' + names[(4 - s.step) % 4] + ' · ' + s.received.map(short).join('  ') + ' · Marked green' :
            s.out === 0 && s.phase !== 'discard' ? 'North is going alone. You sit out this hand.' : '';
        // Keep the top corners readable when 13 cards would otherwise
        // overlap too closely on a narrow phone.
        const h = s.hands[0];
        const faces = h.map(c => {
            const classes = [];
            if (s.received.includes(c)) classes.push('tt-received');
            const bower = euchre && s.trump >= 0 && high(c, s.trump) > 14;
            if (bower) classes.push('tt-bower');
            if (active && s.phase === 'play' && options.includes(c)) classes.push('tt-legal');
            const suffix = bower ? ', ' + (high(c, s.trump) === 16 ? 'right' : 'left') + ' bower of ' + suits[s.trump] : '';
            return card(c, active ? 'card:' + c : null, { cls: classes.join(' '), label: name(c) + suffix, follows:follows(s,c),
                disabled: !options.includes(c), selected: s.selection.includes(c) });
        });
        const cls = h.length >= 9 ? 'hand tt-long' : 'hand';
        return '<div class="tt-cards">' + (label ? '<div class="tt-receipt">' + window.Table.inlineCards(label) + '</div>' : '') +
            (h.length ? '<div class="' + cls + '" style="--count:' + h.length + '">' + faces.join('') + '</div>' : '') + '</div>';
    }
    function breakdown(s) {
        if (hearts) {
            const queen = history(s).find(x => x.table.some(row => row.c === 49));
            return queen ? '<p>' + names[queen.winner] + ' took ' + tile('Q',3) + ' for 13 points. ' +
                (s.penalties.includes(26) ? 'All 13 hearts went to the same player.' : 'Each heart adds one.') + '</p>' : '';
        }
        if (euchre) {
            const n = s.tricks[s.maker] + s.tricks[partner(s.maker)];
            return '<p>' + names[s.maker] + ' called ' + lower(s.trump) + (s.out < 0 ? '' : ' alone') +
                '. The calling side took ' + n + ' of five. ' + (n < 3 ? 'Defenders earn 2.' :
                    n < 5 ? 'Three or four tricks earn 1.' : s.out < 0 ? 'A sweep earns 2.' : 'A solo sweep earns 4.') + '</p>';
        }
        return [0, 1].map(i => {
            const target = s.bids[i] + s.bids[i + 2], won = s.tricks[i] + s.tricks[i + 2];
            const extras = Math.max(0, won - target);
            const base = (won < target ? -10 : 10) * target;
            const parts = [signed(base) + (won < target ? ' missed bid' : ' bid')];
            if (extras) parts.push('+' + noun(extras, 'bag'));
            let subtotal = base + extras;
            for (const p of [i, i + 2]) {
                if (s.bids[p] !== 0) continue;
                const bonus = s.tricks[p] > 0 ? -100 : 100;
                subtotal += bonus;
                parts.push(names[p] + ' Nil ' + signed(bonus));
            }
            if (s.delta[i] < subtotal) parts.push(signed(s.delta[i] - subtotal) + ' bag penalty');
            return '<p><b>' + teams[i] + '</b><br>' + parts.join(' · ') + ' = ' + signed(s.delta[i]) + '</p>';
        }).join('');
    }
    function report(s) {
        const rows = s.points.map((n, p) => {
            const made = hearts ? s.tricks[p] : s.tricks[p] + s.tricks[p + 2];
            const contract = spades ? ' / ' + (s.bids[p] + s.bids[p + 2]) : '';
            return '<tr><th scope="row">' + (hearts ? names : teams)[p] + '</th><td>' + made + contract +
                '</td><td>' + signed(s.delta[p]) + '</td><td>' + n + '</td></tr>';
        }).join('');
        const tie = s.phase === 'score' && (Math.max(...s.points) >= goal || spades && Math.min(...s.points) <= -200);
        return '<section class="tt-report"><h2>Hand ' + s.round + '</h2>' + (euchre ? contract(s,true) : '') +
            (tie ? note('Tied for first. Play another hand to break the tie.') : '') + '<table><thead><tr><th>' + (hearts ? 'Seat' : 'Team') +
            '</th><th>' + (spades ? 'Won / bid' : 'Tricks') + '</th><th>Score</th><th>Total</th></tr></thead><tbody>' +
            rows + '</tbody></table>' + (hearts && s.penalties.includes(26) ? note(s.message) : '') +
            '<div class="tt-breakdown">' + breakdown(s) + '</div>' +
            (s.phase === 'score' ? '<div class="tt-actions">' + button('Deal next hand', 'deal') + reviewButton() +
                '</div>' : review(s, true)) + '</section>';
    }
    function render(s) {
        if (s.review) return '<div class="tt-wrap tt-review">' + (euchre ? contract(s, true) : '') + review(s) + '</div>';
        const end = s.phase === 'score' || s.phase === 'done';
        return '<div class="tt-wrap tt-' + s.phase + '">' + scores(s) + (end ? report(s) : context(s) + field(s) +
            '<div class="tt-controls">' + controls(s) + '</div>' + myCards(s)) + '</div>';
    }
    const rules = hearts ?
        '<p>Finish with the lowest score. Each heart you take costs 1 point and the queen of spades costs 13.</p>' +
        '<h3>Pass three cards</h3><p>Give three cards to the player on your left, then receive three from your right. The next hands pass right, across, then keep. The cycle repeats.</p>' +
        '<h3>Avoid points</h3><p>The two of clubs leads first. Follow suit if possible. The highest card of the suit led takes the trick and leads next. On the first trick, play a point card only if you have no other legal choice. You may lead hearts only after someone plays a heart, or if you hold only hearts.</p>' +
        '<h3>Shoot the moon</h3><p>Take all 26 points to give each opponent 26 and score zero yourself. When someone reaches 100, the lowest total wins. A tie for first means another hand.</p>' :
        spades ?
        '<p>You and North play against West and East. Each player bids how many tricks they expect to win. Your two bids add up to your team’s target.</p>' +
        '<h3>Play a trick</h3><p>Left of the dealer leads. Follow suit if you can. The highest spade wins, or the highest card of the suit led if nobody plays a spade. The winner leads next. You can only lead spades once a spade has been played or when you hold only spades.</p>' +
        '<h3>Contracts and bags</h3><p>Make your bid for 10 points per trick bid, plus 1 point and 1 bag per extra trick. Miss it and lose 10 points per trick bid. Every 10 bags costs 100 points.</p>' +
        '<h3>Nil</h3><p>Bid Nil to promise zero tricks. Score an extra 100 if you succeed or lose 100 if you take even one. Tricks taken by a Nil bidder still count toward the team contract and bags. There’s no blind Nil.</p>' +
        '<p>When a team reaches 500 or falls to −200, the higher score wins. Play another hand if tied.</p>' :
        '<p>You and North play against West and East with the nines through aces. Win at least three of five tricks. First team to 10 points wins.</p>' +
        '<h3>Call trump</h3><p>Starting left of the dealer, order up the face-up suit or pass. If ordered up, the dealer takes the card and discards one. If everyone passes, call any other suit or pass. The dealer must call if all others pass again.</p>' +
        '<h3>Play the hand</h3><p>The player left of the dealer leads. Follow suit if you can. Highest trump wins, otherwise highest of the suit led. Winner leads next.</p>' +
        '<h3>Bowers</h3><p>The jack of trump ranks first. The same-color jack ranks second and belongs to trump for following suit. Both have a green stripe. The arrow on the left bower shows its trump suit. Next come ace, king, queen, ten, nine. Other suits rank ace down to nine, skipping the left bower.</p>' +
        '<h3>Scoring</h3><p>Callers score 1 for taking three or four tricks, 2 for all five. Take fewer than three and the defenders score 2. Choose Go alone when calling to sit your partner out and score 4 for a sweep. Other scores stay the same.</p>';
    window.cardGame = { rules: rules + '<h3>Learn at the table</h3><p>Gold edges mark legal cards. Ask for a hint to see a suggested play and why. Tap the score to open the scorecard. Last trick pauses play so you can step back through the hand. Turn on Pause after each trick in Table settings to collect cards at your own pace.</p>',
        start, render, act, auto, result, hint, scoreSheet, canUndo: false };
})();

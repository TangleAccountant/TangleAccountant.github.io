// State shared by the eight new card tables. Each table has two independent saves.
(() => {
    'use strict';
    const {id, random, escape: esc} = window.Table;
    const game = window.cardGame;
    const $ = id => document.getElementById(id);
    const title = $('game-title').textContent.trim();
    const board = $('board'), dialog = $('sheet');
    const key = 'fmf.cards.v1.' + id;
    const daily = new URLSearchParams(location.search).has('daily');
    const slot = daily ? 'daily' : 'regular';
    const day = new Date().toISOString().slice(0, 10);
    const previousDay = d => new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);
    const modes = Object.entries(game.modes || {});
    const defaultMode = modes[0]?.[0] || '';
    const freshStats = () => ({played:0, wins:0, streak:0, best:0, dailyRun:0, dailyBest:0});
    let timer, audio, dirty = false;
    const read = () => {
        try {
            const data = JSON.parse(localStorage.getItem(key));
            if (data && data.stats) return data;
        } catch { /* Storage can be disabled by browser settings. */ }
        return {stats:freshStats()};
    };
    let practice = null, prefs = preferences();
    Object.defineProperty(window.Table, 'hold', {get:() => !!prefs.hold});
    let store = read();
    let session = store[slot];
    function save() {
        if (practice) return;
        // A game left open overnight must never replace a newer daily deal.
        if (daily && new Date().toISOString().slice(0, 10) > day && read().daily?.day > day) {
            dirty = true;
            $('storage-warning').textContent = 'A newer Daily Deal is open. This older game will stay in this tab only.';
            $('storage-warning').hidden = false;
            return;
        }
        store[slot] = session;
        try {
            localStorage.setItem(key, JSON.stringify(store));
            dirty = false;
            $('storage-warning').hidden = true;
        } catch {
            dirty = true;
            $('storage-warning').hidden = false;
        }
    }
    function dailySeed() {
        let seed = 17;
        for (const ch of id + '/' + day) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
        return seed;
    }
    function create(mode, seed) {
        const source = {seed};
        return {day:daily ? day : null, mode, seed, state:game.start(() => random(source), mode),
            moves:0, history:[], finished:null};
    }
    const newSeed = () => daily ? dailySeed() : Math.floor(Math.random() * 4294967296);
    if (!session || (daily && session.day !== day)) {
        session = create(defaultMode, newSeed());
        save();
    }
    Object.defineProperty(window.Table, 'moves', {get: () => session.moves});
    const stats = () => store.stats;
    const currentRun = () => [day, previousDay(day)].includes(stats().lastDailyWin) ? stats().dailyRun : 0;
    function record(result) {
        if (practice) return;
        const s = stats();
        const report = {win:!!result.win, summary:String(result.summary || ''), day:session.day,
            mode:session.mode, moves:session.moves};
        session.finished = report;
        if (daily && s.dailyDate === day) {
            report.replay = true;
            return;
        }
        s.played++;
        if (report.win) {
            s.wins++;
            s.streak++;
            s.best = Math.max(s.best, s.streak);
        } else s.streak = 0;
        if (game.canUndo && report.win) {
            s.fewest ||= {};
            const variant = session.mode || 'default';
            report.best = !s.fewest[variant] || report.moves < s.fewest[variant];
            if (report.best) s.fewest[variant] = report.moves;
        }
        s.last = report;
        if (daily) {
            s.dailyDate = day;
            s.dailyWin = report.win;
            if (report.win) {
                s.dailyRun = s.lastDailyWin === previousDay(day) ? s.dailyRun + 1 : 1;
                s.lastDailyWin = day;
                s.dailyBest = Math.max(s.dailyBest, s.dailyRun);
            } else s.dailyRun = 0;
        }
    }
    // Keep the current hand only. A practice branch is memory-only and can never
    // replace the saved deal. Review unlocks after the hand to avoid a peek ahead.
    const atBreak = () => ['score','between'].includes(session.state.phase);
    const snapshots = () => game.canUndo ? session.history : (session.review || []);
    const canReview = () => !practice && (session.finished || session.stuck || atBreak()) && snapshots().length;
    function remember(before, action) {
        if (action === 'deal') {
            session.review = [];
            return;
        }
        if (['show','reset','go'].includes(action)) return;
        // A forced follow or a mandatory stock draw has no alternative.
        if ((/^(card:|pick)/.test(action) || action === 'stock') && board.querySelectorAll) {
            const options = Array.from(board.querySelectorAll('button[data-act]:not(:disabled)'))
                .filter(b => /^(card:|pick|pile$|stock$)/.test(b.dataset.act));
            if (options.length <= 1) return;
        }
        session.review ||= [];
        session.review.push({before, action, moves:session.moves});
        if (session.review.length > 80) session.review.shift();
    }
    function caption(entry) {
        const s = JSON.parse(entry.before);
        const action = entry.action;
        const cards = list => list.map(window.Table.name).join(', ');
        if (/^(card:|pick)\d+$/.test(action)) {
            const c = Number(action.match(/\d+$/)[0]);
            return (s.phase === 'discard' ? 'Discarded ' : 'Played ') + window.Table.name(c);
        }
        if (action.startsWith('bid:')) return 'Bid ' + (Number(action.slice(4)) || 'Nil');
        if (action.startsWith('call:')) return 'Called ' + ['clubs','diamonds','hearts','spades'][action[5]] +
            (s.alone || action.endsWith('alone') ? ' alone' : '');
        if (action === 'send') return 'Passed ' + cards(s.selection);
        if (action === 'toss') return 'Sent to the crib · ' + cards(s.selected);
        if (action === 'out' || action === 'knock') return (action === 'knock' ? 'Knocked with ' : 'Discarded ') + cards(s.selected);
        return ({pass:'Passed', stock:'Drew from stock', pile:'Took the discard'})[action] || 'Your turn';
    }
    function solitaireChoice(list,i) {
        const s = JSON.parse(list[i]);
        const after = i + 1 === list.length ? session.state : JSON.parse(list[i+1]);
        if (after.stock.length > s.stock.length) return 'Turned over the waste';
        if (after.stock.length < s.stock.length) return id === 'spider' ? 'Dealt another row' :
            'Drew ' + window.Table.name(after.waste.at(-1));
        const move = after.last;
        if (!move) return after.foundations.flat().length === 52 ? 'Finished the deal' : 'Sent cards home';
        const pile = k => k === 'w' ? s.waste : ({r:s.reserve, t:s.table, f:s.foundations})[k[0]][+k.slice(1)];
        const card = window.Table.name(pile(move.from).at(-move.n));
        const where = move.to[0] === 'f' ? 'home' : move.to[0] === 'r' ? 'to a free cell' :
            'to column ' + (Number(move.to.slice(1)) + 1);
        return (move.n === 1 ? card : move.n + ' cards from ' + card) + ' ' + where;
    }
    function comparison() {
        const summary = data => {
            const s = data.state;
            if (game.canUndo) {
                const done = id === 'spider' ? s.runs.length + ' runs' : s.foundations.flat().length + ' home';
                return done + ' · ' + data.moves + (data.moves === 1 ? ' move' : ' moves');
            }
            return (s.points || s.score).join(' / ');
        };
        return 'Original ' + summary(practice.original) + '   ·   Practice ' + summary(session);
    }
    function showReview() {
        if (!canReview()) return;
        const list = snapshots();
        const choices = list.map((entry,i) => {
            const label = game.canUndo ? solitaireChoice(list, i) : caption(entry);
            const number = game.canUndo ? session.moves - list.length + i + 1 : i + 1;
            return '<button class="revisit" data-cmd="try-' + i + '"><b>' + number +
                '</b><span>' + esc(label) + '</span><span aria-hidden="true">↗</span></button>';
        });
        show('What if?', '<p>Pick a ' + (game.canUndo ? 'move' : 'decision') +
            ' to play it differently. Same cards, no change to your saved game or statistics.</p>' +
            '<h3>' + (game.canUndo ? 'Recent moves' : 'Your choices this hand') +
            '</h3><div class="revisit-list">' + choices.reverse().join('') + '</div>');
    }
    function tryDecision(index) {
        if (practice) session = practice.original;
        const list = snapshots();
        const entry = list[index];
        if (!entry) return;
        practice = {original:session, index};
        const state = JSON.parse(game.canUndo ? entry : entry.before);
        game.clearSelection?.(state);
        if (state.selected) state.selected = [];
        if (state.selection) state.selection = [];
        const moves = game.canUndo ? session.moves - list.length + index : entry.moves;
        session = {mode:session.mode, moves, state, history:[], finished:null};
        dialog.close(); notice(''); render();
        $('practice-exit').focus?.({preventScroll:true});
    }
    function leavePractice(choose = false) {
        if (!practice) return;
        session = practice.original;
        practice = null;
        notice(''); dialog.close(); render();
        if (choose) showReview();
        else if (session.finished || session.stuck) showResult();
        else $('review').focus?.({preventScroll:true});
    }
    function practiceResult(outcome) {
        session.finished = {win:outcome.win,summary:outcome.summary};
        render();
        show('Practice complete', '<p>' + esc(outcome.summary) + ' Your saved result is unchanged.</p><p class="score-slip">' + esc(comparison()) + '</p>' +
            '<div class="dialog-actions">' + control('Back to game','leave') +
            control('Try again','again','quiet') + control('Other choices','choose','quiet') + '</div>');
    }
    function preferences() {
        try { return JSON.parse(localStorage.getItem('fmf.cards.preferences')) || {}; }
        catch { return {}; }
    }
    function setPreferences() {
        prefs = {
            stock:dialog.querySelector('input[name=stock]:checked')?.value || prefs.stock || 'left',
            quick:dialog.querySelector('input[name=quick]')?.checked ?? prefs.quick ?? false,
            hold:dialog.querySelector('input[name=hold]')?.checked ?? prefs.hold ?? false,
            colors:dialog.querySelector('input[name=colors]:checked').value,
            pace:dialog.querySelector('input[name=pace]:checked')?.value || prefs.pace || 'normal',
            sound:dialog.querySelector('input[name=sound]').checked,
            motion:dialog.querySelector('input[name=motion]').checked
        };
        try { localStorage.setItem('fmf.cards.preferences',JSON.stringify(prefs)); } catch { /* Tab only. */ }
        dialog.close(); chime(); render();
    }
    function showSettings() {
        const radio = (name, title, values, current) => '<fieldset><legend>' + title + '</legend>' +
            Object.entries(values).map(([v,label]) => '<label><input type="radio" name="' + name +
                '" value="' + v + '"' + (current === v ? ' checked' : '') + '>' + label + '</label>').join('') + '</fieldset>';
        const check = (name,label,on) => '<label><input type="checkbox" name="' + name + '"' +
            (on ? ' checked' : '') + '>' + label + '</label>';
        show('Table settings', '<p>Applies to the solitaire and classic tables on this browser.</p>' +
            radio('colors','Suit colors',{two:'Two colors',four:'Four colors'},prefs.colors || 'two') +
            '<p>Green clubs still count as black. Blue diamonds still count as red.</p>' +
            (game.auto ? radio('pace','Computer speed',{slow:'Relaxed',normal:'Normal',fast:'Fast'},prefs.pace || 'normal') : '') +
            (game.scoreSheet ? check('hold','Pause after each trick until I collect it',prefs.hold) : '') +
            (id === 'klondike' ? radio('stock','Stock position',{left:'Left',right:'Right'},prefs.stock || 'left') : '') +
            (['klondike','freecell'].includes(id) ? check('quick','Move on one tap when there’s one clear destination',prefs.quick) : '') +
            check('sound','Card sounds',prefs.sound ?? store.sound) +
            check('motion','Reduce motion',prefs.motion) +
            '<div class="dialog-actions">' + control('Save settings','preferences') + control('Cancel','close','quiet') + '</div>');
    }
    function notice(text) {
        $('notice').hidden = !text;
        $('tip-text').textContent = text || '';
    }
    function chime(won = false) {
        if (!(prefs.sound ?? store.sound) || !window.AudioContext) return;
        try {
            audio ||= new AudioContext();
            if (audio.state === 'suspended') audio.resume();
            const start = audio.currentTime;
            (won ? [523,659,784] : [440]).forEach((freq, i) => {
                const o = audio.createOscillator(), g = audio.createGain(), t = start + .1*i;
                o.frequency.value = freq;
                g.gain.setValueAtTime(.045, t);
                g.gain.exponentialRampToValueAtTime(.0001, t + .13);
                o.connect(g).connect(audio.destination);
                o.start(t); o.stop(t + .14);
            });
        } catch { /* Sound is optional. */ }
    }
    function schedule() {
        clearTimeout(timer);
        if (session.finished || session.stuck || dialog.open || document.hidden || !game.auto) return;
        const pending = game.auto(session.state);
        if (prefs.hold && pending?.action === 'take') return;
        if (pending) timer = setTimeout(() => act(pending.action, true),
            pending.delay * ({slow:1.85, fast:.52}[prefs.pace] || 1));
    }
    function act(action, automatic = false) {
        if (session.finished || session.stuck || dialog.open) return;
        if (practice && action === 'deal') { leavePractice(); return; }
        const before = !automatic && !practice ? JSON.stringify(session.state) : null;
        const change = game.act(session.state, action);
        if (change === false) return;
        if (change !== 'select') {
            if (before && !game.canUndo) remember(before, action);
            if (before && game.canUndo) {
                session.future = [];
                session.history.push(before);
                if (session.history.length > 80) session.history.shift();
            }
            if (!automatic) session.moves++;
        }
        notice('');
        const outcome = game.result(session.state);
        if (outcome && practice) { practiceResult(outcome); return; }
        if (outcome && !outcome.win && session.history.length) session.stuck = outcome.summary;
        else if (outcome) record(outcome);
        if (!automatic || outcome) chime(outcome?.win);
        if (!automatic && change !== 'select') session.updated = Date.now();
        save();
        render(true);
        if (outcome) showResult();
    }
    function undo() {
        if (!session.history.length || session.finished) return;
        session.future ||= [];
        session.future.push({state:JSON.stringify(session.state), stuck:session.stuck});
        session.stuck = null;
        session.state = JSON.parse(session.history.pop());
        game.clearSelection?.(session.state);
        session.moves = Math.max(0, session.moves - 1);
        notice('');
        save();
        render();
    }
    function redo() {
        if (practice || session.finished || !session.future?.length) return;
        session.history.push(JSON.stringify(session.state));
        const step = session.future.pop();
        session.state = JSON.parse(step.state);
        game.clearSelection?.(session.state);
        session.stuck = step.stuck || null;
        session.moves++;
        session.updated = Date.now();
        notice(''); save(); render(true);
        if (session.stuck) showResult();
    }
    // Only move visible cards with a unique origin and destination. A Spider
    // pack can contain duplicates. Never use the identities of face-down cards.
    function cardPositions() {
        const points = new Map();
        for (const card of board.querySelectorAll('[data-face]')) {
            const face = card.dataset.face;
            points.set(face,points.has(face) ? null : card.getBoundingClientRect());
        }
        return points;
    }
    function animateMoves(points) {
        const cards = Array.from(board.querySelectorAll('[data-face]'));
        const counts = {};
        for (const c of cards) counts[c.dataset.face] = (counts[c.dataset.face] || 0)+1;
        for (const c of cards) {
            const from = points.get(c.dataset.face);
            if (!from || !c.animate || counts[c.dataset.face] !== 1) continue;
            const to = c.getBoundingClientRect();
            const x = from.left - to.left, y = from.top - to.top;
            if (Math.hypot(x,y) < Math.max(24,to.width * .65)) continue;
            c.animate([{translate:x+'px '+y+'px',opacity:.76},{translate:'0 0',opacity:1}],
                {duration:195,easing:'cubic-bezier(.22,.68,.35,1)'});
        }
    }
    function render(moved = false) {
        document.body.dataset.ink = prefs.colors || 'two';
        document.body.dataset.stock = id === 'klondike' && prefs.stock === 'right' ? 'right' : 'left';
        document.body.dataset.quick = ['klondike','freecell'].includes(id) && prefs.quick ? 'on' : 'off';
        $('redo').hidden = !game.canUndo || !session.future?.length || !!session.finished;
        document.body.dataset.motion = prefs.motion ? 'reduced' : 'normal';
        const active = document.activeElement;
        const wasKeyboard = board.contains(active) && active.matches(':focus-visible');
        const focused = active.dataset.act;
        const animate = moved && !prefs.motion && board.querySelectorAll &&
            !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const origins = animate ? cardPositions() : null;
        board.innerHTML = game.render(session.state);
        if (practice && atBreak()) {
            const deal = board.querySelector?.('[data-act="deal"]');
            if (deal) deal.textContent = 'Return to saved game';
        }
        if (origins) animateMoves(origins);
        if (wasKeyboard) {
            const available = Array.from(board.querySelectorAll('[data-act]:not(:disabled)'));
            (available.find(b => b.dataset.act === focused) || available[0])?.focus({preventScroll:true});
        }
        $('undo').disabled = session.finished || !session.history.length;
        const reviewing = !!canReview();
        $('tools').hidden = !!practice;
        if (game.canUndo) {
            const more = session.state.tip?.count > 1;
            $('hint').setAttribute('aria-label', more ? 'Next hint' : 'Hint');
            $('hint').title = more ? 'Next hint' : 'Hint';
        }
        $('practice').hidden = !practice;
        $('review').hidden = !reviewing;
        $('hint').hidden = !game.hint || reviewing;
        $('practice-hint').hidden = !game.hint || atBreak();
        $('practice-hint').disabled = $('hint').disabled =
            !!(session.finished || session.stuck || game.auto?.(session.state));
        $('mode-info').textContent = practice ? (atBreak() ? comparison() : 'Practice · Your score is safe') :
            [daily ? 'Daily Deal · ' + day : '', game.modes?.[session.mode] || ''].filter(Boolean).join(' · ');
        $('mode-info').hidden = !$('mode-info').textContent;
        board.inert = !!(session.finished || session.stuck);
        $('outcome').hidden = !board.inert;
        if (practice) $('finish-label').textContent = 'Practice complete';
        else if (session.stuck) $('finish-label').textContent = 'No more moves';
        else if (session.finished) $('finish-label').textContent = session.finished.win ? 'You win!' : 'Game over';
        schedule();
    }
    function show(heading, html) {
        clearTimeout(timer);
        $('dialog-title').textContent = heading;
        $('dialog-body').innerHTML = html;
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
    }
    function control(label, cmd, extra = '') {
        return '<button type="button" class="action ' + extra + '" data-cmd="' + cmd + '">' + label + '</button>';
    }
    function shareText(report) {
        const variant = game.modes?.[report.mode] || '';
        return [title + (variant ? ' · ' + variant : ''), report.day ? 'Daily Deal · ' + report.day + ' UTC' : '',
            report.win ? 'Won!' : 'Game over', report.summary,
            game.canUndo ? report.moves + (report.moves === 1 ? ' move' : ' moves') : '', 'Funny Man Finance'].filter(Boolean).join('\n');
    }
    function shareBox(report) {
        return '<div class="share-box"><textarea readonly rows="4" aria-label="Shareable result">' +
            esc(shareText(report)) + '</textarea>' + control('Copy result','copy','quiet') +
            '<span id="copy-note" role="status"></span></div>';
    }
    function showStats() {
        const s = stats();
        const numbers = [['Completed', s.played],['Won',s.wins],['Win rate',s.played ? Math.round(100*s.wins/s.played)+'%' : '—'],
            ['Win streak',s.streak],['Best streak',s.best],['Daily streak',currentRun()]];
        if (game.canUndo && s.fewest) {
            for (const [mode,n] of Object.entries(s.fewest)) {
                numbers.push([((game.modes?.[mode] || '') + ' fewest moves').trim(),n]);
            }
        }
        show('Statistics', '<p>' + esc(title) + ' · On this device</p><dl class="numbers">' +
            numbers.map(([label,n]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(String(n)) + '</dd></div>').join('') +
            '</dl><p>Win daily deals on consecutive UTC days to build a daily streak. Your best is ' +
            s.dailyBest + '. Only the first finished game of each daily deal counts.</p>' +
            (s.last ? '<h3>Last result</h3>' + shareBox(s.last) : ''));
    }
    function showResult() {
        if (practice) { practiceResult(session.finished); return; }
        const review = canReview() ? control('What if?','review','quiet') : '';
        if (session.stuck) {
            show('No more moves', '<p>Undo your last move to try a different path, or finish and record this loss.</p>' +
                '<div class="dialog-actions">' + control('Undo last move','undo') + control('Finish game','accept-loss','quiet') + review + '</div>');
            return;
        }
        const report = session.finished;
        if (!report) return;
        const milestone = report.replay ? 'Daily replay · Your first result still counts.' :
            report.best ? 'Personal best · ' + report.moves + (report.moves === 1 ? ' move' : ' moves') :
            daily && report.win ? 'Daily streak · ' + currentRun() + (currentRun() === 1 ? ' day' : ' days') :
            report.win && stats().streak > 1 ? stats().streak + ' wins in a row' : '';
        show(report.win ? 'You win!' : 'Game over', '<p class="score-slip">' + esc(report.summary) +
            (milestone ? '<strong>' + esc(milestone) + '</strong>' : '') + '</p>' +
            (review ? '<p>Curious about a different play? Choose <b>What if?</b> for an unscored replay.</p>' : '') +
            '<div class="dialog-actions">' + (daily
                ? '<a class="action" href="./">Regular game</a>' + control('Replay daily deal','retry','quiet')
                : control('New game','new')) + review +
            (game.scoreSheet ? control('Scorecard','scores','quiet') : '') + control('Statistics','stats','quiet') +
            '</div><h3>Share your result</h3>' + shareBox(report));
    }
    function showNew() {
        const variants = !daily && modes.length ? '<fieldset><legend>Choose a game</legend>' +
            modes.map(([value,label]) => '<label><input name="mode" type="radio" value="' + esc(value) + '"' +
                (value === session.mode ? ' checked' : '') + '> ' + esc(label) + '</label>').join('') + '</fieldset>' : '';
        const text = daily ? 'Everyone gets the same opening deal for this game today. Restarting replaces this attempt. Only the first finished result counts.' :
            'Start a fresh shuffle or replay this deal from the beginning. This replaces your regular game. Your Daily Deal stays saved separately.';
        show(daily ? 'Restart Daily Deal?' : 'New game', '<p>' + text + '</p>' + variants +
            '<div class="dialog-actions">' + (daily ? '' : control('Deal new game','deal')) +
            control('Restart this deal','retry', daily ? '' : 'quiet') + control('Cancel','close','quiet') + '</div>');
    }
    async function copyResult() {
        const text = dialog.querySelector('textarea'), status = $('copy-note');
        try {
            await navigator.clipboard.writeText(text.value);
            status.textContent = 'Result copied';
        } catch {
            text.focus(); text.select();
            status.textContent = 'Select Copy to share this text.';
        }
    }
    function command(cmd) {
        if (/^try-\d+$/.test(cmd) && canReview()) { tryDecision(Number(cmd.slice(4))); return; }
        switch (cmd) {
            case 'scores':
                if (game.scoreSheet) show('Scorecard', game.scoreSheet(session.state) +
                    '<div class="dialog-actions">' + control('Back to table','close') + '</div>');
                break;
            case 'collect':
                if (prefs.hold && game.auto?.(session.state)?.action === 'take') act('take',true);
                break;
            case 'redo': redo(); break;
            case 'review': showReview(); break;
            case 'choose': leavePractice(true); break;
            case 'again': if (practice) tryDecision(practice.index); break;
            case 'leave': leavePractice(); break;
            case 'settings': showSettings(); break;
            case 'preferences': setPreferences(); break;
            case 'dismiss':
                notice('');
                if (game.canUndo && session.state.tip) { game.clearSelection(session.state); render(); }
                break;
            case 'new': showNew(); break;
            case 'deal': case 'retry': {
                const mode = cmd === 'retry' ? session.mode : dialog.querySelector('input:checked')?.value || defaultMode;
                session = create(mode, cmd === 'retry' ? session.seed : newSeed());
                notice(''); dialog.close(); save(); render(); break;
            }
            case 'stats': showStats(); break;
            case 'rules': show('How to play', '<h3>' + esc(title) + '</h3>' + game.rules +
                '<h3>Try a different play</h3><p>Tap Hint on your turn for a suggestion and the reason behind it. ' +
                (game.canUndo ? 'Tap again for another option. After the deal, use What if? to revisit recent moves' :
                    'After a hand, use What if? to revisit your choices before dealing again') +
                ' in practice. Your original score stays saved.</p>' +
                '<h3>Daily Deal</h3><p>Everyone starts with the same shuffle for this game each UTC day. Daily and regular games save separately on this device.</p>'); break;
            case 'copy': copyResult(); break;
            case 'undo': if (dialog.open) dialog.close(); undo(); break;
            case 'accept-loss':
                if (session.stuck) {
                    record({win:false, summary:session.stuck});
                    session.stuck = null;
                    save(); render(); showResult();
                }
                break;
            case 'hint': {
                const tip = game.hint(session.state);
                render(); notice(tip); break;
            }
            case 'result': showResult(); break;
            case 'close': dialog.close(); break;
        }
    }
    document.addEventListener('click', event => {
        const target = event.target.closest('button');
        if (!target || target.disabled) return;
        if (target.dataset.cmd) command(target.dataset.cmd);
        else if (board.contains(target) && target.dataset.act != null) act(target.dataset.act);
    });
    document.addEventListener('keydown', e => {
        if (dialog.open) return;
        if (e.key === 'Escape' && !$('notice').hidden) command('dismiss');
        if (game.canUndo && !practice && (e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
            e.preventDefault();
            if (e.shiftKey || e.key.toLowerCase() === 'y') redo();
            else undo();
        }
    });
    dialog.addEventListener('close', schedule);
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('pageshow', event => {
        if (event.persisted && !dirty) location.reload();
    });
    window.addEventListener('storage', event => {
        if (event.key === 'fmf.cards.preferences') { prefs = preferences(); render(); return; }
        if (event.key !== key || dirty) return;
        const next = read();
        if (!next[slot] || next[slot].day !== session.day) return;
        store = next;
        if (practice) {
            // Preserve a live practice branch only while its original hasn't
            // advanced in another tab. Never let an old branch overwrite it.
            if (JSON.stringify(practice.original) !== JSON.stringify(store[slot])) {
                practice.original = store[slot];
                leavePractice();
            }
        }
        else {
            if (dialog.open) dialog.close();
            session = store[slot]; notice(''); render();
        }
    });
    $('undo').hidden = !game.canUndo;
    $('new-label').innerHTML = daily ? 'Restart' : 'New<span class="tool-extra"> game</span>';
    $('daily-link').innerHTML = daily ? '<span>Regular<span class="tool-extra"> game</span></span>' : 'Daily Deal';
    $('daily-link').setAttribute('aria-label',daily ? 'Regular game' : 'Daily Deal');
    $('daily-link').href = daily ? './' : '?daily';
    render();
    if (session.finished || session.stuck) showResult();
})();

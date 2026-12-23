// The ledger reads saved results only. Looking at the library never starts a game.
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const ledger = $('ledger');
    const titles = Array.from(document.querySelectorAll('[data-table]'));
    const quips = [
        'I listed my aces as current assets. My partner says they’re long overdue.',
        'My accountant plays Hearts. Every point goes straight to expenses.',
        'I asked for a balanced hand. The dealer gave me two pairs.',
        'I tried to expense my Cribbage board. Too many holes in the receipt.',
        'I put “excellent at reconciling differences” on my résumé. It was a very long game of Spades.',
        'The books balanced perfectly until somebody started counting cards.',
        'I budgeted ten minutes for Solitaire. We’re reviewing the variance.',
        'My partner bid Nil. Finally, a forecast I can remember.',
        'My emergency fund is one empty FreeCell.',
        'I took a write-off in Euchre. My partner calls it getting set.'
    ];
    function progress(entry, day) {
        let saved;
        try { saved = JSON.parse(localStorage.getItem('fmf.cards.v1.' + entry.dataset.table)); } catch { /* private window */ }
        const {regular, daily, stats = {}} = saved || {};
        const today = daily?.day === day ? daily : null;
        const play = entry.querySelector('.button-link');
        const cta = regular?.finished ? 'Result' : regular?.moves > 0 ? 'Resume' : 'Play';
        const title = entry.querySelector('h3').textContent;
        play.textContent = cta;
        play.setAttribute('aria-label', cta + ' ' + title);
        const challenge = entry.querySelector('.deck-daily');
        const dailyText = today?.finished ? 'Daily result' : today?.moves ? 'Resume daily' : 'Daily Deal';
        challenge.querySelector('span').textContent = dailyText;
        challenge.setAttribute('aria-label', title + ' ' + dailyText);
        const statsLine = entry.querySelector('small');
        statsLine.hidden = !stats.played;
        if (stats.played) statsLine.textContent = stats.wins + ' of ' + stats.played + ' won · Best streak ' + stats.best;
        const complete = stats.dailyDate === day;
        return {title, regular, today, complete, won:complete && stats.dailyWin,
            normalURL:play.href, dailyURL:challenge.href};
    }
    function refresh() {
        const now = new Date(), day = now.toISOString().slice(0,10);
        const rows = titles.map(entry => progress(entry,day));
        const date = document.querySelector('.date-stamp');
        date.innerHTML = '<b>' + now.toLocaleString('en-US',{month:'short',timeZone:'UTC'}) + '</b>' + day.slice(-2);
        const next = rows.find(row => !row.complete && row.today?.moves) || rows.find(row => !row.complete) || rows[0];
        let latest = 0;
        const resume = $('resume-game');
        resume.hidden = true;
        for (const row of rows) {
            for (const game of [row.regular,row.today]) {
                if (!game?.moves || game.finished || !(game.updated > latest) || game === next.today) continue;
                latest = game.updated;
                resume.href = game.day ? row.dailyURL : row.normalURL;
                resume.textContent = 'Resume ' + row.title + (game.day ? ' · Daily' : '') + ' →';
                resume.hidden = false;
            }
        }
        const total = rows.filter(row => row.complete).length;
        const wins = rows.filter(row => row.won).length;
        const progressText = total + ' of ' + rows.length + ' complete';
        $('ledger-progress').textContent = progressText;
        $('ledger-date').textContent = now.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}) + ' · UTC';
        $('ledger-tally').textContent = progressText + ' · ' + wins + (wins === 1 ? ' win' : ' wins');
        $('ledger-quip').textContent = quips[Math.floor(now.getTime() / 86400000) % quips.length];
        const games = $('ledger-games');
        const focused = document.activeElement;
        const links = rows.map(row => {
            const link = document.createElement('a');
            const result = row.complete ? (row.won ? 'Won' : 'Lost') : row.today?.moves ? 'In play' : '';
            const action = row.today?.finished ? 'Result' : row.today?.moves ? 'Resume' : 'Play';
            link.href = row.dailyURL;
            link.className = row.won ? 'won' : '';
            for (const label of [row.title,result,action + ' →']) {
                const part = document.createElement('span');
                part.textContent = label;
                link.append(part);
            }
            return link;
        });
        games.replaceChildren(...links);
        if (ledger.open && focused?.href) links.find(a => a.href === focused.href)?.focus({preventScroll:true});
        const featured = document.querySelector('.daily-pick');
        featured.href = next.dailyURL;
        $('daily-title').textContent = next.today?.finished ? 'Review today’s deal' : 'Daily Deal';
        $('daily-action').textContent = (next.today?.finished ? '' : next.today?.moves ? 'Resume ' : 'Play ') +
            next.title.replace(' Solitaire','');
    }
    $('open-ledger').addEventListener('click', () => {
        refresh();
        ledger.showModal();
        ledger.scrollTop = 0;
    });
    $('close-ledger').addEventListener('click', () => ledger.close());
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();

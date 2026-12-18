(() => {
    const dialog = document.getElementById('audit-dialog');
    if (!dialog?.showModal) return;

    // Treat the published list as read-only. Each set follows the author's order.
    const jokes = Array.from(document.querySelectorAll('.jokes-list > li'), item => ({
        question: item.firstChild.textContent.trim(),
        answer: item.querySelector('.punchline')?.textContent
    }));
    if (!jokes.length || jokes.some(j => !j.question || !j.answer)) return;

    const field = name => document.getElementById('audit-' + name);
    const play = field('play');
    const size = 4;
    const rounds = Math.ceil(jokes.length / size);
    const day = () => Math.floor(Date.now() / 86400000);
    const today = () => day() % rounds;
    const storageKey = 'fmf.punchline-audit.v1';
    const verdicts = [
        'A total write-off.',
        'One for the books.',
        'The books balance.',
        'One minor discrepancy.',
        'A clean audit!'
    ];
    let round;
    let deck;
    let marks;

    // One tab, one active round. No joke text or score goes into a shared URL.
    function remember() {
        const state = { day: day(), round, marks, revealed: !field('grade').hidden };
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(state));
        } catch {
            // The open page still supports play and resume without storage.
        }
    }

    function restore() {
        let saved;
        try {
            saved = JSON.parse(sessionStorage.getItem(storageKey));
        } catch {
            return;
        }
        if (!saved || saved.day !== day() || !Number.isInteger(saved.round) ||
            saved.round < 0 || saved.round >= rounds || !Array.isArray(saved.marks) ||
            !saved.marks.every(mark => typeof mark === 'boolean') ||
            typeof saved.revealed !== 'boolean') return;
        const length = Math.min(size, jokes.length - saved.round * size);
        if (saved.marks.length + Number(saved.revealed) > length) return;
        start(saved.round, saved.marks, saved.revealed);
    }

    function start(index, progress = [], revealed = false) {
        round = index;
        deck = jokes.slice(index * size, (index + 1) * size);
        marks = progress;
        render(revealed);
    }

    function render(revealed = false) {
        const joke = deck[marks.length];
        const score = marks.filter(Boolean).length;
        const heading = field('question');
        field('set').textContent = (round === today() ? 'Today · ' : '') + 'Round ' + (round + 1);
        field('progress').textContent = joke ? 'Joke ' + (marks.length + 1) + ' of ' + deck.length : 'Final score';
        if (joke && marks.length) field('progress').textContent += ' · ' + score + ' right';
        field('marks').replaceChildren(...deck.map((_, i) => {
            const mark = document.createElement('span');
            if (i < marks.length) {
                mark.textContent = marks[i] ? '✓' : '×';
                mark.className = marks[i] ? 'correct' : 'missed';
            } else if (i === marks.length) mark.className = 'current';
            return mark;
        }));
        field('instructions').hidden = !joke;
        heading.setAttribute('aria-describedby', joke ? 'audit-progress' : 'audit-answer');
        heading.textContent = joke ? joke.question : score + ' out of ' + deck.length;
        field('answer').hidden = !!joke && !revealed;
        field('answer').textContent = !joke ? verdicts[score] : revealed ? joke.answer : '';
        field('grade').hidden = !revealed;
        field('reveal').hidden = !joke || revealed;
        field('finish').hidden = !!joke;
        field('link').hidden = true;
        field('status').textContent = '';
        play.textContent = joke ? 'Resume round →' : 'View score →';
        if (dialog.open) {
            remember();
            if (revealed) field('answer').focus();
            else heading.focus();
        }
    }

    function open(index) {
        if (index !== round) start(index);
        if (!dialog.open) {
            play.focus({ preventScroll: true });
            dialog.showModal();
            remember();
        }
        field(field('grade').hidden ? 'question' : 'answer').focus();
    }

    field('reveal').onclick = () => {
        if (field('reveal').hidden || !deck[marks.length]) return;
        render(true);
    };
    function grade(correct) {
        if (field('grade').hidden || !deck[marks.length]) return;
        marks.push(correct);
        render();
    }
    field('hit').onclick = () => grade(true);
    field('miss').onclick = () => grade(false);
    function roundLink(index) {
        return new URL(location.pathname + '#audit-' + (index + 1), location.origin).href;
    }
    field('next').onclick = () => {
        start((round + 1) % rounds);
        if (location.hash.startsWith('#audit')) {
            history.replaceState(history.state, '', '#audit-' + (round + 1));
        }
    };
    field('replay').onclick = () => start(round);
    field('close').onclick = () => dialog.close();
    field('copy').onclick = async () => {
        const active = round;
        const url = roundLink(round);
        try {
            await navigator.clipboard.writeText(url);
            if (active === round) field('status').textContent = 'Link copied';
        } catch {
            if (active !== round || !dialog.open) return;
            const input = field('link');
            input.value = url;
            input.hidden = false;
            input.focus();
            input.select();
            field('status').textContent = 'Copy the selected link';
        }
    };

    // A shared link always opens the same four, even on a different day.
    function followLink() {
        const match = /^#audit(?:-([1-9]\d*))?$/.exec(location.hash);
        if (!match) {
            if (dialog.open) dialog.close();
            return;
        }
        const index = match[1] ? Number(match[1]) - 1 : (round ?? today());
        if (index < rounds) open(index);
        else if (dialog.open) dialog.close();
    }
    dialog.addEventListener('close', () => {
        if (/^#audit(?:-\d+)?$/.test(location.hash)) {
            history.replaceState(history.state, '', location.pathname + location.search + '#all-jokes');
        }
        if (document.activeElement === play && (!location.hash || location.hash === '#all-jokes')) {
            play.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
    });
    restore();
    play.onclick = () => open(round ?? today());
    document.querySelector('.audit-ticket').hidden = false;
    window.addEventListener('hashchange', followLink);
    followLink();
})();

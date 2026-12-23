// Shared card drawing and dealing. All game IDs use clubs, diamonds, hearts, spades.
(() => {
    'use strict';
    const id = document.body.dataset.game;
    const rank = c => c % 13 + 2;
    const suit = c => Math.floor(c / 13);
    const faces = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
    const face = c => faces[c % 13];
    const name = c => c < 0 ? 'Face down' :
        (['Jack','Queen','King','Ace'][rank(c) - 11] || face(c)) + ' of ' + ['clubs','diamonds','hearts','spades'][suit(c)];
    const escape = value => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');

    // Reproducible shuffle for a shared UTC deal, with serializable state for later hands.
    function random(state) {
        state.seed = (state.seed + 0x6d2b79f5) >>> 0;
        let n = state.seed;
        n = Math.imul(n ^ n >>> 15, n | 1);
        n ^= n + Math.imul(n ^ n >>> 7, n | 61);
        return ((n ^ n >>> 14) >>> 0) / 4294967296;
    }
    function shuffle(cards, rng) {
        for (let i = cards.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [cards[i], cards[j]] = [cards[j], cards[i]];
        }
        return cards;
    }
    const deck = rng => shuffle(Array.from({length: 52}, (_, i) => i), rng);

    // The same court illustrations and suit shapes as Hidden Euchre.
    const pip = (s, cls = '') => '<svg class="mark ' + cls + '" aria-hidden="true" viewBox="0 0 32 32"><use href="#s' + [2,1,0,3][s] + '"/></svg>';
    function art(c) {
        const r=face(c);
        if(!'KQJ'.includes(r))return pip(suit(c),'pip');
        const head=r==='K'?'<path fill="#e6b652" d="m13 22-4-17 12 8L28 2l7 11 12-8-4 17Z"/><path fill="currentColor" d="m25 14 3-5 3 5-3 4Z"/>':
        r==='Q'?'<path fill="#e6b652" d="m12 22 2-14 6 5 8-9 8 9 6-5 2 14Q28 10 12 22Z"/><circle cx="28" cy="13" r="3" fill="currentColor"/><circle cx="28" cy="4" r="2.5" fill="currentColor"/>':
        '<path fill="currentColor" d="M11 21C0 8 18 3 28 9 40 1 54 11 45 21Z"/><path fill="#ffdf90" d="M19 18Q7 5 4 6Q4 17 19 18Z"/>';
        return '<svg aria-hidden="true" class="pip court" viewBox="0 0 56 62"><g stroke="#253143" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'+
        '<path fill="#253143" d="M14 18Q5 24 10 34L6 45 28 49 50 45 46 34Q52 19 40 18Z"/>'+
        '<path fill="currentColor" d="M3 60Q5 45 22 44L28 49 34 44Q51 45 53 60Z"/><path fill="#ffdc7b" d="M12 48 27 60 17 60 8 51ZM44 48 29 60 39 60 48 51Z"/>'+
        '<path fill="#ffdcae" d="M15 21H41V33Q40 41 28 48 16 41 15 33Z"/><path stroke-width="2.6" d="M19 28h4m10 0h4"/><path fill="none" d="M28 28l-2 6h3m-5 4q4 2 8 0"/>'+
        (r==='K'?'<path fill="#283343" d="M15 30Q15 37 23 36L28 34 33 36Q41 37 41 30V41L28 54 15 41Z"/><path stroke="#ffd798" d="M25 40h6"/>':r==='Q'?'<g fill="#f1c658"><circle cx="12" cy="36" r="3.5"/><circle cx="44" cy="36" r="3.5"/><path d="M24 50 28 46 32 50 28 55Z"/></g>':'<path fill="#263242" d="M14 20 38 21 19 26v5l-5-4Z"/>')+
        head+'<path fill="#eabb55" d="M12 18Q28 14 44 18V23Q28 19 12 23Z"/></g></svg>';
    }

    function card(c, action, options = {}) {
        const back = c < 0;
        const tag = action == null || action === '' ? 'span' : 'button';
        const visible = back ? '' : ' data-face="' + c + '" data-suit="' + suit(c) + '"';
        const attrs = tag === 'button'
            ? ' type="button" data-act="' + escape(action) + '"' + (options.disabled ? ' disabled' : '')
            : ' role="img"';
        const label = (options.label || name(c)) + (options.selected ? ', selected' : '');
        const cls = ['pcard', back ? 'back' : [1,2].includes(suit(c)) ? 'red' : 'black',
            rank(c) === 10 ? 'ten' : '', options.selected ? 'selected' : '', options.cls || ''].filter(Boolean).join(' ');
        const corner = back ? '' : '<b>' + face(c) + '</b>' + pip(suit(c));
        const foot = options.follows == null ? '<span class="corner bottom">' + corner + '</span>' :
            '<span class="effective-suit" data-suit="' + options.follows + '" aria-hidden="true">➜' + pip(options.follows) + '</span>';
        return '<' + tag + attrs + visible + ' class="' + escape(cls) + '" aria-label="' + escape(label) + '">' +
            (back ? '' : '<span class="corner">' + corner + '</span>' + art(c) + foot) + '</' + tag + '>';
    }
    function hand(cards, prefix, options = {}) {
        if (!cards.length) return '';
        const {legal = cards, selected = []} = options;
        return '<div class="hand" style="--count:' + cards.length + '">' +
            cards.map(c => card(c, prefix ? prefix + c : null, {
                disabled: !legal.includes(c), selected: selected.includes(c)
            })).join('') + '</div>';
    }
    // Give inline card references the same ink and accessible name as the hand.
    // Only call on the text of a prompt or button, never on attributes or saved state.
    const inlineCards = text => String(text).replace(/(10|[2-9JQKA])([♣♦♥♠])/g, (_, r, symbol) => {
        const a = '♣♦♥♠'.indexOf(symbol);
        return '<span class="card-ref" data-suit="' + a + '" role="img" aria-label="' +
            name(13 * a + faces.indexOf(r)) + '">' + r + pip(a) + '</span>';
    });
    const button = (label, action, cls = '', disabled = false) =>
        '<button type="button" data-act="' + escape(action) + '" class="action ' + escape(cls) + '"' +
        (disabled ? ' disabled' : '') + '>' + inlineCards(label) + '</button>';
    const note = text => '<p class="play-note" role="status">' + inlineCards(text) + '</p>';
    window.Table = {id, random, shuffle, deck, rank, suit, name, card, hand, button, note, inlineCards, escape};
})();

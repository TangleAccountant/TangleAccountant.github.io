// Enhance the shared header links without depending on analytics.
(() => {
    const nav = document.querySelector('header nav');
    const toggle = document.querySelector('header .menu-toggle');
    if (!nav || !toggle) return;
    const mobile = matchMedia('(max-width: 768px)');

    function group(id, label, contents) {
        return `<div class="nav-group">
            <button type="button" aria-expanded="false" aria-controls="${id}">${label}</button>
            <div class="nav-panel" id="${id}">${contents}</div>
        </div>`;
    }

    nav.querySelector('a[href="/#projects"]').outerHTML = group('projects-menu', 'Projects', `
        <a href="/#projects">All projects</a>
        <a href="/zen-poke/">Zen Poke</a>
        <a href="/post-fiat/">Post Fiat</a>
    `);
    // A single Games disclosure keeps every table one click away. Category
    // headings also open the corresponding section of the card library.
    nav.querySelector('a[href="/games/"]').outerHTML = group('games-menu', 'Games', `
        <div class="game-hubs">
            <a href="/games/">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>
                All games
            </a>
            <a href="/games/9-to-survive/">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l2.5 4.3"/></svg>
                9 TO SURVIVE
            </a>
            <a href="/capital-cascade/">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><ellipse cx="12" cy="6" rx="9" ry="3.5"/><path d="M3 6v12c0 4.7 18 4.7 18 0V6M3 12c0 4.7 18 4.7 18 0"/></svg>
                Capital Cascade
            </a>
        </div>
        <a id="card-games-link" href="/games/card-games/">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M7 21 2 6l10-3 1 3"/><rect x="9" y="5" width="12" height="16" rx="2"/><path d="m15 10 2 3-2 3-2-3z"/></svg>
            Card Games<span aria-hidden="true">→</span>
        </a>
        <div class="card-categories" role="group" aria-labelledby="card-games-link">
            <div role="group" aria-labelledby="menu-solitaire">
                <a id="menu-solitaire" href="/games/card-games/#solitaire">Solitaire</a>
                <a href="/games/card-games/klondike/">Klondike</a>
                <a href="/games/card-games/spider/">Spider</a>
                <a href="/games/card-games/freecell/">FreeCell</a>
            </div>
            <div role="group" aria-labelledby="menu-classics">
                <a id="menu-classics" href="/games/card-games/#classics">Classic Card Games</a>
                <a href="/games/card-games/hearts/">Hearts</a>
                <a href="/games/card-games/spades/">Spades</a>
                <a href="/games/card-games/euchre/">Classic Euchre</a>
                <a href="/games/card-games/gin-rummy/">Gin Rummy</a>
                <a href="/games/card-games/cribbage/">Cribbage</a>
            </div>
            <div role="group" aria-labelledby="menu-originals">
                <a id="menu-originals" href="/games/card-games/#originals">Funny Man Originals</a>
                <a class="original-game" href="/hidden-euchre/">Hidden Euchre</a>
            </div>
        </div>
    `);

    function markPage() {
        const page = location.pathname.replace(/index\.html$/, '');
        const links = Array.from(nav.querySelectorAll('a'));
        const anchor = page + location.hash;
        const current = links.some(link => link.getAttribute('href') === anchor) ? anchor : page;
        const jokeTopic = ['/finance-jokes/', '/accountant-jokes/'].includes(page);
        const hasCurrent = links.some(link => link.getAttribute('href') === current);
        const section = links.map(link => link.getAttribute('href'))
            .filter(path => path !== '/' && page.startsWith(path))
            .sort((a, b) => b.length - a.length)[0];
        for (const link of links) {
            const path = link.getAttribute('href');
            if (current === path) link.setAttribute('aria-current', path === page ? 'page' : 'location');
            else link.removeAttribute('aria-current');
            link.classList.toggle('current-section', !hasCurrent && path !== '/' &&
                (path === section || (jokeTopic && path === '/accountingjokes/')));
        }
    }
    markPage();
    window.addEventListener('hashchange', markPage);

    function closeGroupsExcept(target) {
        for (const button of nav.querySelectorAll('button[aria-expanded="true"]')) {
            if (!button.parentElement.contains(target)) button.setAttribute('aria-expanded', 'false');
        }
    }

    function setMobileMenu(open) {
        if (!open) closeGroupsExcept(null);
        nav.classList.toggle('active', open);
        toggle.setAttribute('aria-expanded', String(open));
        if (open) nav.scrollTop = 0;
    }

    toggle.addEventListener('click', () => setMobileMenu(!nav.classList.contains('active')));
    nav.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (button) {
            const open = button.getAttribute('aria-expanded') === 'true';
            closeGroupsExcept(button);
            button.setAttribute('aria-expanded', String(!open));
            if (!open) {
                button.nextElementSibling.scrollTop = 0;
                // Landscape phones can have less than one panel of height.
                // Bring the Games heading to the top without scrolling the page.
                if (mobile.matches && nav.scrollHeight > nav.clientHeight) {
                    nav.scrollTop += button.getBoundingClientRect().top - nav.getBoundingClientRect().top - 6;
                }
            }
        } else if (event.target.closest('a')) {
            setMobileMenu(false);
        }
    });

    // Native links and buttons retain normal Tab, Enter and Space behavior.
    // Arrow keys offer a shortcut into an open or closed disclosure.
    nav.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const group = event.target.closest('.nav-group');
        if (!group || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const button = group.querySelector('button');
        const links = Array.from(group.querySelectorAll('a'));
        const index = links.indexOf(event.target);
        if (index < 0 && !event.key.startsWith('Arrow')) return;
        event.preventDefault();
        closeGroupsExcept(button);
        button.setAttribute('aria-expanded', 'true');
        if (event.key === 'Home') links[0].focus();
        else if (event.key === 'End') links.at(-1).focus();
        else if (event.key === 'ArrowDown') (links[index + 1] || button).focus();
        else (index < 0 ? links.at(-1) : links[index - 1] || button).focus();
    });

    function dismiss(event) {
        if (nav.contains(event.target)) {
            // Closing an inline panel on focus would move the next link mid-tap.
            if (event.type === 'focusin' && mobile.matches) return;
            closeGroupsExcept(event.target);
        } else if (!toggle.contains(event.target)) setMobileMenu(false);
    }
    document.addEventListener('click', dismiss);
    document.addEventListener('focusin', dismiss);
    // Tabbing into the card table moves focus to a different document.
    window.addEventListener('blur', () => setMobileMenu(false));
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const open = nav.querySelectorAll('button[aria-expanded="true"]');
        const last = open[open.length - 1];
        if (last) {
            last.setAttribute('aria-expanded', 'false');
            last.focus();
        } else if (nav.classList.contains('active')) {
            setMobileMenu(false);
            toggle.focus();
        }
    });
    mobile.addEventListener('change', () => setMobileMenu(false));
})();

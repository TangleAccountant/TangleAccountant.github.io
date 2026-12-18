// Legacy paper IDs are stable save slots for the fourteen client jobs.
const editions = [
  ["The case of the missing cent",
    ["Deliver 30 papers", "deals", 30, "Auditor finds cent. Investigation finally makes cents."],
    ["Buy 8 business units", "units", 8, "Eight pockets searched. Penny was under Accounts Receivable."]],
  ["Is the espresso machine an asset?",
    ["Make 60 deliveries in streaks of 6+", "hot", 60, "Espresso fully depreciated. Staff still appreciate it."],
    ["Earn 300 seconds of cashflow", "time", 300, "Coffee earns interest after sitting for five minutes."]],
  ["A pigeon files its taxes",
    ["Capture 4 market windows", "events", 4, "Pigeon claims four windows as flight expenses"],
    ["Start 12 websites", "newsletter", 12, "Bird deducts entire nest. Says it’s a branch office."]],
  ["Who cooked the books?",
    ["Raise delivery pay 10 levels", "levels", 10, "Sales team raises dough. Yeast listed as growth investor."],
    ["Buy 5 upgrades", "tech", 5, "Baker passes audit. Every roll has a paper trail."]],
  ["The budget goes to the moon",
    ["Deliver 180 papers", "deals", 180, "Moon approves quarterly budget. It goes through phases."],
    ["Buy 25 business units", "units", 25, "CFO cuts launch costs by lowering overhead"]],
  ["Friday fails to reconcile",
    ["Make 120 deliveries in streaks of 6+", "hot", 120, "Friday moved to next week as a deferred pleasure"],
    ["Earn 1 hour of cashflow", "time", 3600, "Accountant balances work and life. Both sides show zero."]],
  ["The balance sheet starts to lean",
    ["Capture 10 market windows", "events", 10, "Auditor opens ten windows to improve cash flow"],
    ["Hire 10 goat crews", "agency", 10, "Engineers shore up balance sheet with supporting schedules"]]
];

const stories = editions.flatMap(([, a, b]) => [a, b]);
const boosts = [[5, 1.5], [10, 2], [25, 3], [50, 5], [100, 8]];
function scaleAt(count) {
  return boosts.reduce((factor, [limit, value]) => count >= limit ? value : factor, 1);
}

function newPaper() {
  return { current: null, counts: stories.map(() => 0), printed: [] };
}

function validatePaper(p) {
  const validId = id => Number.isInteger(id) && id >= 0 && id < stories.length;
  if (!p || (p.perks !== undefined && (!Array.isArray(p.perks) || p.perks.length !== 2 ||
      p.perks.some(n => !Number.isInteger(n) || n < 0 || n > 7))) || (p.lastAudit !== undefined && !Number.isInteger(p.lastAudit)) ||
      (p.stamps !== undefined && (!Number.isInteger(p.stamps) || p.stamps<0 || p.stamps>7)) ||
      !Array.isArray(p.counts) || p.counts.length !== stories.length ||
      !p.counts.every((n,i) => Number.isFinite(n) && n >= 0 && n <= stories[i][2]) ||
      !Array.isArray(p.printed) || new Set(p.printed).size !== p.printed.length ||
      !p.printed.every(id => validId(id) && p.counts[id] === stories[id][2]) ||
      (p.current !== null && (!validId(p.current) || p.printed.includes(p.current)))) {
    throw Error("Invalid client records");
  }
}

function assignmentRate(s, manual) {
  const id = s.paper.current;
  if (id === null) return 1;
  return (id % 2 === 0) === manual ? 1.4 : 0.85;
}

function report(s, metric, amount = 1) {
  const { current, counts } = s.paper;
  if (current === null) return;
  const [, type, target] = stories[current];
  if (type === metric) counts[current] = Math.min(target, counts[current] + amount);
}

function publishStory(s) {
  const p = s.paper;
  const id = p.current;
  if (id === null || p.counts[id] < stories[id][2]) return false;
  p.printed.push(id);
  p.perks ??= [0,0];
  p.perks[id%2]++;
  p.current = null;
  logActivity(s, `${stories[id][3]} · +2% permanent cashflow`);
  return true;
}

let issue = (new Date().getDay() + 6) % 7;
// Jobs queue by contract type. The save already contains both the collection
// order and the remaining counts, including perks carried into a new cycle.
function perkTarget(side, s, offset) {
  const index = s.signed + (s.signed%2 === side ? 0 : 1) + 2*offset;
  const v = ventures[Math.floor(index/2) % ventures.length];
  const when = index >= ventures.length*2 ? "Next cycle · " : "";
  const terms = side ? "4 units instead of 5" : `+${formatMoney(Math.ceil(v.baseCost*0.4))} on first contract payout`;
  return {index, v, terms, label: `${when}${v.name} · ${terms}`};
}

function perkLabel(side,s) {
  return perkTarget(side,s,s.paper.perks?.[side] || 0).label;
}

function pendingPerks(s) {
  const queue = [];
  for (const side of [0,1]) {
    const remaining = s.paper.perks?.[side] || 0;
    if (!remaining) continue;
    const jobs = s.paper.printed.filter(id => id%2 === side).slice(-remaining);
    for (let i=0; i<remaining; i++) {
      queue.push({...perkTarget(side,s,i),job:jobs[i]});
    }
  }
  return queue.sort((a,b) => a.index-b.index);
}

function renderPaper() {
  const p = state.paper;
  const pending = pendingPerks(state);
  const id = p.current;
  const done = id !== null && p.counts[id] >= stories[id][2];
  labelText(element("folio"), `Client ${issue+1}/7 · ${p.printed.length}/14 jobs · +${p.printed.length*2}% forever`);
  labelText(element("cover"), editions[issue][0]);
  labelText(element("assignment"),id === null ? "Pick one. Switch anytime. Progress stays." :
    `${stories[id][0]} · ${Math.floor(p.counts[id])}/${stories[id][2]} · ${id%2 ? "Cashflow +40%, taps −15%" : "Taps +40%, cashflow −15%"}`);
  element("print").hidden = !done;
  element("pause").hidden = id === null || done;
  if (done) labelText(element("print"),`Collect +2% forever & ${perkLabel(id%2,state)}`);
  labelText(element("newsJump"),done ? "Collect" : "Jobs");
  for (let side = 0; side < 2; side++) {
    const key = issue * 2 + side;
    const [goal,, target, joke] = stories[key];
    const paid = p.printed.includes(key);
    const button = element("story"+side);
    button.disabled = key === id || paid;
    labelText(button.querySelector("b"),paid ? joke : goal);
    labelText(button.querySelector("small"),paid ? "Paid · +2% cashflow forever" :
      `${key === id ? "Active" : "Start"} · ${Math.floor(p.counts[key])}/${target} · ${side ? "+40% cashflow, −15% taps" : "+40% taps, −15% cashflow"}`);
    const banked = pending.find(item => item.job === key);
    labelText(button.querySelector("em"),paid ? (banked ? "Pending · " + banked.label : "") :
      "Collect for " + perkLabel(side,state));
  }
}

function bindPaper() {
  document.getElementById("paper").addEventListener("click", e => {
    const button = e.target.closest("button");
    if (!button) return;
    const p = state.paper;
    switch (button.id) {
      case "previous": issue = (issue + 6) % 7; break;
      case "next": issue = (issue + 1) % 7; break;
      case "pause": p.current = null; break;
      case "print":
        issue = Math.floor(p.current / 2);
        if (publishStory(state)) {
          AudioEngine.achievementSound();
          showToast(stories[p.printed.at(-1)][3]);
        }
        break;
      case "story0":
      case "story1": p.current = issue * 2 + Number(button.id === "story1"); break;
      default: return;
    }
    render(true);
    persistState();
  });
}

// Two contracts per venture. The cash option bridges to the next purchase.
// Retained income bonuses add within a single category and reset on exit.
function contract(s) {
  const v = ventures[Math.floor(s.signed / 2)];
  if (!v) return null;
  const perk = (s.paper.perks?.[s.signed%2] || 0) > 0;
  const target = s.signed % 2 ? (perk ? 4 : 5) : 1;
  const tip = perk && target === 1 ? Math.ceil(v.baseCost*0.4) : 0;
  return { v, target, perk, tip, reward: Math.ceil(v.baseCost * (target === 1 ? 0.8 : 2)), ready: s.ventures[v.id] >= target };
}

// Both labels, the activity entry and the single payment share this quote.
function contractQuote(task, retain) {
  const cash = task.tip + (retain ? 0 : task.reward);
  const amount = formatMoney(cash);
  const label = retain ? (cash ? `${amount} + 10% boost` : "Boost flow +10%") : `Take ${amount} now`;
  const receipt = retain ? (cash ? `${amount} + 10% cycle bonus` : "+10% cycle bonus") : amount;
  return {cash,label,receipt};
}

function settle(s, retain) {
  const task = contract(s);
  if (!task?.ready) return false;
  const quote = contractQuote(task,retain);
  if (task.perk) s.paper.perks[s.signed%2]--;
  s.signed++;
  if (retain) s.retained++;
  if (quote.cash) addCapital(s,quote.cash);
  logActivity(s, `${task.v.name} contract · ${quote.receipt}`);
  return true;
}

function renderContract() {
  const task = contract(state);
  const el = id => document.getElementById(id);
  el("signed").textContent = `${state.signed}/${ventures.length*2} · +${state.retained*10}% this cycle`;
  el("order").hidden = !task || task.ready;
  el("rewards").hidden = !task?.ready;
  el("goalBar").hidden = !task;
  const [next] = pendingPerks(state);
  const note = el("pendingJob");
  note.hidden = !next || (next.index === state.signed && task?.ready && task.tip > 0);
  if (note.hidden) labelText(note,"");
  else {
    const after = task && next.index === state.signed+1 ? `After ${task.v.name} · ` : "";
    labelText(note, `${after}${next.label}`);
  }
  if (!task) {
    el("objective").textContent = "Every contract signed";
    el("hint").textContent = getNextExitTarget();
    return;
  }
  const { v, target, ready, reward } = task;
  const owned = state.ventures[v.id];
  const cost = getVentureCost(v.id);
  const gap = Math.max(0, cost - state.capital);
  const locked = Math.max(0, v.unlockAtLifetime - state.lifetimeCapital);
  const flow = getCashflowPerSecond();
  const objective = ready ? "Choose one reward" : `${v.name} · ${owned}/${target}`;
  const gain = ready ? 0 : ventureGain(state,v.id,1);
  const more = flow * 0.1 / (1 + state.retained * 0.1);
  const verb = v.id === "newsletter" ? "Start site" : v.id === "freelanceDesk" ? "Buy route" : "Buy 1";
  labelText(el("objective"),objective);
  el("goalBar").value = ready ? 1 : (owned + Math.min(1, state.capital/cost, v.unlockAtLifetime ? state.lifetimeCapital/v.unlockAtLifetime : 1))/target;
  const bonus = task.tip ? `Cash = ${formatMoney(reward)} + ${formatMoney(task.tip)} job bonus. Boost keeps the bonus. ` : "";
  const first = state.signed===0 && owned===1 ? "Cash buys a second route. " : "";
  const rate = state.retained ? `Cycle bonus ${state.retained*10}% → ${state.retained*10+10}%. ` : "";
  const message = ready ? `${first}${bonus}${rate}Boost adds ${formatMoney(more)}/s now and grows with your businesses until exit.${state.loan?.defaulted ? " Half of income goes to the bank." : ""}` :
    locked ? `Earn ${formatMoney(locked)} more to unlock. Spending is fine.` :
    (gap ? `${formatMoney(gap)} to go${flow ? " · ~"+durationLabel(gap/flow) : ""}` : "Ready!") +
    ` · Adds ${formatMoney(gain)}/s automatically.${target===4 ? " Job perk saves one purchase." : ""}`;
  labelText(el("hint"),message);
  const wasDisabled = el("order").disabled;
  el("order").disabled = !!(gap || locked);
  el("order").classList.toggle("affordable",!el("order").disabled);
  if (!ready && wasDisabled && !el("order").disabled) labelText(el("notice"),v.name+" is affordable");
  labelText(el("order"),`${verb} · ${formatMoney(cost)}`);
  if (ready) {
    labelText(el("cash"),contractQuote(task,false).label);
    labelText(el("retain"),contractQuote(task,true).label);
  }
  el("order").setAttribute("aria-label", `Buy one ${v.name} for ${formatMoney(cost)}, adds ${formatMoney(gain)} per second`);
}

function bindContracts() {
  document.getElementById("order").onclick = () => {
    const task = contract(state);
    if (task && !task.ready) buyVenture(task.v.id, 1);
  };
  for (const choice of ["cash","retain"]) {
    document.getElementById(choice).onclick = () => {
      if (!settle(state, choice === "retain")) return;
      AudioEngine.purchaseSound();
      showToast(state.activity.at(-1).text);
      announceUnlocks();
      render(true);
      persistState();
    };
  }
}

function durationLabel(seconds) {
  if (seconds < 60) return Math.ceil(seconds) + "s";
  if (seconds < 3600) return (seconds/60).toFixed(1) + "m";
  return (seconds/3600).toFixed(1) + "h";
}

function ventureGain(s, id, amount) {
  const after = { ...s, ventures: { ...s.ventures, [id]: s.ventures[id] + amount } };
  return getCashflowPerSecond(after) - getCashflowPerSecond(s);
}

// Trial Balance. A local calendar date determines the puzzle, independent
// of game RNG. Enumerating pairs guarantees one distinct correct answer.
function calendarDay(date = new Date()) {
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000;
}

function receipts(day) {
  let seed = day;
  function draw(max) {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * max);
  }
  const amounts = new Set();
  while (amounts.size < 6) amounts.add(5 + draw(46));
  const values = [...amounts];
  const sums = [];
  values.forEach((a,i) => values.slice(i+1).forEach(b => sums.push(a+b)));
  const unique = sums.filter(sum => sums.indexOf(sum) === sums.lastIndexOf(sum));
  return {values, target:unique[draw(unique.length)]};
}

function reconcile(s, day, picks) {
  const {values,target} = receipts(day);
  if (picks.length !== 2 || picks[0] === picks[1] || !picks.every(i => Number.isInteger(i) && i>=0 && i<6) ||
      values[picks[0]] + values[picks[1]] !== target || day !== calendarDay() ||
      day <= (s.paper.lastAudit ?? -1)) return 0;
  const award = Math.max(20, getCashflowPerSecond(s)*45);
  addCapital(s, award);
  s.paper.lastAudit = day;
  s.paper.stamps = Math.min(7, (s.paper.stamps || 0)+1);
  logActivity(s, `Trial balance matched. Recovered ${formatMoney(award)}.`);
  return award;
}

function bindAudit() {
  const panel = document.getElementById("audit");
  const memo = document.getElementById("auditMemo");
  const entries = document.getElementById("receipts");
  let day, picks;
  function start() {
    day = calendarDay();
    picks = [];
    const {values,target} = receipts(day);
    const stamps = state.paper.stamps || 0;
    const done = day <= (state.paper.lastAudit ?? -1);
    memo.textContent = done
      ? `Books balanced. ${stamps}/7 stamps · +${stamps*2}% delivery pay. New receipts tomorrow.`
      : `Which two receipts total $${target}? Win 45s of current cashflow, including boosts ($20 minimum). +2% delivery pay per stamp · ${stamps}/7.`;
    entries.replaceChildren();
    if (done) return;
    const names = ["Toner","Mileage","Bagels","Staples","Postage","Coffee"];
    values.forEach((value,i) => {
      const button = document.createElement("button");
      button.textContent = `${names[i]} $${value}`;
      button.setAttribute("aria-pressed","false");
      button.onclick = () => {
        if (day !== calendarDay()) return start();
        if (picks.includes(i)) return start();
        picks.push(i);
        button.setAttribute("aria-pressed","true");
        if (picks.length < 2) return;
        const award = reconcile(state,day,picks);
        if (!award) {
          memo.textContent = `$${values[picks[0]]+value} doesn’t match $${target}. Try another pair. The audit is on the house.`;
          picks = [];
          entries.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed","false"));
          return;
        }
        start();
        showToast(`Found ${formatMoney(award)}! The rest is immaterial.`);
        announceUnlocks();
        render(true);
        persistState();
      };
      entries.appendChild(button);
    });
  }
  panel.ontoggle = start;
}

// Keep the v6 save keys. Old businesses open at their previous estimate.
// Future purchases post the price paid, even with temporary discounts.
function assetRows(s) {
  const rows = pickOwnedVentures(s).map(v =>
    [`${v.name} ×${s.ventures[v.id]}`, s.books[v.id] ?? getEstimatedVentureValue(v.id,s)]);
  if (s.clickLevel) rows.push([`Delivery kit · Lv ${s.clickLevel}`, s.books.kit || 0]);
  for (const u of upgrades) if (hasUpgrade(s,u.id))
    rows.push([u.name, s.books[u.id] ?? getRegularUpgradeCost(u,s)]);
  return rows;
}

function recordCost(s,key,cost) {
  const opening = s.books[key] ?? (ventureIndex[key] ? getEstimatedVentureValue(key,s) : 0);
  s.books[key] = opening + cost;
}

function validateFinance(s) {
  if ("books" in s && (!s.books || typeof s.books !== "object" || Array.isArray(s.books) ||
      Object.entries(s.books).some(([key,value]) => !Number.isFinite(value) || value < 0 ||
        !(key === "kit" || Object.hasOwn(ventureIndex,key) || Object.hasOwn(upgradeIndex,key)))))
    throw Error("Invalid asset ledger");
  const l = s.loan;
  if (l != null && (!Object.hasOwn(terms,l.plan) || typeof l.plan !== "string" ||
      !Number.isFinite(l.principal) || l.principal <= 0 || !Number.isFinite(l.interest) || l.interest < 0 ||
      !Number.isFinite(l.left) || l.left < 0 || l.left > terms[l.plan].seconds ||
      l.defaulted !== (l.left === 0))) throw Error("Invalid loan");
}

const terms = {
  bridge: {name:"Bridge", units:1, seconds:180, rate:0.10},
  moon: {name:"Moonshot", units:4, seconds:85, rate:0.30}
};

function outstanding(s) { return s.loan ? s.loan.principal + s.loan.interest : 0; }
function interestRate(s) {
  const l = s.loan;
  if (!l || l.defaulted) return 0;
  const plan = terms[l.plan];
  return l.principal * plan.rate / plan.seconds;
}

function quoteLoan(s,plan) {
  if (s.loan || s.lifetimeCapital < 500 || !pickOwnedVentures(s).length) return null;
  const task = contract(s);
  const v = task && ventureUnlocked(task.v,s) ? task.v :
    ventures.filter(v => ventureUnlocked(v,s)).at(-1);
  const {units,seconds,rate} = terms[plan];
  const price = getVentureBulkCost(v.id,units,s);
  const principal = Math.ceil(Math.min(price, getNetWorth(s) * (plan === "moon" ? 5 : 1)));
  if (principal <= 0 || !Number.isFinite(principal)) return null;
  return {v,price,principal,seconds,rate,units};
}

function borrow(s,plan,accepted) {
  const quote = quoteLoan(s,plan);
  if (!quote || quote.principal !== accepted) return false;
  s.loan = {plan, principal:accepted, left:quote.seconds, interest:0, defaulted:false};
  s.capital += accepted; // A loan is not revenue.
  logActivity(s, `Borrowed ${formatMoney(accepted)}. Even my debts are showing interest.`);
  return true;
}

function repay(s,limit = s.capital) {
  if (!s.loan) return 0;
  const amount = Math.min(s.capital,limit,outstanding(s));
  if (amount <= 0) return 0;
  const l = s.loan;
  s.capital -= amount;
  if (amount >= outstanding(s)) {
    s.loan = null;
    logActivity(s, "Debt free. The bank has lost interest.");
  } else {
    const interest = Math.min(l.interest,amount);
    l.interest -= interest;
    l.principal -= amount - interest;
  }
  return amount;
}

function accrueLoan(s,seconds) {
  const l = s.loan;
  if (!l || l.defaulted) return;
  l.interest += interestRate(s) * Math.min(l.left,seconds);
  l.left = Math.max(0,l.left-seconds);
  if (l.left > 0) return;
  repay(s);
  if (s.loan) {
    l.defaulted = true;
    logActivity(s,"Bankruptcy protection. Interest frozen. Half of income pays the bank until clear.");
  }
}

// Reconcile displayed cents once, including sub-cent flows and very large balances.
function cents(value) {
  return Math.abs(value) >= 1e21 ? BigInt(value)*100n : BigInt(value.toFixed(2).replace(".",""));
}
function dollars(value) {
  const abs = value < 0n ? -value : value;
  return (value < 0n ? "−" : "") + "$" + (abs/100n).toLocaleString("en-US") + "." + String(abs%100n).padStart(2,"0");
}
function statement(s) {
  const rows = [["Spendable cash",s.capital],...assetRows(s)].map(([name,n])=>[name,cents(n)]);
  const assets = rows.reduce((sum,[,n])=>sum+n,0n);
  const principal = cents(s.loan?.principal || 0);
  const debt = cents(outstanding(s));
  return {rows,assets,principal,interest:debt-principal,debt,equity:assets-debt};
}

let heldButton = null, deferredFull = false;
const element = id => document.getElementById(id);
function labelText(node,text) {
  if (node.textContent === text) return;
  if (node.childNodes.length === 1 && node.firstChild.nodeType === 3) node.firstChild.data = text;
  else node.textContent = text;
}

function bindFinance() {
  const release = () => {
    heldButton = null;
    if (deferredFull) { deferredFull = false; render(true); }
  };
  document.addEventListener("pointerdown", e => {heldButton = e.target.closest("button");},true);
  document.addEventListener("pointerup", () => setTimeout(release,0),true);
  document.addEventListener("pointercancel",release,true);
  window.addEventListener("blur",release);
  document.addEventListener("click", () => { heldButton = null; },true);
  const sheet = element("sheet");
  const toggle = (open) => {
    sheet.hidden = !open;
    if (!open) element("bank").open = false;
    element("books").setAttribute("aria-expanded",String(open));
    labelText(element("books"),open ? "Balance sheet ▴" : "Balance sheet ▾");
    if (open) renderSheet();
  };
  element("books").onclick = () => toggle(sheet.hidden);
  for (const back of document.querySelectorAll('[data-jump="#deal"]')) {
    back.addEventListener("click",()=>toggle(false));
  }
  element("done").onclick = () => {toggle(false);element("books").focus();};
  for (const id of ["credit","debtAlert"]) element(id).onclick = () => {
    toggle(true);
    element("bank").open = true;
    element("bank").querySelector("summary").focus();
    element("bank").scrollIntoView({block:"start"});
  };
  for (const plan of Object.keys(terms)) element(plan).onclick = () => {
    if (borrow(state,plan,Number(element(plan).dataset.quote))) {
      element("bank").open = false;
      if (sheet.parentElement.id === "deal") toggle(false);
      render(true);
      persistState();
      element("debtAlert").focus();
    }
  };
  element("bank").ontoggle = renderSheet;
  element("pay").onclick = () => {
    repay(state);
    render(true);
    persistState();
    element("done").focus();
  };
}


function contractMoney(value) {
  return Math.abs(value)<1e9 ? dollars(cents(value)) : formatMoney(value);
}

function renderSheet() {
  if (element("sheet").hidden) return;
  const {rows,assets,principal,interest,debt,equity} = statement(state);
  const line = ([name,n]) => `<tr><th scope="row">${escapeHtml(name)}</th><td>${dollars(n)}</td></tr>`;
  const total = (name,n) => `<tfoot>${line([name,n])}</tfoot>`;
  const table = `<table><caption>Assets</caption><tbody>${rows.map(line).join("")}</tbody>
    ${total("Total assets",assets)}</table><table><caption>Liabilities + equity</caption>
    <tbody>${line(["Loan principal",principal])}${line(["Accrued interest",interest])}
    ${line(["Total liabilities",debt])}${line(["Owner’s equity · net worth",equity])}</tbody>
    ${total("Liabilities + equity",debt+equity)}</table>`;
  const ledger = element("ledgerRows");
  const key = rows.map(([name])=>name).join("|");
  if (ledger.dataset.key !== key) {
    ledger.innerHTML = table;
    ledger.dataset.key = key;
  } else {
    const values = [...rows.map(([,n])=>n),assets,principal,interest,debt,equity,debt+equity];
    ledger.querySelectorAll("td").forEach((td,i)=>labelText(td,dollars(values[i])));
  }
  const loan = state.loan;
  element("bank").hidden = !loan && !quoteLoan(state,"bridge");
  element("offers").hidden = !!loan;
  element("pay").hidden = !loan;
  if (!element("bank").open) return;
  if (!loan) labelText(element("loanInfo"),"");
  if (loan) {
    const eta = Math.ceil(loan.left);
    const info = loan.defaulted ? "Bankruptcy · 50% of income goes to repayment. No new interest." :
      `${terms[loan.plan].name} · ${eta}s to repay · interest ${contractMoney(interestRate(state))}/s. ${contractMoney(outstanding(state)+interestRate(state)*loan.left)} due if you wait. Payments cover interest first.`;
    labelText(element("loanInfo"),info);
    element("pay").disabled = state.capital<=0;
    labelText(element("pay"),`${state.capital >= outstanding(state) ? "Pay off" : "Pay all cash"} · ${contractMoney(Math.min(state.capital,outstanding(state)))}`);
    return;
  }
  for (const plan of Object.keys(terms)) {
    const q = quoteLoan(state,plan);
    if (!q) continue;
    const {v,price,units,principal,rate,seconds} = q;
    const due = principal*(1+rate);
    const gain = ventureGain(state,v.id,units);
    const cash = state.capital+principal-price;
    const projected = cash+(getCashflowPerSecond()+gain)*seconds-due;
    const result = cash<0 ? `Need ${contractMoney(-cash)} more to buy.` :
      `At current rates: ${contractMoney(Math.abs(projected))} ${projected<0?"short":"left"} at maturity. Boosts can expire.`;
    labelText(element(plan+"Terms"), `${terms[plan].name} · ${rate*100}% over ${seconds}s (${contractMoney(principal*rate/seconds)}/s). Due ${contractMoney(due)}. ${v.name} ×${units} costs ${contractMoney(price)} and adds ${contractMoney(gain)}/s. ${result}`);
    element(plan).dataset.quote = principal;
    labelText(element(plan),`Borrow ${contractMoney(principal)} · ${terms[plan].name}`);
  }
}

function animateDelivery() {
  if (typeof document === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const runner = element("runner");
  const stop = state.manualDeals % 3;
  runner.style.transform = `translateX(${49 + stop*169}px)`;
  runner.classList.remove("running");
  void runner.getBoundingClientRect();
  runner.classList.add("running");
  element("netWorthValue").animate?.([{transform:"scale(1.045)"},{transform:"scale(1)"}],{duration:210});
}

function renderFinance(worth,flow) {
  const business = pickOwnedVentures(state).length>0;
  const expanded = business && (state.signed>0 || state.lifetimeCapital>=100);
  const advanced = expanded && state.lifetimeCapital>=500;
  // Keep the earning target in place through the first website reward.
  const neighborhood = expanded && state.cycle === 1 && state.signed < 3 && !advanced;
  document.body.classList.toggle("neighborhood",neighborhood);
  element("street").classList.toggle("has-route",!!state.ventures.freelanceDesk);
  element("street").classList.toggle("has-site",!!state.ventures.newsletter);
  const loan = state.loan;
  const display = (selector,yes) => document.querySelectorAll(selector).forEach(el=>el.hidden=!yes);
  document.body.classList.toggle("opening",!expanded);
  const sheet = element("sheet");
  const side = expanded && !neighborhood && matchMedia("(min-width:1051px)").matches;
  const anchor = side ? element("paper") : document.querySelector(".capital-stage");
  if (sheet.nextElementSibling !== anchor) anchor.before(sheet);
  display(".lane-left,.lane-right,.mobile-nav",expanded);
  display(".wire",expanded && !neighborhood);
  display("#shortcuts",neighborhood);
  display(".click-upgrade-row,.upgrades-panel",expanded && state.lifetimeCapital>=100);
  display("#paper,#newsJump",expanded);
  display(".status-panel,#workspace,[data-jump='#workspace']",advanced);
  display("#legacy,[data-jump='#legacy']",advanced && (state.lifetimeCapital>=3000 || state.cycle>1));
  display("#market,#eventJump",expanded && !!state.pendingEventId);
  display("#credit",advanced && !loan);
  display("#debtAlert",!!loan);
  display("#signed",business);
  display(".cash",business || state.clickLevel || !!loan);
  if (loan) {
    labelText(element("debtAlert"),`${loan.defaulted ? "Bankruptcy · 50% to bank" : "Loan · "+Math.ceil(loan.left)+"s left"} · ${formatMoney(outstanding(state))} · Repay`);
    element("debtAlert").classList.toggle("danger",loan.defaulted || loan.left<30);
  }
  const mark = Math.max(10,worth);
  const step = 10**Math.floor(Math.log10(mark));
  const goal = worth < 15 ? 15 : [2,5,10].map(n=>n*step).find(n=>n>worth) || step*10;
  labelText(element("goal"),`Goal ${formatMoney(goal)}`);
  // Keep individual earnings visible beyond the first thousand.
  const detailed = Math.abs(worth) >= 1000 && Math.abs(worth) < 1000000;
  const displayWorth = detailed ? dollars(cents(worth)) : formatMoney(worth);
  const total = element("netWorthValue");
  labelText(total,displayWorth);
  total.classList.toggle("long-total",displayWorth.length>8);
  const bar = element("worthBar");
  const previousGoal = Number(bar.dataset.goal);
  if (previousGoal && goal > previousGoal && Date.now() >= messageUntil) {
    showToast(`✓ ${formatMoney(previousGoal)} net worth reached`,1900);
  }
  bar.dataset.goal = goal;
  element("worthBar").value = Math.max(0,worth/goal);
  const delta = flow-interestRate(state);
  labelText(element("growth"), !business ? "Each delivery grows your net worth." :
    loan ? `${delta>=0?"+":""}${formatMoney(delta)}/s after interest` :
    "Cash + holdings · income builds wealth");
  const p = state.paper;
  const done = p.current!==null && p.counts[p.current]>=stories[p.current][2];
  const cue = element("cue");
  const opportunity = done ? ["#paper","Collect your job bonus"] :
    expanded && state.pendingEventId ? ["#market",eventIndex[state.pendingEventId].effectText(getEventStrengthMultiplier(state),state)] :
    expanded && state.signed === 2 && !state.ventures.newsletter && state.capital < getVentureCost("newsletter") &&
      calendarDay() > (p.lastAudit ?? -1) && !element("audit").open ? ["#audit","Fund the site · solve two receipts for 45s of cashflow"] :
    expanded && !p.printed.length && p.current===null ? ["#paper","Pick a side job · boost taps or cashflow"] :
    advanced && getExitYield(state)>0 && !loan ? ["#legacy","Review exit rewards"] : null;
  const tracker = element("jobTracker");
  tracker.hidden = p.current === null || done;
  if (!tracker.hidden) {
    const [goal,,target] = stories[p.current];
    labelText(tracker,`${goal} · ${Math.floor(p.counts[p.current])}/${target} →`);
  }
  cue.hidden = !opportunity;
  if (opportunity) {
    cue.dataset.jump = opportunity[0];
    labelText(cue,opportunity[1]+" →");
  }
  labelText(element("auditPrize"),calendarDay() <= (p.lastAudit ?? -1) ? "" :
    `Current prize · ${formatMoney(Math.max(20,flow*45))}`);
  renderSheet();
}

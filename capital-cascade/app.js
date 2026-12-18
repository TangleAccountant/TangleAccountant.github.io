const GAME_VERSION = "v2.3.1";
const RELEASE_DATE = "2026-12-18";
const STORAGE_KEY = "capital-cascade-save-v6";
const TICK_MS = 150;
const AUTO_SAVE_MS = 15000;
const FOCUSED_ACTIVITY_COUNT = 6;
const MAX_OFFLINE_SECONDS = 28800;
const COMBO_WINDOW_MS = 1500;
const LUCKY_DEAL_CHANCE = 0.03;
const DAILY_REWARD_RESET_HOURS = 20;

/* ─── Number Formatting ─── */

const NUMBER_SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

function formatMoney(value) {
  const abs = Math.abs(value);
  if (abs < 1000) return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

  let tier = 0;
  let reduced = abs;
  while (reduced >= 1e3 && tier < NUMBER_SUFFIXES.length - 1) { reduced /= 1e3; tier++; }
  const sign = value < 0 ? "-" : "";
  return `${sign}$${reduced.toFixed(2)}${NUMBER_SUFFIXES[tier]}`;
}

function formatPlainNumber(value) {
  if (value < 1e3) return value.toFixed(0);
  let tier = 0;
  let reduced = value;
  while (reduced >= 1e3 && tier < NUMBER_SUFFIXES.length - 1) { reduced /= 1e3; tier++; }
  return `${reduced.toFixed(2)}${NUMBER_SUFFIXES[tier]}`;
}

function formatCount(value, singular, plural = `${singular}s`) {
  return `${value} ${value === 1 ? singular : plural}`;
}

function makeId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `id-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function slugifyAssetName(value) {
  return String(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function assetPath(group, filename) {
  return `art/${group}/${filename}`;
}

function assetPathFromName(group, value) {
  return assetPath(group, `${slugifyAssetName(value)}.webp`);
}

const UI_ASSETS = {
  locked: assetPath("ui", "locked-silhouette.webp"),
  eventIdle: assetPath("ui", "market-window-idle.webp"),
  exit: assetPath("ui", "exit-vault.webp"),
  ipo: assetPath("ui", "ipo-bell.webp"),
};

function monogramLabel(value) {
  const words = String(value).split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function makeGlyphIcon(label, palette = {}) {
  const {
    outer = "#71d799",
    inner = "#123124",
    text = "#f4fbf5",
    accent = "#b6f5cf",
  } = palette;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="glyphGlow" cx="32" cy="16" r="28" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${accent}" stop-opacity="0.6"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="28" fill="${outer}"/><circle cx="32" cy="32" r="22" fill="${inner}"/><circle cx="32" cy="20" r="18" fill="url(#glyphGlow)"/><text x="32" y="39" text-anchor="middle" font-family="Instrument Serif, serif" font-size="20" fill="${text}" font-weight="700">${escapeHtml(label)}</text></svg>`;
}

/* ─── Sound System (Web Audio API) ─── */

const AudioEngine = (() => {
  let ctx = null;
  let muted = false;
  let volume = 0.3;
  let unlocked = false;

  function getCtx() {
    if (!unlocked) return null;
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function play(freq, duration, type = "sine", vol = 1) {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(() => {});
      if (c.state !== "running") return;
    }
    if (c.state !== "running") return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    gain.gain.setValueAtTime(volume * vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + duration);
  }

  function purchaseSound() {
    play(523, 0.1, "sine", 0.5);
    setTimeout(() => play(659, 0.1, "sine", 0.5), 60);
    setTimeout(() => play(784, 0.15, "sine", 0.4), 120);
  }

  function achievementSound() {
    play(523, 0.12, "sine", 0.5);
    setTimeout(() => play(659, 0.12, "sine", 0.5), 100);
    setTimeout(() => play(784, 0.12, "sine", 0.5), 200);
    setTimeout(() => play(1047, 0.2, "sine", 0.4), 300);
  }

  function eventSound() {
    play(440, 0.15, "triangle", 0.6);
    setTimeout(() => play(554, 0.15, "triangle", 0.5), 80);
    setTimeout(() => play(659, 0.2, "triangle", 0.4), 160);
  }

  function prestigeSound() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => play(f, 0.25, "sine", 0.5 - i * 0.06), i * 120);
    });
  }

  function wheelSound() {
    play(300, 0.3, "triangle", 0.4);
  }

  function wheelWinSound() {
    [660, 880, 1100, 1320].forEach((f, i) => {
      setTimeout(() => play(f, 0.15, "sine", 0.5), i * 80);
    });
  }

  return {
    purchaseSound, achievementSound, eventSound,
    prestigeSound, wheelSound, wheelWinSound,
    unlock,
    get muted() { return muted; },
    set muted(v) { muted = v; },
    get volume() { return volume; },
    set volume(v) { volume = Math.max(0, Math.min(1, v)); },
  };
})();

/* ─── Screen Shake ─── */

function screenShake(intensity = 4, duration = 200) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const shell = document.querySelector(".app-shell");
  if (!shell) return;
  const start = Date.now();
  function frame() {
    const elapsed = Date.now() - start;
    if (elapsed > duration) { shell.style.transform = ""; return; }
    const decay = 1 - elapsed / duration;
    const x = (Math.random() - 0.5) * intensity * decay;
    const y = (Math.random() - 0.5) * intensity * decay;
    shell.style.transform = `translate(${x}px, ${y}px)`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ─── Particle System ─── */

function spawnParticles(x, y, count = 8, color = "#b98a2e") {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < count; i++) {
    const particle = document.createElement("div");
    particle.className = "click-particle";
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const dist = 30 + Math.random() * 40;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    particle.style.cssText = `left:${x}px;top:${y}px;background:${color};--dx:${dx}px;--dy:${dy}px;`;
    document.body.appendChild(particle);
    setTimeout(() => particle.remove(), 600);
  }
}

/* ─── SVG Sprite System ─── */

const VENTURE_ICONS = {
  desk: `<svg viewBox="0 0 64 64"><rect x="12" y="28" width="40" height="4" rx="2" fill="#7c5e2d"/><rect x="14" y="32" width="4" height="18" rx="1" fill="#a07a3b"/><rect x="46" y="32" width="4" height="18" rx="1" fill="#a07a3b"/><rect x="22" y="14" width="20" height="16" rx="3" fill="#c4a35a" stroke="#8b6914" stroke-width="1.5"/><rect x="26" y="18" width="12" height="3" rx="1" fill="#f5e6b8"/><rect x="26" y="23" width="8" height="2" rx="1" fill="#f5e6b8"/><circle cx="32" cy="10" r="3" fill="#dcc175"/></svg>`,
  mail: `<svg viewBox="0 0 64 64"><rect x="10" y="18" width="44" height="30" rx="4" fill="#4a90d9" stroke="#2c6cb0" stroke-width="1.5"/><path d="M10 22l22 14 22-14" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><rect x="18" y="36" width="12" height="2" rx="1" fill="rgba(255,255,255,0.5)"/><rect x="18" y="40" width="8" height="2" rx="1" fill="rgba(255,255,255,0.3)"/></svg>`,
  briefcase: `<svg viewBox="0 0 64 64"><rect x="8" y="22" width="48" height="28" rx="5" fill="#6b4c2a" stroke="#4a3419" stroke-width="1.5"/><rect x="24" y="14" width="16" height="10" rx="3" fill="none" stroke="#4a3419" stroke-width="2"/><rect x="28" y="32" width="8" height="6" rx="2" fill="#c4a35a"/><line x1="8" y1="35" x2="28" y2="35" stroke="#8b6914" stroke-width="1.5"/><line x1="36" y1="35" x2="56" y2="35" stroke="#8b6914" stroke-width="1.5"/></svg>`,
  code: `<svg viewBox="0 0 64 64"><rect x="10" y="12" width="44" height="40" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.5"/><text x="18" y="30" font-size="12" fill="#22d3ee" font-family="monospace">&lt;/&gt;</text><rect x="16" y="36" width="20" height="2" rx="1" fill="#a78bfa"/><rect x="16" y="40" width="14" height="2" rx="1" fill="#34d399"/><rect x="16" y="44" width="24" height="2" rx="1" fill="#fbbf24"/><circle cx="16" cy="18" r="2" fill="#ef4444"/><circle cx="22" cy="18" r="2" fill="#fbbf24"/><circle cx="28" cy="18" r="2" fill="#22c55e"/></svg>`,
  star: `<svg viewBox="0 0 64 64"><polygon points="32,6 39,24 58,24 43,36 48,54 32,44 16,54 21,36 6,24 25,24" fill="#fbbf24" stroke="#d97706" stroke-width="1.5"/><circle cx="32" cy="30" r="6" fill="#fff" opacity="0.3"/></svg>`,
  wings: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="10" fill="#c4a35a" stroke="#8b6914" stroke-width="1.5"/><text x="32" y="37" text-anchor="middle" font-size="14" font-weight="bold" fill="#fff">A</text><path d="M22 32c-8-2-16 2-18 8 6-2 14-2 18-2z" fill="#e8d5a3" opacity="0.8"/><path d="M42 32c8-2 16 2 18 8-6-2-14-2-18-2z" fill="#e8d5a3" opacity="0.8"/><path d="M22 28c-6-6-14-6-18-2 6 2 12 4 18 4z" fill="#f0e4c4" opacity="0.6"/><path d="M42 28c6-6 14-6 18-2-6 2-12 4-18 4z" fill="#f0e4c4" opacity="0.6"/></svg>`,
  factory: `<svg viewBox="0 0 64 64"><rect x="8" y="30" width="48" height="22" rx="2" fill="#6b7280" stroke="#4b5563" stroke-width="1.5"/><rect x="12" y="14" width="10" height="18" rx="1" fill="#9ca3af"/><rect x="27" y="20" width="10" height="12" rx="1" fill="#9ca3af"/><rect x="42" y="18" width="10" height="14" rx="1" fill="#9ca3af"/><rect x="16" y="38" width="6" height="8" rx="1" fill="#fbbf24"/><rect x="29" y="38" width="6" height="8" rx="1" fill="#fbbf24"/><rect x="42" y="38" width="6" height="8" rx="1" fill="#fbbf24"/><rect x="14" y="8" width="2" height="8" fill="#9ca3af"/><ellipse cx="15" cy="8" rx="4" ry="3" fill="#d1d5db" opacity="0.6"/></svg>`,
  building: `<svg viewBox="0 0 64 64"><rect x="16" y="10" width="32" height="44" rx="3" fill="#374151" stroke="#1f2937" stroke-width="1.5"/><rect x="20" y="16" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="29" y="16" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="38" y="16" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="20" y="26" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="29" y="26" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="38" y="26" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="20" y="36" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="29" y="36" width="6" height="6" rx="1" fill="#fbbf24"/><rect x="38" y="36" width="6" height="6" rx="1" fill="#60a5fa"/><rect x="28" y="46" width="8" height="8" rx="1" fill="#92400e"/></svg>`,
  chart: `<svg viewBox="0 0 64 64"><rect x="10" y="12" width="44" height="40" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.5"/><rect x="16" y="38" width="6" height="8" rx="1" fill="#34d399"/><rect x="24" y="30" width="6" height="16" rx="1" fill="#22d3ee"/><rect x="32" y="34" width="6" height="12" rx="1" fill="#a78bfa"/><rect x="40" y="22" width="6" height="24" rx="1" fill="#fbbf24"/><polyline points="16,36 24,28 32,32 40,20 48,24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/></svg>`,
  tv: `<svg viewBox="0 0 64 64"><rect x="8" y="16" width="48" height="30" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.5"/><rect x="12" y="20" width="40" height="22" rx="2" fill="#0f172a"/><polygon points="28,26 28,38 40,32" fill="#ef4444"/><rect x="24" y="48" width="16" height="3" rx="1" fill="#6b7280"/><circle cx="52" cy="18" r="2" fill="#ef4444"/></svg>`,
  graph: `<svg viewBox="0 0 64 64"><rect x="10" y="12" width="44" height="40" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1.5"/><line x1="16" y1="46" x2="48" y2="46" stroke="#334155" stroke-width="1"/><line x1="16" y1="20" x2="16" y2="46" stroke="#334155" stroke-width="1"/><path d="M16 40 L24 36 L30 38 L36 28 L42 24 L48 18" fill="none" stroke="#22d3ee" stroke-width="2.5" stroke-linecap="round"/><path d="M16 42 L24 40 L30 38 L36 34 L42 30 L48 26" fill="none" stroke="#a78bfa" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="3,3"/><circle cx="36" cy="28" r="3" fill="#22d3ee"/><circle cx="48" cy="18" r="3" fill="#22d3ee"/></svg>`,
  bank: `<svg viewBox="0 0 64 64"><polygon points="32,8 8,24 56,24" fill="#c4a35a" stroke="#8b6914" stroke-width="1.5"/><rect x="8" y="24" width="48" height="4" rx="1" fill="#dcc175"/><rect x="14" y="28" width="5" height="18" rx="1" fill="#e8d5a3"/><rect x="24" y="28" width="5" height="18" rx="1" fill="#e8d5a3"/><rect x="35" y="28" width="5" height="18" rx="1" fill="#e8d5a3"/><rect x="45" y="28" width="5" height="18" rx="1" fill="#e8d5a3"/><rect x="8" y="46" width="48" height="5" rx="1" fill="#dcc175"/><circle cx="32" cy="17" r="4" fill="#fff" opacity="0.3"/></svg>`,
  tower: `<svg viewBox="0 0 64 64"><rect x="24" y="8" width="16" height="46" rx="2" fill="#6b7280" stroke="#4b5563" stroke-width="1.5"/><rect x="16" y="36" width="32" height="18" rx="2" fill="#4b5563"/><rect x="28" y="14" width="8" height="3" rx="1" fill="#fbbf24"/><rect x="28" y="20" width="8" height="3" rx="1" fill="#22d3ee"/><rect x="28" y="26" width="8" height="3" rx="1" fill="#fbbf24"/><rect x="20" y="42" width="6" height="6" rx="1" fill="#fbbf24"/><rect x="38" y="42" width="6" height="6" rx="1" fill="#fbbf24"/><rect x="30" y="8" width="4" height="0" rx="0" fill="#ef4444"/><line x1="32" y1="2" x2="32" y2="8" stroke="#ef4444" stroke-width="2"/><circle cx="32" cy="2" r="2" fill="#ef4444"/></svg>`,
  globe: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#1e40af" stroke="#1e3a8a" stroke-width="1.5"/><ellipse cx="32" cy="32" rx="12" ry="24" fill="none" stroke="#60a5fa" stroke-width="1" opacity="0.5"/><ellipse cx="32" cy="32" rx="24" ry="8" fill="none" stroke="#60a5fa" stroke-width="1" opacity="0.5"/><path d="M12 22c6 4 14 4 20 0s14-4 20 0" fill="none" stroke="#34d399" stroke-width="1.5" opacity="0.6"/><path d="M12 42c6-4 14-4 20 0s14 4 20 0" fill="none" stroke="#34d399" stroke-width="1.5" opacity="0.6"/><circle cx="32" cy="32" r="4" fill="#fbbf24" opacity="0.8"/></svg>`,
};

const UPGRADE_ICONS = {
  clickMultiplier: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="none" stroke="#b98a2e" stroke-width="2"/><path d="M12 16l3 3 5-6" stroke="#b98a2e" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  globalMultiplier: `<svg viewBox="0 0 32 32"><rect x="6" y="10" width="20" height="14" rx="3" fill="none" stroke="#0f5d46" stroke-width="2"/><line x1="6" y1="16" x2="26" y2="16" stroke="#0f5d46" stroke-width="1.5"/><circle cx="16" cy="16" r="3" fill="#0f5d46"/></svg>`,
  costMultiplier: `<svg viewBox="0 0 32 32"><path d="M8 24l8-16 8 16z" fill="none" stroke="#9c3f2a" stroke-width="2"/><line x1="16" y1="14" x2="16" y2="18" stroke="#9c3f2a" stroke-width="2"/><circle cx="16" cy="21" r="1" fill="#9c3f2a"/></svg>`,
  default: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" fill="none" stroke="#5f6755" stroke-width="2"/><line x1="16" y1="11" x2="16" y2="21" stroke="#5f6755" stroke-width="2"/><line x1="11" y1="16" x2="21" y2="16" stroke="#5f6755" stroke-width="2"/></svg>`,
};

function getVentureIcon(venture) {
  return VENTURE_ICONS[venture.icon] || VENTURE_ICONS.desk;
}

function getUpgradeIcon(type) {
  return UPGRADE_ICONS[type] || UPGRADE_ICONS.default;
}

const EVENT_GLYPHS = {
  viralLaunch: "VL",
  rateCut: "RC",
  founderTour: "FT",
  strategicPartnership: "SP",
  talentWave: "TW",
  sectorRotation: "SR",
  taxCredit: "TC",
  liquidityFlood: "LF",
  distressedAcquisition: "DA",
  earningsBeat: "EB",
  buybackBid: "BB",
  indexInclusion: "II",
  crossBorderMandate: "CB",
  unicornRound: "UR",
};

const INFLUENCE_GLYPHS = {
  networkDensity: "ND",
  convictionCapital: "CC",
  angelReputation: "AR",
  dryPowder: "DP",
  founderOS: "FO",
  knowledgeCapital: "KC",
  remoteOperators: "RO",
  earlyAccess: "EA",
  favorableTerms: "FT",
  institutionalMemory: "IM",
  marketMaker: "MM",
  compoundInterest: "CI",
  hostileTakeover: "HT",
  boardSeat: "BS",
  globalReach: "GR",
  deepBench: "DB",
  syndicateNetwork: "SN",
  exitStrategy: "ES",
  perpetualMotion: "PM",
  quantumLeap: "QL",
};

function ventureSpritePath(venture) {
  return assetPathFromName("ventures", venture.art);
}

function upgradeSpritePath(upgrade) {
  return assetPathFromName("upgrades", upgrade.name);
}

function eventSpritePath(event) {
  return assetPathFromName("events", event.name);
}

function influenceSpritePath(node) {
  return assetPathFromName("influence", node.name);
}

function milestoneSpritePath(milestone) {
  return assetPathFromName("milestones", milestone.name);
}

function achievementSpritePath(achievement) {
  return assetPath("achievements", "achievement-medal.webp");
}

function getEventIcon(event) {
  return makeGlyphIcon(EVENT_GLYPHS[event.id] || monogramLabel(event.name), { outer: "#71d799", inner: "#16372a", accent: "#c9f9db" });
}

function getInfluenceIcon(node, isIPO = false) {
  return makeGlyphIcon(INFLUENCE_GLYPHS[node.id] || monogramLabel(node.name), isIPO
    ? { outer: "#9e7ae2", inner: "#37214f", accent: "#d7c4ff" }
    : { outer: "#7fbb59", inner: "#244221", accent: "#c2f0b0" });
}

function getMilestoneIcon(milestone) {
  return makeGlyphIcon(monogramLabel(milestone.name), { outer: "#71d799", inner: "#153126", accent: "#d8fde6" });
}

function getAchievementIcon(achievement) {
  return makeGlyphIcon(monogramLabel(achievement.name), { outer: "#d2d9ff", inner: "#31427b", accent: "#ffffff" });
}

function getSynergyIcon(synergy) {
  return makeGlyphIcon(monogramLabel(synergy.name), { outer: "#71d799", inner: "#1a3f33", accent: "#c7fbe0" });
}

/* ─── Ventures Data ─── */

// Prices grow geometrically. Base payback ranges from 50 s to ~3.3 h,
// before ownership tiers, contracts, reporting, upgrades and influence.
const ventures = [
  { id: "freelanceDesk", name: "Paper Route", art: "Freelance Desk", desc: "Your accountant says to diversify. Try the other side of the street.", baseCost: 15, baseIncome: 0.3, growth: 1.14, unlockAtLifetime: 0, category: "Services", icon: "desk",
    upgrades: [
      { id: "deskPlaybooks", name: "Productized Playbooks", desc: "Paper Route output +100%.", cost: 500, unlockAtLifetime: 200, targetOwned: 1, value: 1.0 },
      { id: "deskReferrals", name: "Referral Moat", desc: "Paper Route output +150%.", cost: 5000, unlockAtLifetime: 2000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "newsletter", name: "Tax Joke Website", art: "Newsletter", desc: "Charge per groan. The IRS calls it a sin tax.", baseCost: 80, baseIncome: 1.6, growth: 1.145, unlockAtLifetime: 100, category: "Media", icon: "mail",
    upgrades: [
      { id: "newsletterSponsors", name: "Premium Sponsors", desc: "Tax Joke Website output +100%.", cost: 2500, unlockAtLifetime: 800, targetOwned: 1, value: 1.0 },
      { id: "newsletterFlywheel", name: "Audience Flywheel", desc: "Tax Joke Website output +150%.", cost: 18000, unlockAtLifetime: 8000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "agency", name: "Goat Lawn Care", art: "Agency", desc: "Rent a goat. It eats the grass and shreds your receipts.", baseCost: 600, baseIncome: 8, growth: 1.15, unlockAtLifetime: 800, category: "Services", icon: "briefcase",
    upgrades: [
      { id: "agencyRetainers", name: "Premium Retainers", desc: "Goat Lawn Care output +100%.", cost: 12000, unlockAtLifetime: 4000, targetOwned: 1, value: 1.0 },
      { id: "agencyPlaybook", name: "Acquisition Playbook", desc: "Goat Lawn Care output +150%.", cost: 80000, unlockAtLifetime: 30000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "microSaaSLab", name: "Ex-cel Dating", art: "Micro SaaS Lab", desc: "Match singles by spreadsheet. Most dates end in a circular reference.", baseCost: 4500, baseIncome: 48, growth: 1.155, unlockAtLifetime: 5000, category: "Software", icon: "code",
    upgrades: [
      { id: "saasAnalytics", name: "Product Analytics", desc: "Ex-cel Dating output +100%.", cost: 55000, unlockAtLifetime: 20000, targetOwned: 1, value: 1.0 },
      { id: "saasRetention", name: "Retention Engine", desc: "Ex-cel Dating output +150%.", cost: 350000, unlockAtLifetime: 120000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "creatorBrand", name: "Rent-a-Crowd", art: "Creator Brand", desc: "Sell queues to empty shops. A line of credit.", baseCost: 30000, baseIncome: 275, growth: 1.16, unlockAtLifetime: 30000, category: "Brand", icon: "star",
    upgrades: [
      { id: "brandLicensing", name: "Brand Licensing", desc: "Rent-a-Crowd output +100%.", cost: 280000, unlockAtLifetime: 100000, targetOwned: 1, value: 1.0 },
      { id: "brandEmpire", name: "Category Authority", desc: "Rent-a-Crowd output +150%.", cost: 2000000, unlockAtLifetime: 600000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "angelSyndicate", name: "Sock Exchange", art: "Angel Syndicate", desc: "Trade single socks. The dryer has inside information.", baseCost: 200000, baseIncome: 1400, growth: 1.165, unlockAtLifetime: 180000, category: "Investing", icon: "wings",
    upgrades: [
      { id: "syndicateServices", name: "Syndicate Services", desc: "Sock Exchange output +100%.", cost: 1800000, unlockAtLifetime: 600000, targetOwned: 1, value: 1.0 },
      { id: "angelSignals", name: "Signal Monopoly", desc: "Sock Exchange output +150%.", cost: 12000000, unlockAtLifetime: 4000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "ventureStudio", name: "Emotional Support CPA", art: "Venture Studio", desc: "Rent a shoulder at tax time. Tissues billed separately.", baseCost: 1200000, baseIncome: 7500, growth: 1.17, unlockAtLifetime: 900000, category: "Company Building", icon: "factory",
    upgrades: [
      { id: "studioTemplates", name: "Studio Templates", desc: "Emotional Support CPA output +100%.", cost: 10000000, unlockAtLifetime: 3500000, targetOwned: 1, value: 1.0 },
      { id: "studioDistribution", name: "Distribution Stack", desc: "Emotional Support CPA output +150%.", cost: 70000000, unlockAtLifetime: 25000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "holdingCompany", name: "Dog Escrow", art: "Holding Company", desc: "Hold treats until both parties shake.", baseCost: 8000000, baseIncome: 41000, growth: 1.175, unlockAtLifetime: 2500000, category: "Ownership", icon: "building",
    upgrades: [
      { id: "holdingTreasury", name: "Portfolio Treasury", desc: "Dog Escrow output +100%.", cost: 60000000, unlockAtLifetime: 20000000, targetOwned: 1, value: 1.0 },
      { id: "holdingGovernance", name: "Governance Layer", desc: "Dog Escrow output +150%.", cost: 400000000, unlockAtLifetime: 120000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "peRollup", name: "Leftover Buyouts", art: "PE Rollup", desc: "Buy stale bread at a discount. Sell croutons at a premium.", baseCost: 50000000, baseIncome: 220000, growth: 1.18, unlockAtLifetime: 15000000, category: "Ownership", icon: "chart",
    upgrades: [
      { id: "rollupPlaybook", name: "Rollup Playbook", desc: "Leftover Buyouts output +100%.", cost: 350000000, unlockAtLifetime: 100000000, targetOwned: 1, value: 1.0 },
      { id: "rollupSynergies", name: "Integration Synergies", desc: "Leftover Buyouts output +150%.", cost: 2500000000, unlockAtLifetime: 800000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "mediaNetwork", name: "Reality Tax TV", art: "Media Network", desc: "Give strangers shoeboxes of receipts. Last one to cry wins.", baseCost: 350000000, baseIncome: 1300000, growth: 1.185, unlockAtLifetime: 80000000, category: "Media", icon: "tv",
    upgrades: [
      { id: "mediaSales", name: "National Ad Sales", desc: "Reality Tax TV output +100%.", cost: 2200000000, unlockAtLifetime: 600000000, targetOwned: 1, value: 1.0 },
      { id: "mediaMonopoly", name: "Attention Machine", desc: "Reality Tax TV output +150%.", cost: 15000000000, unlockAtLifetime: 5000000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "quantDesk", name: "Pigeon Analytics", art: "Quant Desk", desc: "Track commuter traffic. Every forecast comes with a drop.", baseCost: 2500000000, baseIncome: 8000000, growth: 1.19, unlockAtLifetime: 500000000, category: "Markets", icon: "graph",
    upgrades: [
      { id: "quantPipelines", name: "Execution Pipelines", desc: "Pigeon Analytics output +100%.", cost: 15000000000, unlockAtLifetime: 4000000000, targetOwned: 1, value: 1.0 },
      { id: "quantAlpha", name: "Alpha Capture", desc: "Pigeon Analytics output +150%.", cost: 100000000000, unlockAtLifetime: 30000000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "creditPlatform", name: "Bank of Dad", art: "Credit Platform", desc: "Lend against future lawn mowing. Collateral is the car keys.", baseCost: 18000000000, baseIncome: 48000000, growth: 1.195, unlockAtLifetime: 3000000000, category: "Finance", icon: "bank",
    upgrades: [
      { id: "creditUnderwriting", name: "Underwriting Engine", desc: "Bank of Dad output +100%.", cost: 100000000000, unlockAtLifetime: 25000000000, targetOwned: 1, value: 1.0 },
      { id: "creditBook", name: "Structured Book", desc: "Bank of Dad output +150%.", cost: 700000000000, unlockAtLifetime: 200000000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "infrastructureTrust", name: "Toll Hammocks", art: "Infrastructure Trust", desc: "Get paid for every nap. A sleeper investment.", baseCost: 130000000000, baseIncome: 300000000, growth: 1.2, unlockAtLifetime: 20000000000, category: "Infrastructure", icon: "tower",
    upgrades: [
      { id: "trustMandates", name: "Long-Term Mandates", desc: "Toll Hammocks output +100%.", cost: 700000000000, unlockAtLifetime: 150000000000, targetOwned: 1, value: 1.0 },
      { id: "trustYield", name: "Yield Certainty", desc: "Toll Hammocks output +150%.", cost: 5000000000000, unlockAtLifetime: 1200000000000, targetOwned: 10, value: 1.5 },
    ],
  },
  { id: "globalExchange", name: "Lunar Landlords", art: "Global Exchange", desc: "Rent out the moon. Even the vacancies are astronomical.", baseCost: 1000000000000, baseIncome: 1900000000, growth: 1.21, unlockAtLifetime: 150000000000, category: "Markets", icon: "globe",
    upgrades: [
      { id: "exchangeInfra", name: "Market Infrastructure", desc: "Lunar Landlords output +100%.", cost: 5000000000000, unlockAtLifetime: 1000000000000, targetOwned: 1, value: 1.0 },
      { id: "exchangeMonopoly", name: "Settlement Monopoly", desc: "Lunar Landlords output +150%.", cost: 40000000000000, unlockAtLifetime: 10000000000000, targetOwned: 10, value: 1.5 },
    ],
  },
];

/* ─── Venture Synergies ─── */

const ventureSynergies = [
  { ids: ["freelanceDesk", "newsletter"], name: "Content Pipeline", threshold: 25, bonus: 1.2, desc: "+20% to both when each has 25+" },
  { ids: ["newsletter", "agency"], name: "Distribution Lock", threshold: 25, bonus: 1.15, desc: "+15% to both when each has 25+" },
  { ids: ["agency", "microSaaSLab"], name: "Service-to-Software", threshold: 25, bonus: 1.2, desc: "+20% to both when each has 25+" },
  { ids: ["microSaaSLab", "creatorBrand"], name: "Product-Led Brand", threshold: 20, bonus: 1.18, desc: "+18% to both when each has 20+" },
  { ids: ["creatorBrand", "angelSyndicate"], name: "Influence Capital", threshold: 15, bonus: 1.22, desc: "+22% to both when each has 15+" },
  { ids: ["angelSyndicate", "ventureStudio"], name: "Deal Flow Engine", threshold: 15, bonus: 1.2, desc: "+20% to both when each has 15+" },
  { ids: ["ventureStudio", "holdingCompany"], name: "Build & Hold", threshold: 10, bonus: 1.25, desc: "+25% to both when each has 10+" },
  { ids: ["holdingCompany", "peRollup"], name: "Acquisition Machine", threshold: 10, bonus: 1.2, desc: "+20% to both when each has 10+" },
  { ids: ["peRollup", "mediaNetwork"], name: "Narrative Control", threshold: 8, bonus: 1.22, desc: "+22% to both when each has 8+" },
  { ids: ["mediaNetwork", "quantDesk"], name: "Information Edge", threshold: 8, bonus: 1.18, desc: "+18% to both when each has 8+" },
  { ids: ["quantDesk", "creditPlatform"], name: "Quantitative Finance", threshold: 5, bonus: 1.25, desc: "+25% to both when each has 5+" },
  { ids: ["creditPlatform", "infrastructureTrust"], name: "Yield Stack", threshold: 5, bonus: 1.2, desc: "+20% to both when each has 5+" },
  { ids: ["infrastructureTrust", "globalExchange"], name: "Market Infrastructure", threshold: 3, bonus: 1.3, desc: "+30% to both when each has 3+" },
];

function synergyThreshold(syn, s) {
  return Math.ceil(syn.threshold * (1 - 0.1 * (s.purchasedInfluenceUpgrades.syndicateNetwork || 0)));
}

function getActiveSynergies(currentState) {
  return ventureSynergies.filter(syn =>
    syn.ids.every(id => (currentState.ventures[id] || 0) >= synergyThreshold(syn, currentState))
  );
}

function getSynergyMultiplier(ventureId, currentState) {
  // v2: synergy bonuses are additive within the synergy category
  let additiveBonus = 0;
  for (const syn of ventureSynergies) {
    if (!syn.ids.includes(ventureId)) continue;
    if (syn.ids.every(id => (currentState.ventures[id] || 0) >= synergyThreshold(syn, currentState))) {
      additiveBonus += (syn.bonus - 1); // e.g. 1.2 → +0.2
    }
  }
  return 1 + additiveBonus;
}

/* ─── Core Upgrades ─── */
/* v2: values are ADDITIVE bonuses (0.20 = +20%, 0.50 = +50%) that stack within their category */

const coreUpgrades = [
  // Click upgrades (additive within "click upgrade" category)
  { id: "pitchDecks", name: "Sharper Pitch Decks", desc: "Click power +50%.", cost: 50, unlockAtLifetime: 20, type: "clickMultiplier", value: 0.50 },
  { id: "warmIntros", name: "Warm Intros", desc: "Click power +40% and cashflow +5%.", cost: 300, unlockAtLifetime: 150, type: "clickMultiplier", value: 0.40, bonusCashflow: 0.05 },
  { id: "signatureBrand", name: "Signature Brand", desc: "Click power +60%.", cost: 3000, unlockAtLifetime: 1500, type: "clickMultiplier", value: 0.60 },
  { id: "dealMachine", name: "Deal Machine", desc: "Click power +80% and cashflow +10%.", cost: 150000, unlockAtLifetime: 60000, type: "clickMultiplier", value: 0.80, bonusCashflow: 0.10 },
  { id: "closingInstinct", name: "Closing Instinct", desc: "Click power +100% and cashflow +15%.", cost: 8000000, unlockAtLifetime: 3000000, type: "clickMultiplier", value: 1.00, bonusCashflow: 0.15 },

  // Global cashflow upgrades (additive within "upgrade" category)
  { id: "pipelineAutomation", name: "Pipeline Automation", desc: "All venture cashflow +20%.", cost: 1200, unlockAtLifetime: 600, type: "globalMultiplier", value: 0.20 },
  { id: "operatorBench", name: "Operator Bench", desc: "All venture cashflow +25%.", cost: 8000, unlockAtLifetime: 4000, type: "globalMultiplier", value: 0.25 },
  { id: "boardLeverage", name: "Board Leverage", desc: "All venture cashflow +30%.", cost: 120000, unlockAtLifetime: 50000, type: "globalMultiplier", value: 0.30 },
  { id: "allocationEngine", name: "Allocation Engine", desc: "All venture cashflow +35%.", cost: 2000000, unlockAtLifetime: 800000, type: "globalMultiplier", value: 0.35 },
  { id: "capitalStack", name: "Capital Stack", desc: "All venture cashflow +40%.", cost: 30000000, unlockAtLifetime: 10000000, type: "globalMultiplier", value: 0.40 },
  { id: "institutionalSales", name: "Institutional Sales", desc: "All venture cashflow +50%.", cost: 500000000, unlockAtLifetime: 150000000, type: "globalMultiplier", value: 0.50 },
  { id: "clearingHouse", name: "Clearing House", desc: "All venture cashflow +60%.", cost: 50000000000, unlockAtLifetime: 15000000000, type: "globalMultiplier", value: 0.60 },

  // Cost reduction upgrades
  { id: "treasuryDiscipline", name: "Treasury Discipline", desc: "All venture costs −6%.", cost: 15000, unlockAtLifetime: 8000, type: "costMultiplier", value: 0.94 },
  { id: "portfolioInsurance", name: "Portfolio Insurance", desc: "All venture costs −8%.", cost: 60000000, unlockAtLifetime: 20000000, type: "costMultiplier", value: 0.92 },

  // Event upgrades
  { id: "macroDesk", name: "Macro Desk", desc: "Market windows arrive 10% faster.", cost: 40000, unlockAtLifetime: 20000, type: "eventCooldownMultiplier", value: 0.9 },
  { id: "catalystDesk", name: "Catalyst Desk", desc: "Market windows +30% stronger.", cost: 200000, unlockAtLifetime: 100000, type: "eventStrengthMultiplier", value: 1.3 },

  // Exit yield upgrades
  { id: "exitStorytelling", name: "Exit Storytelling", desc: "Exit influence yield +25%.", cost: 400000, unlockAtLifetime: 200000, type: "exitYieldMultiplier", value: 1.25 },
  { id: "secondaryMarket", name: "Secondary Market", desc: "Exit influence yield +35%.", cost: 40000000, unlockAtLifetime: 15000000, type: "exitYieldMultiplier", value: 1.35 },
  { id: "sovereignMandates", name: "Sovereign Mandates", desc: "Exit influence yield +50%.", cost: 8000000000, unlockAtLifetime: 3000000000, type: "exitYieldMultiplier", value: 1.55 },
];

const ventureUpgrades = ventures.flatMap((venture) =>
  venture.upgrades.map((upgrade) => ({ ...upgrade, type: "ventureMultiplier", target: venture.id }))
);

const upgrades = [...coreUpgrades, ...ventureUpgrades];

/* ─── Influence Nodes (Base + IPO Extended) ─── */

const influenceNodes = [
  { id: "networkDensity", name: "Network Density", desc: "Permanent passive cashflow bonus.", baseCost: 1, growth: 1.8, maxLevel: 12, effectLabel(level) { return `Passive cashflow +${(level * 5).toFixed(0)}%`; } },
  { id: "convictionCapital", name: "Conviction Capital", desc: "Permanent manual deal bonus.", baseCost: 1, growth: 1.85, maxLevel: 10, effectLabel(level) { return `Manual deal value +${(level * 10).toFixed(0)}%`; } },
  { id: "angelReputation", name: "Angel Reputation", desc: "Higher exit influence on every cycle.", baseCost: 2, growth: 1.9, maxLevel: 10, effectLabel(level) { return `Exit influence +${(level * 14).toFixed(0)}%`; } },
  { id: "dryPowder", name: "Dry Powder", desc: "Start each cycle with capital already in reserve.", baseCost: 1, growth: 1.8, maxLevel: 10, effectLabel(level) { return `Starting capital ${formatMoney(level * 50)}`; } },
  { id: "founderOS", name: "Founder OS", desc: "Permanent venture cost reduction.", baseCost: 2, growth: 1.95, maxLevel: 10, effectLabel(level) { return `Venture costs -${(level * 2.5).toFixed(1)}%`; } },
  { id: "knowledgeCapital", name: "Knowledge Capital", desc: "Permanent regular-upgrade cost reduction.", baseCost: 2, growth: 1.95, maxLevel: 8, effectLabel(level) { return `Upgrade costs -${(level * 3).toFixed(0)}%`; } },
  { id: "remoteOperators", name: "Remote Operators", desc: "Better offline capture while the site is closed.", baseCost: 2, growth: 1.9, maxLevel: 8, effectLabel(level) { return `Offline efficiency ${(70 + level * 5).toFixed(0)}%`; } },
  { id: "earlyAccess", name: "Early Access", desc: "Market windows appear faster every cycle.", baseCost: 3, growth: 2, maxLevel: 8, effectLabel(level) { return `Window cadence +${(level * 10).toFixed(0)}%`; } },
  { id: "favorableTerms", name: "Favorable Terms", desc: "Market windows hit harder when they appear.", baseCost: 3, growth: 2.05, maxLevel: 8, effectLabel(level) { return `Window strength +${(level * 18).toFixed(0)}%`; } },
  { id: "institutionalMemory", name: "Institutional Memory", desc: "Permanent compounding edge for all ventures.", baseCost: 4, growth: 2.1, maxLevel: 8, effectLabel(level) { return `All venture cashflow +${(level * 4).toFixed(0)}%`; } },
];

/* ─── IPO-Tier Influence Nodes (unlocked after first IPO) ─── */

const ipoInfluenceNodes = [
  { id: "marketMaker", name: "Market Maker", desc: "Each level cuts time to the next window by 15%.", baseCost: 8, growth: 2.2, maxLevel: 3, effectLabel(level) { return `Window wait −${15*level}%`; } },
  { id: "compoundInterest", name: "Compound Interest", desc: "Capital earns passive interest over time.", baseCost: 6, growth: 2.0, maxLevel: 8, effectLabel(level) { return `+${(level * 0.1).toFixed(1)}% capital/sec interest`; } },
  { id: "hostileTakeover", name: "Hostile Takeover", desc: "Each level gives 50% off one of the first purchases each cycle.", baseCost: 10, growth: 2.3, maxLevel: 5, effectLabel(level) { return `${level} discounted buy${level > 1 ? "s" : ""}/cycle`; } },
  { id: "boardSeat", name: "Board Seat", desc: "Each level gives the next venture in store order 10× output, starting with Paper Route.", baseCost: 12, growth: 2.5, maxLevel: 3, effectLabel(level) { return `${level} venture${level > 1 ? "s" : ""} at 10x output`; } },
  { id: "globalReach", name: "Global Reach", desc: "All ventures gain a flat percentage bonus.", baseCost: 5, growth: 2.0, maxLevel: 10, effectLabel(level) { return `All cashflow +${(level * 6).toFixed(0)}%`; } },
  { id: "deepBench", name: "Deep Bench", desc: "Auto-clicker speed increases permanently.", baseCost: 7, growth: 2.1, maxLevel: 8, effectLabel(level) { return `Auto-click ${(1 + level * 0.5).toFixed(1)}/sec`; } },
  { id: "syndicateNetwork", name: "Syndicate Network", desc: "Venture synergy thresholds are reduced.", baseCost: 8, growth: 2.15, maxLevel: 5, effectLabel(level) { return `Synergy threshold -${(level * 10).toFixed(0)}%`; } },
  { id: "exitStrategy", name: "Exit Strategy", desc: "IPO equity yield is permanently increased.", baseCost: 10, growth: 2.3, maxLevel: 5, effectLabel(level) { return `IPO yield +${(level * 15).toFixed(0)}%`; } },
  { id: "perpetualMotion", name: "Perpetual Motion", desc: "Offline earnings cap is extended.", baseCost: 6, growth: 2.0, maxLevel: 5, effectLabel(level) { return `Offline cap ${8 + level * 4}h`; } },
  { id: "quantumLeap", name: "Quantum Leap", desc: "Each prestige cycle grants a growing global multiplier.", baseCost: 15, growth: 2.5, maxLevel: 5, effectLabel(level) { return `+${(level * 3).toFixed(0)}% per cycle completed`; } },
];

const allInfluenceNodes = [...influenceNodes, ...ipoInfluenceNodes];

/* ─── Events ─── */

const events = [
  { id: "viralLaunch", name: "Viral Launch", unlockAtLifetime: 0, copy: "A product catches a narrative wave and distribution explodes overnight.", duration: 28, cooldown: 42,
    effectText(scale) { return `Cashflow x${scaleMultiplier(2, scale).toFixed(2)} for 28s`; },
    apply(s, scale) { s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(2, scale), expiresAt: Date.now() + this.duration * 1000 }); },
  },
  { id: "rateCut", name: "Rate Cut", unlockAtLifetime: 1500, copy: "Cheaper money changes the math. Expansion gets easier for a short window.", duration: 24, cooldown: 52,
    effectText(scale) { return `Venture costs x${scaleDiscount(0.82, scale).toFixed(2)} for 24s`; },
    apply(s, scale) { s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "costMultiplier", value: scaleDiscount(0.82, scale), expiresAt: Date.now() + this.duration * 1000 }); },
  },
  { id: "founderTour", name: "Founder Media Tour", unlockAtLifetime: 5000, copy: "The market suddenly remembers your name and every call starts warm.", duration: 18, cooldown: 48,
    effectText(scale) { return `Delivery pay x${scaleMultiplier(4, scale).toFixed(2)} for 18s`; },
    apply(s, scale) { s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "clickMultiplier", value: scaleMultiplier(4, scale), expiresAt: Date.now() + this.duration * 1000 }); },
  },
  { id: "strategicPartnership", name: "Strategic Partnership", unlockAtLifetime: 20000, copy: "A heavyweight partner opens distribution and conversion rates spike immediately.", duration: 22, cooldown: 56,
    effectText(scale) { return `Delivery pay x${scaleMultiplier(2.5, scale).toFixed(2)} and cashflow x${scaleMultiplier(1.6, scale).toFixed(2)} for 22s`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-click-${Date.now()}`, label: this.name, type: "clickMultiplier", value: scaleMultiplier(2.5, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(1.6, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "talentWave", name: "Talent Wave", unlockAtLifetime: 75000, copy: "Elite operators show up at once and execution suddenly feels too easy.", duration: 24, cooldown: 60,
    effectText(scale) { return `Cashflow x${scaleMultiplier(1.8, scale).toFixed(2)} and delivery pay x${scaleMultiplier(1.8, scale).toFixed(2)} for 24s`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(1.8, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-click-${Date.now()}`, label: this.name, type: "clickMultiplier", value: scaleMultiplier(1.8, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "sectorRotation", name: "Sector Rotation", unlockAtLifetime: 250000, copy: "One part of your empire catches the market's full attention all at once.", duration: 20, cooldown: 66,
    effectText(scale) { return `One owned venture cashflow x${scaleMultiplier(4, scale).toFixed(2)} for 20s`; },
    apply(s, scale) {
      const target = pickFeaturedVenture(s);
      if (!target) { const burst = Math.max(getCashflowPerSecond(s) * 12, getManualIncome(s) * 30, 1000); addCapital(s, burst); logActivity(s, `${this.name} crystallized into ${formatMoney(burst)}.`); return; }
      s.activeBuffs.push({ id: `${this.id}-${target.id}-${Date.now()}`, label: `${this.name}: ${target.name}`, type: "ventureMultiplier", target: target.id, value: scaleMultiplier(4, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "taxCredit", name: "Tax Credit", unlockAtLifetime: 1000000, copy: "A policy wrinkle drops straight into your lap and the cap table smiles.", duration: 18, cooldown: 72,
    effectText(scale) { return `Instant cash plus venture costs x${scaleDiscount(0.78, scale).toFixed(2)} for 18s`; },
    apply(s, scale) {
      const burst = Math.max(getCashflowPerSecond(s) * 20, getManualIncome(s) * 40, 15000) * scale;
      addCapital(s, burst);
      s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "costMultiplier", value: scaleDiscount(0.78, scale), expiresAt: Date.now() + this.duration * 1000 });
      logActivity(s, `${this.name} delivered ${formatMoney(burst)} in immediate relief.`);
    },
  },
  { id: "liquidityFlood", name: "Liquidity Flood", unlockAtLifetime: 6000000, copy: "Capital gets indiscriminate and everything with momentum lifts at once.", duration: 18, cooldown: 80,
    effectText(scale) { return `Cashflow x${scaleMultiplier(2.5, scale).toFixed(2)} and venture costs x${scaleDiscount(0.88, scale).toFixed(2)} for 18s`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(2.5, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-cost-${Date.now()}`, label: this.name, type: "costMultiplier", value: scaleDiscount(0.88, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "distressedAcquisition", name: "Distressed Acquisition", unlockAtLifetime: 30000000, copy: "A broken asset lands on your desk at a stupid price and you do not hesitate.", duration: 0, cooldown: 88,
    effectText() { return "Instant capital burst tied to current scale"; },
    apply(s, scale) {
      const burst = Math.max(getCashflowPerSecond(s) * 32, getManualIncome(s) * 50, 250000) * scale;
      addCapital(s, burst);
      logActivity(s, `${this.name} added ${formatMoney(burst)} to the treasury instantly.`);
    },
  },
  { id: "earningsBeat", name: "Earnings Beat", unlockAtLifetime: 120000, copy: "A quarter lands far above expectations and your best engine gets repriced immediately.", duration: 24, cooldown: 60,
    effectText(scale, cs) { const f = pickFeaturedVenture(cs); return `${f ? f.name : "Lead venture"} cashflow x${scaleMultiplier(3.2, scale).toFixed(2)} for 24s`; },
    apply(s, scale) {
      const f = pickFeaturedVenture(s);
      if (!f) return;
      s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "ventureMultiplier", target: f.id, value: scaleMultiplier(3.2, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "buybackBid", name: "Buyback Bid", unlockAtLifetime: 2500000, copy: "The tape tightens, sentiment snaps upward, and every conversation closes faster than usual.", duration: 20, cooldown: 72,
    effectText(scale) { return `Delivery pay x${scaleMultiplier(6, scale).toFixed(2)} and cashflow x${scaleMultiplier(1.5, scale).toFixed(2)} for 20s`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-manual-${Date.now()}`, label: this.name, type: "clickMultiplier", value: scaleMultiplier(6, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(1.5, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "indexInclusion", name: "Index Inclusion", unlockAtLifetime: 250000000, copy: "Benchmark flows arrive all at once and your lead asset becomes mandatory exposure.", duration: 26, cooldown: 82,
    effectText(scale, cs) { const f = pickFeaturedVenture(cs); return `${f ? f.name : "Lead venture"} cashflow x${scaleMultiplier(4, scale).toFixed(2)} for 26s`; },
    apply(s, scale) {
      const f = pickFeaturedVenture(s);
      if (!f) return;
      s.activeBuffs.push({ id: `${this.id}-${Date.now()}`, label: this.name, type: "ventureMultiplier", target: f.id, value: scaleMultiplier(4, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "crossBorderMandate", name: "Cross-Border Mandate", unlockAtLifetime: 12000000000, copy: "A global allocator opens the gate. Your cost of capital drops while the whole platform accelerates.", duration: 30, cooldown: 95,
    effectText(scale) { return `Cashflow x${scaleMultiplier(2.2, scale).toFixed(2)} and venture costs x${scaleDiscount(0.8, scale).toFixed(2)} for 30s`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(2.2, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-cost-${Date.now()}`, label: this.name, type: "costMultiplier", value: scaleDiscount(0.8, scale), expiresAt: Date.now() + this.duration * 1000 });
    },
  },
  { id: "unicornRound", name: "Unicorn Round", unlockAtLifetime: 500000, copy: "Lightning strikes. A once-in-a-cycle moment where everything aligns perfectly.", duration: 10, cooldown: 120,
    effectText(scale) { return `ALL multipliers x${scaleMultiplier(100, scale).toFixed(0)} for 10s!`; },
    apply(s, scale) {
      s.activeBuffs.push({ id: `${this.id}-global-${Date.now()}`, label: this.name, type: "globalMultiplier", value: scaleMultiplier(100, scale), expiresAt: Date.now() + this.duration * 1000 });
      s.activeBuffs.push({ id: `${this.id}-click-${Date.now()}`, label: this.name, type: "clickMultiplier", value: scaleMultiplier(50, scale), expiresAt: Date.now() + this.duration * 1000 });
      screenShake(8, 400);
    },
  },
];

/* ─── Indices ─── */

const ventureIndex = Object.fromEntries(ventures.map(v => [v.id, v]));
const upgradeIndex = Object.fromEntries(upgrades.map(u => [u.id, u]));
const eventIndex = Object.fromEntries(events.map(e => [e.id, e]));
const influenceIndex = Object.fromEntries(allInfluenceNodes.map(n => [n.id, n]));

/* ─── Run Stages ─── */

const runStages = [
  { threshold: 0, label: "Bootstrap" },
  { threshold: 100, label: "Operator" },
  { threshold: 5000, label: "Builder" },
  { threshold: 100000, label: "Allocator" },
  { threshold: 5000000, label: "Owner" },
  { threshold: 200000000, label: "Power Broker" },
  { threshold: 10000000000, label: "Institution" },
  { threshold: 500000000000, label: "Market Maker" },
  { threshold: 50000000000000, label: "Sovereign" },
];

/* ─── Milestones ─── */

const milestones = [
  { id: "pipelineProof", name: "Pipeline Proof", desc: "Turn first traction into a real operating cadence.", rewardText: "Deliveries +10%",
    unlocked(s) { return s.lifetimeCapital >= 500; },
    progress(s) { return `${formatMoney(Math.min(s.lifetimeCapital, 500))} / ${formatMoney(500)} lifetime capital`; },
    effects: { manualMultiplier: 1.1 },
  },
  { id: "distributionControl", name: "Distribution Control", desc: "Own enough audience to move product on command.", rewardText: "Passive cashflow +8%",
    unlocked(s) { return s.ventures.newsletter >= 10; },
    progress(s) { return `${s.ventures.newsletter || 0} / 10 websites`; },
    effects: { passiveMultiplier: 1.08 },
  },
  { id: "operatorMachine", name: "Operator Machine", desc: "Standardize services until they behave like software.", rewardText: "Venture costs −5%",
    unlocked(s) { return s.ventures.agency >= 10; },
    progress(s) { return `${s.ventures.agency || 0} / 10 goat crews`; },
    effects: { ventureCostMultiplier: 0.95 },
  },
  { id: "softwareMargins", name: "Software Margins", desc: "Push recurring revenue hard enough that the curve visibly bends.", rewardText: "Passive cashflow +12%",
    unlocked(s) { return s.ventures.microSaaSLab >= 10; },
    progress(s) { return `${s.ventures.microSaaSLab || 0} / 10 dating sites`; },
    effects: { passiveMultiplier: 1.12 },
  },
  { id: "allocatorMode", name: "Allocator Mode", desc: "Graduate from operator to capital allocator.", rewardText: "Market window strength +15%",
    unlocked(s) { return s.lifetimeCapital >= 500000; },
    progress(s) { return `${formatMoney(Math.min(s.lifetimeCapital, 500000))} / ${formatMoney(500000)} lifetime capital`; },
    effects: { eventStrengthMultiplier: 1.15 },
  },
  { id: "ownerOperator", name: "Owner-Operator", desc: "Move from projects to controlling positions.", rewardText: "Exit influence +18%",
    unlocked(s) { return s.ventures.holdingCompany >= 5; },
    progress(s) { return `${s.ventures.holdingCompany || 0} / 5 dog escrows`; },
    effects: { exitYieldMultiplier: 1.18 },
  },
  { id: "signalStack", name: "Signal Stack", desc: "Build enough market machinery that windows arrive faster.", rewardText: "Market window cadence +12%",
    unlocked(s) { return s.ventures.quantDesk >= 3; },
    progress(s) { return `${s.ventures.quantDesk || 0} / 3 pigeon teams`; },
    effects: { eventCooldownMultiplier: 0.88 },
  },
  { id: "creditCommittee", name: "Credit Committee", desc: "When financing becomes a platform, scale changes character.", rewardText: "Passive cashflow +18%",
    unlocked(s) { return s.ventures.creditPlatform >= 3; },
    progress(s) { return `${s.ventures.creditPlatform || 0} / 3 dad banks`; },
    effects: { passiveMultiplier: 1.18 },
  },
  { id: "secondAct", name: "Second Act", desc: "Run enough cycles that the market starts pricing in your history.", rewardText: "Deliveries +15%",
    unlocked(s) { return s.cycle >= 3; },
    progress(s) { return `${s.cycle} / 3 cycles`; },
    effects: { manualMultiplier: 1.15 },
  },
  { id: "marketGravity", name: "Market Gravity", desc: "Own enough infrastructure that capital routes toward you by default.", rewardText: "Passive cashflow +30%, exit +20%",
    unlocked(s) { return s.ventures.globalExchange >= 2; },
    progress(s) { return `${s.ventures.globalExchange || 0} / 2 lunar landlords`; },
    effects: { passiveMultiplier: 1.3, exitYieldMultiplier: 1.2 },
  },
];

/* ─── Achievements ─── */

const achievements = [
  // Click achievements
  { id: "firstDeal", name: "First Mover", desc: "Close your very first deal.", check(s) { return s.stats.totalClicks >= 1; } },
  { id: "tenDeals", name: "Pipeline Started", desc: "Deliver 10 papers.", check(s) { return s.stats.totalClicks >= 10; } },
  { id: "hundredDeals", name: "Dealflow Machine", desc: "Deliver 100 papers.", check(s) { return s.stats.totalClicks >= 100; } },
  { id: "thousandDeals", name: "Closing Legend", desc: "Deliver 1,000 papers.", check(s) { return s.stats.totalClicks >= 1000; } },
  { id: "tenKDeals", name: "Ten Thousand Handshakes", desc: "Deliver 10,000 papers.", check(s) { return s.stats.totalClicks >= 10000; } },
  // Capital achievements
  { id: "firstK", name: "First Thousand", desc: "Accumulate $1K.", check(s) { return s.lifetimeCapital >= 1000; } },
  { id: "firstM", name: "Millionaire", desc: "Accumulate $1M.", check(s) { return s.lifetimeCapital >= 1e6; } },
  { id: "firstB", name: "Billionaire", desc: "Accumulate $1B.", check(s) { return s.lifetimeCapital >= 1e9; } },
  { id: "firstT", name: "Trillionaire", desc: "Accumulate $1T.", check(s) { return s.lifetimeCapital >= 1e12; } },
  { id: "firstQa", name: "Quadrillionaire", desc: "Accumulate $1Qa.", check(s) { return s.lifetimeCapital >= 1e15; } },
  // Venture achievements
  { id: "firstVenture", name: "Open for Business", desc: "Buy your first venture.", check(s) { return Object.values(s.ventures).some(v => v > 0); } },
  { id: "fiveVentures", name: "Diversified", desc: "Own 5 different venture types.", check(s) { return Object.values(s.ventures).filter(v => v > 0).length >= 5; } },
  { id: "tenVentures", name: "Portfolio Builder", desc: "Own 10 different venture types.", check(s) { return Object.values(s.ventures).filter(v => v > 0).length >= 10; } },
  { id: "allVentures", name: "Full Spectrum", desc: "Own all 14 venture types.", check(s) { return Object.values(s.ventures).filter(v => v > 0).length >= 14; } },
  { id: "centurion", name: "Centurion", desc: "Own 100 of any single venture.", check(s) { return Object.values(s.ventures).some(v => v >= 100); } },
  // Event achievements
  { id: "firstEvent", name: "Window Shopper", desc: "Capture your first market window.", check(s) { return s.stats.eventsCaptured >= 1; } },
  { id: "tenEvents", name: "Market Timer", desc: "Capture 10 market windows.", check(s) { return s.stats.eventsCaptured >= 10; } },
  { id: "fiftyEvents", name: "Opportunity Magnet", desc: "Capture 50 market windows.", check(s) { return s.stats.eventsCaptured >= 50; } },
  { id: "unicornEvent", name: "Unicorn Hunter", desc: "Capture a Unicorn Round.", check(s) { return s.stats.unicornsCaptured >= 1; } },
  // Prestige achievements
  { id: "firstExit", name: "Exit Velocity", desc: "Execute your first exit.", check(s) { return s.cycle >= 2; } },
  { id: "thirdCycle", name: "Serial Entrepreneur", desc: "Reach cycle 3.", check(s) { return s.cycle >= 3; } },
  { id: "tenthCycle", name: "Repeat Offender", desc: "Reach cycle 10.", check(s) { return s.cycle >= 10; } },
  { id: "fiftyInfluence", name: "Power Broker", desc: "Accumulate 50 influence.", check(s) { return s.influence >= 50; } },
  { id: "hundredInfluence", name: "Kingmaker", desc: "Accumulate 100 influence.", check(s) { return s.influence >= 100; } },
  // Combo achievements
  { id: "firstCombo", name: "Hot Streak", desc: "Reach a ×1.5 deal combo.", check(s) { return s.stats.maxCombo >= 6; } },
  { id: "bigCombo", name: "Deal Machine Engaged", desc: "Reach a ×2 deal combo.", check(s) { return s.stats.maxCombo >= 16; } },
  { id: "legendaryCombo", name: "Legendary Closer", desc: "Reach a x5 click combo.", check(s) { return s.stats.maxCombo >= 51; } },
  // Lucky achievements
  { id: "firstLucky", name: "Lucky Break", desc: "Earn your first tip.", check(s) { return s.stats.luckyDeals >= 1; } },
  { id: "tenLucky", name: "Fortune Favors", desc: "Earn 10 tips.", check(s) { return s.stats.luckyDeals >= 10; } },
  // Upgrade achievements
  { id: "firstUpgrade", name: "Structural Edge", desc: "Buy your first upgrade.", check(s) { return s.purchasedUpgrades.length >= 1; } },
  { id: "tenUpgrades", name: "Well-Oiled Machine", desc: "Buy 10 upgrades.", check(s) { return s.purchasedUpgrades.length >= 10; } },
  { id: "allUpgrades", name: "Full Arsenal", desc: "Buy every available upgrade.", check(s) { return s.purchasedUpgrades.length >= upgrades.length; } },
  // Synergy achievements
  { id: "firstSynergy", name: "Better Together", desc: "Activate your first venture synergy.", check(s) { return getActiveSynergies(s).length >= 1; } },
  { id: "fiveSynergies", name: "Synergy Master", desc: "Activate 5 venture synergies.", check(s) { return getActiveSynergies(s).length >= 5; } },
  // Milestone achievements
  { id: "allMilestones", name: "Full Board", desc: "Unlock all 10 milestones.", check(s) { return getUnlockedMilestones(s).length >= 10; } },
  // IPO achievement
  { id: "firstIPO", name: "Going Public", desc: "Execute your first IPO.", check(s) { return s.stats.ipoCount >= 1; } },
  // Daily achievements
  { id: "dailyStreak3", name: "Consistent", desc: "Log in 3 days in a row.", check(s) { return s.stats.dailyStreak >= 3; } },
  { id: "dailyStreak7", name: "Committed", desc: "Log in 7 days in a row.", check(s) { return s.stats.dailyStreak >= 7; } },
  { id: "dailyStreak30", name: "Dedicated", desc: "Log in 30 days in a row.", check(s) { return s.stats.dailyStreak >= 30; } },
  // Market depth
  { id: "marketDepth5", name: "Deep Markets", desc: "Reach Market Depth 5.", check(s) { return s.stats.marketDepth >= 5; } },
  { id: "marketDepth25", name: "Abyss Walker", desc: "Reach Market Depth 25.", check(s) { return s.stats.marketDepth >= 25; } },
  // Time
  { id: "hourPlayed", name: "First Hour", desc: "Play for 1 hour total.", check(s) { return s.stats.totalPlayTime >= 3600; } },
  { id: "dayPlayed", name: "Full Day", desc: "Play for 24 hours total.", check(s) { return s.stats.totalPlayTime >= 86400; } },
  // Cashflow
  { id: "cps100", name: "Passive Income", desc: "Reach $100/sec cashflow.", check(s) { return getCashflowPerSecond(s) >= 100; } },
  { id: "cps1M", name: "Cash Machine", desc: "Reach $1M/sec cashflow.", check(s) { return getCashflowPerSecond(s) >= 1e6; } },
  { id: "cps1B", name: "Money Printer", desc: "Reach $1B/sec cashflow.", check(s) { return getCashflowPerSecond(s) >= 1e9; } },
  // Wheel
  { id: "firstWheel", name: "Board Member", desc: "Spin the Board Meeting wheel.", check(s) { return s.stats.wheelSpins >= 1; } },
  { id: "tenWheels", name: "Regular Attendee", desc: "Spin the wheel 10 times.", check(s) { return s.stats.wheelSpins >= 10; } },
];

/* ─── News Ticker Messages ─── */

const tickerMessages = [
  // Early game
  { minCashflow: 0, messages: [
    "The budget joined a gym. It’s trying to cut a few figures.",
    "Payroll caught a cold. Everyone got a little hoarse pay.",
    "Our balance sheet took up yoga. It still leans to the credit side.",
    "The auditor asked for a sample. We sent a tiny spreadsheet.",
    "Petty cash is still upset about the rounding error.",
    "I asked my accountant to lighten the mood. She wrote off the chandelier.",
    "Hustle culture thinks you're overdoing it.",
    "Local economist puzzled by suspicious growth.",
    "My accountant runs marathons. She’s trying to catch a running balance.",
    "The suspense account just left us on a cliffhanger.",
    "Breaking: intern discovers the deal button.",
  ]},
  { minCashflow: 100, messages: [
    "Analysts upgrade you from 'who?' to 'wait, who?'",
    "My tax website uses cookies. I deduct them as client meals.",
    "The tax department bought a ladder. It’s moving up a bracket.",
    "Someone just bookmarked your landing page.",
    "Agency retainer signed on a napkin. Very legal.",
  ]},
  { minCashflow: 10000, messages: [
    "Our cash flow sprang a leak. Treasury called a liquidator.",
    "Your SaaS product has its first paying customer.",
    "A VC just followed you on Twitter. This is basically a term sheet.",
    "Breaking: company achieves profitability. Board confused.",
    "Your holding company owns a holding company.",
  ]},
  { minCashflow: 1000000, messages: [
    "Bloomberg terminal now has a dedicated tab for you.",
    "The bond desk has trust issues. Everything comes with strings attached.",
    "Central banks are watching your cashflow numbers.",
    "Private equity firms sending you fruit baskets.",
    "Your media network controls 3% of all attention.",
  ]},
  { minCashflow: 1000000000, messages: [
    "Entire countries are requesting bilateral trade agreements.",
    "Your credit platform now finances small nations.",
    "The Global Exchange runs 47% of world order flow.",
    "Diversified into socks. Now every stock has a matching pair.",
    "Your infrastructure trust generates GDP-scale returns.",
  ]},
];

function getRandomTickerMessage(currentState) {
  const cashflow = getCashflowPerSecond(currentState);
  let pool = [];
  for (const tier of tickerMessages) {
    if (cashflow >= tier.minCashflow) pool = tier.messages;
  }
  return pool[Math.floor(Math.random() * pool.length)] || "Markets are open.";
}

/* ─── Daily Rewards ─── */

const dailyRewards = [
  { day: 1, type: "capital", value: 30, seconds: 30 },
  { day: 2, type: "capital", value: 60, seconds: 60 },
  { day: 3, type: "capital", value: 120, seconds: 90 },
  { day: 4, type: "capital", value: 300, seconds: 150 },
  { day: 5, type: "capital", value: 600, seconds: 240 },
  { day: 6, type: "capital", value: 1200, seconds: 360 },
  { day: 7, type: "influence", value: 1, desc: "1 free influence point!" },
  { day: 14, type: "influence", value: 2, desc: "2 free influence points!" },
  { day: 30, type: "influence", value: 5, desc: "5 free influence points!" },
];

function getDailyReward(streakDay) {
  let reward = dailyRewards[0];
  for (const r of dailyRewards) {
    if (streakDay >= r.day) reward = r;
  }
  return reward;
}

/* ─── Board Meeting Wheel ─── */

const wheelSegments = [
  { label: "2x Cashflow 5m", weight: 25, apply(s) { s.activeBuffs.push({ id: `wheel-cf-${Date.now()}`, label: "Board Meeting: 2x Cashflow", type: "globalMultiplier", value: 2, expiresAt: Date.now() + 300000 }); } },
  { label: "3x Click 5m", weight: 20, apply(s) { s.activeBuffs.push({ id: `wheel-click-${Date.now()}`, label: "Board Meeting: 3x Deals", type: "clickMultiplier", value: 3, expiresAt: Date.now() + 300000 }); } },
  { label: "Cash Burst", weight: 20, apply(s) { const burst = Math.max(getCashflowPerSecond(s) * 120, getManualIncome(s) * 200, 500); addCapital(s, burst); logActivity(s, `Board Meeting granted ${formatMoney(burst)} instant capital.`); } },
  { label: "Cost -30% 5m", weight: 15, apply(s) { s.activeBuffs.push({ id: `wheel-cost-${Date.now()}`, label: "Board Meeting: Costs -30%", type: "costMultiplier", value: 0.7, expiresAt: Date.now() + 300000 }); } },
  { label: "5x Cashflow 2m", weight: 10, apply(s) { s.activeBuffs.push({ id: `wheel-big-${Date.now()}`, label: "Board Meeting: 5x Cashflow", type: "globalMultiplier", value: 5, expiresAt: Date.now() + 120000 }); } },
  { label: "Influence +1", weight: 5, apply(s) { s.influence += 1; logActivity(s, "Board Meeting granted 1 bonus influence!"); } },
  { label: "10x Click 1m", weight: 5, apply(s) { s.activeBuffs.push({ id: `wheel-mega-${Date.now()}`, label: "Board Meeting: 10x Deals", type: "clickMultiplier", value: 10, expiresAt: Date.now() + 60000 }); } },
];

function pickWheelSegment() {
  const totalWeight = wheelSegments.reduce((sum, s) => sum + s.weight, 0);
  let r = Math.random() * totalWeight;
  for (const seg of wheelSegments) {
    r -= seg.weight;
    if (r <= 0) return seg;
  }
  return wheelSegments[0];
}

/* ─── Challenge Runs ─── */

const challengeRuns = [
  { id: "noClick", name: "Passive Only", desc: "No manual deals allowed. Ventures must carry you.", rewardInfluence: 3, modifiers: { clickDisabled: true } },
  { id: "threeVentures", name: "Lean Operations", desc: "Only 3 venture types allowed.", rewardInfluence: 5, modifiers: { maxVentureTypes: 3 } },
  { id: "halfCashflow", name: "Recession", desc: "All cashflow is halved.", rewardInfluence: 4, modifiers: { cashflowMultiplier: 0.5 } },
  { id: "noEvents", name: "Dead Market", desc: "No market windows appear.", rewardInfluence: 6, modifiers: { eventsDisabled: true } },
  { id: "expensiveAll", name: "Inflation", desc: "Everything costs 2x more.", rewardInfluence: 4, modifiers: { inflationMultiplier: 2 } },
];

/* ─── Scale Helpers ─── */

function scaleMultiplier(base, strength) { return 1 + (base - 1) * strength; }
function scaleDiscount(base, strength) { return Math.max(0.45, 1 - (1 - base) * strength); }

function normalizeInfluenceLevels(levels) {
  const output = {};
  allInfluenceNodes.forEach(node => {
    const raw = levels && Number.isFinite(levels[node.id]) ? levels[node.id] : 0;
    output[node.id] = Math.max(0, Math.min(node.maxLevel, Math.floor(raw)));
  });
  return output;
}

function normalizeUnlockAnnouncements(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.filter(e => typeof e === "string");
}

function influenceUpgradeCost(nodeId, levels) {
  const node = influenceIndex[nodeId];
  const current = levels[nodeId] || 0;
  return Math.ceil(node.baseCost * Math.pow(node.growth, current));
}

function getInfluenceEffects(payload) {
  const levels = normalizeInfluenceLevels(payload.purchasedInfluenceUpgrades || {});
  const totalInfluence = payload.influence || 0;
  // v2: influence bonuses are ADDITIVE within the influence category
  // Base influence bonus: +1% per influence point (was +2%, reduced for balance)
  const influenceBase = totalInfluence * 0.01;
  // All passive-boosting nodes add together, then form the multiplier
  const passiveMultiplier = 1 + influenceBase + levels.networkDensity * 0.05 +
    levels.institutionalMemory * 0.04 + (levels.globalReach || 0) * 0.06;
  // Manual/click multiplier from influence (additive within influence category)
  const manualMultiplier = 1 + influenceBase + levels.convictionCapital * 0.10;
  const exitYieldMultiplier = 1 + levels.angelReputation * 0.14;
  const startupCapital = levels.dryPowder * 50;
  const ventureCostMultiplier = Math.max(0.64, 1 - levels.founderOS * 0.025);
  const upgradeCostMultiplier = Math.max(0.72, 1 - levels.knowledgeCapital * 0.03);
  const offlineRate = 0.7 + levels.remoteOperators * 0.05;
  const eventCooldownMultiplier = Math.max(0.38, 1 - levels.earlyAccess * 0.1) * (1 - levels.marketMaker * 0.15);
  const eventStrengthMultiplier = 1 + levels.favorableTerms * 0.18;
  const compoundInterestRate = (levels.compoundInterest || 0) * 0.001;
  const autoClickRate = 1 + (levels.deepBench || 0) * 0.5;
  const ipoYieldMultiplier = 1 + (levels.exitStrategy || 0) * 0.15;
  const maxOfflineHours = 8 + (levels.perpetualMotion || 0) * 4;
  const cycleBonus = 1 + (levels.quantumLeap || 0) * 0.03;


  return {
    levels, passiveMultiplier, manualMultiplier, exitYieldMultiplier,
    startupCapital, ventureCostMultiplier, upgradeCostMultiplier, offlineRate,
    eventCooldownMultiplier, eventStrengthMultiplier, compoundInterestRate,
    autoClickRate, ipoYieldMultiplier, maxOfflineHours, cycleBonus,
  };
}

function milestoneUnlocked(milestone, currentState = state) { return milestone.unlocked(currentState); }
function getUnlockedMilestones(currentState = state) { return milestones.filter(m => milestoneUnlocked(m, currentState)); }

function getMilestoneEffects(currentState = state) {
  return getUnlockedMilestones(currentState).reduce((t, m) => ({
    manualMultiplier: t.manualMultiplier * (m.effects.manualMultiplier || 1),
    passiveMultiplier: t.passiveMultiplier * (m.effects.passiveMultiplier || 1),
    ventureCostMultiplier: t.ventureCostMultiplier * (m.effects.ventureCostMultiplier || 1),
    upgradeCostMultiplier: t.upgradeCostMultiplier * (m.effects.upgradeCostMultiplier || 1),
    exitYieldMultiplier: t.exitYieldMultiplier * (m.effects.exitYieldMultiplier || 1),
    eventCooldownMultiplier: t.eventCooldownMultiplier * (m.effects.eventCooldownMultiplier || 1),
    eventStrengthMultiplier: t.eventStrengthMultiplier * (m.effects.eventStrengthMultiplier || 1),
  }), { manualMultiplier: 1, passiveMultiplier: 1, ventureCostMultiplier: 1, upgradeCostMultiplier: 1, exitYieldMultiplier: 1, eventCooldownMultiplier: 1, eventStrengthMultiplier: 1 });
}

/* ─── State ─── */

function defaultStats() {
  return {
    totalClicks: 0, totalCapitalEarned: 0, totalCapitalSpent: 0, totalVenturesBought: 0,
    totalUpgradesBought: 0, eventsCaptured: 0, unicornsCaptured: 0, maxCombo: 0,
    luckyDeals: 0, adsWatched: 0, ipoCount: 0, wheelSpins: 0, marketDepth: 0,
    dailyStreak: 0, lastDailyClaimDate: null, totalPlayTime: 0, fastestExit: Infinity,
    highestSingleClick: 0, challengesCompleted: [],
  };
}

function buildFreshState(meta = {}) {
  const normalizedLevels = normalizeInfluenceLevels(meta.purchasedInfluenceUpgrades || {});
  const influence = meta.influence || 0;
  const influenceSpent = meta.influenceSpent || 0;
  const cycle = meta.cycle || 1;
  const equity = meta.equity || 0;
  const effects = getInfluenceEffects({ influence, purchasedInfluenceUpgrades: normalizedLevels });
  const startingCapital = effects.startupCapital;
  const nextEventDelay = Math.round(22000 * effects.eventCooldownMultiplier);
  const openingLine = startingCapital > 0
    ? `Cycle opens with ${formatMoney(startingCapital)} in dry powder and a little more room to move.`
    : "Deliver your first paper. The porch counts as a deposit.";

  return {
    capital: startingCapital,
    lifetimeCapital: startingCapital,
    influence, influenceSpent, cycle, equity,
    manualDeals: 0,
    signed: 0, retained: 0, books: {}, loan: null,
    paper: meta.paper || newPaper(),
    ventures: Object.fromEntries(ventures.map(v => [v.id, 0])),
    purchasedUpgrades: [],
    purchasedInfluenceUpgrades: normalizedLevels,
    activeBuffs: [],
    pendingEventId: null,
    nextEventAt: Date.now() + nextEventDelay,
    lastUpdatedAt: Date.now(),
    activity: [{ id: makeId(), text: openingLine }],
    announcedUnlocks: [],
    unlockedAchievements: meta.unlockedAchievements || [],
    stats: { ...(meta.stats || defaultStats()) },
    buyMode: 1,
    comboCount: 0,
    lastClickAt: 0,
    clickLevel: meta.clickLevel || 0,
    adBoosts: meta.adBoosts || [],
    lastAdAt: meta.lastAdAt || 0,
    nextWheelAt: meta.nextWheelAt || Date.now(),
    darkMode: meta.darkMode || false,
    soundEnabled: meta.soundEnabled ?? false,
    activeChallenge: meta.activeChallenge || null,
    autoClickerUnlocked: meta.autoClickerUnlocked || false,
    autoClickerActive: meta.autoClickerActive || false,
  };
}

let lastStored = null;
let saveProblem = "";

function validateSave(data) {
  const number = n => Number.isFinite(n) && n >= 0;
  const count = n => number(n) && Number.isInteger(n);
  const object = x => x && typeof x === "object" && !Array.isArray(x);
  if (!object(data) || !object(data.ventures) || !number(data.capital) ||
      !number(data.lifetimeCapital) || !object(data.stats) || !count(data.cycle) || !data.cycle ||
      !ventures.every(v => count(data.ventures[v.id]) && data.ventures[v.id] <= 5000) ||
      !Object.values(data.ventures).every(count) ||
      !Array.isArray(data.purchasedUpgrades) || !data.purchasedUpgrades.every(id => Object.hasOwn(upgradeIndex,id)))
    throw Error("Invalid portfolio");
  for (const key of ["influence","influenceSpent","manualDeals","clickLevel","equity","signed","retained"]) {
    if (key in data && !count(data[key])) throw Error("Invalid count");
  }
  for (const key of ["lastUpdatedAt","nextWheelAt","nextEventAt","lastAdAt"]) {
    if (key in data && !number(data[key])) throw Error("Invalid timestamp");
  }
  for (const key of ["darkMode","soundEnabled","autoClickerActive","autoClickerUnlocked"]) {
    if (key in data && typeof data[key] !== "boolean") throw Error("Invalid preference");
  }
  for (const [key,value] of Object.entries(defaultStats())) {
    if (key === "fastestExit" && data.stats[key] === null) continue;
    if (typeof value === "number" && key in data.stats && !number(data.stats[key])) throw Error("Invalid statistics");
  }
  if (data.signed > ventures.length*2 || (data.retained || 0) > (data.signed || 0) ||
      ("buyMode" in data && ![1,10,100,"max"].includes(data.buyMode)) ||
      (data.pendingEventId != null && !Object.hasOwn(eventIndex,data.pendingEventId))) throw Error("Invalid cycle");
  if ("paper" in data) validatePaper(data.paper);
  for (const key of ["activeBuffs","adBoosts","activity","unlockedAchievements","announcedUnlocks"]) {
    if (key in data && !Array.isArray(data[key])) throw Error("Invalid list");
  }
  for (const buff of [...(data.activeBuffs || []), ...(data.adBoosts || [])]) {
    if (!object(buff) || !number(buff.expiresAt) || typeof buff.label !== "string" ||
        ["value","cashflowMult","clickMult"].some(k => k in buff && !number(buff[k]))) throw Error("Invalid bonus");
  }
  if (data.activity?.some(item => typeof item?.text !== "string")) throw Error("Invalid activity");
}

function restore(data) {
  validateSave(data);
  validateFinance(data);
  const base = buildFreshState();
  const now = Date.now();
  const s = { ...base, ...data, stats: { ...defaultStats(), ...data.stats },
    purchasedInfluenceUpgrades: normalizeInfluenceLevels(data.purchasedInfluenceUpgrades),
    activeBuffs: (data.activeBuffs || []).filter(b => b.expiresAt > now),
    adBoosts: (data.adBoosts || []).filter(b => b.expiresAt > now),
    comboCount: 0, lastClickAt: 0 };
  for (const v of pickOwnedVentures(s)) s.books[v.id] ??= getEstimatedVentureValue(v.id,s);
  for (const u of upgrades) if (hasUpgrade(s,u.id)) s.books[u.id] ??= getRegularUpgradeCost(u,s);
  if (![getCashflowPerSecond(s),getManualIncome(s),getNetWorth(s),getClickLevelCost(s.clickLevel),
        getExitYield(s)].every(Number.isFinite)) throw Error("Invalid economy");
  return s;
}

function loadState() {
  try {
    lastStored = localStorage.getItem(STORAGE_KEY);
    if (lastStored !== null) return restore(JSON.parse(lastStored));
    for (const key of ["capital-cascade-save-v5","capital-cascade-save-v4"]) {
      const old = localStorage.getItem(key);
      if (!old) continue;
      const legacy = JSON.parse(old);
      const fresh = buildFreshState();
      return restore({ ...fresh, ...legacy, ventures: { ...fresh.ventures, ...legacy.ventures },
        stats: { ...fresh.stats, fastestExit: null, ...legacy.stats } });
    }
  } catch {
    saveProblem = "Could not load progress. Automatic saves paused to protect existing data.";
  }
  return buildFreshState();
}

// Load after all constants used by restore() have initialized.

const uiState = {
  venturesExpanded: false, upgradesExpanded: false, milestonesExpanded: false,
  influenceExpanded: false, activityExpanded: false, achievementsExpanded: false,
  synergiesExpanded: false, statsVisible: false, showingWheel: false, vaultTab: "influence",
  showingWelcomeBack: false, welcomeBackData: null,
};

let lastFullRenderAt = 0;
let tickerIndex = 0;
let tickerTimer = 0;

/* ─── DOM Cache ─── */

const els = {};
function cacheEls() {
  const ids = [
    "netWorthValue", "influenceValue", "permanentBonusValueTop",
    "cycleValue", "runStageValue", "leadVentureValue", "milestoneCountValue",
    "eventDeckTopValue", "versionValue", "manualPanelNote", "eventPanelNote",
    "prestigePanelNote", "dealButton", "dealButtonValue", "manualCapitalValue",
    "marketMoodValue", "eventCard", "prestigeButton", "exitYieldValue",
    "permanentBonusValue", "availableInfluenceValue", "venturePanelNote",
    "ventureToggle", "ventureList", "upgradePanelNote", "upgradeToggle",
    "upgradeList", "influencePanelNote", "influenceToggle", "influenceTree",
    "activityPanelNote", "activityToggle", "activityLog", "ownedUpgradeReview", "milestonePanelNote",
    "milestoneToggle", "milestoneList", "activeEdgeList", "nextUnlockValue",
    "nextMilestoneValue", "nextExitValue", "startupCapitalValue", "offlineRateValue",
    "eventPoolValue", "footerVersionValue", "releaseDateValue", "saveButton",
    "resetButton", "achievementList", "achievementToggle", "achievementPanelNote",
    "achievementCount", "newsTickerText", "buyModeToggle", "comboDisplay",
    "statsPanel", "statsToggle", "darkModeToggle", "soundToggle", "exportButton",
    "importButton", "boostBar", "boostTimer", "wheelButton", "equityValue",
    "ipoButton", "ipoInfluenceDisplay", "exitResultPreview", "ipoResultPreview",
    "marketDepthValue", "autoClickToggle", "synergyList",
    "synergyToggle", "synergyPanelNote", "dailyRewardButton", "footerDailyRewardButton",
    "clickLevelInfo", "clickUpgradeBtn", "hoverTooltip",
    "activeBoostsList", "exitChamber", "ipoChamber",
  ];
  ids.forEach(id => { els[id] = document.getElementById(id); });
}

/* ─── Core Game Functions ─── */

function hasUpgrade(s, id) { return s.purchasedUpgrades.includes(id); }
function addCapital(s, amount) {
  s.capital += amount;
  s.lifetimeCapital += amount;
  s.stats.totalCapitalEarned += amount;
  if (s.loan?.defaulted) repay(s, amount / 2);
}
function spendCapital(s, amount) { s.capital -= amount; s.stats.totalCapitalSpent += amount; }
function availableInfluence(s) { return Math.max(0, s.influence - s.influenceSpent); }

function logActivity(s, text) {
  s.activity.push({ id: makeId(), text });
  if (s.activity.length > 120) s.activity = s.activity.slice(-120);
}

function uniqueById(items) {
  const seen = new Set();
  return items.filter(item => { if (!item || seen.has(item.id)) return false; seen.add(item.id); return true; });
}

/* ─── Multiplier Functions (v2: additive within category, multiplicative between) ─── */
/*
 * Categories (multiply between these):
 *  1. Upgrades (additive within: global cashflow upgrades + venture-specific upgrades)
 *  2. Influence (additive within: influence node bonuses)
 *  3. Milestones (additive within: milestone bonuses)
 *  4. Synergies (additive within: synergy bonuses)
 *  5. Temporary buffs (multiplicative — they are short-lived event/wheel buffs)
 *  6. Boost (ad boost — separate multiplier)
 */

function regularUpgradeAdditiveBonus(s, type, target) {
  // Returns the additive sum of upgrade values for this type
  return upgrades.reduce((sum, u) => {
    if (!hasUpgrade(s, u.id) || u.type !== type) return sum;
    if (u.target && u.target !== target) return sum;
    return sum + u.value;
  }, 0);
}

function regularUpgradeMultiplier(s, type, target) {
  // For types that are already multipliers (costMultiplier, eventCooldown, etc.)
  // these multiply together as before — they're few and already small
  if (type === "costMultiplier" || type === "eventCooldownMultiplier" || type === "eventStrengthMultiplier" || type === "exitYieldMultiplier") {
    return upgrades.reduce((m, u) => {
      if (!hasUpgrade(s, u.id) || u.type !== type) return m;
      if (u.target && u.target !== target) return m;
      return m * u.value;
    }, 1);
  }
  // For globalMultiplier and clickMultiplier: return (1 + sum of additive bonuses)
  return 1 + regularUpgradeAdditiveBonus(s, type, target);
}

function clickUpgradeCashflowBonus(s) {
  // Sum of bonusCashflow from click upgrades that also boost cashflow
  return upgrades.reduce((sum, u) => {
    if (!hasUpgrade(s, u.id) || !u.bonusCashflow) return sum;
    return sum + u.bonusCashflow;
  }, 0);
}

function activeBuffMultiplier(s, type, target) {
  // Temporary buffs remain multiplicative — they are short-lived
  return s.activeBuffs.reduce((m, b) => {
    if (b.type !== type) return m;
    if (b.target && b.target !== target) return m;
    return m * b.value;
  }, 1);
}

function getBoostMultiplier(s) {
  if (!s.adBoosts || s.adBoosts.length === 0) return { cashflow: 1, click: 1 };
  const now = Date.now();
  let cashflow = 1, click = 1;
  for (const boost of s.adBoosts) {
    if (now < boost.expiresAt) {
      cashflow *= boost.cashflowMult || 1;
      click *= boost.clickMult || 1;
    }
  }
  return { cashflow, click };
}

function getChallengeMultipliers(s) {
  if (!s.activeChallenge) return { cashflow: 1, cost: 1, clickEnabled: true, eventsEnabled: true, maxVentureTypes: 999 };
  const ch = challengeRuns.find(c => c.id === s.activeChallenge);
  if (!ch) return { cashflow: 1, cost: 1, clickEnabled: true, eventsEnabled: true, maxVentureTypes: 999 };
  return {
    cashflow: ch.modifiers.cashflowMultiplier || 1,
    cost: ch.modifiers.inflationMultiplier || 1,
    clickEnabled: !ch.modifiers.clickDisabled,
    eventsEnabled: !ch.modifiers.eventsDisabled,
    maxVentureTypes: ch.modifiers.maxVentureTypes || 999,
  };
}

function getRegularUpgradeCost(upgrade, s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  const ch = getChallengeMultipliers(s);
  return upgrade.cost * effects.upgradeCostMultiplier * me.upgradeCostMultiplier * ch.cost;
}

function getManualIncome(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  const cycleBonus = effects.cycleBonus > 1 ? Math.pow(effects.cycleBonus, s.cycle - 1) : 1;
  const boost = getBoostMultiplier(s);
  // Click base scales with click level (separate economy)
  const clickBase = getClickBase(s);
  // Categories multiply together: upgrades × influence × milestones × buffs × boost × cycle
  return (1 + 0.02 * (s.paper.stamps || 0)) * assignmentRate(s, true) * clickBase *
    regularUpgradeMultiplier(s, "clickMultiplier") *  // upgrade category
    effects.manualMultiplier *                         // influence category
    me.manualMultiplier *                              // milestone category
    activeBuffMultiplier(s, "clickMultiplier") *       // temp buff category
    boost.click * cycleBonus;
}

/* ─── Click Economy (separate from cashflow) ─── */
/*
 * Click Level is bought with capital. Each level increases base click value.
 * Cost scales exponentially. This gives clicks their own progression path.
 */
const CLICK_LEVEL_BASE_COST = 10;
const CLICK_LEVEL_GROWTH = 1.45;
const CLICK_BASE_VALUE = 1;  // $1 at level 0
const CLICK_LEVEL_SCALING = 0.65; // each level adds 65% of base

function getClickLevelCost(level) {
  return Math.ceil(CLICK_LEVEL_BASE_COST * Math.pow(CLICK_LEVEL_GROWTH, level));
}

function getClickBase(s = state) {
  const level = s.clickLevel || 0;
  return CLICK_BASE_VALUE * (1 + level * CLICK_LEVEL_SCALING);
}

function getClickLevelBulkCost(amount, s = state) {
  let total = 0;
  const startLevel = s.clickLevel || 0;
  for (let i = 0; i < amount; i++) total += getClickLevelCost(startLevel + i);
  return total;
}

function getMaxClickLevelsBuyable(s = state) {
  let count = 0;
  let totalCost = 0;
  const startLevel = s.clickLevel || 0;
  while (count < 1000) {
    const cost = getClickLevelCost(startLevel + count);
    if (totalCost + cost > s.capital) break;
    totalCost += cost;
    count++;
  }
  return Math.max(1, count);
}

function buyClickLevel() {
  const bought = state.buyMode === "max" ? getMaxClickLevelsBuyable(state) : state.buyMode;
  const cost = getClickLevelBulkCost(bought);
  if (state.capital < cost) return;
  spendCapital(state, cost);
  recordCost(state,"kit",cost);
  state.clickLevel += bought;
  report(state, "levels", bought);
  logActivity(state, bought === 1
    ? `Click power upgraded to level ${state.clickLevel}.`
    : `Click power upgraded +${bought} to level ${state.clickLevel}.`);
  AudioEngine.purchaseSound();
  render(true);
}

function getEventStrengthMultiplier(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  return effects.eventStrengthMultiplier * me.eventStrengthMultiplier * regularUpgradeMultiplier(s, "eventStrengthMultiplier");
}

function getEventCooldownMultiplier(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  return effects.eventCooldownMultiplier * me.eventCooldownMultiplier * regularUpgradeMultiplier(s, "eventCooldownMultiplier");
}

function getCostMultiplier(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  const ch = getChallengeMultipliers(s);
  return effects.ventureCostMultiplier * me.ventureCostMultiplier *
    regularUpgradeMultiplier(s, "costMultiplier") *
    activeBuffMultiplier(s, "costMultiplier") * ch.cost;
}

// The first N units bought each cycle qualify for Hostile Takeover.
function getVentureCost(ventureId, s = state, amountOverride = null) {
  const v = ventureIndex[ventureId];
  const owned = amountOverride ?? s.ventures[ventureId];
  const index = Object.values(s.ventures).reduce((sum,n) => sum+n, 0) + owned - s.ventures[ventureId];
  const discount = index < (s.purchasedInfluenceUpgrades.hostileTakeover || 0) ? 0.5 : 1;
  // The first cash reward covers a second route, including in bulk quotes.
  const list = ventureId === "freelanceDesk" && owned === 1 ? 12 : v.baseCost * Math.pow(v.growth, owned);
  return list * getCostMultiplier(s) * discount;
}

function getVentureBulkCost(ventureId, amount, s = state) {
  let total = 0;
  const owned = s.ventures[ventureId];
  for (let i = 0; i < amount; i++) {
    total += getVentureCost(ventureId, s, owned + i);
  }
  return total;
}

function getVentureUnitIncome(ventureId, s = state) {
  const v = ventureIndex[ventureId];
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  const ch = getChallengeMultipliers(s);
  const boost = getBoostMultiplier(s);
  const cycleBonus = effects.cycleBonus > 1 ? Math.pow(effects.cycleBonus, s.cycle - 1) : 1;
  // Click upgrades that also boost cashflow (additive, added to upgrade category)
  const clickCashflowBonus = clickUpgradeCashflowBonus(s);
  // Upgrade category: global upgrades + venture-specific upgrades + click crossover (additive within)
  const upgradeCategory = (1 + regularUpgradeAdditiveBonus(s, "globalMultiplier") +
    regularUpgradeAdditiveBonus(s, "ventureMultiplier", ventureId) + clickCashflowBonus);
  // Influence category (already computed as a multiplier)
  const influenceCategory = effects.passiveMultiplier;
  // Milestone category
  const milestoneCategory = me.passiveMultiplier;
  // Synergy category
  const synergyCategory = getSynergyMultiplier(ventureId, s);
  // Temp buffs (multiplicative — short-lived)
  const buffCategory = activeBuffMultiplier(s, "globalMultiplier") *
    activeBuffMultiplier(s, "ventureMultiplier", ventureId);

  const portfolio = (1 + s.retained * 0.10) * (1 + s.paper.printed.length * 0.02);
  const seat = ventures.indexOf(v) < (s.purchasedInfluenceUpgrades.boardSeat || 0) ? 10 : 1;
  return v.baseIncome * portfolio * seat * assignmentRate(s, false) *
    scaleAt(s.ventures[ventureId]) * getMarketDepthMultiplier(s) * upgradeCategory * influenceCategory * milestoneCategory *
    synergyCategory * buffCategory * boost.cashflow * ch.cashflow * cycleBonus;
}

function getVentureIncome(ventureId, s = state) {
  return s.ventures[ventureId] * getVentureUnitIncome(ventureId, s);
}

function getStructuralCostMultiplier(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  return effects.ventureCostMultiplier * me.ventureCostMultiplier * regularUpgradeMultiplier(s, "costMultiplier");
}

function getEstimatedVentureValue(ventureId, s = state) {
  const v = ventureIndex[ventureId];
  const owned = s.ventures[ventureId];
  const multiplier = getStructuralCostMultiplier(s);
  let total = 0;
  for (let i = 0; i < owned; i++) total += v.baseCost * Math.pow(v.growth, i) * multiplier;
  return total;
}

function getNetWorth(s = state) {
  return s.capital + assetRows(s).reduce((total,[,value]) => total + value,0) - outstanding(s);
}

function getCashflowPerSecond(s = state) {
  return ventures.reduce((sum, v) => sum + getVentureIncome(v.id, s), 0);
}

function getExitYield(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  // v2: tuned for new economy — first exit at ~$50K lifetime capital yields ~3-5 influence
  const raw = Math.floor(Math.sqrt(Math.max(0, s.lifetimeCapital) / 3000) *
    effects.exitYieldMultiplier * me.exitYieldMultiplier *
    regularUpgradeMultiplier(s, "exitYieldMultiplier"));
  return Math.max(0, raw);
}

function getIPOYield(s = state) {
  if (s.influence < 500) return 0;
  const effects = getInfluenceEffects(s);
  return Math.floor(Math.sqrt(s.influence / 100) * effects.ipoYieldMultiplier);
}

function ventureUnlocked(v, s = state) { return s.lifetimeCapital >= v.unlockAtLifetime; }
function upgradeUnlocked(u, s = state) {
  if (s.lifetimeCapital < u.unlockAtLifetime) return false;
  if (u.target && u.targetOwned) return s.ventures[u.target] >= u.targetOwned;
  return true;
}
function eventUnlocked(e, s = state) { return s.lifetimeCapital >= e.unlockAtLifetime; }
function eligibleEvents(s = state) { return events.filter(e => eventUnlocked(e, s)); }

function pickOwnedVentures(s) { return ventures.filter(v => s.ventures[v.id] > 0); }
function pickFeaturedVenture(s) {
  const owned = pickOwnedVentures(s);
  if (owned.length === 0) return null;
  return owned.map(v => ({ ...v, income: getVentureIncome(v.id, s) })).sort((a, b) => b.income - a.income)[0];
}

function getRunStage(s = state) {
  let label = runStages[0].label;
  runStages.forEach(stage => { if (s.lifetimeCapital >= stage.threshold) label = stage.label; });
  return label;
}

function getMarketMood(s = state) {
  const cf = getCashflowPerSecond(s);
  if (s.pendingEventId) return "Window open";
  if (cf > 200000000) return "Everyone routes through you";
  if (cf > 20000000) return "Institutional frenzy";
  if (cf > 2000000) return "Aggressive appetite";
  if (cf > 150000) return "Expansion mode";
  if (cf > 10000) return "Convincing traction";
  if (cf > 200) return "Measured optimism";
  return "Searching for signal";
}

/* ─── Combo System ─── */

function getComboMultiplier(comboCount) {
  if (comboCount >= 51) return 5;
  if (comboCount >= 31) return 3;
  if (comboCount >= 16) return 2;
  if (comboCount >= 6) return 1.5;
  return 1;
}

function getComboLabel(comboCount) {
  if (comboCount >= 51) return "LEGENDARY CLOSER";
  if (comboCount >= 31) return "DEAL MACHINE";
  if (comboCount >= 16) return "HOT STREAK";
  if (comboCount >= 6) return "WARMING UP";
  return "";
}

/* ─── Market Depth (Endless Scaling) ─── */

function getMarketDepthRequirement(level) {
  return 1e13 * Math.pow(10, level);
}

function getMarketDepthMultiplier(s = state) {
  return 1 + s.stats.marketDepth * 0.01;
}

function checkMarketDepth(s) {
  const next = getMarketDepthRequirement(s.stats.marketDepth);
  if (s.lifetimeCapital >= next) {
    s.stats.marketDepth++;
    logActivity(s, `Market Depth ${s.stats.marketDepth} reached! All multipliers +1%.`);
    AudioEngine.achievementSound();
    return true;
  }
  return false;
}

/* ─── Info Functions ─── */

function getLockedUpgradeLabel(u, s = state) {
  if (s.lifetimeCapital < u.unlockAtLifetime) return `Unlocks at ${formatMoney(u.unlockAtLifetime)} earned this cycle`;
  if (u.target && s.ventures[u.target] < (u.targetOwned || 0)) return `Requires ${ventureIndex[u.target].name} x${u.targetOwned}`;
  return "Unavailable";
}

function getNextLockedVenture(s = state) { return ventures.find(v => !ventureUnlocked(v, s)) || null; }
function getNextLockedEvent(s = state) { return events.find(e => !eventUnlocked(e, s)) || null; }

function getNextUpgradeTarget(s = state) {
  const actionable = upgrades
    .filter(u => !hasUpgrade(s, u.id) && upgradeUnlocked(u, s))
    .sort((a, b) => getRegularUpgradeCost(a, s) - getRegularUpgradeCost(b, s));
  if (actionable.length > 0) {
    return { upgrade: actionable[0], status: s.capital >= getRegularUpgradeCost(actionable[0], s) ? "Ready now" : "Next buy",
      reason: s.capital >= getRegularUpgradeCost(actionable[0], s) ? "Affordable with current capital" : "Unlocked and waiting on capital" };
  }
  const thresholdLocked = upgrades
    .filter(u => !hasUpgrade(s, u.id) && s.lifetimeCapital < u.unlockAtLifetime)
    .sort((a, b) => a.unlockAtLifetime - b.unlockAtLifetime);
  if (thresholdLocked.length > 0) return { upgrade: thresholdLocked[0], status: "Tracking", reason: getLockedUpgradeLabel(thresholdLocked[0], s) };
  const reqBlocked = upgrades.find(u => !hasUpgrade(s, u.id) && s.lifetimeCapital >= u.unlockAtLifetime && u.target && s.ventures[u.target] < (u.targetOwned || 0));
  if (reqBlocked) return { upgrade: reqBlocked, status: "Tracking", reason: getLockedUpgradeLabel(reqBlocked, s) };
  return null;
}

function getNextMilestoneTarget(s = state) { return milestones.find(m => !milestoneUnlocked(m, s)) || null; }

function getFocusedVentureSet(s = state) {
  const unlocked = ventures.filter(v => ventureUnlocked(v, s));
  const visible = unlocked.slice(-3);
  const nextLocked = getNextLockedVenture(s);
  if (nextLocked) visible.push(nextLocked);
  return uniqueById(visible);
}

function getFocusedUpgradeSet(s = state) {
  const unlocked = upgrades.filter(u => !hasUpgrade(s, u.id) && upgradeUnlocked(u, s));
  const nextTarget = getNextUpgradeTarget(s);
  return uniqueById([...unlocked, nextTarget && nextTarget.upgrade].filter(Boolean));
}

function getFocusedMilestoneSet(s = state) {
  const live = milestones.filter(m => milestoneUnlocked(m, s)).slice(-1);
  const next = getNextMilestoneTarget(s);
  return uniqueById([...live, next].filter(Boolean));
}

function getFocusedInfluenceNodes(s = state) {
  const levels = normalizeInfluenceLevels(s.purchasedInfluenceUpgrades);
  const avail = availableInfluence(s);
  const nodeSet = s.equity > 0 ? allInfluenceNodes : influenceNodes;
  const invested = nodeSet.filter(n => levels[n.id] > 0).sort((a, b) => levels[b.id] - levels[a.id]);
  const actionable = nodeSet.filter(n => levels[n.id] < n.maxLevel).sort((a, b) => {
    const ca = influenceUpgradeCost(a.id, levels), cb = influenceUpgradeCost(b.id, levels);
    const aa = avail >= ca ? 0 : 1, ab = avail >= cb ? 0 : 1;
    if (aa !== ab) return aa - ab;
    return ca - cb;
  });
  return uniqueById([...invested.slice(0, 2), ...actionable.slice(0, 1)]);
}

function getNextUnlock(s = state) {
  const candidates = [];
  ventures.forEach(v => { if (!ventureUnlocked(v, s)) candidates.push({ type: "venture", name: v.name, threshold: v.unlockAtLifetime }); });
  upgrades.forEach(u => { if (!hasUpgrade(s, u.id) && s.lifetimeCapital < u.unlockAtLifetime) candidates.push({ type: "upgrade", name: u.name, threshold: u.unlockAtLifetime }); });
  events.forEach(e => { if (!eventUnlocked(e, s)) candidates.push({ type: "window", name: e.name, threshold: e.unlockAtLifetime }); });
  if (candidates.length > 0) { const next = candidates.sort((a, b) => a.threshold - b.threshold)[0]; return `Next ${next.type}: ${next.name} at ${formatMoney(next.threshold)} earned this cycle`; }
  return "All current content is online. Push for a larger exit.";
}

function getNextMilestone(s = state) {
  const next = milestones.find(m => !milestoneUnlocked(m, s));
  if (!next) return "Every milestone is online. You are running the full board.";
  return `${next.name}: ${next.progress(s)}`;
}

function getNextExitTarget(s = state) {
  const effects = getInfluenceEffects(s);
  const me = getMilestoneEffects(s);
  const exitMult = effects.exitYieldMultiplier * me.exitYieldMultiplier * regularUpgradeMultiplier(s, "exitYieldMultiplier");
  const current = getExitYield(s);
  const next = current + 1;
  const needed = Math.pow(next / Math.max(exitMult, 0.0001), 2) * 3000;
  const gap = Math.max(0, needed - s.lifetimeCapital);
  if (gap <= 0) return `${next} influence is already in range.`;
  return `${formatMoney(gap)} more earnings for ${next} influence`;
}

function activeEdgeLabels(s = state) {
  const now = Date.now();
  const labels = [];
  if (s.pendingEventId) { const p = eventIndex[s.pendingEventId]; if (p) labels.push(`Window open: ${p.name}`); }
  s.activeBuffs.forEach(b => { const rem = Math.max(0, Math.ceil((b.expiresAt - now) / 1000)); labels.push(`${b.label} • ${rem}s`); });
  if (s.adBoosts) s.adBoosts.filter(b => b.expiresAt > now).forEach(b => {
    const rem = Math.ceil((b.expiresAt - now) / 1000);
    labels.push(`${b.label} • ${rem}s`);
  });
  if (labels.length === 0) return ["No active edge. Wait for the next market window."];
  return labels;
}

/* ─── Persistence ─── */

function saveStatus(message) {
  const el = document.getElementById("saveStatus");
  labelText(el, message);
  el.hidden = !message;
}

function persistState(candidate = state, importing = false) {
  try {
    if (saveProblem && !importing) return false;
    if (localStorage.getItem(STORAGE_KEY) !== lastStored) {
      saveProblem = "Another tab saved a run. Export this one or reload to continue.";
      saveStatus(saveProblem);
      return false;
    }
    const raw = JSON.stringify({ ...candidate, lastUpdatedAt: Date.now() });
    if (importing && lastStored !== null) localStorage.setItem(STORAGE_KEY + "-before-import", lastStored);
    localStorage.setItem(STORAGE_KEY, raw);
    lastStored = raw;
    saveProblem = "";
    saveStatus("");
    return true;
  } catch {
    saveStatus("Storage unavailable. Export your run before leaving.");
    return false;
  }
}

function encodeSave(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeSave(code) {
  if (code.startsWith("{")) return restore(JSON.parse(code));
  const raw = atob(code);
  let json;
  try {
    json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
  } catch { json = raw; } // v2.1 Latin-1 exports
  return restore(JSON.parse(json));
}

function openDialog(modal) {
  modal.setAttribute("aria-label", modal.querySelector("h2").textContent);
  modal.addEventListener("cancel", () => {
    if (modal.id === "statsModal") uiState.statsVisible = false;
    modal.remove();
  });
  document.body.appendChild(modal);
  modal.showModal();
}

function removeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.remove();
}

function showSaveCodeModal({
  title,
  subtitle,
  value = "",
  readOnly = false,
  confirmLabel = "Close",
  confirmClass = "secondary-button",
  onConfirm = null,
  extraActionLabel = null,
  onExtraAction = null,
}) {
  removeModal("saveCodeModal");
  const modal = document.createElement("dialog");
  modal.id = "saveCodeModal";
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-content save-code-modal">
      <h2>${escapeHtml(title)}</h2>
      <p class="prestige-modal-subtitle">${escapeHtml(subtitle)}</p>
      <p id="codeNotice" role="alert"></p><textarea aria-label="Save code" id="saveCodeTextarea" class="save-code-textarea" spellcheck="false" ${readOnly ? "readonly" : ""}>${escapeHtml(value)}</textarea>
      <div class="save-code-actions">
        <button class="ghost-button" id="saveCodeCancel">Cancel</button>
        ${extraActionLabel ? `<button class="ghost-button" id="saveCodeExtra">${escapeHtml(extraActionLabel)}</button>` : ""}
        <button class="${confirmClass}" id="saveCodeConfirm">${escapeHtml(confirmLabel)}</button>
      </div>
    </div>
  `;
  openDialog(modal);

  const textarea = document.getElementById("saveCodeTextarea");
  if (textarea) {
    textarea.focus();
    textarea.select();
  }

  const close = () => removeModal("saveCodeModal");
  modal.addEventListener("click", event => {
    if (event.target === modal) close();
  });
  document.getElementById("saveCodeCancel").addEventListener("click", close);
  if (extraActionLabel && onExtraAction) {
    document.getElementById("saveCodeExtra").addEventListener("click", () => onExtraAction(textarea?.value ?? ""));
  }
  document.getElementById("saveCodeConfirm").addEventListener("click", () => {
    const nextValue = textarea?.value ?? "";
    if (onConfirm) onConfirm(nextValue);
    else close();
  });
}

function exportSave() {
  const encoded = encodeSave({ ...state, lastUpdatedAt: Date.now() });
  showSaveCodeModal({
    title: "Export Save",
    subtitle: "Copy this code to move your run between browsers or devices.",
    value: encoded,
    readOnly: true,
    confirmLabel: "Close",
    extraActionLabel: "Copy Code",
    onExtraAction(code) {
      if (!navigator.clipboard) return showToast("Select the code and copy it manually.");
      navigator.clipboard.writeText(code).then(() => {
        logActivity(state, "Save exported to clipboard.");
        showToast("Save copied to clipboard!");
      }).catch(() => {
        showToast("Copy failed. Select the code manually.");
      });
    },
  });
}

function importSave() {
  showSaveCodeModal({
    title: "Import Save",
    subtitle: "Paste a save code below. The current run will be replaced.",
    value: "",
    readOnly: false,
    confirmLabel: "Import Save",
    confirmClass: "secondary-button",
    onConfirm(code) {
      const trimmed = code.trim();
      if (!trimmed) return;
      try {
        const restored = decodeSave(trimmed);
        // An import resumes at the exported balance, without counting the
        // transfer time as an uncapped active tick.
        restored.lastUpdatedAt = Date.now();
        if (!persistState(restored, true)) {
          labelText(document.getElementById("codeNotice"), "Save unavailable. Your current game is unchanged.");
          return;
        }
        state = restored;
        issue = Math.floor((state.paper.current ?? 0) / 2);
        document.getElementById("audit").open = false;
        autoClickAccumulator = 0;
        logActivity(state, "Save imported.");
        applyDarkMode();
        AudioEngine.muted = !state.soundEnabled;
        render(true);
        removeModal("saveCodeModal");
        showToast("Save imported successfully!");
      } catch {
        labelText(document.getElementById("codeNotice"), "Invalid save code. Your current game is unchanged.");
      }
    },
  });
}

/* One in-flow message under net worth. Never cover a purchase. */
let messageUntil = 0;
function showToast(message,duration=3000) {
  messageUntil = Date.now()+duration;
  labelText(element("feedback"),message);
  element("feedback").hidden = false;
}

function showAchievementPopup(name) {
  if (Date.now() >= messageUntil) showToast("★ " + name);
}

/* ─── Achievement Checking ─── */

function checkAchievements() {
  const earned = achievements.filter(a => !state.unlockedAchievements.includes(a.id) && a.check(state));
  if (!earned.length) return 0;
  state.unlockedAchievements.push(...earned.map(a => a.id));
  if (state.signed < 2) return earned.length;
  if (earned.length === 1) showAchievementPopup(earned[0].name, earned[0].desc);
  else showAchievementPopup(`${earned.length} achievements`, "View your new trophies in the Vault.");
  AudioEngine.achievementSound();
  return earned.length;
}

/* ─── Announcements ─── */

function announceUnlocks() {
  const unlockedNow = [];
  ventures.forEach(v => {
    const marker = `venture:${v.id}`;
    if (ventureUnlocked(v, state) && !state.announcedUnlocks.includes(marker)) {
      state.announcedUnlocks.push(marker);
      if (v.unlockAtLifetime > 0) unlockedNow.push(`${v.name} is now live.`);
    }
  });
  upgrades.forEach(u => {
    const marker = `upgrade:${u.id}`;
    if (upgradeUnlocked(u, state) && !state.announcedUnlocks.includes(marker)) {
      state.announcedUnlocks.push(marker);
      unlockedNow.push(`${u.name} entered the market.`);
    }
  });
  events.forEach(e => {
    const marker = `event:${e.id}`;
    if (eventUnlocked(e, state) && !state.announcedUnlocks.includes(marker)) {
      state.announcedUnlocks.push(marker);
      if (e.unlockAtLifetime > 0) unlockedNow.push(`${e.name} joined the event deck.`);
    }
  });
  milestones.forEach(m => {
    const marker = `milestone:${m.id}`;
    if (milestoneUnlocked(m, state) && !state.announcedUnlocks.includes(marker)) {
      state.announcedUnlocks.push(marker);
      unlockedNow.push(`Milestone online: ${m.name}.`);
      screenShake(3, 150);
    }
  });
  unlockedNow.forEach(msg => logActivity(state, msg));
}

/* ─── Game Tick Functions ─── */

function cleanExpiredBuffs(now) {
  const before = state.activeBuffs.length;
  state.activeBuffs = state.activeBuffs.filter(b => b.expiresAt > now);
  if (before !== state.activeBuffs.length) logActivity(state, "A temporary edge expired.");
}

function maybeSpawnEvent(now) {
  if (!pickOwnedVentures(state).length) return;
  if (state.pendingEventId) return;
  if (now < state.nextEventAt) return;
  const ch = getChallengeMultipliers(state);
  if (!ch.eventsEnabled) return;
  const pool = eligibleEvents(state);
  if (pool.length === 0) return;
  // 1% chance for Unicorn Round if eligible
  const unicorn = events.find(e => e.id === "unicornRound");
  if (unicorn && eventUnlocked(unicorn, state) && Math.random() < 0.01) {
    state.pendingEventId = "unicornRound";
    logActivity(state, "A UNICORN ROUND has appeared!");
    AudioEngine.eventSound();
    screenShake(6, 300);
    return;
  }
  const regularPool = pool.filter(e => e.id !== "unicornRound");
  if (regularPool.length === 0) return;
  const event = regularPool[Math.floor(Math.random() * regularPool.length)];
  state.pendingEventId = event.id;
  logActivity(state, `A market window opened: ${event.name}.`);
  AudioEngine.eventSound();
}

function spawnFloatingGain(x, y, text, extraClass = "") {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const el = document.createElement("div");
  el.className = `floating-gain ${extraClass}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  labelText(el, text);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

/* ─── Actions ─── */

// A 4% share of one second of production keeps hands-on play relevant.
function dealValue(s, multiplier) {
  return (getManualIncome(s) * getMarketDepthMultiplier(s) + getCashflowPerSecond(s) * 0.04) * multiplier;
}

function closeDeal(event) {
  const before = state.announcedUnlocks.length;
  const logBefore = state.activity.at(-1);
  const ch = getChallengeMultipliers(state);
  if (!ch.clickEnabled) { showToast("Deliveries disabled in this challenge!"); return; }

  const now = Date.now();
  // Combo logic
  if (now - state.lastClickAt < COMBO_WINDOW_MS) {
    state.comboCount++;
  } else {
    state.comboCount = 1;
  }
  state.lastClickAt = now;
  if (state.comboCount > state.stats.maxCombo) state.stats.maxCombo = state.comboCount;

  const comboMult = getComboMultiplier(state.comboCount);

  const income = dealValue(state, comboMult);
  addCapital(state, income);
  state.manualDeals += 1;
  report(state, "deals");
  if (state.comboCount >= 6) report(state, "hot");
  state.stats.totalClicks += 1;
  if (income > state.stats.highestSingleClick) state.stats.highestSingleClick = income;

  animateDelivery();
  const rect = els.dealButton.getBoundingClientRect();
  const x = event && event.detail && Number.isFinite(event.clientX) ? event.clientX : rect.left + rect.width / 2;
  const y = event && event.detail && Number.isFinite(event.clientY) ? event.clientY : rect.top + rect.height / 2;
  spawnFloatingGain(x, y, `+${formatMoney(income)}`);
  spawnParticles(x, y, 6, "#b98a2e");
  // Lucky deal check
  if (Math.random() < LUCKY_DEAL_CHANCE) {
    const luckyAmount = Math.max(getCashflowPerSecond(state) * 10, income * 5, 5);
    addCapital(state, luckyAmount);
    state.stats.luckyDeals++;
    spawnFloatingGain(x - 30, y - 30, `LUCKY! +${formatMoney(luckyAmount)}`, "floating-gain-lucky");
    spawnParticles(x, y, 12, "#FFD700");
    screenShake(3, 150);
    logActivity(state, `Tip from a reader! Bonus ${formatMoney(luckyAmount)} dropped.`);
  }

  if (state.manualDeals === 1) logActivity(state, "First delivery! That’s one way to make the front page.");
  else if (state.manualDeals === 25) logActivity(state, "25 deliveries. You’re outstanding in your field. Please get off the lawn.");

  announceUnlocks();
  checkMarketDepth(state);
  if (logBefore !== state.activity.at(-1)) renderActivity();
  render(before !== state.announcedUnlocks.length);
}

function buyVenture(ventureId, mode = state.buyMode) {
  const v = ventureIndex[ventureId];
  if (!ventureUnlocked(v, state)) return;
  const bought = mode === "max" ? getMaxBuyable(ventureId) : mode;
  const cost = getVentureBulkCost(ventureId, bought);
  if (state.capital < cost) return;
  spendCapital(state, cost);
  recordCost(state,ventureId,cost);
  state.ventures[ventureId] += bought;
  state.stats.totalVenturesBought += bought;
  report(state, "units", bought);
  report(state, ventureId, bought);
  logActivity(state, `Expanded ${v.name} x${bought}.`);
  AudioEngine.purchaseSound();

  // Venture quantity milestones
  const owned = state.ventures[ventureId];
  if (scaleAt(owned) > scaleAt(owned-bought)) {
    showToast(`${v.name} ×${owned} · output now ×${scaleAt(owned)}`);
    screenShake(3, 150);
  }

  announceUnlocks();
  checkMarketDepth(state);
  render(true);
}

function getMaxBuyable(ventureId) {
  let count = 0;
  let totalCost = 0;
  const owned = state.ventures[ventureId];
  while (count < 1000) {
    const cost = getVentureCost(ventureId, state, owned + count);
    if (totalCost + cost > state.capital) break;
    totalCost += cost;
    count++;
  }
  return Math.max(1, count);
}

function buyUpgrade(upgradeId) {
  const u = upgradeIndex[upgradeId];
  if (!upgradeUnlocked(u, state) || hasUpgrade(state, upgradeId)) return;
  const cost = getRegularUpgradeCost(u, state);
  if (state.capital < cost) return;
  spendCapital(state, cost);
  recordCost(state,upgradeId,cost);
  state.purchasedUpgrades.push(upgradeId);
  state.stats.totalUpgradesBought++;
  report(state, "tech");
  logActivity(state, `Unlocked ${u.name}.`);
  AudioEngine.purchaseSound();
  render(true);
}

function buyInfluenceUpgrade(nodeId) {
  const levels = normalizeInfluenceLevels(state.purchasedInfluenceUpgrades);
  const node = influenceIndex[nodeId];
  const currentLevel = levels[nodeId];
  if (currentLevel >= node.maxLevel) return;
  const cost = influenceUpgradeCost(nodeId, levels);
  if (availableInfluence(state) < cost) return;
  levels[nodeId] = currentLevel + 1;
  state.purchasedInfluenceUpgrades = levels;
  state.influenceSpent += cost;
  logActivity(state, `Influence allocated to ${node.name}.`);
  AudioEngine.purchaseSound();

  // Check if auto-clicker unlock
  if (nodeId === "deepBench" && !state.autoClickerUnlocked) {
    state.autoClickerUnlocked = true;
    state.autoClickerActive = true;
    logActivity(state, "Auto-clicker unlocked! Papers now deliver themselves.");
    showToast("Auto-clicker unlocked!");
  }

  render(true);
}

function claimEvent() {
  if (!pickOwnedVentures(state).length) return;
  if (!state.pendingEventId) return;
  const event = eventIndex[state.pendingEventId];
  const strength = getEventStrengthMultiplier(state);
  event.apply(state, strength);
  state.stats.eventsCaptured++;
  report(state, "events");
  if (state.pendingEventId === "unicornRound") state.stats.unicornsCaptured++;
  state.pendingEventId = null;
  state.nextEventAt = Date.now() + event.cooldown * 1000 * getEventCooldownMultiplier(state);
  logActivity(state, `${event.name} activated.`);
  AudioEngine.eventSound();
  screenShake(4, 200);
  render(true);
}

function showPrestigeModal({ title, subtitle, lines, confirmLabel, confirmClass, onConfirm }) {
  const modal = document.createElement("dialog");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-content prestige-modal">
      <h2>${title}</h2>
      <p class="prestige-modal-subtitle">${subtitle}</p>
      <div class="prestige-modal-lines">
        ${lines.map(l => `<p>${l}</p>`).join("")}
      </div>
      <div class="prestige-modal-actions">
        <button class="ghost-button" id="prestigeCancel">Cancel</button>
        <button class="${confirmClass}" id="prestigeConfirm">${confirmLabel}</button>
      </div>
    </div>
  `;
  openDialog(modal);
  document.getElementById("prestigeCancel").addEventListener("click", () => modal.remove());
  document.getElementById("prestigeConfirm").addEventListener("click", () => { modal.remove(); onConfirm(); });
}

function showPrestigeResultModal({ title, amount, amountLabel, details, buttonLabel }) {
  const modal = document.createElement("dialog");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-content prestige-result-modal">
      <div class="prestige-result-icon">★</div>
      <h2>${title}</h2>
      <div class="prestige-result-amount">${amount}</div>
      <p class="prestige-result-label">${amountLabel}</p>
      <div class="prestige-result-details">
        ${details.map(d => `<p>${d}</p>`).join("")}
      </div>
      <button class="secondary-button" id="prestigeResultOk" style="width:100%;margin-top:16px">${buttonLabel}</button>
    </div>
  `;
  openDialog(modal);
  document.getElementById("prestigeResultOk").addEventListener("click", () => modal.remove());
}

function closeStatsModal() {
  uiState.statsVisible = false;
  removeModal("statsModal");
}

function executeExit() {
  if (state.loan) return;
  const yieldNow = getExitYield(state);
  if (yieldNow < 1) return;
  const newTotal = state.influence + yieldNow;
  const newCycle = state.cycle + 1;

  showPrestigeModal({
    title: "Execute Exit?",
    subtitle: `Cash out this run for +${yieldNow} influence`,
    lines: [
      `<strong style="color:var(--warning)">You will lose:</strong> All capital (${formatMoney(state.capital)}), all ventures, all upgrades, active buffs`,
      `<strong style="color:var(--brand)">You will keep:</strong> ${newTotal} total influence (was ${state.influence}), influence tree levels, achievements, stats`,
      `<strong>Next cycle:</strong> Cycle ${newCycle} begins with influence-powered bonuses active from the start`,
    ],
    confirmLabel: `Exit for +${yieldNow} Influence`,
    confirmClass: "secondary-button",
    onConfirm() {
      const nextState = buildFreshState({
        influence: newTotal,
        influenceSpent: state.influenceSpent,
        purchasedInfluenceUpgrades: state.purchasedInfluenceUpgrades,
        cycle: newCycle,
        equity: state.equity,
        paper: state.paper,
        unlockedAchievements: state.unlockedAchievements,
        stats: { ...state.stats },
        adBoosts: state.adBoosts,
        lastAdAt: state.lastAdAt,
        nextWheelAt: state.nextWheelAt,
        darkMode: state.darkMode,
        soundEnabled: state.soundEnabled,
        autoClickerUnlocked: state.autoClickerUnlocked,
        autoClickerActive: state.autoClickerActive,
      });
      // Click level resets on exit (part of the economy reset)
      nextState.clickLevel = 0;
      nextState.activity = [{ id: makeId(), text: `Exit executed for +${yieldNow} influence. Cycle ${newCycle} begins.` }];
      state = nextState;
      AudioEngine.prestigeSound();
      screenShake(6, 400);
      autoClickAccumulator = 0;
      announceUnlocks();
      render(true);
      persistState();

      const effects = getInfluenceEffects(state);
      showPrestigeResultModal({
        title: "Exit Complete!",
        amount: `+${yieldNow}`,
        amountLabel: `influence earned — ${newTotal} total`,
        details: [
          `Cycle ${newCycle} is now live`,
          `Starting capital: ${formatMoney(effects.startupCapital)}`,
          `Passive multiplier: x${effects.passiveMultiplier.toFixed(2)}`,
          `Manual deal multiplier: x${effects.manualMultiplier.toFixed(2)}`,
          availableInfluence(state) > 0 ? `${availableInfluence(state)} influence ready to allocate in the Influence Tree` : "All influence is allocated — push for a bigger exit next time",
        ],
        buttonLabel: "Start New Cycle",
      });
    },
  });
}

function executeIPO() {
  if (state.loan) return;
  const yield_ = getIPOYield(state);
  if (yield_ < 1) return;
  const newEquity = state.equity + yield_;

  showPrestigeModal({
    title: "Go Public — IPO?",
    subtitle: `Convert your influence empire into +${yield_} equity`,
    lines: [
      `<strong style="color:var(--warning)">You will lose:</strong> All ${state.influence} influence, all influence tree levels, all capital, ventures, upgrades — total reset`,
      `<strong style="color:var(--ipo)">You will gain:</strong> ${newEquity} total equity (was ${state.equity})`,
      `<strong>Equity unlocks:</strong> 10 advanced influence nodes — auto-clickers, compound interest, faster windows, 10x venture slots, per-cycle scaling, and more`,
      `<strong>This is a mega-reset.</strong> You start over from scratch, but equity makes every future run dramatically more powerful.`,
    ],
    confirmLabel: `Go Public for +${yield_} Equity`,
    confirmClass: "ipo-button",
    onConfirm() {
      state.stats.ipoCount++;
      const nextState = buildFreshState({
        influence: 0, influenceSpent: 0,
        purchasedInfluenceUpgrades: {},
        cycle: 1,
        equity: newEquity,
        paper: state.paper,
        unlockedAchievements: state.unlockedAchievements,
        stats: { ...state.stats },
        adBoosts: state.adBoosts,
        nextWheelAt: state.nextWheelAt,
        darkMode: state.darkMode,
        soundEnabled: state.soundEnabled,
        autoClickerUnlocked: state.autoClickerUnlocked,
        autoClickerActive: state.autoClickerActive,
      });
      nextState.activity = [{ id: makeId(), text: `IPO executed! +${yield_} equity earned. A new era begins.` }];
      state = nextState;
      AudioEngine.prestigeSound();
      screenShake(10, 600);
      autoClickAccumulator = 0;
      announceUnlocks();
      render(true);
      persistState();

      showPrestigeResultModal({
        title: "IPO Complete!",
        amount: `+${yield_}`,
        amountLabel: `equity earned — ${newEquity} total`,
        details: [
          "The advanced Influence Tree is now unlocked",
          "10 powerful new nodes are available for allocation",
          "Build influence again, but this time equity supercharges everything",
          "Your empire begins anew — stronger than ever",
        ],
        buttonLabel: "Begin New Era",
      });
    },
  });
}

function manualSave() {
  if (!persistState()) return;
  logActivity(state, "Progress saved.");
  showToast("Saved!");
  render(true);
}

function hardReset() {
  showPrestigeModal({
    title: "Hard Reset?",
    subtitle: "Delete everything and restart from absolute zero",
    lines: [
      `<strong style="color:var(--warning)">This will permanently delete:</strong> All capital, ventures, upgrades, influence, equity, achievements, statistics, and settings.`,
      `<strong>This cannot be undone.</strong> You will start a completely fresh game.`,
    ],
    confirmLabel: "Delete Everything",
    confirmClass: "secondary-button",
    onConfirm() {
      const fresh = buildFreshState();
      if (!persistState(fresh)) return;
      state = fresh;
      applyDarkMode();
      AudioEngine.muted = false;
      issue = 0;
      document.getElementById("audit").open = false;
      render(true);
      showToast("Game reset to zero.");
    },
  });
}

/* ─── Daily Reward ─── */

function isDailyRewardClaimedToday(currentState = state) {
  return currentState.stats.lastDailyClaimDate === new Date().toDateString();
}

function checkDailyReward() {
  const today = new Date().toDateString();
  if (state.stats.lastDailyClaimDate === today) {
    showToast("Daily reward already claimed today.");
    render();
    return false;
  }

  const previous = new Date();
  previous.setDate(previous.getDate()-1);
  const yesterday = previous.toDateString();
  if (state.stats.lastDailyClaimDate === yesterday) {
    state.stats.dailyStreak++;
  } else if (state.stats.lastDailyClaimDate) {
    state.stats.dailyStreak = 1;
  } else {
    state.stats.dailyStreak = 1;
  }

  state.stats.lastDailyClaimDate = today;
  const reward = getDailyReward(state.stats.dailyStreak);

  if (reward.type === "capital") {
    const amount = Math.max(reward.value, getCashflowPerSecond(state) * reward.seconds);
    addCapital(state, amount);
    logActivity(state, `Daily login reward (Day ${state.stats.dailyStreak}): ${formatMoney(amount)}!`);
    showToast(`Day ${state.stats.dailyStreak} reward: ${formatMoney(amount)}!`);
  } else if (reward.type === "influence") {
    state.influence += reward.value;
    logActivity(state, `Daily login reward (Day ${state.stats.dailyStreak}): +${reward.value} influence!`);
    showToast(`Day ${state.stats.dailyStreak} reward: +${reward.value} influence!`);
  }
  AudioEngine.achievementSound();
  render(true);
  persistState();
  return true;
}

/* ─── Board Meeting Wheel ─── */

function spinWheel() {
  const segment = pickWheelSegment();
  state.stats.wheelSpins++;
  segment.apply(state);
  logActivity(state, `Board Meeting result: ${segment.label}`);
  AudioEngine.wheelWinSound();
  screenShake(4, 200);
  showToast(`Wheel: ${segment.label}!`);
  state.nextWheelAt = Date.now() + 1800000; // 30 min cooldown
  render(true);
}

function trySpinWheel() {
  if (Date.now() < state.nextWheelAt) {
    const remaining = Math.ceil((state.nextWheelAt - Date.now()) / 60000);
    showToast(`Board Meeting in ${remaining} minutes.`);
    return;
  }
  AudioEngine.wheelSound();
  spinWheel();
}

/* ─── Offline Progress ─── */

function applyOfflineProgress() {
  const now = Date.now();
  const elapsedSeconds = Math.max(0, (now - state.lastUpdatedAt) / 1000);
  if (elapsedSeconds < 1) { state.lastUpdatedAt = now; return; }

  const effects = getInfluenceEffects(state);
  const cappedSeconds = Math.min(elapsedSeconds, effects.maxOfflineHours * 3600);
  const offlineIncome = getCashflowPerSecond(state) * cappedSeconds * effects.offlineRate;

  if (offlineIncome > 0) {
    addCapital(state, offlineIncome);
    report(state, "time", cappedSeconds);

    if (elapsedSeconds > 60) {
      uiState.showingWelcomeBack = true;
      uiState.welcomeBackData = {
        seconds: cappedSeconds,
        income: offlineIncome,
        rate: effects.offlineRate,
      };
    }

    logActivity(state, `You were away for ${formatPlainNumber(cappedSeconds)}s and captured ${formatMoney(offlineIncome)} at ${(effects.offlineRate * 100).toFixed(0)}% efficiency.`);
  }

  state.lastUpdatedAt = now;
}

/* ─── UI Helpers ─── */

let activeHoverTarget = null;

function setSectionToggle(button, expanded, expandedLabel, collapsedLabel, hiddenCount) {
  if (!button) return;
  const canExpand = hiddenCount > 0;
  button.hidden = !canExpand && !expanded;
  if (button.hidden) return;
  button.setAttribute("aria-expanded", String(expanded));
  labelText(button, expanded ? collapsedLabel : expandedLabel);
}

function buildTooltipHtml({ kicker = "", title, desc = "", metaLines = [] }) {
  const safeMeta = metaLines.filter(Boolean).map(line => `<li>${escapeHtml(line)}</li>`).join("");
  return `<span class="tooltip-kicker">${escapeHtml(kicker)}</span><h3 class="tooltip-title">${escapeHtml(title)}</h3>${desc ? `<p class="tooltip-desc">${escapeHtml(desc)}</p>` : ""}${safeMeta ? `<ul class="tooltip-meta">${safeMeta}</ul>` : ""}`;
}

function applyTooltip(target, payload) {
  if (!target || !payload || !payload.title) return;
  target.dataset.tooltipHtml = buildTooltipHtml(payload);
  target.setAttribute("title", [payload.title, payload.desc].filter(Boolean).join(" — "));
  if (target.tagName !== "BUTTON" && !target.querySelector("button")) target.tabIndex = 0;
}

function positionHoverTooltip(target) {
  if (!els.hoverTooltip || !target) return;
  const rect = target.getBoundingClientRect();
  const tip = els.hoverTooltip;
  const width = tip.offsetWidth || 320;
  const height = tip.offsetHeight || 180;
  const gutter = 14;
  let left = rect.right + gutter;
  let top = rect.top + rect.height / 2 - height / 2;
  if (left + width > window.innerWidth - gutter) left = rect.left - width - gutter;
  if (left < gutter) left = Math.max(gutter, window.innerWidth / 2 - width / 2);
  if (top < gutter) top = gutter;
  if (top + height > window.innerHeight - gutter) top = window.innerHeight - height - gutter;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function showHoverTooltip(target) {
  if (!els.hoverTooltip || !target?.dataset.tooltipHtml) return;
  activeHoverTarget = target;
  els.hoverTooltip.innerHTML = target.dataset.tooltipHtml;
  els.hoverTooltip.hidden = false;
  positionHoverTooltip(target);
}

function hideHoverTooltip(target = activeHoverTarget) {
  if (!els.hoverTooltip || !target || activeHoverTarget !== target) return;
  activeHoverTarget = null;
  els.hoverTooltip.hidden = true;
  els.hoverTooltip.innerHTML = "";
}

function bindHoverTooltipSystem() {
  document.addEventListener("pointerover", (event) => {
    const target = event.target.closest("[data-tooltip-html]");
    if (!target) return;
    if (window.matchMedia("(hover: hover)").matches && target !== els.dealButton) showHoverTooltip(target);
  }, true);

  document.addEventListener("pointerout", (event) => {
    const target = event.target.closest("[data-tooltip-html]");
    if (!target) return;
    if (target.contains(event.relatedTarget)) return;
    hideHoverTooltip(target);
  }, true);

  document.addEventListener("focusin", (event) => {
    const target = event.target.closest("[data-tooltip-html]");
    if (!target) return;
    if (window.matchMedia("(hover: hover)").matches && target !== els.dealButton) showHoverTooltip(target);
  });

  document.addEventListener("focusout", (event) => {
    const target = event.target.closest("[data-tooltip-html]");
    if (!target) return;
    hideHoverTooltip(target);
  });

  window.addEventListener("resize", () => {
    if (activeHoverTarget) positionHoverTooltip(activeHoverTarget);
  });
}

function createSpriteMarkup({ path, fallbackSvg, className = "" }) {
  return `<div class="sprite-slot ${className}"><div class="sprite-slot-image" style="background-image:url('${path}')"></div><div class="sprite-slot-fallback">${fallbackSvg || ""}</div></div>`;
}

function createStoreRow({ className, title, desc, kicker, status, primaryValue, secondaryValue, buttonText, buttonDisabled, buttonData, onClick, spritePath, fallbackSvg, tooltipMeta = [] }) {
  const row = document.createElement("article");
  row.className = className;

  const main = document.createElement("div");
  main.className = "store-row-main event-focus";
  main.innerHTML = `${createSpriteMarkup({ path: spritePath, fallbackSvg })}<div class="store-row-stats"><b>${escapeHtml(title)}</b><span class="store-row-status">${escapeHtml(status)}</span><strong class="store-row-value">${escapeHtml(primaryValue)}</strong><span class="store-row-subvalue">${escapeHtml(secondaryValue)}</span></div>`;
  applyTooltip(main, { kicker, title, desc, metaLines: tooltipMeta });
  row.appendChild(main);
  if (className.includes("is-preview")) {
    const pitch = document.createElement("small");
    pitch.textContent = desc;
    row.appendChild(pitch);
  }

  const button = document.createElement("button");
  button.className = "buy-button";
  button.type = "button";
  labelText(button, buttonText);
  button.setAttribute("aria-label", `${buttonText} ${title}`);
  button.disabled = buttonDisabled;
  if (buttonData) Object.entries(buttonData).forEach(([key, value]) => { button.dataset[key] = String(value); });
  if (onClick) button.addEventListener("click", onClick);
  row.appendChild(button);

  return row;
}

function createActionTile({ className, title, desc, kicker, stateText, stateTone = "", costText, valueText, spritePath, fallbackSvg, buttonData, onClick, disabled = false, tooltipMeta = [] }) {
  const button = document.createElement("button");
  button.className = className;
  button.type = "button";
  button.disabled = disabled;
  button.innerHTML = `<div class="tile-topline"><span class="tile-state ${stateTone}" data-role="tileState">${escapeHtml(stateText)}</span><span class="tile-cost" data-role="tileCost">${escapeHtml(costText)}</span></div>${createSpriteMarkup({ path: spritePath, fallbackSvg })}<span class="tile-description"><b>${escapeHtml(title)}</b>${escapeHtml(desc)}<small>${escapeHtml(valueText)}</small></span>`;
  if (buttonData) Object.entries(buttonData).forEach(([key, value]) => { button.dataset[key] = String(value); });
  if (onClick) button.addEventListener("click", onClick);
  applyTooltip(button, { kicker, title, desc, metaLines: tooltipMeta });
  return button;
}

function createDisplayTile({ className, title, desc, kicker, stateText, stateTone = "", valueText, subValue, spritePath, fallbackSvg, tooltipMeta = [] }) {
  const tile = document.createElement("article");
  tile.className = className;
  tile.innerHTML = `<div class="tile-topline"><span class="display-tile-state ${stateTone}">${escapeHtml(stateText)}</span></div>${createSpriteMarkup({ path: spritePath, fallbackSvg })}<b>${escapeHtml(title)}</b><strong class="display-tile-value">${escapeHtml(valueText)}</strong>${subValue ? `<span class="display-tile-subvalue">${escapeHtml(subValue)}</span>` : ""}`;
  applyTooltip(tile, { kicker, title, desc, metaLines: tooltipMeta });
  return tile;
}

function upgradeFamilyLabel(upgrade) {
  if (upgrade.target) return ventureIndex[upgrade.target]?.name || "Venture";
  switch (upgrade.type) {
    case "clickMultiplier": return "Manual engine";
    case "globalMultiplier": return "All ventures";
    case "costMultiplier": return "Cost cuts";
    case "eventCooldownMultiplier": return "Window cadence";
    case "eventStrengthMultiplier": return "Window strength";
    case "exitYieldMultiplier": return "Exit yield";
    default: return "System boost";
  }
}

function getOwnedTargetedUpgrades(targetId, s = state) {
  return upgrades.filter(u => hasUpgrade(s, u.id) && u.target === targetId);
}

function getOwnedManualUpgrades(s = state) {
  return upgrades.filter(u => hasUpgrade(s, u.id) && !u.target && u.type === "clickMultiplier");
}

function buildOwnedUpgradeSummary(upgradeList, maxVisible = 3) {
  if (!upgradeList || upgradeList.length === 0) return [];
  const visible = upgradeList.slice(0, maxVisible).map(u => u.name);
  const remainder = upgradeList.length - visible.length;
  if (remainder > 0) visible.push(`+${remainder} more`);
  return visible;
}

function renderOwnedUpgradeReview() {
  if (!els.ownedUpgradeReview) return;
  const owned = upgrades.filter(u => hasUpgrade(state, u.id));
  if (owned.length === 0) {
    els.ownedUpgradeReview.hidden = true;
    els.ownedUpgradeReview.innerHTML = "";
    return;
  }

  const groups = [
    {
      label: "Manual Engine",
      items: owned.filter(u => !u.target && u.type === "clickMultiplier"),
    },
    {
      label: "Venture Upgrades",
      items: owned.filter(u => u.target),
    },
    {
      label: "Portfolio Systems",
      items: owned.filter(u => !u.target && u.type !== "clickMultiplier"),
    },
  ].filter(group => group.items.length > 0);

  els.ownedUpgradeReview.hidden = false;
  els.ownedUpgradeReview.innerHTML = `
    <div>
      <span class="label">Owned Upgrades</span>
      <p class="panel-note">${owned.length} acquired. Venture-specific upgrades now live in venture hovers.</p>
    </div>
    <div class="owned-upgrade-groups">
      ${groups.map(group => `
        <section class="owned-upgrade-group">
          <span class="label">${escapeHtml(group.label)}</span>
          <div class="owned-upgrade-chips">
            ${group.items.map(item => `<span class="owned-upgrade-chip"><strong>${escapeHtml(item.name)}</strong> · ${escapeHtml(upgradeFamilyLabel(item))}</span>`).join("")}
          </div>
        </section>
      `).join("")}
    </div>
  `;
}

function bindSectionToggle(button, key) {
  if (!button) return;
  button.addEventListener("click", () => { uiState[key] = !uiState[key]; render(true); });
}

function syncVaultTabs() {
  const desktopTabs = document.querySelectorAll("[data-vault-tab]");
  const vaultPanels = document.querySelectorAll("[data-vault-panel]");


  desktopTabs.forEach(button => {
    const isActive = button.dataset.vaultTab === uiState.vaultTab;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", isActive ? "true" : "false");
    button.tabIndex = isActive ? 0 : -1;
  });

  vaultPanels.forEach(panel => {
    const isActive = panel.dataset.vaultPanel === uiState.vaultTab;
    panel.classList.toggle("is-active", isActive);
    panel.hidden = !isActive;
  });
}

function bindVaultTabs() {
  document.querySelectorAll("[data-vault-tab]").forEach(button => {
    button.addEventListener("click", () => {
      uiState.vaultTab = button.dataset.vaultTab || "influence";
      syncVaultTabs();
    });
  });
  const tabs = [...document.querySelectorAll("[data-vault-tab]")];
  tabs.forEach((tab, i) => {
    const name = tab.dataset.vaultTab;
    tab.id = "tab-" + name;
    tab.setAttribute("aria-controls", name);
    const panel = document.querySelector(`[data-vault-panel="${name}"]`);
    panel.id = name;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tab.onkeydown = event => {
      const index = { ArrowRight: (i+1)%tabs.length, ArrowLeft: (i+tabs.length-1)%tabs.length, Home: 0, End: tabs.length-1 }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      tabs[index].click();
      tabs[index].focus();
    };
  });
  syncVaultTabs();
}

function triggerButtonFeedback(button) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!button || button.disabled) return;
  button.classList.remove("is-clicked");
  void button.offsetWidth;
  button.classList.add("is-clicked");
  setTimeout(() => button.classList.remove("is-clicked"), 220);
  const rect = button.getBoundingClientRect();
  const feedback = document.createElement("div");
  feedback.className = "button-feedback";
  feedback.style.left = `${rect.left + rect.width / 2}px`;
  feedback.style.top = `${rect.top + rect.height / 2}px`;
  feedback.style.width = `${Math.max(rect.width * 0.92, 44)}px`;
  feedback.style.height = `${Math.max(rect.height * 0.86, 38)}px`;
  document.body.appendChild(feedback);
  setTimeout(() => feedback.remove(), 260);
}

/* ─── Render Functions ─── */

function syncActionButtons() {
  if (!els.ventureList) return;
  els.ventureList.querySelectorAll("button[data-action-type='venture']").forEach(button => {
    const ventureId = button.dataset.itemId;
    const v = ventureIndex[ventureId];
    if (!v || !ventureUnlocked(v, state)) return;
    const owned = state.ventures[ventureId];
    const amount = state.buyMode === "max" ? getMaxBuyable(ventureId) : state.buyMode;
    const cost = getVentureBulkCost(ventureId, amount);
    button.disabled = state.capital < cost;
    const label = amount === 1 ? "Buy" : `Buy ×${amount}`;
    labelText(button, `${label} · ${formatMoney(cost)}`);
    button.setAttribute("aria-label", `${label} ${v.name} for ${formatMoney(cost)}`);
    const row = button.parentElement;
    if (row.dataset.quantity !== String(amount)) {
      row.dataset.quantity = String(amount);
      const gain = ventureGain(state, ventureId, amount);
      const next = boosts.find(([threshold]) => threshold > owned);
      row.querySelector(".store-row-value").textContent = `+${formatMoney(gain)}/s · ${durationLabel(cost/gain)} payback`;
      row.querySelector(".store-row-subvalue").textContent = next
        ? `At ${next[0]} owned → ×${next[1]} output` : "Top tier · ×8 output";
    }
  });

  if (els.upgradeList) els.upgradeList.querySelectorAll("button[data-action-type='upgrade']").forEach(button => {
    const id = button.dataset.itemId;
    const u = upgradeIndex[id];
    if (!u) return;
    const owned = hasUpgrade(state, id);
    const unlocked = upgradeUnlocked(u, state);
    const cost = getRegularUpgradeCost(u, state);
    button.disabled = owned || !unlocked || state.capital < cost;
    const stateEl = button.querySelector("[data-role='tileState']");
    const costEl = button.querySelector("[data-role='tileCost']");
    if (stateEl) stateEl.textContent = owned ? "Owned" : unlocked ? (state.capital >= cost ? "Ready" : "Save up") : "Locked";
    if (costEl) costEl.textContent = owned ? "Online" : formatMoney(cost);
  });

  if (els.influenceTree) els.influenceTree.querySelectorAll("button[data-action-type='influence']").forEach(button => {
    const nodeId = button.dataset.itemId;
    const levels = normalizeInfluenceLevels(state.purchasedInfluenceUpgrades);
    const node = influenceIndex[nodeId];
    if (!node) return;
    const currentLevel = levels[nodeId];
    const atCap = currentLevel >= node.maxLevel;
    const cost = influenceUpgradeCost(nodeId, levels);
    const avail = availableInfluence(state);
    button.disabled = atCap || avail < cost;
    const stateEl = button.querySelector("[data-role='tileState']");
    const costEl = button.querySelector("[data-role='tileCost']");
    if (stateEl) stateEl.textContent = atCap ? "Maxed" : `Lv ${currentLevel}/${node.maxLevel}`;
    if (costEl) costEl.textContent = atCap ? "Full" : `${cost} inf`;
  });

  if (!state.pendingEventId && els.eventCard) {
    const countdownValue = els.eventCard.querySelector("[data-role='event-countdown']");
    if (countdownValue) countdownValue.textContent = `${Math.max(0, Math.ceil((state.nextEventAt - Date.now()) / 1000))}s`;
  }
}

function renderVentures() {
  if (!els.ventureList) return;
  els.ventureList.innerHTML = "";
  const visibleVentures = uiState.venturesExpanded ? ventures : getFocusedVentureSet(state);
  const ownedCount = ventures.filter(v => state.ventures[v.id] > 0).length;
  const unlockedCount = ventures.filter(v => ventureUnlocked(v, state)).length;
  const nextLocked = getNextLockedVenture(state);
  if (els.venturePanelNote) {
    els.venturePanelNote.textContent = unlockedCount === 1
      ? "Next up · start a tax joke website at $100 earned."
      : nextLocked
        ? `${unlockedCount} ventures unlocked, ${ownedCount} live. Next: ${nextLocked.name} at ${formatMoney(nextLocked.unlockAtLifetime)}.`
        : `${unlockedCount} ventures unlocked, ${ownedCount} live. Every tier is online.`;
  }
  setSectionToggle(els.ventureToggle, uiState.venturesExpanded, "All", "Focus", Math.max(0, ventures.length - visibleVentures.length));

  const perks = pendingPerks(state);
  visibleVentures.forEach(v => {
    const pending = perks.filter(item => item.v === v && item.index < ventures.length*2);
    const bonus = pending.map(item => " · " + item.terms).join("");
    const unlocked = ventureUnlocked(v, state);
    const owned = state.ventures[v.id];
    const cost = getVentureCost(v.id, state);
    const income = getVentureIncome(v.id, state);
    const unitIncome = getVentureUnitIncome(v.id, state);
    const ownedTargetedUpgrades = getOwnedTargetedUpgrades(v.id, state);
    const appliedUpgradeSummary = buildOwnedUpgradeSummary(ownedTargetedUpgrades);
    const amountLabel = state.buyMode === "max" ? ` x${getMaxBuyable(v.id)}` : state.buyMode === 1 ? "" : ` x${state.buyMode}`;
    if (!unlocked) {
      els.ventureList.appendChild(createStoreRow({
        className: "store-row is-locked is-preview",
        kicker: v.category,
        title: v.name,
        desc: v.desc,
        status: "Tracking" + bonus,
        primaryValue: `${formatMoney(unitIncome)}/s`,
        secondaryValue: `Unlock at ${formatMoney(v.unlockAtLifetime)} earned`,
        buttonText: "Locked",
        buttonDisabled: true,
        spritePath: UI_ASSETS.locked,
        fallbackSvg: getVentureIcon(v),
        tooltipMeta: [
          `Unlocks at ${formatMoney(v.unlockAtLifetime)} lifetime capital`,
          `Future yield ${formatMoney(unitIncome)}/sec per unit`,
        ],
      }));
      return;
    }
    const synMult = getSynergyMultiplier(v.id, state);
    const payback = unitIncome > 0 ? cost / unitIncome : Infinity;
    const paybackLabel = payback < 60 ? `${payback.toFixed(0)}s payback` : payback < 3600 ? `${(payback / 60).toFixed(1)}m payback` : `${(payback / 3600).toFixed(1)}h payback`;
    els.ventureList.appendChild(createStoreRow({
      className: `store-row${owned === 0 ? " is-preview" : ""}`,
      kicker: v.category,
      title: v.name,
      desc: v.desc,
      status: (owned > 0 ? `Live x${owned}` : "Entry point") + bonus,
      primaryValue: `${formatMoney(owned > 0 ? income : unitIncome)}/sec`,
      secondaryValue: `Next ${formatMoney(cost)}`,
      buttonText: `Buy${amountLabel}`,
      buttonDisabled: state.capital < cost,
      buttonData: { actionType: "venture", itemId: v.id },
      onClick: () => buyVenture(v.id),
      spritePath: ventureSpritePath(v),
      fallbackSvg: getVentureIcon(v),
      tooltipMeta: [
        `Owned: ${owned}`,
        `Per unit: ${formatMoney(unitIncome)}/sec`,
        `Next cost: ${formatMoney(cost)}`,
        synMult > 1 ? `Synergy bonus: +${((synMult - 1) * 100).toFixed(0)}%` : "No synergy active",
        paybackLabel,
        appliedUpgradeSummary.length > 0 ? `Applied upgrades: ${appliedUpgradeSummary.join(", ")}` : "Applied upgrades: none",
      ],
    }));
  });
}

function renderUpgrades() {
  if (!els.upgradeList) return;
  els.upgradeList.innerHTML = "";
  const ownedUpgrades = upgrades.filter(u => hasUpgrade(state, u.id)).sort((a, b) => b.unlockAtLifetime - a.unlockAtLifetime);
  const shopUpgrades = upgrades.filter(u => !hasUpgrade(state, u.id));
  const availableCount = shopUpgrades.filter(u => upgradeUnlocked(u, state)).length;
  const visible = uiState.upgradesExpanded ? shopUpgrades : getFocusedUpgradeSet(state);
  if (els.upgradePanelNote) els.upgradePanelNote.textContent = `${availableCount} available. ${ownedUpgrades.length} acquired.`;
  setSectionToggle(els.upgradeToggle, uiState.upgradesExpanded, "All", "Focus", Math.max(0, shopUpgrades.length - visible.length));

  if (visible.length === 0) {
    els.upgradeList.appendChild(createDisplayTile({
      className: "display-tile is-live",
      kicker: "Upgrade crate",
      title: "Tech Strip cleared",
      desc: "Every currently available crate has been purchased.",
      stateText: "Online",
      stateTone: "is-positive",
      valueText: "All acquired",
      subValue: ownedUpgrades.length > 0 ? `${ownedUpgrades.length} upgrades compounding` : "Nothing bought yet",
      spritePath: assetPath("ui", "daily-reward-crate.webp"),
      fallbackSvg: getUpgradeIcon("globalMultiplier"),
      tooltipMeta: ["Owned upgrades can be reviewed in the Activity tab."],
    }));
    return;
  }

  visible.forEach(u => {
    const owned = hasUpgrade(state, u.id);
    const unlocked = upgradeUnlocked(u, state);
    const cost = getRegularUpgradeCost(u, state);
    els.upgradeList.appendChild(createActionTile({
      className: `sprite-tile${unlocked ? "" : " is-locked"}${owned ? "" : " is-preview"}`,
      kicker: "Upgrade crate",
      title: u.name,
      desc: u.desc,
      stateText: owned ? "Owned" : unlocked ? "Ready" : "Locked",
      costText: owned ? "Online" : formatMoney(cost),
      valueText: unlocked ? upgradeFamilyLabel(u) : getLockedUpgradeLabel(u, state),
      spritePath: upgradeSpritePath(u),
      fallbackSvg: getUpgradeIcon(u.type),
      buttonData: { actionType: "upgrade", itemId: u.id },
      onClick: () => buyUpgrade(u.id),
      disabled: owned || !unlocked || state.capital < cost,
      tooltipMeta: [
        `Cost: ${formatMoney(cost)}`,
        owned ? "Already compounding" : unlocked ? "Ready to buy" : getLockedUpgradeLabel(u, state),
      ],
    }));
  });
}

function renderInfluenceTree() {
  if (!els.influenceTree) return;
  els.influenceTree.innerHTML = "";
  const avail = availableInfluence(state);
  const levels = normalizeInfluenceLevels(state.purchasedInfluenceUpgrades);
  const nodeSet = state.equity > 0 ? allInfluenceNodes : influenceNodes;
  const investedCount = nodeSet.filter(n => levels[n.id] > 0).length;
  const visible = uiState.influenceExpanded ? nodeSet : getFocusedInfluenceNodes(state);

  if (state.influence === 0 && investedCount === 0) {
    if (els.influencePanelNote) els.influencePanelNote.textContent = "Permanent leverage unlocks after your first exit.";
    setSectionToggle(els.influenceToggle, false, "All", "Focus", 0);
    els.influenceTree.appendChild(createDisplayTile({
      className: "display-tile is-preview is-locked",
      kicker: "Influence",
      title: "Legacy nodes",
      desc: "Cash out a strong run to bank influence and unlock this layer.",
      stateText: "Locked",
      valueText: "First exit",
      subValue: getNextExitTarget(state),
      spritePath: UI_ASSETS.locked,
      fallbackSvg: makeGlyphIcon("IN"),
      tooltipMeta: [getNextExitTarget(state)],
    }));
    return;
  }

  if (els.influencePanelNote) els.influencePanelNote.textContent = avail > 0 ? `${avail} influence unallocated.` : "All influence allocated.";
  setSectionToggle(els.influenceToggle, uiState.influenceExpanded, "All", "Focus", Math.max(0, nodeSet.length - visible.length));

  visible.forEach(node => {
    const currentLevel = levels[node.id];
    const atCap = currentLevel >= node.maxLevel;
    const cost = influenceUpgradeCost(node.id, levels);
    const nextLevel = Math.min(node.maxLevel, currentLevel + 1);
    const isIPO = ipoInfluenceNodes.some(n => n.id === node.id);
    els.influenceTree.appendChild(createActionTile({
      className: `sprite-tile${atCap ? " is-maxed" : ""}${currentLevel === 0 ? " is-preview" : ""}${isIPO ? " is-ipo" : ""}`,
      kicker: isIPO ? "Equity node" : "Influence node",
      title: node.name,
      desc: node.desc,
      stateText: atCap ? "Maxed" : `Lv ${currentLevel}/${node.maxLevel}`,
      stateTone: isIPO ? "is-violet" : currentLevel > 0 ? "is-positive" : "",
      costText: atCap ? "Full" : `${cost} inf`,
      valueText: (atCap ? "" : "Next · ") + node.effectLabel(nextLevel),
      spritePath: influenceSpritePath(node),
      fallbackSvg: getInfluenceIcon(node, isIPO),
      buttonData: { actionType: "influence", itemId: node.id },
      onClick: () => buyInfluenceUpgrade(node.id),
      disabled: atCap || avail < cost,
      tooltipMeta: [
        `Current: ${node.effectLabel(currentLevel)}`,
        atCap ? "Fully allocated" : `Next: ${node.effectLabel(nextLevel)}`,
        atCap ? "No further cost" : `Cost: ${cost} influence`,
      ],
    }));
  });
}

function renderMilestones() {
  if (!els.milestoneList) return;
  els.milestoneList.innerHTML = "";
  const visible = uiState.milestonesExpanded ? milestones : getFocusedMilestoneSet(state);
  const liveCount = getUnlockedMilestones(state).length;
  if (els.milestonePanelNote) els.milestonePanelNote.textContent = `${liveCount} of ${milestones.length} online.`;
  setSectionToggle(els.milestoneToggle, uiState.milestonesExpanded, "All", "Focus", Math.max(0, milestones.length - visible.length));

  visible.forEach(m => {
    const unlocked = milestoneUnlocked(m, state);
    els.milestoneList.appendChild(createDisplayTile({
      className: `display-tile ${unlocked ? "is-live" : "is-locked"}${unlocked ? "" : " is-preview"}`,
      kicker: "Milestone",
      title: m.name,
      desc: m.desc,
      stateText: unlocked ? "Live" : "Tracking",
      stateTone: unlocked ? "is-positive" : "",
      valueText: unlocked ? "Online" : "Pending",
      subValue: m.rewardText,
      spritePath: milestoneSpritePath(m),
      fallbackSvg: getMilestoneIcon(m),
      tooltipMeta: [m.progress(state), m.rewardText],
    }));
  });
}

function renderAchievements() {
  if (!els.achievementList) return;
  els.achievementList.innerHTML = "";
  const unlocked = achievements.filter(a => state.unlockedAchievements.includes(a.id));
  const locked = achievements.filter(a => !state.unlockedAchievements.includes(a.id));
  const visible = uiState.achievementsExpanded ? [...unlocked, ...locked] : unlocked.slice(-8);

  if (els.achievementCount) els.achievementCount.textContent = `${unlocked.length} / ${achievements.length}`;
  if (els.achievementPanelNote) els.achievementPanelNote.textContent = `${unlocked.length} of ${achievements.length} unlocked.`;
  setSectionToggle(els.achievementToggle, uiState.achievementsExpanded, "All", "Recent", Math.max(0, achievements.length - visible.length));

  visible.forEach(a => {
    const isUnlocked = state.unlockedAchievements.includes(a.id);
    els.achievementList.appendChild(createDisplayTile({
      className: `display-tile ${isUnlocked ? "is-live" : "is-locked is-preview"}`,
      kicker: "Achievement",
      title: a.name,
      desc: a.desc,
      stateText: isUnlocked ? "Unlocked" : "Locked",
      stateTone: isUnlocked ? "is-positive" : "",
      valueText: isUnlocked ? "Claimed" : "Hidden",
      subValue: a.desc,
      spritePath: achievementSpritePath(a),
      fallbackSvg: getAchievementIcon(a),
      tooltipMeta: [a.desc],
    }));
  });
}

function renderSynergies() {
  if (!els.synergyList) return;
  els.synergyList.innerHTML = "";
  const active = getActiveSynergies(state);
  const visible = uiState.synergiesExpanded ? ventureSynergies : ventureSynergies.filter(s => active.includes(s) || ventureSynergies.indexOf(s) < 3);

  if (els.synergyPanelNote) els.synergyPanelNote.textContent = `${active.length} of ${ventureSynergies.length} active.`;
  setSectionToggle(els.synergyToggle, uiState.synergiesExpanded, "All", "Active", Math.max(0, ventureSynergies.length - visible.length));

  visible.forEach(syn => {
    const isActive = active.includes(syn);
    els.synergyList.appendChild(createDisplayTile({
      className: `display-tile ${isActive ? "is-live" : "is-locked is-preview"}`,
      kicker: "Synergy",
      title: syn.name,
      desc: syn.ids.map(id => ventureIndex[id].name).join(" + "),
      stateText: isActive ? "Active" : "Locked",
      stateTone: isActive ? "is-positive" : "",
      valueText: `x${syn.bonus.toFixed(2)}`,
      subValue: syn.ids.map(id => `${ventureIndex[id].name} ${state.ventures[id] || 0}/${synergyThreshold(syn, state)}`).join(" · "),
      spritePath: assetPath("synergies", "synergy-seal.webp"),
      fallbackSvg: getSynergyIcon(syn),
      tooltipMeta: syn.ids.map(id => `${ventureIndex[id].name}: ${state.ventures[id] || 0}/${synergyThreshold(syn, state)}`),
    }));
  });
}

function renderActivity() {
  if (!els.activityLog) return;
  renderOwnedUpgradeReview();
  els.activityLog.innerHTML = "";
  const visible = uiState.activityExpanded ? state.activity : state.activity.slice(-FOCUSED_ACTIVITY_COUNT);
  if (els.activityPanelNote) els.activityPanelNote.textContent = `Showing ${Math.min(visible.length, state.activity.length)} entries.`;
  setSectionToggle(els.activityToggle, uiState.activityExpanded, "All", "Focus", Math.max(0, state.activity.length - visible.length));
  els.activityLog.classList.toggle("is-expanded", uiState.activityExpanded);
  visible.forEach(entry => {
    const row = document.createElement("div");
    row.className = "log-entry";
    labelText(row, entry.text);
    els.activityLog.appendChild(row);
  });
}

function renderEventCard() {
  if (!els.eventCard) return;
  const unlockedCount = eligibleEvents(state).length;
  const nextEvent = getNextLockedEvent(state);
  if (!state.pendingEventId) {
    const nextInSeconds = Math.max(0, Math.ceil((state.nextEventAt - Date.now()) / 1000));
    if (els.eventPanelNote) els.eventPanelNote.textContent = `${formatCount(unlockedCount, "window type")} online.`;
    els.eventCard.className = "event-card event-card-idle";
    els.eventCard.innerHTML = `<div class="event-presentation"><div class="event-focus">${createSpriteMarkup({ path: UI_ASSETS.eventIdle, fallbackSvg: getEventIcon({ id: "idleWindow", name: "Market Window" }), className: "event-art" })}</div><p class="event-title">No active window</p><p class="event-copy">Next scan: <span data-role="event-countdown">${nextInSeconds}s</span></p></div><button class="secondary-button" type="button" disabled>Waiting</button>`;
    applyTooltip(els.eventCard.querySelector(".event-focus"), {
      kicker: "Market window",
      title: "No active window",
      desc: "Stay liquid. The next special market break will materialize here.",
      metaLines: [
        `${formatCount(unlockedCount, "window type")} unlocked`,
        nextEvent ? `Next unlock: ${nextEvent.name}` : "All window types unlocked",
      ],
    });
    return;
  }
  const event = eventIndex[state.pendingEventId];
  const strength = getEventStrengthMultiplier(state);
  if (els.eventPanelNote) els.eventPanelNote.textContent = `Window live!`;
  els.eventCard.className = `event-card event-card-active${state.pendingEventId === "unicornRound" ? " event-card-unicorn" : ""}`;
  els.eventCard.innerHTML = `<div class="event-presentation"><div class="event-focus">${createSpriteMarkup({ path: eventSpritePath(event), fallbackSvg: getEventIcon(event), className: "event-art" })}</div><p class="event-title">${escapeHtml(event.name)}</p><p class="event-copy">${escapeHtml(event.effectText(strength, state))}</p></div><button id="eventButton" class="secondary-button" type="button">Claim bonus</button>`;
  applyTooltip(els.eventCard.querySelector(".event-focus"), {
    kicker: "Market window",
    title: event.name,
    desc: event.copy,
    metaLines: [
      event.effectText(strength, state),
      event.duration > 0 ? `Duration: ${event.duration}s` : "Instant effect",
    ],
  });
  document.getElementById("eventButton").addEventListener("click", claimEvent);
}

function renderSummary() {
  if (!els.activeEdgeList) return;
  const effects = getInfluenceEffects(state);
  els.activeEdgeList.innerHTML = "";
  activeEdgeLabels(state).forEach(entry => {
    const row = document.createElement("div");
    row.className = "summary-chip";
    labelText(row, entry);
    els.activeEdgeList.appendChild(row);
  });
  if (els.nextUnlockValue) els.nextUnlockValue.textContent = getNextUnlock(state);
  if (els.nextMilestoneValue) els.nextMilestoneValue.textContent = getNextMilestone(state);
  if (els.nextExitValue) els.nextExitValue.textContent = getNextExitTarget(state);
  if (els.startupCapitalValue) els.startupCapitalValue.textContent = formatMoney(effects.startupCapital);
  if (els.offlineRateValue) els.offlineRateValue.textContent = `${(effects.offlineRate * 100).toFixed(0)}%`;
  if (els.eventPoolValue) els.eventPoolValue.textContent = `${formatCount(eligibleEvents(state).length, "type")} unlocked`;
  if (els.marketDepthValue) els.marketDepthValue.textContent = `Level ${state.stats.marketDepth} (+${state.stats.marketDepth}%)`;
}

function renderStats() {
  const panel = els.statsPanel;
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = "";
  }
  const modal = document.getElementById("statsModal");
  if (!uiState.statsVisible) {
    if (modal) modal.remove();
    return;
  }
  if (!modal) {
    const nextModal = document.createElement("dialog");
    nextModal.id = "statsModal";
    nextModal.className = "modal-overlay";
    nextModal.innerHTML = `
      <div class="modal-content stats-modal">
        <div class="stats-modal-header">
          <div>
            <span class="label">Run Stats</span>
            <h2>Performance Snapshot</h2>
          </div>
          <button class="ghost-button" id="statsModalClose" type="button">Close</button>
        </div>
        <div id="statsModalBody"></div>
      </div>
    `;
    openDialog(nextModal);
    nextModal.addEventListener("click", event => {
      if (event.target === nextModal) closeStatsModal();
    });
    document.getElementById("statsModalClose").addEventListener("click", closeStatsModal);
  }
  const statsBody = document.getElementById("statsModalBody");
  if (!statsBody) return;
  statsBody.innerHTML = `
    <div class="stats-grid">
      <div><span class="label">Total Clicks</span><strong>${formatPlainNumber(state.stats.totalClicks)}</strong></div>
      <div><span class="label">Total Capital Earned</span><strong>${formatMoney(state.stats.totalCapitalEarned)}</strong></div>
      <div><span class="label">Ventures Bought</span><strong>${state.stats.totalVenturesBought}</strong></div>
      <div><span class="label">Upgrades Bought</span><strong>${state.stats.totalUpgradesBought}</strong></div>
      <div><span class="label">Events Captured</span><strong>${state.stats.eventsCaptured}</strong></div>
      <div><span class="label">Tips</span><strong>${state.stats.luckyDeals}</strong></div>
      <div><span class="label">Max Combo</span><strong>${state.stats.maxCombo}</strong></div>
      <div><span class="label">Best Click</span><strong>${formatMoney(state.stats.highestSingleClick)}</strong></div>
      <div><span class="label">Wheel Spins</span><strong>${state.stats.wheelSpins}</strong></div>
      <div><span class="label">IPOs</span><strong>${state.stats.ipoCount}</strong></div>
      <div><span class="label">Market Depth</span><strong>${state.stats.marketDepth}</strong></div>
      <div><span class="label">Daily Streak</span><strong>${formatCount(state.stats.dailyStreak, "day")}</strong></div>
      <div><span class="label">Play Time</span><strong>${Math.floor(state.stats.totalPlayTime / 3600)}h ${Math.floor((state.stats.totalPlayTime % 3600) / 60)}m</strong></div>
      <div><span class="label">Achievements</span><strong>${state.unlockedAchievements.length} / ${achievements.length}</strong></div>
      <div><span class="label">Synergies Active</span><strong>${getActiveSynergies(state).length} / ${ventureSynergies.length}</strong></div>
    </div>
  `;
}

function renderChrome() {
  const cashflow = getCashflowPerSecond(state);
  const exitYield = getExitYield(state);
  const netWorth = Number(statement(state).equity)/100;
  const effects = getInfluenceEffects(state);
  const me = getMilestoneEffects(state);
  const avail = availableInfluence(state);
  const milestoneCount = getUnlockedMilestones(state).length;
  const featured = pickFeaturedVenture(state);
  const displayedPassiveMult = effects.passiveMultiplier * me.passiveMultiplier;
  const rewardClaimedToday = isDailyRewardClaimedToday(state);

  element("feedback").hidden = Date.now() >= messageUntil;
  renderFinance(netWorth, cashflow);
  if (els.influenceValue) els.influenceValue.textContent = `${state.influence}`;
  if (els.permanentBonusValueTop) els.permanentBonusValueTop.textContent = `x${displayedPassiveMult.toFixed(2)}`;
  if (els.cycleValue) els.cycleValue.textContent = `${state.cycle}`;
  if (els.runStageValue) els.runStageValue.textContent = getRunStage(state);
  if (els.leadVentureValue) els.leadVentureValue.textContent = featured ? `${featured.name} ${formatMoney(featured.income)}/sec` : "Paper deliveries";
  if (els.milestoneCountValue) els.milestoneCountValue.textContent = `${milestoneCount} / ${milestones.length}`;
  if (els.eventDeckTopValue) els.eventDeckTopValue.textContent = formatCount(eligibleEvents(state).length, "type");
  if (els.versionValue) els.versionValue.textContent = GAME_VERSION;
  const ongoing = Date.now() - state.lastClickAt < COMBO_WINDOW_MS;
  const payout = dealValue(state, getComboMultiplier(ongoing ? state.comboCount+1 : 1));
  labelText(els.dealButtonValue, `Deliver paper · +${formatMoney(payout)}`);
  labelText(document.getElementById("miniDeal"), `Deliver +${formatMoney(payout)}`);
  const due = state.loan ? (state.loan.defaulted ? " · ½ to bank" : " · "+Math.ceil(state.loan.left)+"s due") : "";
  labelText(element("balance"),`Worth ${formatMoney(netWorth)}${due}\nCash ${formatMoney(state.capital)}`);
  labelText(document.getElementById("flow"), `+${formatMoney(cashflow)}/s`);
  document.getElementById("chain").value = ongoing ? 1 - (Date.now()-state.lastClickAt)/COMBO_WINDOW_MS : 0;
  document.getElementById("comboHint").textContent = ongoing
    ? `${formatCount(state.comboCount,"delivery","deliveries")} · ×${getComboMultiplier(state.comboCount)}`
    : "Streak bonus at 6 · ×1.5";
  const started = pickOwnedVentures(state).length > 0;
  const rewardsOpen = started && (state.signed >= 4 || state.lifetimeCapital >= 800 || state.cycle > 1);
  els.footerDailyRewardButton.hidden = !rewardsOpen;
  document.querySelector(".center-ribbon-actions").hidden = !rewardsOpen;
  document.getElementById("audit").hidden = !started;
  renderContract();
  renderPaper();
  // Click level UI
  const clickLevelEl = document.getElementById("clickLevelInfo");
  if (clickLevelEl) {
    const level = state.clickLevel || 0;
    clickLevelEl.innerHTML = `<span class="label">Delivery kit · Lv ${level}</span><strong>Base ${formatMoney(getClickBase(state))}</strong>`;
  }
  const clickUpBtn = document.getElementById("clickUpgradeBtn");
  if (clickUpBtn) {
    const level = state.clickLevel || 0;
    const baseCost = getClickLevelCost(level);
    const requested = state.buyMode === "max" ? getMaxClickLevelsBuyable(state) : state.buyMode;
    const displayedAmount = state.buyMode === "max"
      ? Math.max(1, Math.min(getMaxClickLevelsBuyable(state), 1000))
      : requested;
    const displayCost = displayedAmount <= 1 ? baseCost : getClickLevelBulkCost(displayedAmount, state);
    const amountLabel = displayedAmount <= 1 ? "" : ` x${displayedAmount}`;
    labelText(clickLevelEl.querySelector("strong"),`Base ${formatMoney(getClickBase(state))} → ${formatMoney(getClickBase({...state,clickLevel:level+displayedAmount}))}`);
    labelText(clickUpBtn, `Raise pay${amountLabel} · ${formatMoney(displayCost)}`);
    clickUpBtn.disabled = state.capital < displayCost;
  }
  if (els.manualCapitalValue) els.manualCapitalValue.textContent = formatMoney(state.capital);
  if (els.marketMoodValue) els.marketMoodValue.textContent = getMarketMood(state);
  if (els.exitYieldValue) els.exitYieldValue.textContent = `${exitYield} influence`;
  if (els.permanentBonusValue) els.permanentBonusValue.textContent = `x${displayedPassiveMult.toFixed(2)} passive`;
  if (els.availableInfluenceValue) els.availableInfluenceValue.textContent = `${avail} unallocated`;
  if (els.footerVersionValue) els.footerVersionValue.textContent = GAME_VERSION;
  if (els.releaseDateValue) els.releaseDateValue.textContent = RELEASE_DATE;
  if (els.dailyRewardButton) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate()-1);
    const reward = getDailyReward(state.stats.lastDailyClaimDate === yesterday.toDateString() ? state.stats.dailyStreak+1 : 1);
    const prize = reward.seconds ? formatMoney(Math.max(reward.value,cashflow*reward.seconds)) : reward.value+" influence";
    labelText(els.dailyRewardButton,rewardClaimedToday ? "Claimed today" : "Claim daily · "+prize);
    els.dailyRewardButton.disabled = rewardClaimedToday;
  }
  if (els.footerDailyRewardButton) {
    labelText(els.footerDailyRewardButton, rewardClaimedToday ? "Claimed Today" : "Claim Daily");
    els.footerDailyRewardButton.disabled = rewardClaimedToday;
  }
  if (els.prestigeButton) {
    els.prestigeButton.disabled = !!state.loan || exitYield < 1;
    els.prestigeButton.textContent = exitYield > 0
      ? `Execute Exit → +${exitYield} Influence`
      : "Exit (need more capital)";
  }
  if (els.exitResultPreview) {
    if (exitYield > 0) {
      const newTotal = state.influence + exitYield;
      labelText(els.exitResultPreview, `You'll go from ${state.influence} → ${newTotal} influence. Cycle ${state.cycle + 1} starts with stronger bonuses.`);
    } else {
      labelText(els.exitResultPreview, `Grow your empire to generate exit yield. ${getNextExitTarget(state)}`);
    }
  }
  if (els.equityValue) els.equityValue.textContent = `${state.equity}`;
  if (els.ipoInfluenceDisplay) els.ipoInfluenceDisplay.textContent = `${state.influence} / 500`;
  if (els.ipoButton) {
    const ipoYield = getIPOYield(state);
    els.ipoButton.disabled = !!state.loan || ipoYield < 1;
    els.ipoButton.textContent = ipoYield > 0
      ? `Go Public → +${ipoYield} Equity`
      : `Need ${Math.max(0, 500 - state.influence)} more influence`;
  }
  if (els.ipoResultPreview) {
    const ipoYield = getIPOYield(state);
    if (ipoYield > 0) {
      labelText(els.ipoResultPreview, `IPO converts ${state.influence} influence into ${ipoYield} equity. Everything resets, but 10 advanced nodes unlock.`);
    } else if (state.influence > 0) {
      labelText(els.ipoResultPreview, `Accumulate 500 influence through multiple exit cycles to unlock IPO. Currently at ${state.influence}.`);
    } else {
      labelText(els.ipoResultPreview, `Execute exits to bank influence first. IPO unlocks at 500 total influence.`);
    }
  }

  if (els.exitChamber) {
    applyTooltip(els.exitChamber, {
      kicker: "Exit",
      title: "Sell the current empire for influence",
      desc: "Capital, ventures, upgrades, and active buffs reset. Influence, achievements, and permanent nodes remain.",
      metaLines: [
        `Yield now: ${exitYield} influence`,
        `Available influence: ${avail}`,
        `Passive bonus after reset: x${displayedPassiveMult.toFixed(2)}`,
      ],
    });
  }

  if (els.ipoChamber) {
    const ipoYield = getIPOYield(state);
    applyTooltip(els.ipoChamber, {
      kicker: "IPO",
      title: "Convert influence into equity",
      desc: "This is the major reset tier. Influence and its tree reset, but equity unlocks a stronger permanent layer.",
      metaLines: [
        `Current influence: ${state.influence} / 500`,
        `Equity banked: ${state.equity}`,
        ipoYield > 0 ? `IPO yield now: ${ipoYield} equity` : "Need 500 total influence to activate",
      ],
    });
  }

  if (!ongoing) state.comboCount = 0;
  const jump = document.getElementById("eventJump");
  labelText(jump, state.pendingEventId ? "Market!" : "Market");
  jump.classList.toggle("ready", Boolean(state.pendingEventId));

  // Boost bar (v2: multiple ad boosts)
  if (els.boostBar) {
    const now = Date.now();
    const activeBoosts = [
      ...(state.activeBuffs || []).filter(b => b.expiresAt > now).map(b => ({ label: b.label, expiresAt: b.expiresAt })),
      ...(state.adBoosts || []).filter(b => b.expiresAt > now).map(b => ({ label: b.label, expiresAt: b.expiresAt })),
    ];
    els.boostBar.hidden = !activeBoosts.length;
    if (activeBoosts.length > 0 && els.boostTimer) {
      els.boostTimer.style.display = "block";
      els.boostTimer.innerHTML = activeBoosts.map(b => {
        const remaining = Math.ceil((b.expiresAt - now) / 1000);
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        return `<span class="boost-chip">${escapeHtml(b.label)}: ${mins}m${secs}s</span>`;
      }).join(" ");
    } else if (els.boostTimer) {
      els.boostTimer.style.display = "none";
    }
  }

  // Wheel button
  if (els.wheelButton) {
    const canSpin = Date.now() >= state.nextWheelAt;
    els.wheelButton.disabled = !canSpin;
    if (!canSpin) {
      const remaining = Math.ceil((state.nextWheelAt - Date.now()) / 60000);
      labelText(els.wheelButton, `Next spin in ${remaining}m`);
    } else {
      labelText(els.wheelButton, "Spin for a bonus");
    }
  }

  if (els.prestigePanelNote) {
    labelText(els.prestigePanelNote, exitYield > 0 ? `Exit live. ${getNextExitTarget(state)}` : `${getNextExitTarget(state)}`);
  }

  if (state.loan) els.prestigeButton.textContent = els.ipoButton.textContent = "Clear loan first";
  // News ticker
  tickerTimer++;
  if (els.newsTickerText && tickerTimer % 60 === 0) {
    labelText(els.newsTickerText, getRandomTickerMessage(state));
  }

  renderSummary();
}

function render(full = false) {
  // Safari can cancel click if the pressed text or store tile is detached.
  if (heldButton) { deferredFull ||= full; return; }
  if (full) {
    applyDarkMode();
    labelText(els.darkModeToggle, state.darkMode ? "Light mode" : "Dark mode");
    labelText(els.soundToggle, state.soundEnabled ? "Sound: ON" : "Sound: OFF");
    labelText(els.buyModeToggle, state.buyMode === "max" ? "Buy Max" : "Buy ×" + state.buyMode);
    els.autoClickToggle.style.display = state.autoClickerUnlocked ? "inline-block" : "none";
    labelText(els.autoClickToggle, state.autoClickerActive ? "Auto: ON" : "Auto: OFF");
  }
  renderChrome();
  if (!full) { syncActionButtons(); return; }
  renderStats();
  syncVaultTabs();
  const focus = document.activeElement?.dataset.itemId;
  if (activeHoverTarget) hideHoverTooltip();
  renderVentures();
  renderUpgrades();
  renderInfluenceTree();
  renderMilestones();
  renderAchievements();
  renderSynergies();
  renderActivity();
  renderEventCard();
  syncActionButtons();
  if (focus) document.querySelector(`[data-item-id="${focus}"]`)?.focus({preventScroll:true});
  lastFullRenderAt = Date.now();
}

/* ─── Auto-Clicker ─── */

let autoClickAccumulator = 0;

function processAutoClick(deltaSeconds) {
  if (!state.autoClickerUnlocked || !state.autoClickerActive) return;
  const effects = getInfluenceEffects(state);
  autoClickAccumulator += deltaSeconds * effects.autoClickRate;
  while (autoClickAccumulator >= 1) {
    const income = getManualIncome(state) * getMarketDepthMultiplier(state);
    addCapital(state, income);
    state.stats.totalClicks++;
    autoClickAccumulator -= 1;
  }
}

/* ─── Welcome Back Modal ─── */

function renderWelcomeBack() {
  if (!uiState.showingWelcomeBack || !uiState.welcomeBackData) return;
  uiState.showingWelcomeBack = false;
  const data = uiState.welcomeBackData;
  const modal = document.createElement("dialog");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-content welcome-back-modal">
      <h2>Welcome Back!</h2>
      <p>You were away for ${Math.floor(data.seconds / 3600)}h ${Math.floor((data.seconds % 3600) / 60)}m</p>
      <div class="welcome-back-amount">${formatMoney(data.income)}</div>
      <p>earned at ${(data.rate * 100).toFixed(0)}% offline efficiency</p>
      <div class="welcome-back-actions">
        <button class="secondary-button" id="welcomeCollect">Collect</button>
      </div>
    </div>
  `;
  openDialog(modal);
  document.getElementById("welcomeCollect").addEventListener("click", () => {
    modal.remove();
    uiState.showingWelcomeBack = false;
  });
}

/* ─── Dark Mode ─── */

function applyDarkMode() {
  document.body.classList.toggle("dark-mode", state.darkMode);
  document.documentElement.style.colorScheme = state.darkMode ? "dark" : "light";
}

function toggleDarkMode() {
  state.darkMode = !state.darkMode;
  render(true);
  persistState();
}

function toggleSound() {
  state.soundEnabled = !state.soundEnabled;
  AudioEngine.muted = !state.soundEnabled;
  if (els.soundToggle) els.soundToggle.textContent = state.soundEnabled ? "Sound: ON" : "Sound: OFF";
  persistState();
}

/* ─── Hotkeys ─── */

function handleHotkeys(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") ||
      e.target.closest("input,textarea,select,[contenteditable]")) return;
  if (e.key === "Escape") { hideHoverTooltip(); return; }
  if ([" ", "Enter"].includes(e.key) && e.target.closest("button, a, summary")) return;
  switch (e.key) {
    case " ": e.preventDefault(); closeDeal(null); break;
    case "1": case "2": case "3": case "4": case "5": case "6": case "7": case "8": case "9":
      const idx = parseInt(e.key) - 1;
      if (idx < ventures.length) buyVenture(ventures[idx].id);
      break;
    case "b": cycleBuyMode(); break;
    case "d": toggleDarkMode(); break;
    case "s": manualSave(); break;
    case "m": toggleSound(); break;
  }
}

function cycleBuyMode() {
  const modes = [1, 10, 100, "max"];
  const currentIdx = modes.indexOf(state.buyMode);
  state.buyMode = modes[(currentIdx + 1) % modes.length];
  if (els.buyModeToggle) els.buyModeToggle.textContent = `Buy: ${state.buyMode === "max" ? "Max" : "x" + state.buyMode}`;
  render(true);
}

/* ─── Main Game Tick ─── */

function tick() {
  if (document.hidden) return;
  const now = Date.now();
  const deltaSeconds = Math.max(0, (now - state.lastUpdatedAt) / 1000);
  if (deltaSeconds > 60) {
    cleanExpiredBuffs(now);
    applyOfflineProgress();
    render(true);
    renderWelcomeBack();
    return;
  }
  state.lastUpdatedAt = now;
  state.stats.totalPlayTime += deltaSeconds;

  const pendingBefore = state.pendingEventId;
  const actBefore = state.activity.length;
  const annBefore = state.announcedUnlocks.length;
  const buffBefore = state.activeBuffs.length + state.adBoosts.length;

  cleanExpiredBuffs(now);
  // Clean expired ad boosts
  if (state.adBoosts && state.adBoosts.length > 0) {
    state.adBoosts = state.adBoosts.filter(b => b.expiresAt > now);
  }
  maybeSpawnEvent(now);

  const cashflow = getCashflowPerSecond(state);
  if (cashflow > 0 && deltaSeconds > 0) {
    addCapital(state, cashflow * deltaSeconds);
    report(state, "time", deltaSeconds);
  }

  // Compound interest
  const effects = getInfluenceEffects(state);
  if (effects.compoundInterestRate > 0 && state.capital > 0) {
    addCapital(state, state.capital * effects.compoundInterestRate * deltaSeconds);
  }

  accrueLoan(state, deltaSeconds);
  processAutoClick(deltaSeconds);
  announceUnlocks();
  checkMarketDepth(state);
  const earned = checkAchievements();

  const shouldFull = earned || pendingBefore !== state.pendingEventId || actBefore !== state.activity.length ||
    annBefore !== state.announcedUnlocks.length || buffBefore !== state.activeBuffs.length + state.adBoosts.length;
  render(shouldFull);
}

/* ─── Initialization ─── */

function init() {
  cacheEls();
  saveStatus(saveProblem);
  const job = state.paper.current ?? pendingPerks(state)[0]?.job;
  issue = job != null ? Math.floor(job/2) : state.paper.printed.length ? (new Date().getDay()+6)%7 : 0;
  bindPaper();
  bindFinance();
  const options = document.getElementById("options");
  document.addEventListener("click", e => {
    if (!options.contains(e.target) || e.target.closest(".menu button")) options.open = false;
  });
  options.addEventListener("keydown", e => {
    if (e.key === "Escape") { options.open = false; options.querySelector("summary").focus(); }
  });
  bindContracts();
  bindAudit();
  bindHoverTooltipSystem();
  bindVaultTabs();
  AudioEngine.muted = !state.soundEnabled;
  const unlockAudio = () => AudioEngine.unlock();
  document.addEventListener("pointerdown", unlockAudio, { passive: true });
  document.addEventListener("keydown", unlockAudio);
  applyDarkMode();
  applyOfflineProgress();
  announceUnlocks();

  // Event listeners
  if (els.dealButton) els.dealButton.addEventListener("click", closeDeal);
  document.getElementById("miniDeal").onclick = closeDeal;
  for (const jump of document.querySelectorAll("[data-jump]")) {
    jump.onclick = () => {
      const section = document.querySelector(jump.dataset.jump);
      if (section.id === "audit") section.open = true;
      const target = section.id === "audit" ? section.querySelector("summary") : section;
      target.focus({ preventScroll: true });
      section.scrollIntoView({ block: "start" });
    };
  }
  if (document.getElementById("clickUpgradeBtn")) document.getElementById("clickUpgradeBtn").addEventListener("click", buyClickLevel);
  if (els.prestigeButton) els.prestigeButton.addEventListener("click", executeExit);
  if (els.saveButton) els.saveButton.addEventListener("click", manualSave);
  if (els.resetButton) els.resetButton.addEventListener("click", hardReset);
  if (els.exportButton) els.exportButton.addEventListener("click", exportSave);
  if (els.importButton) els.importButton.addEventListener("click", importSave);
  if (els.darkModeToggle) els.darkModeToggle.addEventListener("click", toggleDarkMode);
  if (els.soundToggle) els.soundToggle.addEventListener("click", toggleSound);
  if (els.wheelButton) els.wheelButton.addEventListener("click", trySpinWheel);
  if (els.ipoButton) els.ipoButton.addEventListener("click", executeIPO);
  if (els.buyModeToggle) els.buyModeToggle.addEventListener("click", cycleBuyMode);
  if (els.autoClickToggle) els.autoClickToggle.addEventListener("click", () => {
    state.autoClickerActive = !state.autoClickerActive;
    labelText(els.autoClickToggle, state.autoClickerActive ? "Auto: ON" : "Auto: OFF");
  });

  bindSectionToggle(els.ventureToggle, "venturesExpanded");
  bindSectionToggle(els.upgradeToggle, "upgradesExpanded");
  bindSectionToggle(els.milestoneToggle, "milestonesExpanded");
  bindSectionToggle(els.influenceToggle, "influenceExpanded");
  bindSectionToggle(els.activityToggle, "activityExpanded");
  bindSectionToggle(els.achievementToggle, "achievementsExpanded");
  bindSectionToggle(els.synergyToggle, "synergiesExpanded");
  if (els.statsToggle) els.statsToggle.addEventListener("click", () => { uiState.statsVisible = !uiState.statsVisible; render(true); });

  document.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button || button.disabled) return;
    triggerButtonFeedback(button);
  });

  document.addEventListener("keydown", handleHotkeys);
  window.addEventListener("pagehide", () => persistState());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      persistState();
    } else {
      cleanExpiredBuffs(Date.now());
      applyOfflineProgress();
      render(true);
      renderWelcomeBack();
    }
  });
  setInterval(tick, TICK_MS);
  setInterval(() => { if (!document.hidden) persistState(); }, AUTO_SAVE_MS);

  // Show welcome back modal if needed
  if (uiState.showingWelcomeBack) renderWelcomeBack();

  render(true);
}

let state = loadState();
init();

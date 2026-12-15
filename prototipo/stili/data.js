// Dati condivisi dalle 3 varianti di stile: account HSR reale via Mihomo.
const SRH = "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/";
const UID = "700000000";
const GAMES = ["Honkai Star Rail", "Zenless Zone Zero", "Arknights", "Arknights: Endfield", "Browndust 2", "Silver Palace"];
const REC = { "1005": "Prisoner in Deep Confinement (4) + Firmament Frontline: Glamoth" };

async function loadAccount() {
  const r = await fetch("/api/mihomo/" + UID);
  if (!r.ok) throw new Error("Account non raggiungibile");
  const j = await r.json();
  return j;
}

function finalStats(c) {
  const tot = {};
  for (const p of [...(c.attributes || []), ...(c.additions || [])]) {
    if (!tot[p.field]) tot[p.field] = { field: p.field, name: p.name.replace("Base ", ""), value: 0, percent: p.percent, icon: p.icon };
    tot[p.field].value += p.value;
  }
  return Object.values(tot).map(p => ({ ...p, display: p.percent ? (p.value * 100).toFixed(1) + "%" : String(Math.floor(p.value)) }));
}

function activeSets(c) {
  const m = new Map();
  for (const s of c.relic_sets || []) m.set(s.name, Math.max(m.get(s.name) || 0, s.num));
  return [...m].map(([name, num]) => ({ name, num }));
}

const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

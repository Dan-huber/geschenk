const API = "https://api.openligadb.de";

const leagueSelect = document.querySelector("#league");
const seasonSelect = document.querySelector("#season");
const reloadButton = document.querySelector("#reload");
const statusElement = document.querySelector("#status");
const matchesElement = document.querySelector("#matches");
const template = document.querySelector("#match-template");
const planResultElement = document.querySelector("#plan-result");
const selectUpcomingButton = document.querySelector("#select-upcoming");
const clearSelectionButton = document.querySelector("#clear-selection");

const subscriptions = document.querySelectorAll(".subscriptions input");

// OpenLigaDB verwendet je Saison unterschiedliche Kürzel (z. B. liefert "cl" ab 2014 nichts mehr).
// Geprüft am 12.12.2026 über /getavailableleagues und /getmatchdata.
const leagueShortcuts = {
  bl1: () => "bl1",
  dfb: season => ({ 2020: "dfb2020", 2021: "dfb2021", 2022: "dfb2022" })[season] || "dfb",
  cl: season => ({ 2022: "uefacl22", 2023: "champion1", 2024: "ucl2024", 2025: "ucl", 2026: "ucl" })[season] || null
};

function resolveShortcut(league, season) {
  return leagueShortcuts[league]?.(Number(season)) ?? null;
}

const competitionNames = {
  bl1: "Bundesliga",
  dfb: "DFB-Pokal",
  cl: "Champions League"
};

// Monatsabos ohne Mindestlaufzeit, Preise laut Vergleichsportalen (Stand Juli 2026, ohne Gewähr).
const providers = {
  prime: { name: "Amazon Prime", price: 8.99, url: "https://www.amazon.de/prime" },
  dazn: { name: "DAZN Unlimited", price: 44.99, url: "https://www.dazn.com/de-DE" },
  wow: { name: "WOW Live-Sport", price: 44.99, url: "https://www.wowtv.de" },
  public: { name: "Free-TV", price: 0, url: null }
};
const paidProviders = ["prime", "dazn", "wow"];

const sources = {
  bundesliga: "https://www.bundesliga.com/de/bundesliga/news/bundesliga-spiele-im-fernsehen-tv-sender-rtl-dazn-sky-prime-363",
  bundesligaRights: "https://www.dslweb.de/bundesliga-rechte.php",
  pokal: "https://www.dfb.de/news/medienrechte-fuer-die-spielzeiten-2026/2027-bis-2029/2030-vergeben",
  cl: "https://www.uefa.com/uefachampionsleague/news/0255-0e9532f825bf-79b488cb43e2-1000--wo-wird-die-uefa-champions-league-ubertragen-tv-partner-l/",
  clSlavia: "https://www.pcwelt.de/article/3228525/champions-league-so-sehen-sie-fc-bayern-gegen-den-slavia-prag-live.html"
};

// Einzeln recherchierte Übertragungen (Stand 12.12.2026). Sie haben Vorrang vor den allgemeinen Regeln.
const verifiedBroadcasts = [
  { date: "2026-12-13", opponent: "hoffenheim", providers: ["dazn"], source: sources.bundesliga },
  { date: "2026-12-08", opponent: "slavia", providers: ["prime"], source: sources.clSlavia }
];

function getVerifiedBroadcast(match) {
  const date = String(match.matchDateTime || "").slice(0, 10);
  const names = `${match.team1?.teamName} ${match.team2?.teamName}`.toLowerCase();
  return verifiedBroadcasts.find(item => item.date === date && names.includes(item.opponent));
}

const DAY = 24 * 60 * 60 * 1000;

function isUnscheduled(league, match) {
  // OpenLigaDB trägt nicht terminierte Bundesliga-Spiele als Samstag 15:30 ein.
  const date = new Date(match.matchDateTime);
  return league === "bl1" &&
    !match.matchIsFinished &&
    date.getDay() === 6 && date.getHours() === 15 && date.getMinutes() === 30 &&
    date - Date.now() > 28 * DAY;
}

/**
 * Liefert, wo ein Spiel in Deutschland live läuft.
 * options: Liste von Alternativen; jede Alternative ist eine Liste von Anbietern, die man
 * zusammen braucht, um das Spiel sicher zu sehen.
 */
function getBroadcast(league, match) {
  const verified = getVerifiedBroadcast(match);
  if (verified) {
    return { options: [verified.providers], label: verified.providers.map(p => providers[p].name).join(" · "),
      certainty: "verified", note: "Einzeln geprüft", source: verified.source };
  }

  const date = new Date(match.matchDateTime);
  const weekday = date.getDay();
  const stage = match.group?.groupName || "";
  const isFinal = /^finale$/i.test(stage.trim());

  if (league === "bl1") {
    const matchday = match.group?.groupOrderID;
    const unscheduled = isUnscheduled(league, match);
    if (weekday === 0) {
      return { options: [["dazn"]], label: "DAZN", certainty: "rule",
        note: "Sonntagsspiele laufen bei DAZN", source: sources.bundesligaRights };
    }
    const options = [["wow"]];
    let note = weekday === 6 ? "Samstags-Einzelspiele laufen bei Sky/WOW (DAZN nur Konferenz)"
      : weekday === 5 ? "Freitagsspiele laufen bei Sky/WOW"
        : "Englische Woche: laut DSLWEB bei Sky/WOW";
    if (weekday === 5 && (matchday === 1 || matchday === 18)) {
      options.unshift(["public"]);
      note = "Eröffnungsspiel: zusätzlich live bei Sat.1";
    }
    if (unscheduled) {
      note = "Anstoßzeit noch nicht terminiert – Sender kann sich noch ändern (Sonntag = DAZN)";
    }
    return { options, label: options.map(o => o.map(p => providers[p].name).join(" + ")).join(" oder "),
      certainty: unscheduled ? "provisional" : "rule", note, source: sources.bundesligaRights };
  }

  if (league === "dfb") {
    const options = isFinal ? [["public"], ["wow"]] : [["wow"]];
    return { options, label: isFinal ? "Free-TV oder WOW" : "WOW (Sky)", certainty: "rule",
      note: isFinal ? "Das Finale läuft auch im Free-TV"
        : "Sky zeigt alle Spiele; einzelne zusätzlich im Free-TV (ARD/RTL)", source: sources.pokal };
  }

  if (league === "cl") {
    if (isFinal) {
      return { options: [["public"], ["dazn"]], label: "Free-TV (ZDF) oder DAZN", certainty: "rule",
        note: "Das Finale läuft zusätzlich im ZDF", source: sources.cl };
    }
    if (weekday === 2) {
      return { options: [["dazn", "prime"]], label: "DAZN oder Prime", certainty: "provisional",
        note: "Dienstags zeigt Prime ein Topspiel exklusiv – zur Sicherheit beide Abos", source: sources.cl };
    }
    return { options: [["dazn"]], label: "DAZN", certainty: "rule",
      note: "Außer dem Dienstags-Topspiel zeigt DAZN alle Spiele", source: sources.cl };
  }

  return { options: [], label: "unbekannt", certainty: "provisional", note: "", source: null };
}

const currentYear = new Date().getFullYear();
for (let year = currentYear + 1; year >= 2020; year -= 1) {
  const option = document.createElement("option");
  option.value = year;
  option.textContent = `${year}/${year + 1}`;
  seasonSelect.append(option);
}

seasonSelect.value = String(currentYear);

function readSubscriptions() {
  return new Set([...subscriptions].filter(input => input.checked).map(input => input.value));
}

function saveSubscriptions() {
  localStorage.setItem("fcbayern-subscriptions", JSON.stringify([...readSubscriptions()]));
}

function restoreSubscriptions() {
  const saved = JSON.parse(localStorage.getItem("fcbayern-subscriptions") || "[]");
  if (!saved.length) return;
  subscriptions.forEach(input => {
    input.checked = saved.includes(input.value);
  });
}

const selection = new Set(JSON.parse(localStorage.getItem("fcbayern-selection") || "[]"));

function saveSelection() {
  localStorage.setItem("fcbayern-selection", JSON.stringify([...selection]));
}

function isCoveredBy(broadcast, available) {
  return broadcast.options.some(option => option.every(provider => available.has(provider)));
}

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
});
const dayFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "short", day: "2-digit", month: "2-digit", year: "numeric"
});
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

function formatDate(dateTime) {
  return dateFormat.format(new Date(dateTime));
}

function getFinalScore(match) {
  const finalResult = match.matchResults?.find(result =>
    result.resultName === "Endergebnis" ||
    result.resultTypeName === "Endergebnis"
  );
  if (!finalResult) return null;
  return `${finalResult.pointsTeam1}:${finalResult.pointsTeam2}`;
}

function isBayernMatch(match) {
  return [match.team1?.teamName, match.team2?.teamName]
    .some(name => name?.toLowerCase().includes("bayern"));
}

function isUpcoming(match) {
  return !match.matchIsFinished && new Date(match.matchDateTime) > Date.now();
}

function opponentOf(match) {
  return [match.team1, match.team2].find(team => !team.teamName.toLowerCase().includes("bayern"))?.teamName
    || match.team2.teamName;
}

async function fetchLeagueMatches(league, season) {
  const response = await fetch(`${API}/getmatchdata/${resolveShortcut(league, season)}/${season}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const matches = await response.json();
  return matches.filter(isBayernMatch).map(match => ({ league, match }));
}

// Alle Wettbewerbe einer Saison werden zusammen geladen, damit der Abo-Planer
// auch Spiele aus gerade nicht angezeigten Wettbewerben kennt.
const seasonCache = new Map();

async function getSeasonData(season, force = false) {
  if (!force && seasonCache.has(season)) return seasonCache.get(season);
  const leagues = Object.keys(competitionNames).filter(key => resolveShortcut(key, season));
  const results = await Promise.allSettled(leagues.map(key => fetchLeagueMatches(key, season)));
  const data = {
    leagues,
    failed: leagues.filter((_, index) => results[index].status === "rejected"),
    error: results.find(result => result.status === "rejected")?.reason,
    entries: results
      .filter(result => result.status === "fulfilled")
      .flatMap(result => result.value)
      .sort((a, b) => new Date(a.match.matchDateTime) - new Date(b.match.matchDateTime))
  };
  if (!data.failed.length) seasonCache.set(season, data);
  return data;
}

let currentEntries = [];
let currentSeasonData = null;

function renderCard({ league, match }, showCompetition) {
  const card = template.content.cloneNode(true);
  const article = card.querySelector(".match-card");
  card.querySelector("time").textContent = formatDate(match.matchDateTime);
  card.querySelector("time").dateTime = match.matchDateTime;
  const matchday = match.group?.groupName || "";
  card.querySelector(".matchday").textContent = showCompetition
    ? [competitionNames[league], matchday].filter(Boolean).join(" · ")
    : matchday;

  const home = card.querySelector(".team-home");
  const away = card.querySelector(".team-away");
  home.querySelector("span").textContent = match.team1.teamName;
  away.querySelector("span").textContent = match.team2.teamName;
  home.querySelector("img").src = match.team1.teamIconUrl || "";
  away.querySelector("img").src = match.team2.teamIconUrl || "";
  home.querySelector("img").alt = match.team1.teamName;
  away.querySelector("img").alt = match.team2.teamName;
  card.querySelector(".score").textContent = getFinalScore(match) || "vs.";

  const broadcast = getBroadcast(league, match);
  const owned = readSubscriptions();
  card.querySelector(".provider-list").textContent =
    `${broadcast.certainty === "verified" ? "Verifiziert" : "Übertragung"}: ${broadcast.label}`;

  const recommendationElement = card.querySelector(".recommendation");
  if (isCoveredBy(broadcast, owned)) {
    recommendationElement.textContent = "Mit deinen Abos sichtbar";
    recommendationElement.classList.add("available");
  } else {
    const missing = [...new Set(broadcast.options.flat())].filter(p => !owned.has(p));
    recommendationElement.textContent = `Fehlt: ${missing.map(p => providers[p].name).join(" / ")}`;
    recommendationElement.classList.add(broadcast.certainty === "rule" || broadcast.certainty === "verified"
      ? "missing" : "check");
  }
  card.querySelector(".broadcast-note").textContent = broadcast.note;

  const sourceLink = card.querySelector(".source-link");
  if (broadcast.source) sourceLink.href = broadcast.source;
  if (broadcast.certainty === "verified") sourceLink.textContent = "Verifizierte Quelle öffnen";

  const pick = card.querySelector(".pick input");
  const id = String(match.matchID);
  if (isUpcoming(match)) {
    pick.checked = selection.has(id);
    article.classList.toggle("selected", pick.checked);
    pick.addEventListener("change", () => {
      if (pick.checked) selection.add(id); else selection.delete(id);
      article.classList.toggle("selected", pick.checked);
      saveSelection();
      renderPlan();
    });
  } else {
    card.querySelector(".pick").remove();
  }

  return card;
}

async function loadMatches({ force = false } = {}) {
  const league = leagueSelect.value;
  const season = seasonSelect.value;
  statusElement.className = "status";
  statusElement.textContent = "Spielplan wird geladen…";
  matchesElement.replaceChildren();
  currentEntries = [];

  const showAll = league === "all";
  const leagues = (showAll ? Object.keys(competitionNames) : [league])
    .filter(key => resolveShortcut(key, season));

  try {
    currentSeasonData = await getSeasonData(season, force);
    renderPlan();

    if (!leagues.length) {
      statusElement.textContent = "Für diese Saison bietet OpenLigaDB keine Daten zu diesem Wettbewerb an.";
      return;
    }

    const failed = leagues.filter(key => currentSeasonData.failed.includes(key));
    if (failed.length === leagues.length) throw currentSeasonData.error;

    currentEntries = currentSeasonData.entries.filter(entry => leagues.includes(entry.league));
    if (!currentEntries.length) {
      statusElement.textContent = "Für diese Auswahl wurden keine FC Bayern München Spiele gefunden.";
      return;
    }

    currentEntries.forEach(entry => matchesElement.append(renderCard(entry, showAll)));

    statusElement.textContent = `${currentEntries.length} FC Bayern Spiel${currentEntries.length === 1 ? "" : "e"}`;
    if (failed.length) {
      statusElement.textContent +=
        ` – ${failed.map(key => competitionNames[key]).join(", ")} konnte nicht geladen werden.`;
    }
  } catch (error) {
    statusElement.className = "status error";
    statusElement.textContent =
      `Spielplan konnte nicht geladen werden. Prüfe deine Internetverbindung oder versuche es später erneut. (${error?.message})`;
  }
}

// ---------- Abo-Planer ----------

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() !== day) result.setDate(0); // z. B. 31.01. + 1 Monat = 28./29.02.
  return result;
}

// Minimale Zahl an Abo-Monaten: Abo am Tag des ersten offenen Spiels starten, einen Monat laufen
// lassen, dann mit dem nächsten nicht abgedeckten Spiel neu starten. Dieses Vorgehen ist optimal.
function planWindows(items) {
  const sorted = [...items].sort((a, b) => a.date - b.date);
  const windows = [];
  sorted.forEach(item => {
    const last = windows.at(-1);
    if (last && item.date < last.end) {
      last.items.push(item);
    } else {
      const start = startOfDay(item.date);
      windows.push({ start, end: addMonths(start, 1), items: [item] });
    }
  });
  return windows;
}

function subsetsOf(list) {
  return list.reduce((subsets, item) => subsets.concat(subsets.map(set => [...set, item])), [[]]);
}

function computePlan(entries, owned) {
  const items = entries.map(entry => ({
    ...entry,
    date: new Date(entry.match.matchDateTime),
    broadcast: getBroadcast(entry.league, entry.match)
  }));
  const alreadyCovered = items.filter(item => isCoveredBy(item.broadcast, owned));
  const open = items.filter(item => !isCoveredBy(item.broadcast, owned));
  const candidates = paidProviders.filter(p => !owned.has(p));

  let best = null;
  subsetsOf(candidates).forEach(subset => {
    const available = new Set([...owned, ...subset]);
    const perProvider = Object.fromEntries(subset.map(p => [p, []]));
    for (const item of open) {
      const valid = item.broadcast.options.filter(option => option.every(p => available.has(p)));
      if (!valid.length) return;
      // Bevorzugt die Alternative mit den wenigsten zusätzlichen Abos.
      const choice = valid.reduce((a, b) =>
        a.filter(p => !owned.has(p)).length <= b.filter(p => !owned.has(p)).length ? a : b);
      choice.filter(p => !owned.has(p)).forEach(p => perProvider[p].push(item));
    }
    const plans = subset
      .filter(p => perProvider[p].length)
      .map(p => ({ provider: p, windows: planWindows(perProvider[p]) }));
    const cost = plans.reduce((sum, plan) => sum + plan.windows.length * providers[plan.provider].price, 0);
    const months = plans.reduce((sum, plan) => sum + plan.windows.length, 0);
    if (!best || cost < best.cost - 0.001 || (Math.abs(cost - best.cost) < 0.001 && months < best.months)) {
      best = { plans, cost, months };
    }
  });

  return { alreadyCovered, open, ...best };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function matchLine(item) {
  const flag = item.broadcast.certainty === "provisional" ? " ⚠" : "";
  return `${formatDate(item.match.matchDateTime)} · ${competitionNames[item.league]} · ${opponentOf(item.match)}${flag}`;
}

function renderPlan() {
  planResultElement.replaceChildren();
  if (!currentSeasonData) return;

  const entries = currentSeasonData.entries.filter(entry => selection.has(String(entry.match.matchID)));
  const upcoming = entries.filter(entry => isUpcoming(entry.match));

  if (!upcoming.length) {
    planResultElement.append(element("p", "plan-empty",
      "Noch keine kommenden Spiele markiert. Setze bei den Spielen unten das Häkchen „Merken“."));
    return;
  }

  const owned = readSubscriptions();
  const plan = computePlan(upcoming, owned);

  const summary = element("div", "plan-summary");
  const total = element("strong", "plan-total",
    plan.months ? `${euro.format(plan.cost)}` : "0 €");
  summary.append(total, element("span", null, plan.months
    ? `für ${upcoming.length} markierte Spiel${upcoming.length === 1 ? "" : "e"} · ${plan.months} Abo-Monat${plan.months === 1 ? "" : "e"}`
    : `Alle ${upcoming.length} markierten Spiele siehst du schon mit deinen Abos.`));
  planResultElement.append(summary);

  plan.plans
    .flatMap(entry => entry.windows.map(window => ({ provider: entry.provider, window })))
    .sort((a, b) => a.window.start - b.window.start)
    .forEach(({ provider, window }) => {
      const info = providers[provider];
      const block = element("article", "plan-step");
      const head = element("div", "plan-step-head");
      head.append(element("strong", null, info.name), element("span", "plan-price", euro.format(info.price)));
      block.append(head);

      const lastDay = new Date(window.end.getTime() - DAY);
      block.append(element("p", "plan-when",
        `Abschließen am ${dayFormat.format(window.start)} · läuft bis ${dayFormat.format(lastDay)}`));
      block.append(element("p", "plan-hint",
        "Direkt nach dem Abschluss kündigen – das Abo läuft dann zum Ende des bezahlten Monats aus."));

      const list = element("ul", "plan-matches");
      window.items.forEach(item => list.append(element("li", null, matchLine(item))));
      block.append(list);

      const bonus = currentSeasonData.entries.filter(entry => {
        if (selection.has(String(entry.match.matchID)) || !isUpcoming(entry.match)) return false;
        const date = new Date(entry.match.matchDateTime);
        if (date < window.start || date >= window.end) return false;
        return getBroadcast(entry.league, entry.match).options.some(option => option.includes(provider));
      });
      if (bonus.length) {
        const details = element("details", "plan-bonus");
        details.append(element("summary", null,
          `+ ${bonus.length} weitere Bayern-Spiel${bonus.length === 1 ? "" : "e"} im selben Zeitraum inklusive`));
        const bonusList = element("ul", "plan-matches");
        bonus.forEach(entry => bonusList.append(element("li", null,
          matchLine({ ...entry, broadcast: getBroadcast(entry.league, entry.match) }))));
        details.append(bonusList);
        block.append(details);
      }

      if (info.url) {
        const link = element("a", "plan-link", "Zum Anbieter");
        link.href = info.url;
        link.target = "_blank";
        link.rel = "noreferrer";
        block.append(link);
      }
      planResultElement.append(block);
    });

  if (plan.alreadyCovered.length) {
    planResultElement.append(element("p", "plan-note",
      `${plan.alreadyCovered.length} Spiel${plan.alreadyCovered.length === 1 ? "" : "e"} siehst du bereits mit deinen Abos.`));
  }

  const provisional = upcoming
    .map(entry => ({ ...entry, broadcast: getBroadcast(entry.league, entry.match) }))
    .filter(item => item.broadcast.certainty === "provisional");
  if (provisional.length) {
    const warning = element("div", "plan-warning");
    warning.append(element("strong", null, "⚠ Noch nicht endgültig"));
    warning.append(element("p", null,
      "Bei diesen Spielen steht der Sender noch nicht fest. Schließe die betroffenen Abos erst ab, " +
      "wenn die Anstoßzeit bzw. der Sender bekannt ist – der Plan rechnet sich dann automatisch neu."));
    const list = element("ul", "plan-matches");
    provisional.forEach(item => list.append(element("li", null, `${matchLine(item)} – ${item.broadcast.note}`)));
    warning.append(list);
    planResultElement.append(warning);
  }

  const past = entries.length - upcoming.length;
  planResultElement.append(element("p", "plan-note",
    `${past ? `${past} bereits gespielte markierte Spiele werden ignoriert. ` : ""}` +
    "Monatspreise ohne Mindestlaufzeit, Stand Juli 2026, ohne Gewähr. Free-TV zählt nur, wenn es oben angehakt ist."));
}

selectUpcomingButton.addEventListener("click", () => {
  currentEntries.filter(entry => isUpcoming(entry.match))
    .forEach(entry => selection.add(String(entry.match.matchID)));
  saveSelection();
  loadMatches();
});

clearSelectionButton.addEventListener("click", () => {
  selection.clear();
  saveSelection();
  loadMatches();
});

restoreSubscriptions();
subscriptions.forEach(input => input.addEventListener("change", () => {
  saveSubscriptions();
  loadMatches();
}));

leagueSelect.addEventListener("change", () => loadMatches());
seasonSelect.addEventListener("change", () => loadMatches());
reloadButton.addEventListener("click", () => loadMatches({ force: true }));

loadMatches();

const $ = (selector, root = document) => root.querySelector(selector);

const NOW_PLAYING_INTERVAL = 30_000;
const TOP_TRACKS_INTERVAL = 10 * 60_000;
const ACTIVITY_INTERVAL = 5 * 60_000;

async function getJSON(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`${url} responded ${response.status}`);
  }
  return response.json();
}

/* ----- now playing ----- */

let coverToken = 0;

function setCover(url) {
  const cover = $("#np-cover");
  const empty = $(".player-cover-empty");
  if (!cover) return;

  coverToken += 1;
  const token = coverToken;

  if (!url) {
    cover.hidden = true;
    cover.removeAttribute("src");
    delete cover.dataset.src;
    if (empty) empty.hidden = false;
    return;
  }

  if (cover.dataset.src === url) return;

  cover.dataset.src = url;
  cover.hidden = true;
  cover.onload = () => {
    if (token !== coverToken) return;
    cover.hidden = false;
    if (empty) empty.hidden = true;
  };
  cover.onerror = () => {
    if (token !== coverToken) return;
    cover.hidden = true;
    delete cover.dataset.src;
    if (empty) empty.hidden = false;
  };
  cover.src = url;
}

function renderNowPlaying(data) {
  const info = $("#now-info");
  const title = $("#np-title");
  const artist = $("#np-artist");
  const album = $("#np-album");
  if (!info || !title || !artist) return;

  const playing = Boolean(data && data.playing_now);
  info.classList.toggle("is-playing", playing);

  if (!playing) {
    setCover("");
    title.textContent = "Nothing playing";
    artist.textContent = "...";
    if (album) {
      album.textContent = "";
      album.hidden = true;
    }
    return;
  }

  setCover(data.cover_url || "");
  title.textContent = data.title || "Unknown track";
  artist.textContent = data.artist || "Unknown artist";
  const albumText =
    data.album && data.album !== "Unknown album" ? data.album : "";
  if (album) {
    album.textContent = albumText;
    album.hidden = !albumText;
  }
}

async function loadNowPlaying() {
  try {
    renderNowPlaying(await getJSON("/api/now-playing"));
  } catch {
    renderNowPlaying({ playing_now: false });
  }
}

/* ----- top tracks ----- */

function renderTopTracks(tracks) {
  const list = $("#top-tracks");
  if (!list) return;
  list.replaceChildren();

  if (!Array.isArray(tracks) || tracks.length === 0) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = "no listening data";
    list.append(item);
    return;
  }

  tracks.forEach((track, index) => {
    const item = document.createElement("li");

    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = `${index + 1}.`;

    const meta = document.createElement("span");
    meta.className = "meta";

    const title = document.createElement("span");
    title.className = "track";
    title.textContent = track.title || "Unknown track";

    const artist = document.createElement("span");
    artist.className = "artist";
    artist.textContent = track.artist || "";

    meta.append(title, artist);
    item.append(rank, meta);
    list.append(item);
  });
}

async function loadTopTracks() {
  try {
    const data = await getJSON("/api/top-tracks");
    renderTopTracks(data.tracks);
  } catch {
    renderTopTracks([]);
  }
}

/* ----- activity ----- */

function pad(value) {
  return String(value).padStart(2, "0");
}

function timeLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--:-- --/--";
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const day = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
  return `${time} ${day}`;
}

function renderActivity(items) {
  const list = $("#activity");
  if (!list) return;
  list.replaceChildren();

  if (!Array.isArray(items) || items.length === 0) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = "nothing to report";
    list.append(item);
    return;
  }

  items.forEach((entry) => {
    const item = document.createElement("li");

    const time = document.createElement("time");
    time.dateTime = entry.at || "";
    time.textContent = timeLabel(entry.at);

    let text = entry.text || "";
    let repoName = "";
    if (entry.source === "github") {
      const splitAt = text.lastIndexOf(" · ");
      if (splitAt !== -1) {
        repoName = text.slice(splitAt + 3).trim();
        text = text.slice(0, splitAt).trim();
      }
    }

    const message = document.createElement("span");
    message.className = "msg";
    message.textContent = text;

    if (entry.url) {
      const link = document.createElement("a");
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = entry.text || "";
      link.append(message);
      item.append(time, link);
    } else {
      item.append(time, message);
    }

    if (repoName) {
      const repo = document.createElement("span");
      repo.className = "repo";
      repo.textContent = repoName;
      item.append(repo);
    }

    list.append(item);
  });
}

async function loadActivity() {
  try {
    const data = await getJSON("/api/activity");
    renderActivity(data.items);
  } catch {
    renderActivity([]);
  }
}

/* ----- discord username copy ----- */

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.append(helper);
  helper.select();
  const ok = document.execCommand("copy");
  helper.remove();
  if (!ok) throw new Error("copy failed");
}

function setupDiscord() {
  const card = $("#discord-card");
  if (!card) return;

  const label = $("#discord-label");
  const setLabel = (text) => {
    if (label) label.textContent = text;
  };

  card.addEventListener("click", async () => {
    const username = card.dataset.username || "adamix";
    try {
      await copyText(username);
      setLabel("copied!");
      card.classList.add("is-copied");
    } catch {
      setLabel("copy failed");
    }
    window.setTimeout(() => {
      setLabel("Discord");
      card.classList.remove("is-copied");
    }, 1600);
  });
}

/* ----- game of life ----- */

function setupGameOfLife() {
  const canvas = $("#gol-canvas");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  if (!context) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetCell = 9;
  const frameDelay = 200;

  let cols = 0;
  let rows = 0;
  let cells = null;
  let raf = 0;
  let last = 0;
  let visible = true;

  function seed() {
    cells = new Uint8Array(cols * rows);
    for (let i = 0; i < cells.length; i += 1) {
      cells[i] = Math.random() < 0.18 ? 1 : 0;
    }
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const nextCols = Math.max(6, Math.floor(width / targetCell));
    const nextRows = Math.max(10, Math.floor(height / targetCell));
    if (nextCols === cols && nextRows === rows && cells) return;

    cols = nextCols;
    rows = nextRows;
    seed();
    draw();
  }

  function step() {
    const next = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y += 1) {
      const up = ((y - 1 + rows) % rows) * cols;
      const down = ((y + 1) % rows) * cols;
      const row = y * cols;
      for (let x = 0; x < cols; x += 1) {
        const left = (x - 1 + cols) % cols;
        const right = (x + 1) % cols;
        const neighbours =
          cells[up + left] +
          cells[up + x] +
          cells[up + right] +
          cells[row + left] +
          cells[row + right] +
          cells[down + left] +
          cells[down + x] +
          cells[down + right];
        const alive = cells[row + x];
        next[row + x] = alive ? (neighbours === 2 || neighbours === 3 ? 1 : 0) : neighbours === 3 ? 1 : 0;
      }
    }
    cells = next;
  }

  function draw() {
    if (!cells || !cols || !rows) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const cellW = width / cols;
    const cellH = height / rows;

    context.clearRect(0, 0, width, height);
    context.fillStyle = "#7a2b30";
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if (!cells[y * cols + x]) continue;
        context.fillRect(
          x * cellW + 1,
          y * cellH + 1,
          Math.max(1, cellW - 2),
          Math.max(1, cellH - 2),
        );
      }
    }
  }

  function loop(timestamp) {
    raf = window.requestAnimationFrame(loop);
    if (!visible) return;
    if (timestamp - last < frameDelay) return;
    last = timestamp;
    step();
    draw();
  }

  function play() {
    if (reduceMotion.matches || raf || !visible) return;
    raf = window.requestAnimationFrame(loop);
  }

  function pause() {
    if (!raf) return;
    window.cancelAnimationFrame(raf);
    raf = 0;
  }

  resize();
  if (reduceMotion.matches) {
    draw();
  } else {
    play();
  }

  const observer = new ResizeObserver(() => {
    resize();
    if (reduceMotion.matches) draw();
  });
  observer.observe(canvas);

  if ("IntersectionObserver" in window) {
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        play();
      } else {
        pause();
      }
    });
    intersection.observe(canvas);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
    } else {
      play();
    }
  });

  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) {
      pause();
      draw();
    } else {
      play();
    }
  });
}

/* ----- heatmaps ----- */

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function isoDay(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

let heatTooltipNode = null;

function getHeatTooltipNode() {
  if (heatTooltipNode) return heatTooltipNode;
  heatTooltipNode = document.createElement("div");
  heatTooltipNode.className = "heatmap-tooltip";
  heatTooltipNode.hidden = true;
  document.body.append(heatTooltipNode);
  return heatTooltipNode;
}

function positionHeatTooltip(event) {
  const node = getHeatTooltipNode();
  const pad = 12;
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + node.offsetWidth > window.innerWidth - 8) {
    x = event.clientX - node.offsetWidth - pad;
  }
  if (y + node.offsetHeight > window.innerHeight - 8) {
    y = event.clientY - node.offsetHeight - pad;
  }
  node.style.left = `${Math.max(8, x)}px`;
  node.style.top = `${Math.max(8, y)}px`;
}

function showHeatTooltip(cell, event) {
  const text = cell.dataset.tooltip;
  if (!text) {
    hideHeatTooltip();
    return;
  }
  const node = getHeatTooltipNode();
  if (node.textContent !== text) node.textContent = text;
  node.hidden = false;
  positionHeatTooltip(event);
}

function hideHeatTooltip() {
  if (heatTooltipNode) heatTooltipNode.hidden = true;
}

function setupHeatTooltip(container) {
  if (container.dataset.tooltipReady) return;
  container.dataset.tooltipReady = "true";
  container.addEventListener("mouseover", (event) => {
    const cell = event.target.closest(".heatmap-cell");
    if (!cell) {
      hideHeatTooltip();
      return;
    }
    showHeatTooltip(cell, event);
  });
  container.addEventListener("mousemove", (event) => {
    const cell = event.target.closest(".heatmap-cell");
    if (cell) positionHeatTooltip(event);
  });
  container.addEventListener("mouseleave", hideHeatTooltip);
}

function heatTooltip(seconds, date, entries) {
  const hours = seconds / 3600;
  const dateText = date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const lines = [];
  if (hours <= 0) {
    lines.push(`No hours on ${dateText}`);
  } else {
    const rounded =
      hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10;
    const unit = rounded === 1 ? "hour" : "hours";
    lines.push(`${rounded} ${unit} on ${dateText}`);
  }
  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const parts = [entry.title, entry.season, entry.episode].filter(Boolean);
      if (parts.length) lines.push(parts.join(" · "));
    }
  }
  return lines.join("\n");
}

function renderHeatmap(container, days, entries = {}) {
  if (!container) return;
  container.replaceChildren();
  setupHeatTooltip(container);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cutoff = addDays(today, -364);
  const start = addDays(cutoff, -cutoff.getDay());

  const columns = [];
  for (
    let weekStart = new Date(start);
    weekStart <= today;
    weekStart = addDays(weekStart, 7)
  ) {
    const column = [];
    for (let day = 0; day < 7; day += 1) {
      column.push(addDays(weekStart, day));
    }
    columns.push(column);
  }

  const values = [];
  for (const column of columns) {
    for (const date of column) {
      if (date < cutoff || date > today) continue;
      const value = Number(days && days[isoDay(date)]) || 0;
      if (value > 0) values.push(value);
    }
  }
  values.sort((a, b) => a - b);
  const thresholds = values.length
    ? [
        values[Math.floor((values.length - 1) * 0.25)],
        values[Math.floor((values.length - 1) * 0.5)],
        values[Math.floor((values.length - 1) * 0.75)],
      ]
    : [0, 0, 0];

  const levelFor = (value) => {
    if (value <= 0) return 0;
    if (value <= thresholds[0]) return 1;
    if (value <= thresholds[1]) return 2;
    if (value <= thresholds[2]) return 3;
    return 4;
  };

  container.style.setProperty("--weeks", String(columns.length));

  const months = document.createElement("div");
  months.className = "heatmap-months";
  let lastLabelColumn = -10;
  columns.forEach((column, index) => {
    const first = column.find(
      (date) => date.getDate() === 1 && date >= cutoff && date <= today,
    );
    if (!first || index - lastLabelColumn < 3) return;
    const label = document.createElement("span");
    label.textContent = MONTH_NAMES[first.getMonth()];
    label.style.gridColumn = `${index + 1} / span 2`;
    months.append(label);
    lastLabelColumn = index;
  });

  const body = document.createElement("div");
  body.className = "heatmap-body";

  const weekdays = document.createElement("div");
  weekdays.className = "heatmap-weekdays";
  [
    [2, "Mon"],
    [4, "Wed"],
    [6, "Fri"],
  ].forEach(([row, name]) => {
    const label = document.createElement("span");
    label.textContent = name;
    label.style.gridRow = String(row);
    weekdays.append(label);
  });

  const weeks = document.createElement("div");
  weeks.className = "heatmap-weeks";
  for (const column of columns) {
    for (const date of column) {
      const cell = document.createElement("span");
      cell.className = "heatmap-cell";
      if (date < cutoff || date > today) {
        cell.classList.add("is-blank");
        cell.setAttribute("aria-hidden", "true");
      } else {
        const key = isoDay(date);
        const seconds = Number(days && days[key]) || 0;
        cell.classList.add(`level-${levelFor(seconds)}`);
        cell.dataset.tooltip = heatTooltip(seconds, date, entries && entries[key]);
      }
      weeks.append(cell);
    }
  }

  body.append(weekdays, weeks);
  container.append(months, body);
}

async function loadHackatime() {
  let data = { days: {}, total_seconds: 0 };
  try {
    data = await getJSON("/api/hackatime");
  } catch {
    data = { days: {}, total_seconds: 0 };
  }
  const days =
    data && typeof data.days === "object" && data.days ? data.days : {};
  const hours = Math.round((Number(data && data.total_seconds) || 0) / 3600);
  const title = $("#hackatime-title");
  if (title) {
    title.textContent = `${hours.toLocaleString("en-US")} ${
      hours === 1 ? "hour" : "hours"
    } in the last year`;
  }
  renderHeatmap($("#hackatime-heatmap"), days);
}

function hoursLabel(hours) {
  return `${hours.toLocaleString("en-US")} ${
    hours === 1 ? "hour" : "hours"
  }`;
}

async function loadMal() {
  let data = { days: {}, total_seconds: 0 };
  try {
    data = await getJSON("/api/mal");
  } catch {
    data = { days: {}, total_seconds: 0 };
  }
  const days =
    data && typeof data.days === "object" && data.days ? data.days : {};
  const entries =
    data && typeof data.entries === "object" && data.entries
      ? data.entries
      : {};
  const hours = Math.round((Number(data && data.total_seconds) || 0) / 3600);
  const title = $("#mal-title");
  if (title) {
    title.textContent = `${hoursLabel(hours)} watched in the last year`;
  }
  renderHeatmap($("#mal-heatmap"), days, entries);
}

/* ----- boot ----- */

renderHeatmap($("#hackatime-heatmap"), {});
renderHeatmap($("#mal-heatmap"), {});
renderHeatmap($("#girls-heatmap"), {});

loadNowPlaying();
loadTopTracks();
loadActivity();
loadHackatime();
loadMal();
setupDiscord();
setupGameOfLife();

window.setInterval(loadNowPlaying, NOW_PLAYING_INTERVAL);
window.setInterval(loadTopTracks, TOP_TRACKS_INTERVAL);
window.setInterval(loadActivity, ACTIVITY_INTERVAL);

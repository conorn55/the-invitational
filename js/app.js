const CONFIG_URL = 'data/config.json';

// CSV header -> player field. Columns are matched by name, so their order doesn't matter.
const CSV_COLUMNS = {
  'name': 'name',
  'nickname': 'nickname',
  'games': 'gamesPlayed',
  'wins': 'wins',
  'top 3': 'top3',
  'top 5': 'top5',
  'points': 'points',
  'last champion': 'lastChampion',
};

// Replaces the number 1 once a season is marked complete in config.json
const CHAMPION_BADGE = '<span class="rank-badge champion" role="img" aria-label="Champion" title="Champion"><span>C</span></span>';

// Sits beside the name of whoever won the previous season (Last Champion = Yes in players.csv)
const CROWN = '<img class="crown" src="assets/crown-small.png" alt="Defending champion" title="Defending champion">';

// Splits one CSV line. Quotes are only special at the start of a field, so both
// Excel-style "Steve ""The Joker""" and hand-typed Steve "The Joker" work.
function splitCsvLine(line) {
  const fields = [];
  let i = 0;
  while (i <= line.length) {
    let value = '';
    if (line[i] === '"') {
      i++;
      while (i < line.length) {
        if (line[i] === '"' && line[i + 1] === '"') { value += '"'; i += 2; }
        else if (line[i] === '"') { i++; break; }
        else { value += line[i++]; }
      }
      const end = line.indexOf(',', i);
      i = end === -1 ? line.length + 1 : end + 1;
    } else {
      const end = line.indexOf(',', i);
      value = line.slice(i, end === -1 ? line.length : end);
      i = end === -1 ? line.length + 1 : end + 1;
    }
    fields.push(value.trim());
  }
  return fields;
}

function parsePlayersCsv(text) {
  // Strip the byte-order mark spreadsheet apps sometimes add, and skip blank lines
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  const headers = splitCsvLine(lines[0]).map(h => CSV_COLUMNS[h.toLowerCase()]);
  return lines.slice(1).map(line => {
    const player = {};
    splitCsvLine(line).forEach((value, i) => {
      const field = headers[i];
      if (!field) return;
      player[field] = ['name', 'nickname', 'lastChampion'].includes(field) ? value : Number(value) || 0;
    });
    return player;
  });
}

function withDerived(players) {
  return players.map(p => {
    const winRate = p.gamesPlayed ? p.wins / p.gamesPlayed : 0;
    const top3Rate = p.gamesPlayed ? p.top3 / p.gamesPlayed : 0;
    const top5Rate = p.gamesPlayed ? p.top5 / p.gamesPlayed : 0;
    const avgPoints = p.gamesPlayed ? p.points / p.gamesPlayed : 0;
    return { ...p, winRate, top3Rate, top5Rate, avgPoints };
  });
}

function statValue(type, players, custom) {
  switch (type) {
    case 'playerCount': return players.length;
    case 'maxGames': return Math.max(...players.map(p => p.gamesPlayed), 0);
    case 'totalPoints': return players.reduce((sum, p) => sum + p.points, 0);
    case 'custom': return custom ?? '';
    default: return '';
  }
}

function renderHeaderStats(config, players) {
  const el = document.getElementById('headerStats');
  const stats = config.headerStats || [];
  el.innerHTML = stats.map(s => `
    <div class="hstat"><div class="val">${statValue(s.type, players, s.value)}</div><div class="lbl">${escapeHtml(s.label)}</div></div>
  `).join('');
}

function renderHeader(config) {
  document.getElementById('eventName').textContent = config.eventName;
  const subtitleEl = document.getElementById('eventSubtitle');
  subtitleEl.textContent = config.subtitle;
  subtitleEl.dataset.base = config.subtitle;
  document.title = config.eventName;
}

function renderLeaderboard(players, seasonComplete) {
  const tbody = document.getElementById('leaderboardBody');
  tbody.innerHTML = '';

  players.forEach((p, i) => {
    const rank = i + 1;
    const champion = seasonComplete && rank === 1;
    const crown = p.lastChampion?.toLowerCase() === 'yes' ? CROWN : '';
    const tr = document.createElement('tr');
    tr.dataset.rank = rank;
    tr.style.animationDelay = `${i * 45}ms`;
    tr.innerHTML = `
      <td class="col-rank">${champion ? CHAMPION_BADGE : `<span class="rank-badge"><span>${rank}</span></span>`}</td>
      <td class="player-name">${escapeHtml(p.name)}${crown}${nicknameHtml(p)}</td>
      <td class="col-num">${p.wins}</td>
      <td class="col-num">${p.top3}</td>
      <td class="col-num">${p.top5}</td>
      <td class="col-num points-val">${p.points.toLocaleString('en-AU')}</td>
    `;
    tr.addEventListener('click', () => openDetail(p, rank, players.length, champion, crown));
    tbody.appendChild(tr);
  });
}

function nicknameHtml(p) {
  return p.nickname ? `<span class="nickname">“${escapeHtml(p.nickname)}”</span>` : '';
}

function pct(n) {
  return Math.round(n * 100);
}

function openDetail(p, rank, totalPlayers, champion, crown) {
  const content = document.getElementById('detailContent');
  content.innerHTML = `
    <div class="detail-header">
      ${champion ? CHAMPION_BADGE : `<div class="detail-rank">${rank}</div>`}
      <div>
        <p class="detail-name">${escapeHtml(p.name)}${crown}${nicknameHtml(p)}</p>
        <p class="detail-sub">${champion ? 'Season Champion' : `Rank ${rank} of ${totalPlayers}`}</p>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="val">${p.gamesPlayed}</div><div class="lbl">Games Played</div></div>
      <div class="stat-box"><div class="val">${p.points}</div><div class="lbl">Total Points</div></div>
      <div class="stat-box"><div class="val">${p.wins}</div><div class="lbl">Wins</div></div>
      <div class="stat-box"><div class="val">${p.avgPoints.toFixed(1)}</div><div class="lbl">Avg Pts / Game</div></div>
    </div>
    <div class="bar-row">
      <div class="bar-label"><span>Win Rate</span><span>${pct(p.winRate)}%</span></div>
      <div class="bar-track"><div class="bar-fill" data-target="${pct(p.winRate)}"></div></div>
    </div>
    <div class="bar-row">
      <div class="bar-label"><span>Top 3 Finish Rate</span><span>${pct(p.top3Rate)}%</span></div>
      <div class="bar-track"><div class="bar-fill" data-target="${pct(p.top3Rate)}"></div></div>
    </div>
    <div class="bar-row">
      <div class="bar-label"><span>Top 5 Finish Rate</span><span>${pct(p.top5Rate)}%</span></div>
      <div class="bar-track"><div class="bar-fill" data-target="${pct(p.top5Rate)}"></div></div>
    </div>
  `;

  const overlay = document.getElementById('overlay');
  overlay.classList.add('open');

  requestAnimationFrame(() => {
    content.querySelectorAll('.bar-fill').forEach(bar => {
      bar.style.width = bar.dataset.target + '%';
    });
  });
}

// Dates in schedule.csv are DD/MM/YYYY
function parseDate(str) {
  const [d, m, y] = str.split('/').map(Number);
  return new Date(y, m - 1, d);
}

// All games are shown, soonest first (undated ones listed last); completed
// games (Complete=Yes) are rendered with a strikethrough rather than hidden.
function parseScheduleCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  const headers = splitCsvLine(lines[0]).map(h => h.toLowerCase());

  return lines.slice(1)
    .map(line => {
      const fields = splitCsvLine(line);
      const get = name => fields[headers.indexOf(name)] || '';
      return {
        game: get('game'),
        date: get('date') ? parseDate(get('date')) : null,
        location: get('location'),
        complete: get('complete').trim().toLowerCase() === 'yes',
      };
    })
    .sort((a, b) => (a.date ?? Infinity) - (b.date ?? Infinity));
}

function renderSchedule(games) {
  const tbody = document.getElementById('scheduleBody');

  tbody.innerHTML = games.map((g, i) => `
    <tr class="${g.complete ? 'complete' : ''}" style="animation-delay: ${i * 45}ms">
      <td class="col-rank">${g.game ? escapeHtml(g.game) : '–'}</td>
      <td class="col-num col-date">${g.date ? g.date.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '–'}</td>
      <td class="player-name col-name">${g.location ? escapeHtml(g.location) : '–'}</td>
    </tr>
  `).join('');
}

// Each season keeps its own players.csv and schedule.csv in data/<season id>/
async function loadSeason(id, config) {
  const [playersRes, scheduleRes] = await Promise.all([
    fetch(`data/${id}/players.csv`, { cache: 'no-cache' }),
    fetch(`data/${id}/schedule.csv`, { cache: 'no-cache' }),
  ]);
  const raw = parsePlayersCsv(await playersRes.text());
  const players = withDerived(raw).sort((a, b) => b.points - a.points);

  renderHeaderStats(config, players);
  renderLeaderboard(players, config.seasons.find(s => s.id === id).complete);
  renderSchedule(parseScheduleCsv(await scheduleRes.text()));
}

function renderSeasonSelect(config) {
  const select = document.getElementById('seasonSelect');
  select.innerHTML = config.seasons.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
  select.value = config.currentSeason;
  select.addEventListener('change', () => loadSeason(select.value, config));
}

function showView(view) {
  document.getElementById('leaderboard').hidden = view !== 'leaderboard';
  document.querySelector('.hint').hidden = view !== 'leaderboard';
  document.getElementById('schedule').hidden = view !== 'schedule';
  document.querySelectorAll('.view-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === view);
  });

  const subtitleEl = document.getElementById('eventSubtitle');
  const base = subtitleEl.dataset.base;
  subtitleEl.textContent = view === 'schedule' ? base.replace(/leaderboard/i, 'Schedule') : base;
}

function closeDetail() {
  document.getElementById('overlay').classList.remove('open');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function init() {
  const overlay = document.getElementById('overlay');
  document.getElementById('closeBtn').addEventListener('click', closeDetail);
  document.querySelectorAll('.view-tab').forEach(tab => {
    tab.addEventListener('click', () => showView(tab.dataset.view));
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeDetail();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDetail();
  });

  // no-cache: GitHub Pages lets browsers reuse JSON for 10 minutes, so results looked stale after a push
  const configRes = await fetch(CONFIG_URL, { cache: 'no-cache' });
  const config = await configRes.json();

  renderHeader(config);
  renderSeasonSelect(config);
  await loadSeason(config.currentSeason, config);
}

init();

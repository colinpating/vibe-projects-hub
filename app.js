const STATUS_OPTIONS = ["active", "paused", "archived"];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATES_KEY = "vph-dates";
const DATES_TTL_MS = 6 * 60 * 60 * 1000;
const RECENT_DAYS = 14;

const state = { projects: [] };

const ui = {
  groups: document.getElementById("groups"),
  errorState: document.getElementById("error-state")
};

function isDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

// "2026-11-18" is a calendar day; read it as local so it doesn't shift a day west of UTC
function toDate(value) {
  return DATE_ONLY.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value);
}

function formatDate(value) {
  return toDate(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function isRecent(value) {
  return Date.now() - toDate(value).getTime() < RECENT_DAYS * 24 * 60 * 60 * 1000;
}

function escapeHtml(input) {
  return String(input)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeProject(item) {
  const status = String(item?.status ?? "").toLowerCase();
  return {
    id: String(item?.id ?? crypto.randomUUID()),
    title: String(item?.title ?? "Untitled project"),
    description: String(item?.description ?? ""),
    url: String(item?.url ?? "#"),
    group: String(item?.group ?? "Other"),
    status: STATUS_OPTIONS.includes(status) ? status : "archived",
    updated: isDate(item?.updated) ? String(item.updated) : null,
    repo: item?.repo ? String(item.repo) : null,
    path: item?.path ? String(item.path) : null
  };
}

const newest = (a, b) => (b.updated ? toDate(b.updated).getTime() : 0) - (a.updated ? toDate(a.updated).getTime() : 0);

const directory = {
  dynasty: ['desk', 'Dynasty Desk', 'Track your lineup, compare player prices and plan your draft.'],
  'ktc-redux': ['trades', 'KTC Redux', 'Build a trade and compare the price with what each lineup gains.'],
  maxpf: ['season', 'MaxPF', 'Check playoff odds, draft order and next season’s outlook.'],
  'nfl-prospect-model': ['prospects', 'Prospects', 'Compare rookie projections, payout prices and past draft classes.']
};

function projectMarkup(project) {
  const [dest, title, description] = directory[project.path] || ['', project.title, project.description];
  const url = dest ? office.link(dest) : project.url;
  const date = project.updated
    ? `<span class="${isRecent(project.updated) ? "recent" : ""}">${formatDate(project.updated)}</span>`
    : "";
  const status = project.status === "active" ? "" : `<span>${project.status === "paused" ? "Paused" : "Archived"}</span>`;
  return `
    <li>
      <a class="project" href="${escapeHtml(url)}">
        <h3 class="project-title">${escapeHtml(title)}</h3>
        ${project.description ? `<p class="project-desc">${escapeHtml(description)}</p>` : ""}
        <p class="project-meta">${date}${status}</p>
      </a>
    </li>`;
}

// Lead with the two leagues. Keep the other groups and scoped date order.
function render() {
  const byGroup = new Map();
  [...state.projects].sort(newest).forEach((project) => {
    if (!byGroup.has(project.group)) {
      byGroup.set(project.group, []);
    }
    byGroup.get(project.group).push(project);
  });
  const order = name => name === 'Fantasy football' ? -1 : name === 'Other' ? 1 : 0;
  const groups = [...byGroup.entries()].sort(([a], [b]) => order(a) - order(b));
  const slug = (group) => `group-${group.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  ui.groups.innerHTML = groups.map(([group, projects]) => `
    <section class="group" aria-labelledby="${slug(group)}">
      <h2 class="group-title" id="${slug(group)}">${escapeHtml(group)}</h2>
      <ul class="projects">${projects.map(projectMarkup).join("")}</ul>
    </section>`).join("");
}

function readDateCache() {
  try {
    return JSON.parse(localStorage.getItem(DATES_KEY) || "{}");
  } catch (error) {
    return {};
  }
}

// Each date is its project's last commit on GitHub (for a page in this repo, the last commit to its folder), looked
// up in the browser and kept for six hours; the "updated" date in projects.json shows until then, or if GitHub can't
// be reached.
async function refreshDates() {
  const cache = readDateCache();
  const now = Date.now();
  let changed = false;
  await Promise.allSettled(state.projects.filter((project) => project.repo).map(async (project) => {
    const key = `${project.repo}/${project.path ?? ""}`;
    let date = cache[key] && now - cache[key].at < DATES_TTL_MS ? cache[key].date : null;
    if (!date) {
      const query = `per_page=1${project.path ? `&path=${encodeURIComponent(project.path)}` : ""}`;
      const response = await fetch(`https://api.github.com/repos/${project.repo}/commits?${query}`, { headers: { Accept: "application/vnd.github+json" } });
      if (!response.ok) {
        throw new Error(`GitHub ${response.status} for ${project.repo}`);
      }
      const commits = await response.json();
      date = commits?.[0]?.commit?.committer?.date ?? null;
      if (!isDate(date)) {
        return;
      }
      cache[key] = { date, at: now };
    }
    if (date !== project.updated) {
      project.updated = date;
      changed = true;
    }
  }));
  try {
    localStorage.setItem(DATES_KEY, JSON.stringify(cache));
  } catch (error) {
    // no storage: look the dates up again next visit
  }
  if (changed) {
    render();
  }
}

async function init() {
  try {
    const response = await fetch("./data/projects.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to load projects.json: ${response.status}`);
    }
    const parsed = await response.json();
    if (!Array.isArray(parsed)) {
      throw new Error("projects.json must be an array of project objects.");
    }
    state.projects = parsed.map(normalizeProject);
    render();
    refreshDates();
  } catch (error) {
    console.error(error);
    ui.errorState.hidden = false;
  }
}

init();

document.addEventListener("office-league", render);
document.addEventListener("office-theme", render);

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
    path: item?.path ? String(item.path) : null,
    paths: Array.isArray(item?.paths) ? item.paths.filter((x) => typeof x === "string" && x).map(String) : null
  };
}

const newest = (a, b) => (b.updated ? toDate(b.updated).getTime() : 0) - (a.updated ? toDate(a.updated).getTime() : 0);

function projectMarkup(project) {
  const date = project.updated
    ? `<span class="${isRecent(project.updated) ? "recent" : ""}">Updated ${formatDate(project.updated)}</span>`
    : "";
  const status = project.status === "active" ? "" : `<span>${project.status === "paused" ? "Paused" : "Archived"}</span>`;
  return `
    <li>
      <a class="project" href="${escapeHtml(project.url)}">
        <h3 class="project-title">${escapeHtml(project.title)}<span class="sr-only"> (opens in a new tab)</span></h3>
        ${project.description ? `<p class="project-desc">${escapeHtml(project.description)}</p>` : ""}
        <p class="project-meta">${date}${status}</p>
      </a>
    </li>`;
}

// Groups in order of their latest change, "Other" last; projects newest first within each
function render() {
  const byGroup = new Map();
  [...state.projects].sort(newest).forEach((project) => {
    if (!byGroup.has(project.group)) {
      byGroup.set(project.group, []);
    }
    byGroup.get(project.group).push(project);
  });
  const groups = [...byGroup.entries()].sort(([a], [b]) => (a === "Other") - (b === "Other"));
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
    const paths = project.paths?.length ? project.paths : [project.path ?? ""];
    const key = `${project.repo}/${paths.join("+")}`;
    let date = cache[key] && now - cache[key].at < DATES_TTL_MS ? cache[key].date : null;
    if (!date) {
      // A page that reads data from other folders counts the newest commit to any of them.
      const dates = await Promise.all(paths.map(async (path) => {
        const query = `per_page=1${path ? `&path=${encodeURIComponent(path)}` : ""}`;
        const response = await fetch(`https://api.github.com/repos/${project.repo}/commits?${query}`, { headers: { Accept: "application/vnd.github+json" } });
        if (!response.ok) {
          throw new Error(`GitHub ${response.status} for ${project.repo}`);
        }
        const commits = await response.json();
        return commits?.[0]?.commit?.committer?.date ?? null;
      }));
      date = dates.filter(isDate).sort((a, b) => toDate(b).getTime() - toDate(a).getTime())[0] ?? null;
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

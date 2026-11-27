const STATUS_OPTIONS = ["all", "active", "paused", "archived"];

const state = {
  allProjects: [],
  query: "",
  status: "all",
  tag: "all"
};

const ui = {
  search: document.getElementById("search-input"),
  statusFilters: document.getElementById("status-filters"),
  tagFilters: document.getElementById("tag-filters"),
  cardsGrid: document.getElementById("cards-grid"),
  resultsCount: document.getElementById("results-count"),
  emptyState: document.getElementById("empty-state"),
  errorState: document.getElementById("error-state")
};

function toTitleCase(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATES_KEY = "vph-dates";
const DATES_TTL_MS = 6 * 60 * 60 * 1000;

function isDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

// "2026-11-18" is a calendar day; read it as local so it doesn't shift a day west of UTC
function formatDate(value) {
  const date = DATE_ONLY.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function normalizeProject(item) {
  return {
    id: String(item?.id ?? crypto.randomUUID()),
    title: String(item?.title ?? "Untitled Project"),
    description: String(item?.description ?? "No description provided."),
    url: String(item?.url ?? "#"),
    tags: safeArray(item?.tags).map((tag) => String(tag).trim()).filter(Boolean),
    status: STATUS_OPTIONS.includes(String(item?.status ?? "").toLowerCase())
      ? String(item.status).toLowerCase()
      : "archived",
    updated: isDate(item?.updated) ? String(item.updated) : null,
    repo: item?.repo ? String(item.repo) : null,
    path: item?.path ? String(item.path) : null
  };
}

function escapeHtml(input) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function createChip(label, value, active, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `chip${active ? " active" : ""}`;
  button.textContent = label;
  button.dataset.value = value;
  button.addEventListener("click", onClick);
  return button;
}

function getAvailableTags(projects) {
  const tags = new Set();
  projects.forEach((project) => {
    project.tags.forEach((tag) => tags.add(tag));
  });
  return [...tags].sort((a, b) => a.localeCompare(b));
}

function passesFilters(project) {
  const haystack = `${project.title} ${project.description} ${project.tags.join(" ")}`.toLowerCase();
  const matchesQuery = state.query.length === 0 || haystack.includes(state.query);
  const matchesStatus = state.status === "all" || project.status === state.status;
  const matchesTag = state.tag === "all" || project.tags.includes(state.tag);
  return matchesQuery && matchesStatus && matchesTag;
}

function renderStatusFilters() {
  ui.statusFilters.replaceChildren();
  STATUS_OPTIONS.forEach((status) => {
    const chip = createChip(
      status === "all" ? "All" : toTitleCase(status),
      status,
      state.status === status,
      () => {
        state.status = status;
        render();
      }
    );
    ui.statusFilters.append(chip);
  });
}

function renderTagFilters(projects) {
  const tags = getAvailableTags(projects);
  ui.tagFilters.replaceChildren();

  const allChip = createChip("All Tags", "all", state.tag === "all", () => {
    state.tag = "all";
    render();
  });
  ui.tagFilters.append(allChip);

  tags.forEach((tag) => {
    const chip = createChip(tag, tag, state.tag === tag, () => {
      state.tag = tag;
      render();
    });
    ui.tagFilters.append(chip);
  });

  if (state.tag !== "all" && !tags.includes(state.tag)) {
    state.tag = "all";
  }
}

function renderCards(projects) {
  ui.cardsGrid.replaceChildren();

  projects.forEach((project) => {
    const article = document.createElement("article");
    const safeTitle = escapeHtml(project.title);
    const safeDescription = escapeHtml(project.description);
    const safeStatus = escapeHtml(project.status);
    const tagsMarkup = project.tags
      .slice(0, 4)
      .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
      .join("");

    article.innerHTML = `
      <a class="card" href="${escapeHtml(project.url)}" target="_blank" rel="noopener noreferrer">
        <h2 class="card-title">${safeTitle}</h2>
        <p class="card-description">${safeDescription}</p>
        <div class="card-meta">
          <span class="status-badge status-${safeStatus}">${safeStatus}</span>
          <span class="updated" data-updated-for="${escapeHtml(project.id)}">${project.updated ? `Updated ${formatDate(project.updated)}` : ""}</span>
        </div>
        <div class="tag-list">${tagsMarkup || "<span class='tag'>untagged</span>"}</div>
      </a>
    `;
    ui.cardsGrid.append(article);
  });
}

function renderResultsCount(total, shown) {
  ui.resultsCount.textContent = `${shown} of ${total} projects`;
}

function render() {
  const filtered = state.allProjects.filter(passesFilters);
  renderStatusFilters();
  renderTagFilters(state.allProjects);
  renderCards(filtered);
  renderResultsCount(state.allProjects.length, filtered.length);
  ui.emptyState.hidden = filtered.length > 0;
}

function showError() {
  ui.errorState.hidden = false;
  ui.emptyState.hidden = true;
  ui.cardsGrid.replaceChildren();
  ui.resultsCount.textContent = "0 projects";
}

function showUpdated(project) {
  document.querySelectorAll(`[data-updated-for="${CSS.escape(project.id)}"]`).forEach((el) => {
    el.textContent = project.updated ? `Updated ${formatDate(project.updated)}` : "";
  });
}

function readDateCache() {
  try {
    return JSON.parse(localStorage.getItem(DATES_KEY) || "{}");
  } catch (error) {
    return {};
  }
}

// The date each card shows is its project's last commit on GitHub (for a page in this repo, the last commit to its
// folder), looked up in the browser and kept for six hours; the "updated" date in projects.json shows until then, or
// if GitHub can't be reached.
async function refreshDates() {
  const cache = readDateCache();
  const now = Date.now();
  await Promise.allSettled(state.allProjects.filter((project) => project.repo).map(async (project) => {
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
    project.updated = date;
    showUpdated(project);
  }));
  try {
    localStorage.setItem(DATES_KEY, JSON.stringify(cache));
  } catch (error) {
    // no storage: look the dates up again next visit
  }
}

async function init() {
  ui.search.addEventListener("input", (event) => {
    state.query = event.target.value.trim().toLowerCase();
    render();
  });

  try {
    const response = await fetch("./data/projects.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to load projects.json: ${response.status}`);
    }

    const parsed = await response.json();
    if (!Array.isArray(parsed)) {
      throw new Error("projects.json must be an array of project objects.");
    }

    state.allProjects = parsed.map(normalizeProject);
    render();
    refreshDates();
  } catch (error) {
    console.error(error);
    showError();
  }
}

init();

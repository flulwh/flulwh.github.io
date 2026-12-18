/*
 * flulwh's world — 交互层
 * 参考 brunosimon/folio-2025：开场 → 漫游 → 菜单面板（tabs/预览/内容）。
 * 场景在 scene.js（three.js，本地 vendor）。
 */

const CACHE_KEY = "flulwh.index.v2";
const CACHE_TTL = 10 * 60 * 1000;
const LANG_COLOR = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572a5", C: "#555555", "C#": "#178600", "C++": "#f34b7d", HTML: "#e34c26", CSS: "#563d7c", Kotlin: "#a97bff", Rust: "#dea584", Shell: "#89e051", Vue: "#41b883", Java: "#b07219", Go: "#00add8", Dart: "#00b4ab", Swift: "#f05138", Ruby: "#701516", Dockerfile: "#384d54" };
const REFRESH_INTERVAL = 10 * 60 * 1000;

const root = document.documentElement;
root.classList.remove("no-js");

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

const state = {
  world: null,
  repos: [],
  syncTime: null,
  loadingRepos: false,
  menuOpen: false,
  tab: "home",
};

/* ---------- 时钟 ---------- */

const clockEls = $$("[data-clock]");
const timeFmt = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const tickClock = () => {
  const text = timeFmt.format(new Date());
  clockEls.forEach((el) => { el.textContent = text; });
};
tickClock();
setInterval(tickClock, 20000);

/* ---------- 仓库数据 ---------- */

const normalizeRepo = (raw) => {
  if (!raw || typeof raw.name !== "string") return null;
  const lang = raw.language || "";
  return {
    name: raw.name,
    description: raw.description || "",
    htmlUrl: raw.html_url || "https://github.com/flulwh/" + raw.name,
    homepage: raw.homepage || "",
    stars: Number(raw.stargazers_count) || 0,
    language: lang,
    langColor: lang ? (LANG_COLOR[lang] || "#8b949e") : "#8b949e",
    pushedAt: raw.pushed_at || raw.updated_at || "",
    updatedAt: raw.updated_at || raw.pushed_at || "",
  };
};

const readCache = () => {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.repos)) return null;
    return parsed;
  } catch (err) {
    return null;
  }
};

const writeCache = (repos, syncedAt) => {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ repos, syncedAt }));
  } catch (err) { /* storage may be unavailable */ }
};

const formatDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return String(d.getMonth() + 1).padStart(2, "0") + "/" + String(d.getDate()).padStart(2, "0");
};

const formatSync = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
};

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const repoRow = (repo, index) => {
  const no = String(index + 1).padStart(2, "0");
  const desc = repo.description || "—";
  const dot = '<span class="repo__dot" style="--lang:' + escapeHtml(repo.langColor) + '"></span>';
  const lang = repo.language ? dot + escapeHtml(repo.language) + " · " : "";
  return [
    '<li class="repo">',
      '<span class="repo__no">' + no + "</span>",
      '<span class="repo__name"><a href="' + escapeHtml(repo.htmlUrl) + '" target="_blank" rel="noopener">' + escapeHtml(repo.name) + '<span aria-hidden="true">↗</span></a></span>',
      '<span class="repo__note">' + escapeHtml(desc) + "</span>",
      '<span class="repo__meta">' + lang + '<span class="repo__stars">★ ' + repo.stars + "</span> · " + formatDate(repo.pushedAt) + "</span>",
      '<a class="repo__link" href="' + escapeHtml(repo.htmlUrl) + '" target="_blank" rel="noopener" aria-label="查看 ' + escapeHtml(repo.name) + ' 源码">↗</a>',
    "</li>",
  ].join("");
};

const reposEl = $("[data-repos]");
const reposEmptyEl = $("[data-repos-empty]");
const refreshBtn = $("[data-refresh]");
const repoCountEl = $("[data-repo-count]");
const syncTimeEls = $$("[data-sync-time]");

const renderRepos = () => {
  if (!reposEl) return;
  if (!state.repos.length) {
    reposEl.innerHTML = "";
    if (reposEmptyEl) reposEmptyEl.hidden = false;
    reposEl.setAttribute("aria-busy", "false");
    return;
  }
  if (reposEmptyEl) reposEmptyEl.hidden = true;
  reposEl.innerHTML = state.repos.map(repoRow).join("");
  reposEl.setAttribute("aria-busy", "false");
  if (repoCountEl) repoCountEl.textContent = String(state.repos.length).padStart(2, "0");
  const text = formatSync(state.syncTime);
  syncTimeEls.forEach((el) => { el.textContent = text; });
};

const loadCachedRepos = () => {
  const cached = readCache();
  if (cached && cached.repos.length) {
    state.repos = cached.repos.map(normalizeRepo).filter((r) => r && r.name !== "flulwh.github.io");
    state.syncTime = cached.syncedAt || null;
    renderRepos();
    return cached;
  }
  return null;
};

const loadRepos = async (force = false) => {
  if (state.loadingRepos) return;
  state.loadingRepos = true;
  if (refreshBtn) {
    refreshBtn.disabled = true;
    refreshBtn.classList.add("is-loading");
  }
  try {
    const api = "https://api.github.com/users/flulwh/repos?per_page=100&sort=pushed";
    const res = await fetch(api, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error("GitHub API " + res.status);
    const raw = await res.json();
    if (!Array.isArray(raw)) throw new Error("Unexpected payload");
    const repos = raw.map(normalizeRepo).filter((r) => r && r.name !== "flulwh.github.io").sort((a, b) => {
      const ta = new Date(a.pushedAt || 0).getTime();
      const tb = new Date(b.pushedAt || 0).getTime();
      return tb - ta;
    });
    state.repos = repos;
    state.syncTime = new Date().toISOString();
    lastRefresh = Date.now();
    writeCache(repos, state.syncTime);
    renderRepos();
  } catch (err) {
    if (!state.repos.length) {
      try {
        const fallback = await fetch("./data/repos.json", { cache: "no-cache" });
        if (fallback.ok) {
          const data = await fallback.json();
          const repos = Array.isArray(data) ? data : (data.repos || []);
          state.repos = repos.map(normalizeRepo).filter((r) => r && r.name !== "flulwh.github.io");
          state.syncTime = (data && (data.syncedAt || data.synced_at)) || null;
          renderRepos();
        }
      } catch (err2) { /* fall back to empty state below */ }
    }
    if (!state.repos.length && reposEl) {
      reposEl.setAttribute("aria-busy", "false");
      if (reposEmptyEl) reposEmptyEl.hidden = false;
    }
  } finally {
    state.loadingRepos = false;
    if (refreshBtn) {
      refreshBtn.disabled = false;
      refreshBtn.classList.remove("is-loading");
    }
  }
};

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => { loadRepos(true); });
}

/* ---------- 菜单 ---------- */

const menuEl = $("[data-menu]");
const menuTrigger = $("[data-menu-trigger]");
const menuClose = $("[data-menu-close]");
const tabButtons = $$("[data-tab]");
const panels = $$("[data-panel]");
const previews = $$("[data-preview]");
const previewCap = $("[data-preview-cap]");
const stageEl = $("[data-stage]");
const introEl = $("[data-intro]");
const startBtn = $("[data-start]");

const CAPTIONS = {
  home: "Shanghai / 01",
  folio: "Folio — reader / 02",
  index: "Index — repos / 03",
  contact: "Say hi / 04",
};

const PREFERRED_TAB = { folio: "folio", index: "index", contact: "contact", home: "home" };

const setTab = (name, focus = false) => {
  const tab = PREFERRED_TAB[name] || "home";
  state.tab = tab;
  tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
    if (active && focus) btn.focus();
  });
  panels.forEach((panel) => {
    const active = panel.dataset.panel === tab;
    panel.classList.toggle("is-visible", active);
    panel.hidden = !active;
  });
  previews.forEach((img) => {
    img.classList.toggle("is-visible", img.dataset.preview === tab);
  });
  if (previewCap) previewCap.textContent = CAPTIONS[tab] || CAPTIONS.home;
};

const onMenuKey = (e) => {
  if (!state.menuOpen) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeMenu();
    return;
  }
  if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp") {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const order = tabButtons.map((b) => b.dataset.tab);
    const idx = Math.max(0, order.indexOf(state.tab));
    const next = order[(idx + dir + order.length) % order.length];
    e.preventDefault();
    setTab(PREFERRED_TAB[next] || "home", true);
  }
};

const openMenu = (tabName) => {
  if (state.menuOpen) {
    if (tabName) setTab(tabName);
    return;
  }
  state.menuOpen = true;
  document.body.classList.add("is-menu-open");
  if (menuEl) menuEl.setAttribute("aria-hidden", "false");
  if (menuTrigger) menuTrigger.setAttribute("aria-expanded", "true");
  if (tabName) setTab(tabName);
  if (state.world && state.world.setMenuOpen) state.world.setMenuOpen(true);
  if (menuClose) menuClose.focus();
  document.addEventListener("keydown", onMenuKey);
};

const closeMenu = () => {
  if (!state.menuOpen) return;
  state.menuOpen = false;
  document.body.classList.remove("is-menu-open");
  if (menuEl) menuEl.setAttribute("aria-hidden", "true");
  if (menuTrigger) menuTrigger.setAttribute("aria-expanded", "false");
  if (state.world && state.world.setMenuOpen) state.world.setMenuOpen(false);
  document.removeEventListener("keydown", onMenuKey);
  if (menuTrigger) menuTrigger.focus();
};

if (menuTrigger) menuTrigger.addEventListener("click", () => { state.menuOpen ? closeMenu() : openMenu(); });
if (menuClose) menuClose.addEventListener("click", () => { closeMenu(); });
if (menuEl) {
  menuEl.addEventListener("click", (e) => {
    if (e.target === menuEl) closeMenu();
  });
}
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => { setTab(btn.dataset.tab); });
});
document.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const openTab = target.closest("[data-open-tab]");
  if (openTab) {
    e.preventDefault();
    openMenu(openTab.getAttribute("data-open-tab"));
    return;
  }
  const openMenuBtn = target.closest("[data-open-menu]");
  if (openMenuBtn) {
    e.preventDefault();
    openMenu();
  }
});

/* ---------- 开场 / 进入 ---------- */

const loadingPct = $("[data-loading-pct]");
const loadingHint = $("[data-loading]");
const setLoading = (pct) => {
  if (loadingPct) loadingPct.textContent = String(Math.round(pct));
  if (loadingHint) loadingHint.style.setProperty("--p", String(pct));
};

const enterWorld = () => {
  document.body.classList.remove("is-intro");
  document.body.classList.add("is-entered");
  if (stageEl) stageEl.setAttribute("aria-hidden", "false");
  if (state.world && state.world.setEntered) state.world.setEntered(true);
  if (introEl) {
    window.setTimeout(() => {
      introEl.setAttribute("hidden", "");
    }, 900);
  }
  if (menuTrigger) menuTrigger.focus({ preventScroll: true });
};
if (startBtn) {
  startBtn.addEventListener("click", enterWorld);
}
document.addEventListener("keydown", (e) => {
  if (document.body.classList.contains("is-intro")) {
    if (e.key === "Enter" || e.key === " ") {
      if (document.activeElement === startBtn || document.activeElement === document.body) {
        e.preventDefault();
        enterWorld();
      }
    }
    return;
  }
  if (e.key === "m" || e.key === "M") {
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    e.preventDefault();
    state.menuOpen ? closeMenu() : openMenu();
  }
});

/* ---------- 启动 ---------- */

const boot = async () => {
  loadCachedRepos();
  // 先让开场按钮可用；场景异步挂载
  let pct = 8;
  setLoading(pct);
  const timer = window.setInterval(() => {
    pct = Math.min(92, pct + 6 + Math.random() * 10);
    setLoading(pct);
  }, 130);

  let world = null;
  try {
    const mod = await import("./scene.js");
    world = await mod.mountWorld($("#world-canvas"), {});
  } catch (err) {
    world = null;
  }
  window.clearInterval(timer);
  setLoading(100);

  if (!world || world.fallback) {
    const host = world && world.host;
    if ($("#world")) $("#world").classList.add("no-webgl");
    state.world = world || { fallback: true, setEntered() {}, setMenuOpen() {} };
  } else {
    state.world = world;
  }

  document.body.classList.add("is-ready");
  if (startBtn) startBtn.disabled = false;
  lastRefresh = Date.now();
  loadRepos();
  window.setInterval(() => {
    if (!document.hidden && Date.now() - lastRefresh > REFRESH_INTERVAL) loadRepos(true);
  }, 60000);
};

let lastRefresh = Date.now();
boot().catch(() => {
  document.body.classList.add("is-ready");
  if (startBtn) startBtn.disabled = false;
});

setTab("home");

// 给首帧留一点时间再显示开场按钮
window.requestAnimationFrame(() => {
  document.body.classList.add("is-booting");
});

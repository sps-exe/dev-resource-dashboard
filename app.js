import { escapeHtml, fetchTrending, filterRepos, formatNum, readFavorites, searchGitHub, sortRepos, uniqueRepos } from "./repos.js";

const STATE = {
    lists: {},
    favorites: readFavorites(readStorage("devpulse_favs")),
    activeTab: "trending",
    activeCategory: "ai",
    searchQuery: "",
    trendingSort: "velocity",
    allSort: "stars-desc",
    allLangFilter: "All"
};

const $ = (id) => document.getElementById(id);

// Browsers can block localStorage, and it can be full.
function readStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

// 1. Data
async function loadList(key) {
    STATE.lists[key] = { loading: true, repos: [] };
    renderView();
    try {
        let repos = key === "trending" ? await fetchTrending() : await searchGitHub("topic:" + key, 18);
        STATE.lists[key] = { repos: repos };
        refreshFavorites(repos);
    } catch (error) {
        STATE.lists[key] = { repos: [], error: error.message };
    }
    renderView();
}

function loadedRepos() {
    return uniqueRepos(Object.values(STATE.lists).flatMap((list) => list.repos));
}

function refreshFavorites(repos) {
    let fresh = new Map(repos.map((repo) => [repo.full_name, repo]));
    if (!STATE.favorites.some((repo) => fresh.has(repo.full_name))) return;
    STATE.favorites = STATE.favorites.map((repo) => fresh.get(repo.full_name) || repo);
    saveFavorites();
}

function saveFavorites() {
    return writeStorage("devpulse_favs", JSON.stringify(STATE.favorites));
}

function isFavorite(fullName) {
    return STATE.favorites.some((repo) => repo.full_name === fullName);
}

// 2. Rendering
function favButton(repo, className) {
    let isFav = isFavorite(repo.full_name);
    let name = escapeHtml(repo.full_name);
    return `<button class="${className} ${isFav ? "active" : ""}" data-action="toggle-fav" data-repo="${name}" aria-pressed="${isFav}" aria-label="Save ${name}">${isFav ? "♥" : "♡"}</button>`;
}

function copyButton(repo) {
    let name = escapeHtml(repo.full_name);
    return `<button class="icon-btn" data-action="copy-url" data-repo="${name}" aria-label="Copy link to ${name}" title="Copy link">⧉</button>`;
}

function githubLink(repo) {
    return `<a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" class="btn-view-repo" aria-label="View ${escapeHtml(repo.full_name)} on GitHub">GitHub ↗</a>`;
}

function openButton(repo) {
    let name = escapeHtml(repo.full_name);
    return `<button class="open-btn" data-action="open-modal" data-repo="${name}">${name.replace("/", "/<wbr>")}</button>`;
}

function buildPodiumCard(repo, index) {
    return `
        <div class="podium-card rank-${index + 1}" data-action="open-modal" data-repo="${escapeHtml(repo.full_name)}">
            <span class="podium-rank">${index + 1}</span>
            <div class="podium-velocity">${formatNum(repo.velocity)} stars/day</div>
            <h3 class="podium-name">${openButton(repo)}</h3>
            <div class="podium-desc">${escapeHtml(repo.description)}</div>
            <div class="podium-meta">
                <span class="podium-stars">★ ${formatNum(repo.stars)}</span>
                <span class="podium-lang">${escapeHtml(repo.language)}</span>
                <div class="podium-actions">
                    ${copyButton(repo)}
                    ${favButton(repo, "icon-btn fav-btn")}
                    ${githubLink(repo)}
                </div>
            </div>
        </div>`;
}

function buildTrendRow(repo, index) {
    return `
        <div class="trend-row" data-action="open-modal" data-repo="${escapeHtml(repo.full_name)}">
            <span class="trend-rank">${index + 4}</span>
            <div class="trend-info">
                <h3 class="trend-name">${openButton(repo)}</h3>
                <div class="trend-desc">${escapeHtml(repo.description)}</div>
            </div>
            <span class="trend-velocity">${formatNum(repo.velocity)}/day</span>
            <span class="trend-stars">★ ${formatNum(repo.stars)}</span>
            ${favButton(repo, "trend-fav-btn")}
        </div>`;
}

function buildCard(repo) {
    return `
        <div class="repo-card" data-action="open-modal" data-repo="${escapeHtml(repo.full_name)}">
            <div class="repo-card-top">
                <span class="repo-card-lang">${escapeHtml(repo.language)}</span>
                <span class="repo-velocity-badge">${formatNum(repo.velocity)}/day</span>
            </div>
            <h3 class="repo-card-name">${openButton(repo)}</h3>
            <div class="repo-card-desc">${escapeHtml(repo.description)}</div>
            <div class="repo-card-footer">
                <span class="repo-stars">★ ${formatNum(repo.stars)}</span>
                <div class="repo-actions">
                    ${copyButton(repo)}
                    ${favButton(repo, "icon-btn fav-btn")}
                    ${githubLink(repo)}
                </div>
            </div>
        </div>`;
}

function buildPlaceholder(list, key) {
    if (list.loading) return '<div class="loading-skeleton"></div>'.repeat(key === "trending" ? 3 : 6);
    return `
        <div class="empty-state load-error" role="alert">
            <p>${escapeHtml(list.error)}</p>
            <button class="btn-outline" data-action="retry" data-list="${key}">Try again</button>
        </div>`;
}

function renderTrending() {
    let list = STATE.lists.trending;
    let repos = sortRepos(list.repos, STATE.trendingSort).slice(0, 30);
    let ready = !list.loading && !list.error;

    $("hstatTotal").textContent = ready ? list.repos.length : "--";
    $("podiumGrid").innerHTML = ready ? repos.slice(0, 3).map(buildPodiumCard).join("") : buildPlaceholder(list, "trending");
    $("trendingList").innerHTML = repos.slice(3).map(buildTrendRow).join("");
}

function renderCategory() {
    let key = STATE.activeCategory;
    let list = STATE.lists[key];
    let ready = !list.loading && !list.error;
    let repos = filterRepos(list.repos, STATE.searchQuery);

    $("categoryGrid").innerHTML = ready ? repos.map(buildCard).join("") : buildPlaceholder(list, key);
    $("catNoResults").classList.toggle("hidden", !ready || repos.length > 0);
}

function renderAllRepos() {
    let loaded = loadedRepos();
    populateLangFilter(loaded);

    let trending = STATE.lists.trending;
    if (loaded.length === 0 && (trending.loading || trending.error)) {
        $("allRepoGrid").innerHTML = buildPlaceholder(trending, "trending");
        $("allNoResults").classList.add("hidden");
        return;
    }

    let repos = sortRepos(filterRepos(loaded, STATE.searchQuery, STATE.allLangFilter), STATE.allSort);
    $("allRepoGrid").innerHTML = repos.map(buildCard).join("");
    $("allNoResults").classList.toggle("hidden", repos.length > 0);
}

function renderFavorites() {
    let repos = filterRepos(STATE.favorites, STATE.searchQuery);
    $("favGrid").innerHTML = repos.map(buildCard).join("");
    $("favEmptyState").classList.toggle("hidden", STATE.favorites.length > 0);
    $("favNoResults").classList.toggle("hidden", STATE.favorites.length === 0 || repos.length > 0);
    $("clearFavsBtn").classList.toggle("hidden", STATE.favorites.length === 0);
}

function renderView() {
    let focused = document.activeElement;

    if (STATE.activeTab === "trending") renderTrending();
    else if (STATE.activeTab === "categories") renderCategory();
    else if (STATE.activeTab === "all") renderAllRepos();
    else renderFavorites();

    $("favBadge").textContent = STATE.favorites.length;
    $("hstatFavs").textContent = STATE.favorites.length;

    if (!focused.isConnected) restoreFocus(focused.dataset.action, focused.dataset.repo);
}

// Redrawing the cards removes the focused button, so keyboard users are put back where they were.
function restoreFocus(action, repo) {
    let view = $("view-" + STATE.activeTab);
    let buttons = [...view.querySelectorAll("button[data-repo]")];
    let target = buttons.find((button) => button.dataset.action === action && button.dataset.repo === repo)
        || buttons[0]
        || view.querySelector(".empty-state:not(.hidden) button")
        || document.querySelector(".nav-tab.active");
    target.focus({ preventScroll: true });
}

function populateLangFilter(repos) {
    let langs = [...new Set(repos.map((repo) => repo.language))].sort();
    let select = $("langFilter");
    if (select.options.length === langs.length + 1) return;

    select.innerHTML = '<option value="All">All languages</option>' +
        langs.map((lang) => `<option>${escapeHtml(lang)}</option>`).join("");
    select.value = STATE.allLangFilter;
}

function setPressed(buttons, active) {
    for (let button of buttons) {
        button.classList.toggle("active", button === active);
        button.setAttribute("aria-pressed", button === active);
    }
}

// 3. Actions
function switchTab(tabId) {
    STATE.activeTab = tabId;

    for (let tab of document.querySelectorAll(".nav-tab")) {
        tab.classList.toggle("active", tab.dataset.tab === tabId);
        if (tab.dataset.tab === tabId) tab.setAttribute("aria-current", "page");
        else tab.removeAttribute("aria-current");
    }
    for (let content of document.querySelectorAll(".tab-content")) {
        content.classList.toggle("active", content.id === "view-" + tabId);
    }

    if (tabId === "trending") setSearch("");
    if (tabId === "categories") showCategory();
    else renderView();
    window.scrollTo(0, 0);
}

function showCategory() {
    let list = STATE.lists[STATE.activeCategory];
    if (!list || list.error) loadList(STATE.activeCategory);
    else renderView();
}

function setSearch(text) {
    $("globalSearch").value = text;
    STATE.searchQuery = text;
}

function findRepo(fullName) {
    return loadedRepos().concat(STATE.favorites).find((repo) => repo.full_name === fullName);
}

function toggleFavorite(repo) {
    let wasFav = isFavorite(repo.full_name);
    if (wasFav) {
        STATE.favorites = STATE.favorites.filter((fav) => fav.full_name !== repo.full_name);
    } else {
        STATE.favorites.push(repo);
    }

    if (!saveFavorites()) {
        showToast("Your browser is not saving data, so this change will be lost when you close the page", "error");
    } else {
        showToast(wasFav ? "Removed from favorites" : "Added to favorites", wasFav ? "" : "success");
    }
    renderView();
}

function openModal(repo) {
    let name = escapeHtml(repo.full_name);
    let isFav = isFavorite(repo.full_name);
    let pushed = repo.pushed_at ? "Last pushed: " + new Date(repo.pushed_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : "";

    $("modalContent").innerHTML = `
        <div class="modal-header-top">
            <span class="repo-card-lang">${escapeHtml(repo.language)}</span>
        </div>
        <h2 class="modal-title" id="modalTitle">${name}</h2>
        <p class="modal-desc">${escapeHtml(repo.description)}</p>
        <div class="modal-stats">
            <div class="modal-stat"><span class="modal-stat-val">★ ${formatNum(repo.stars)}</span><span class="modal-stat-label">Stars</span></div>
            <div class="modal-stat"><span class="modal-stat-val">⑂ ${formatNum(repo.forks)}</span><span class="modal-stat-label">Forks</span></div>
            <div class="modal-stat"><span class="modal-stat-val">${formatNum(repo.velocity)}</span><span class="modal-stat-label">Stars/Day</span></div>
        </div>
        <p class="modal-meta">${pushed}</p>
        <div class="modal-actions">
            <a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" class="modal-btn-primary">Open on GitHub ↗</a>
            <button class="modal-btn-secondary ${isFav ? "active" : ""}" data-action="toggle-fav" data-repo="${name}">${isFav ? "♥ Saved" : "♡ Save"}</button>
            <button class="modal-btn-secondary" data-action="copy-url" data-repo="${name}">Copy link</button>
        </div>`;
    $("repoModal").dataset.repo = repo.full_name;
    $("repoModal").showModal();
}

async function copyLink(repo) {
    try {
        await navigator.clipboard.writeText(repo.html_url);
        showToast("Link copied", "success");
    } catch {
        showToast("Your browser blocked copying", "error");
    }
}

function showToast(message, type) {
    let container = $("toastContainer");
    // An open dialog covers the rest of the page, so the message has to be inside it.
    ($("repoModal").open ? $("repoModal") : document.body).append(container);

    let toast = document.createElement("div");
    toast.className = "toast " + type;
    toast.textContent = message;
    container.replaceChildren(toast);
    setTimeout(() => toast.remove(), 3000);
}

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $("themeIcon").textContent = theme === "dark" ? "☽" : "☀";
}

// 4. Events
setTheme(readStorage("devpulse_theme") === "light" ? "light" : "dark");
loadList("trending");

$("themeToggle").addEventListener("click", () => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    writeStorage("devpulse_theme", document.documentElement.dataset.theme);
});

for (let tab of document.querySelectorAll(".nav-tab")) {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
}
$("logoBtn").addEventListener("click", () => switchTab("trending"));
$("favNavBtn").addEventListener("click", () => switchTab("favorites"));
$("exploreBtn").addEventListener("click", () => switchTab("trending"));

$("globalSearch").addEventListener("input", (event) => {
    STATE.searchQuery = event.target.value;
    if (STATE.activeTab !== "trending") renderView();
    else if (STATE.searchQuery.trim() !== "") switchTab("all");
});

$("trendingSort").addEventListener("change", (event) => {
    STATE.trendingSort = event.target.value;
    renderView();
});

$("categoryChips").addEventListener("click", (event) => {
    let chip = event.target.closest(".chip");
    if (!chip) return;
    setPressed(document.querySelectorAll(".chip"), chip);
    STATE.activeCategory = chip.dataset.category;
    showCategory();
});

$("langFilter").addEventListener("change", (event) => {
    STATE.allLangFilter = event.target.value;
    renderView();
});

$("allSort").addEventListener("change", (event) => {
    STATE.allSort = event.target.value;
    renderView();
});

for (let button of document.querySelectorAll(".vtoggle")) {
    button.addEventListener("click", () => {
        $("allRepoGrid").classList.toggle("list-mode", button.id === "listBtn");
        setPressed(document.querySelectorAll(".vtoggle"), button);
    });
}

$("clearFiltersBtn").addEventListener("click", () => {
    setSearch("");
    STATE.allLangFilter = "All";
    $("langFilter").value = "All";
    renderView();
    $("globalSearch").focus();
});

$("clearFavsBtn").addEventListener("click", () => {
    if (!confirm("Remove all " + STATE.favorites.length + " saved repositories?")) return;
    STATE.favorites = [];
    saveFavorites();
    renderView();
    $("exploreBtn").focus();
});

$("modalClose").addEventListener("click", () => $("repoModal").close());

$("repoModal").addEventListener("close", () => {
    document.body.append($("toastContainer"));
    let focused = document.activeElement;
    if (focused === document.body || $("repoModal").contains(focused)) restoreFocus("open-modal", $("repoModal").dataset.repo);
});

document.addEventListener("click", (event) => {
    if (event.target === $("repoModal")) return $("repoModal").close();

    let target = event.target.closest("a, [data-action]");
    let action = target?.dataset.action;
    if (action === "retry") return loadList(target.dataset.list);

    let repo = action && findRepo(target.dataset.repo);
    if (!repo) return;
    if (action === "open-modal") openModal(repo);
    if (action === "copy-url") copyLink(repo);
    if (action === "toggle-fav") {
        toggleFavorite(repo);
        if ($("repoModal").open) {
            let isFav = isFavorite(repo.full_name);
            target.classList.toggle("active", isFav);
            target.textContent = isFav ? "♥ Saved" : "♡ Save";
        }
    }
});

window.addEventListener("storage", (event) => {
    if (event.key !== "devpulse_favs" && event.key !== null) return;
    STATE.favorites = readFavorites(readStorage("devpulse_favs"));
    renderView();
});

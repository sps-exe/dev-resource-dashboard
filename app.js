import { escapeHtml, fetchTrending, filterRepos, formatNum, fullNum, howItWorks, ordinal, places, readFavorites, searchGitHub, sortRepos, uniqueRepos } from "./repos.js";

const TABS = ["ranking", "topics", "all", "saved"];
const STATE = {
    lists: {},
    favorites: readFavorites(readStorage("devpulse_favs")),
    activeTab: "ranking",
    activeTopic: "ai",
    searchQuery: "",
    rankBy: "velocity",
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
        STATE.lists[key] = key === "ranking" ? await fetchTrending() : { repos: await searchGitHub("topic:" + key, 18) };
        refreshFavorites(STATE.lists[key].repos);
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
function favButton(repo) {
    let isFav = isFavorite(repo.full_name);
    let name = escapeHtml(repo.full_name);
    return `<button type="button" class="button plain" data-action="toggle-fav" data-repo="${name}" aria-pressed="${isFav}" aria-label="Save ${name}">${isFav ? "Saved" : "Save"}</button>`;
}

function openButton(repo, text) {
    return `<button type="button" class="open-btn" data-action="open-modal" data-repo="${escapeHtml(repo.full_name)}">${text}</button>`;
}

function buildRow(repo, place) {
    let byDay = STATE.rankBy === "velocity";
    let other = byDay ? place.total : place.day;
    let moved = other - place.now;
    let move = moved === 0 ? "same place" : `${moved > 0 ? "up" : "down"} ${Math.abs(moved)}`;
    let owner = repo.full_name.split("/")[0];
    return `
        <li class="row" value="${place.now}">
            <span class="rank">${place.now}</span>
            <div class="who">
                <h3>${openButton(repo, escapeHtml(repo.name))}</h3>
                <p>${escapeHtml(owner)}, ${ordinal(other)} by ${byDay ? "total stars" : "stars per day"}, <b>${move}</b></p>
            </div>
            <span class="number">${byDay ? fullNum(repo.velocity) + "<small>a day</small>" : fullNum(repo.stars) + "<small>stars</small>"}</span>
            <span class="track" aria-hidden="true"><span class="comet" data-size="${byDay ? repo.velocity : repo.stars}"></span></span>
        </li>`;
}

function buildCard(repo) {
    let name = escapeHtml(repo.full_name);
    return `
        <article class="card">
            <h2>${openButton(repo, name.replace("/", "/<wbr>"))}</h2>
            <p class="desc">${escapeHtml(repo.description)}</p>
            <p class="facts"><b>${formatNum(repo.stars)}</b> stars, <b>${formatNum(repo.velocity)}</b> a day on average<br>${escapeHtml(repo.language)}</p>
            <div class="actions">
                ${favButton(repo)}
                <a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" class="button plain" aria-label="Open ${name} on GitHub">GitHub</a>
            </div>
        </article>`;
}

function buildPlaceholder(list, key) {
    if (list.loading) {
        return key === "ranking"
            ? `<p class="hint">Asking GitHub for today's numbers…</p><ol class="rows waiting" aria-hidden="true">${'<li class="row"><span class="track"><span class="comet"></span></span></li>'.repeat(10)}</ol>`
            : '<p>Asking GitHub…</p>' + '<div class="card waiting"></div>'.repeat(6);
    }
    return `
        <div class="load-error" role="alert">
            <p>${escapeHtml(list.error)}</p>
            <button type="button" class="button" data-action="retry" data-list="${key}">Try again</button>
        </div>`;
}

function renderRanking() {
    let list = STATE.lists.ranking;
    let ready = !list.loading && !list.error;
    for (let id of ["how", "rest", "rankingHint"]) $(id).hidden = !ready;
    if (!ready) {
        $("topTen").innerHTML = buildPlaceholder(list, "ranking");
        return;
    }

    $("compared").textContent = list.repos.length;
    let place = places(list.repos);
    let repos = sortRepos(list.repos, STATE.rankBy).slice(0, 30);
    let rows = repos.map((repo, index) => buildRow(repo, { ...place.get(repo.full_name), now: index + 1 }));
    $("topTen").innerHTML = `<ol class="rows">${rows.slice(0, 10).join("")}</ol>`;
    $("restRows").innerHTML = `<ol class="rows" start="11">${rows.slice(10).join("")}</ol>`;

    // Set from here because the page's security policy refuses style attributes.
    let longest = STATE.rankBy === "velocity" ? repos[0].velocity : repos[0].stars;
    for (let comet of document.querySelectorAll(".comet[data-size]")) {
        comet.style.width = Math.max(1, comet.dataset.size / longest * 100) + "%";
    }
    renderHow(list);
}

function sumLine(repo) {
    return `
        <p class="sum">
            <span><b>${fullNum(repo.stars)}</b> stars</span> <i>÷</i>
            <span><b>${fullNum(repo.days)}</b> ${Math.round(repo.days) === 1 ? "day" : "days"} old</span> <i>=</i>
            <span class="answer"><b>${fullNum(repo.velocity)}</b> a day</span>
        </p>`;
}

function renderHow(list) {
    let how = howItWorks(list);
    let name = (repo) => `<b>${escapeHtml(repo.name)}</b>`;
    $("howSteps").innerHTML = `
        <li>
            <h3>Collect</h3>
            <p>We ask GitHub for its most-starred projects with more than 50,000 stars: <b>${list.counts[0]}</b> of all time and
            <b>${list.counts[1]}</b> from the past year. ${how.repeats} ${how.repeats === 1 ? "is" : "are"} in both lists, so <b>${list.repos.length}</b> are compared.</p>
        </li>
        <li>
            <h3>Divide stars by age</h3>
            <p>${name(how.fastest)}, created ${dateText(how.fastest.created_at)}:</p>
            ${sumLine(how.fastest)}
            <p>${name(how.biggest)}, created ${dateText(how.biggest.created_at)}:</p>
            ${sumLine(how.biggest)}
        </li>
        <li>
            <h3>Sort by the answer</h3>
            <p>${how.fastest === how.biggest
                ? `${name(how.fastest)} has the most stars and also gains them fastest, so it leads both rankings.`
                : `${name(how.fastest)} moves from ${ordinal(how.fastestTotalPlace)} by total stars to <b>1st</b>.
                   ${name(how.biggest)} moves from 1st to <b>${ordinal(how.biggestDayPlace)}</b>.`}</p>
            <p><b>Without this step,</b> a top ten by total stars would miss <b>${how.hiddenByTotal}</b> of the ten fastest.</p>
        </li>`;
}

function dateText(date) {
    return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function renderTopic() {
    let key = STATE.activeTopic;
    let list = STATE.lists[key];
    let ready = !list.loading && !list.error;
    let repos = filterRepos(list.repos, STATE.searchQuery);

    $("topicGrid").innerHTML = ready ? repos.map(buildCard).join("") : buildPlaceholder(list, key);
    $("topicNone").hidden = !ready || repos.length > 0;
}

function renderAllRepos() {
    let loaded = loadedRepos();
    populateLangFilter(loaded);

    let ranking = STATE.lists.ranking;
    if (loaded.length === 0 && (ranking.loading || ranking.error)) {
        $("allGrid").innerHTML = ranking.loading ? '<div class="card waiting"></div>'.repeat(6) : buildPlaceholder(ranking, "ranking");
        $("allNone").hidden = true;
        return;
    }

    let repos = sortRepos(filterRepos(loaded, STATE.searchQuery, STATE.allLangFilter), STATE.allSort);
    $("allGrid").innerHTML = repos.map(buildCard).join("");
    $("allNone").hidden = repos.length > 0;
}

function renderFavorites() {
    let repos = filterRepos(STATE.favorites, STATE.searchQuery);
    $("favGrid").innerHTML = repos.map(buildCard).join("");
    $("favEmpty").hidden = STATE.favorites.length > 0;
    $("favNone").hidden = STATE.favorites.length === 0 || repos.length > 0;
    $("clearFavsBtn").hidden = STATE.favorites.length === 0;
}

function renderView() {
    let focused = document.activeElement;

    if (STATE.activeTab === "ranking") renderRanking();
    else if (STATE.activeTab === "topics") renderTopic();
    else if (STATE.activeTab === "all") renderAllRepos();
    else renderFavorites();

    $("favBadge").textContent = STATE.favorites.length;

    if (!focused.isConnected) restoreFocus(focused.dataset.action, focused.dataset.repo);
}

// Redrawing the cards removes the focused button, so keyboard users are put back where they were.
function restoreFocus(action, repo) {
    let view = $("view-" + STATE.activeTab);
    let buttons = [...view.querySelectorAll("button[data-repo]")];
    let target = buttons.find((button) => button.dataset.action === action && button.dataset.repo === repo)
        || buttons[0]
        || view.querySelector(".empty:not([hidden]) .button")
        || document.querySelector("nav [aria-current]");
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

// 3. Actions

// The address decides what is shown: #ranking, #topics/music, #all or #saved.
function showAddress() {
    let [tab, topic] = location.hash.slice(1).split("/");
    if (!TABS.includes(tab)) tab = "ranking";
    let changed = tab !== STATE.activeTab;
    $("repoModal").close();
    STATE.activeTab = tab;

    for (let link of document.querySelectorAll("nav a")) {
        if (link.dataset.tab === tab) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    for (let name of TABS) $("view-" + name).hidden = name !== tab;

    if (tab === "ranking") setSearch("");
    if (tab === "topics") showTopic(topic);
    else renderView();
    if (changed) window.scrollTo(0, 0);
}

function showTopic(topic) {
    let chips = [...document.querySelectorAll("#topicChips a")];
    if (chips.some((chip) => chip.hash === "#topics/" + topic)) STATE.activeTopic = topic;
    for (let chip of chips) {
        if (chip.hash === "#topics/" + STATE.activeTopic) chip.setAttribute("aria-current", "true");
        else chip.removeAttribute("aria-current");
    }
    let list = STATE.lists[STATE.activeTopic];
    if (!list || list.error) loadList(STATE.activeTopic);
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
        showToast("Your browser is not saving data, so this change will be lost when you close the page");
    } else {
        showToast(wasFav ? "Removed from Saved" : "Added to Saved");
    }
    renderView();
}

function openModal(repo) {
    let name = escapeHtml(repo.full_name);
    let place = places(STATE.lists.ranking.repos).get(repo.full_name);

    $("modalContent").innerHTML = `
        <h2 id="modalTitle">${name.replace("/", "/<wbr>")}</h2>
        <p>${escapeHtml(repo.description)}</p>
        ${repo.created_at ? `<h3>Its sum</h3><p>Created ${dateText(repo.created_at)}.</p>${sumLine(repo)}` : ""}
        ${place ? `<p>Among the ${STATE.lists.ranking.repos.length} projects compared it is <b>${ordinal(place.day)}</b> by stars per day and <b>${ordinal(place.total)}</b> by total stars.</p>` : ""}
        <p>Language: ${escapeHtml(repo.language)}. Copied (forked) ${formatNum(repo.forks)} times.${repo.pushed_at ? ` Last updated ${dateText(repo.pushed_at)}.` : ""}</p>
        <div class="actions">
            <a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" class="button">Open on GitHub</a>
            ${favButton(repo)}
            <button type="button" class="button plain" data-action="copy-url" data-repo="${name}">Copy link</button>
        </div>`;
    $("repoModal").dataset.repo = repo.full_name;
    $("repoModal").showModal();
}

async function copyLink(repo) {
    try {
        await navigator.clipboard.writeText(repo.html_url);
        showToast("Link copied");
    } catch {
        showToast("Your browser blocked copying");
    }
}

function showToast(message) {
    let container = $("toastContainer");
    // An open dialog covers the rest of the page, so the message has to be inside it.
    ($("repoModal").open ? $("repoModal") : document.body).append(container);

    let toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    container.replaceChildren(toast);
    setTimeout(() => toast.remove(), 3000);
}

function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $("themeToggle").textContent = theme === "dark" ? "Light" : "Dark";
    $("themeToggle").setAttribute("aria-label", `Use the ${theme === "dark" ? "light" : "dark"} theme`);
}

// 4. Events
setTheme(readStorage("devpulse_theme") === "light" ? "light" : "dark");
loadList("ranking");
showAddress();

window.addEventListener("hashchange", showAddress);

$("themeToggle").addEventListener("click", () => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    writeStorage("devpulse_theme", document.documentElement.dataset.theme);
});

$("skipLink").addEventListener("click", (event) => {
    event.preventDefault();
    $("main").focus();
});

$("globalSearch").addEventListener("input", (event) => {
    STATE.searchQuery = event.target.value;
    if (STATE.activeTab !== "ranking") renderView();
    else if (STATE.searchQuery.trim() !== "") location.hash = "all";
});

document.querySelector(".switch").addEventListener("click", (event) => {
    let button = event.target.closest("button");
    if (!button) return;
    STATE.rankBy = button.dataset.sort;
    for (let one of document.querySelectorAll(".switch button")) one.setAttribute("aria-pressed", one === button);
    $("tailMeaning").textContent = STATE.rankBy === "velocity" ? "the more stars a day" : "the more stars in total";
    renderView();
});

$("langFilter").addEventListener("change", (event) => {
    STATE.allLangFilter = event.target.value;
    renderView();
});

$("allSort").addEventListener("change", (event) => {
    STATE.allSort = event.target.value;
    renderView();
});

$("clearFiltersBtn").addEventListener("click", () => {
    setSearch("");
    STATE.allLangFilter = "All";
    $("langFilter").value = "All";
    renderView();
    $("globalSearch").focus();
});

$("clearFavsBtn").addEventListener("click", () => {
    if (!confirm("Remove all " + STATE.favorites.length + " saved projects?")) return;
    STATE.favorites = [];
    saveFavorites();
    renderView();
    document.querySelector("#favEmpty a").focus();
});

$("modalClose").addEventListener("click", () => $("repoModal").close());

$("repoModal").addEventListener("close", () => {
    document.body.append($("toastContainer"));
    let focused = document.activeElement;
    if (focused === document.body || $("repoModal").contains(focused)) restoreFocus("open-modal", $("repoModal").dataset.repo);
});

document.addEventListener("click", (event) => {
    if (event.target === $("repoModal")) {
        // The second half of a double-click that opened the window lands here; it must not close it.
        if (event.detail < 2) $("repoModal").close();
        return;
    }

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
            target.setAttribute("aria-pressed", isFav);
            target.textContent = isFav ? "Saved" : "Save";
        }
    }
});

window.addEventListener("storage", (event) => {
    if (event.key !== "devpulse_favs" && event.key !== null) return;
    STATE.favorites = readFavorites(readStorage("devpulse_favs"));
    renderView();
});

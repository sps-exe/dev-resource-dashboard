const SEARCH_URL = "https://api.github.com/search/repositories";
const DAY = 86400000;

export async function searchGitHub(query, count) {
    let params = new URLSearchParams({ q: query, sort: "stars", order: "desc", per_page: count });
    let response;
    try {
        response = await fetch(SEARCH_URL + "?" + params, { signal: AbortSignal.timeout(15000) });
    } catch {
        throw new Error("GitHub could not be reached. Check your connection and try again.");
    }

    if (response.status === 403 || response.status === 429) {
        throw new Error("GitHub's free search limit is used up for now. Try again in " + waitTime(response.headers) + ".");
    }
    let data = response.ok ? await response.json().catch(() => null) : null;
    if (!Array.isArray(data?.items)) {
        throw new Error("GitHub sent an answer that could not be used. Please try again.");
    }
    return data.items.map((item) => makeRepo(item));
}

export function waitTime(headers, now = Date.now()) {
    let seconds = Number(headers.get("retry-after")) || Math.ceil(headers.get("x-ratelimit-reset") - now / 1000);
    if (seconds < 1) return "a minute";
    if (seconds > 90) return Math.ceil(seconds / 60) + " minutes";
    return seconds === 1 ? "1 second" : seconds + " seconds";
}

// Young repos can gain stars fastest while still being outside the all-time top 100.
export async function fetchTrending() {
    let lastYear = new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10);
    let lists = await Promise.all([
        searchGitHub("stars:>50000", 100),
        searchGitHub("stars:>50000 created:>" + lastYear, 100)
    ]);
    return { repos: uniqueRepos(lists.flat()), counts: lists.map((list) => list.length) };
}

// Where each repo stands in both rankings, starting at 1.
export function places(repos) {
    let place = new Map(repos.map((repo) => [repo.full_name, {}]));
    sortRepos(repos, "velocity").forEach((repo, index) => { place.get(repo.full_name).day = index + 1; });
    sortRepos(repos, "stars-desc").forEach((repo, index) => { place.get(repo.full_name).total = index + 1; });
    return place;
}

// The real numbers used to explain the ranking.
export function howItWorks({ repos, counts }) {
    let place = places(repos);
    let topTen = [...place.values()].filter((one) => one.day <= 10);
    let fastest = sortRepos(repos, "velocity")[0];
    let biggest = sortRepos(repos, "stars-desc")[0];
    return {
        fastest,
        biggest,
        repeats: counts[0] + counts[1] - repos.length,
        fastestTotalPlace: place.get(fastest.full_name).total,
        biggestDayPlace: place.get(biggest.full_name).day,
        hiddenByTotal: topTen.filter((one) => one.total > 10).length
    };
}

export function makeRepo(item, now = Date.now()) {
    // Whole days, so anyone can check the sum on the page.
    let days = Math.max(1, Math.round((now - new Date(item.created_at)) / DAY));
    return {
        full_name: item.full_name,
        name: item.name,
        description: item.description || "No description provided.",
        html_url: repoUrl(item.full_name),
        stars: item.stargazers_count,
        forks: item.forks_count,
        language: item.language || "Unknown",
        days,
        velocity: item.stargazers_count / days,
        created_at: item.created_at,
        pushed_at: item.pushed_at
    };
}

function repoUrl(fullName) {
    return "https://github.com/" + fullName;
}

export function uniqueRepos(repos) {
    let byName = new Map();
    for (let repo of repos) {
        if (!byName.has(repo.full_name)) byName.set(repo.full_name, repo);
    }
    return [...byName.values()];
}

export function filterRepos(repos, query, language = "All") {
    let text = query.trim().toLowerCase();
    return repos.filter((repo) => {
        let searchable = `${repo.full_name} ${repo.description} ${repo.language}`.toLowerCase();
        return searchable.includes(text) && (language === "All" || repo.language === language);
    });
}

export function sortRepos(repos, sortType) {
    let compare = {
        "velocity": (a, b) => b.velocity - a.velocity,
        "stars-desc": (a, b) => b.stars - a.stars,
        "stars-asc": (a, b) => a.stars - b.stars,
        "name-asc": (a, b) => a.name.localeCompare(b.name),
        "name-desc": (a, b) => b.name.localeCompare(a.name),
        "recent": (a, b) => new Date(b.pushed_at) - new Date(a.pushed_at)
    };
    return repos.slice().sort(compare[sortType]);
}

// The first version saved only names, so those entries have no numbers until the repo is loaded again.
export function readFavorites(text) {
    let saved;
    try {
        saved = JSON.parse(text);
    } catch {
        return [];
    }
    if (!Array.isArray(saved)) return [];

    let repos = saved
        .map((entry) => typeof entry === "string" ? { full_name: entry } : entry)
        .filter((entry) => typeof entry?.full_name === "string")
        .map((entry) => ({
            name: entry.full_name.split("/").pop(),
            description: "Open this repository on GitHub to see its details.",
            language: "Unknown",
            ...entry,
            html_url: repoUrl(entry.full_name)
        }));
    return uniqueRepos(repos);
}

export function formatNum(num) {
    if (!Number.isFinite(num)) return "–";
    if (num >= 999950) return (num / 1000000).toFixed(1) + "M";
    if (num >= 999.5) return (num / 1000).toFixed(1) + "k";
    if (num < 10 && !Number.isInteger(num)) return num.toFixed(1);
    return String(Math.round(num));
}

export function fullNum(num) {
    return num < 10 ? formatNum(num) : Math.round(num).toLocaleString("en-US");
}

export function ordinal(num) {
    let ending = num % 100 > 10 && num % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[num % 10] || "th";
    return num + ending;
}

export function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (char) => "&#" + char.charCodeAt(0) + ";");
}

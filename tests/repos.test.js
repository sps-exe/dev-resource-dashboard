import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { buildPage } from "../build.js";
import { escapeHtml, fetchTrending, filterRepos, formatNum, fullNum, howItWorks, makeRepo, ordinal, places, readFavorites, searchGitHub, sortRepos, uniqueRepos, waitTime } from "../repos.js";

const NOW = Date.UTC(2026, 11, 23, 12);
const DAY = 86400000;
const item = (fullName, stars = 1000, daysOld = 10, more = {}) => ({
    full_name: fullName,
    name: fullName.split("/")[1],
    description: "A tool",
    stargazers_count: stars,
    forks_count: 5,
    language: "Go",
    created_at: new Date(NOW - daysOld * DAY).toISOString(),
    pushed_at: new Date(NOW).toISOString(),
    ...more
});
const reply = (body, options) => async () => new Response(typeof body === "string" ? body : JSON.stringify(body), options);
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test("stars per day is total stars divided by age, with a one day minimum", () => {
    assert.equal(makeRepo(item("a/b", 1000, 10), NOW).velocity, 100);
    assert.equal(makeRepo(item("a/b", 300, 1.6), NOW).velocity, 150);
    assert.equal(makeRepo(item("a/b", 50, 0.1), NOW).velocity, 50);
    assert.equal(makeRepo(item("a/b", 50, -1), NOW).velocity, 50);
});

test("the sum on the page can be checked with the whole days it shows", () => {
    let repo = makeRepo(item("a/b", 299135, 132.48), NOW);
    assert.equal(repo.days, 132);
    assert.equal(fullNum(repo.velocity), "2,266");
});

test("missing description and language get readable text", () => {
    let repo = makeRepo(item("a/b", 1, 1, { description: null, language: null }), NOW);
    assert.equal(repo.description, "No description provided.");
    assert.equal(repo.language, "Unknown");
});

test("numbers are shortened without rounding into the wrong unit", () => {
    let shown = [0, 0.44, 7, 9.96, 87.6, 999.7, 1000, 126349, 999949, 999950, 1234567, null].map(formatNum);
    assert.deepEqual(shown, ["0", "0.4", "7", "10.0", "88", "1.0k", "1.0k", "126.3k", "999.9k", "1.0M", "1.2M", "–"]);
});

test("each sort option orders the list and leaves the original alone", () => {
    let repos = [
        makeRepo(item("x/beta", 900, 100, { pushed_at: "2026-12-01T00:00:00Z" }), NOW),
        makeRepo(item("x/Alpha", 500, 5, { pushed_at: "2026-12-20T00:00:00Z" }), NOW),
        makeRepo(item("x/gamma", 700, 700, { pushed_at: "2026-12-10T00:00:00Z" }), NOW)
    ];
    let order = (type) => sortRepos(repos, type).map((repo) => repo.name).join(" ");
    assert.equal(order("velocity"), "Alpha beta gamma");
    assert.equal(order("stars-desc"), "beta gamma Alpha");
    assert.equal(order("stars-asc"), "Alpha gamma beta");
    assert.equal(order("name-asc"), "Alpha beta gamma");
    assert.equal(order("name-desc"), "gamma beta Alpha");
    assert.equal(order("recent"), "Alpha gamma beta");
    assert.equal(repos[0].name, "beta");
});

test("search covers owner, name, description and language, together with the language filter", () => {
    let repos = [makeRepo(item("facebook/react", 1, 1, { language: "JavaScript" })), makeRepo(item("golang/go"))];
    let names = (...args) => filterRepos(repos, ...args).map((repo) => repo.name);
    assert.deepEqual(names("  FACEBOOK "), ["react"]);
    assert.deepEqual(names("javascript"), ["react"]);
    assert.deepEqual(names("tool"), ["react", "go"]);
    assert.deepEqual(names("tool", "Go"), ["go"]);
    assert.deepEqual(names("react", "Go"), []);
    assert.deepEqual(names("   "), ["react", "go"]);
});

test("repos found by two searches appear once", () => {
    let repos = uniqueRepos([makeRepo(item("a/b", 10)), makeRepo(item("c/d")), makeRepo(item("a/b", 11))]);
    assert.deepEqual(repos.map((repo) => repo.stars), [10, 1000]);
});

test("damaged favorites are ignored and old name-only favorites still open", () => {
    for (let text of [null, "", "{broken", "null", "{}", "5", '"a/b"']) assert.deepEqual(readFavorites(text), []);

    let saved = makeRepo(item("a/b"), NOW);
    let repos = readFavorites(JSON.stringify([saved, "old/name", null, 7, {}, { full_name: "x/y", html_url: "javascript:alert(1)" }, "a/b"]));
    assert.deepEqual(repos.map((repo) => repo.full_name), ["a/b", "old/name", "x/y"]);
    assert.deepEqual(repos[0], saved);
    assert.equal(repos[1].name, "name");
    assert.equal(formatNum(repos[1].stars), "–");
    assert.equal(repos[2].html_url, "https://github.com/x/y");
});

test("text from GitHub cannot become markup", () => {
    assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), "&#60;img src=x onerror=&#34;a(&#39;b&#39;)&#34;&#62;&#38;");
});

test("the wait time is read from GitHub's headers", () => {
    let wait = (headers) => waitTime(new Headers(headers), NOW);
    assert.equal(wait({ "x-ratelimit-reset": String(NOW / 1000 + 42) }), "42 seconds");
    assert.equal(wait({ "x-ratelimit-reset": String(NOW / 1000 + 1) }), "1 second");
    assert.equal(wait({ "retry-after": "120" }), "2 minutes");
    assert.equal(wait({ "x-ratelimit-reset": String(NOW / 1000 - 5) }), "a minute");
    assert.equal(wait({}), "a minute");
});

test("each kind of failure has its own message", async () => {
    globalThis.fetch = async () => { throw new TypeError("Failed to fetch"); };
    await assert.rejects(searchGitHub("x", 1), /could not be reached/);
    for (let status of [403, 429]) {
        globalThis.fetch = reply("{}", { status, headers: { "retry-after": "30" } });
        await assert.rejects(searchGitHub("x", 1), /limit is used up for now\. Try again in 30 seconds/);
    }
    for (let bad of [reply("{}", { status: 500 }), reply("<html>"), reply("null"), reply({ message: "odd" })]) {
        globalThis.fetch = bad;
        await assert.rejects(searchGitHub("x", 1), /could not be used/);
    }
    globalThis.fetch = reply({ items: [] });
    assert.deepEqual(await searchGitHub("x", 1), []);
});

test("trending joins the all-time list with the past year's list", async () => {
    let queries = [];
    globalThis.fetch = async (url) => {
        let query = new URL(url).searchParams.get("q");
        queries.push(query);
        let items = query.includes("created") ? [item("new/fast", 60000), item("both/lists")] : [item("both/lists"), item("old/big", 400000)];
        return new Response(JSON.stringify({ items }));
    };
    let { repos, counts } = await fetchTrending();
    assert.deepEqual(counts, [2, 2]);
    assert.deepEqual(repos.map((repo) => repo.full_name), ["both/lists", "old/big", "new/fast"]);
    assert.equal(queries[0], "stars:>50000");
    assert.match(queries[1], /^stars:>50000 created:>\d{4}-\d\d-\d\d$/);
});

test("every repo gets its place in both rankings, and the explanation uses the leaders", () => {
    let repos = [makeRepo(item("old/big", 9000, 900), NOW), makeRepo(item("mid/way", 5000, 100), NOW), makeRepo(item("new/fast", 1000, 2), NOW)];
    assert.deepEqual([...places(repos).values()], [{ day: 3, total: 1 }, { day: 2, total: 2 }, { day: 1, total: 3 }]);

    let how = howItWorks({ repos, counts: [2, 2] });
    assert.equal(how.fastest.name, "fast");
    assert.equal(how.biggest.name, "big");
    assert.deepEqual([how.repeats, how.fastestTotalPlace, how.biggestDayPlace], [1, 3, 3]);
    assert.equal(how.hiddenByTotal, 0);

    let old = Array.from({ length: 10 }, (_, i) => makeRepo(item("old/" + i, 9000 + i, 900), NOW));
    assert.equal(howItWorks({ repos: [...old, ...repos.slice(2)], counts: [11, 0] }).hiddenByTotal, 1);
});

test("places and full numbers are written out", () => {
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "112th"]);
    assert.deepEqual([0.44, 87.6, 2331.4, 126349].map(fullNum), ["0.4", "88", "2,331", "126,349"]);
});

test("the published page is one file that asks only GitHub for data", () => {
    let page = buildPage();
    assert.doesNotMatch(page, /(?:src|href)="[^"#]*\.(?:js|css)"/);
    assert.doesNotMatch(page, /googleapis|gstatic/);
    assert.match(page, /script-src 'sha256-[^']+'/);
});

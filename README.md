# DevPulse

Shows which popular GitHub projects are growing fastest, by dividing each project's stars by its age.

**Try it: https://sps-exe.github.io/dev-resource-dashboard/** (no account or key needed)

![Ten yellow comets on an evening sky, one for each project; the longest tail belongs to the project with the most stars per day](docs/app.webp)

*Real GitHub data from 24 December 2026.*

## Why

GitHub ranks projects by total stars, which gives old projects a head start. Stars divided by age shows the young ones that are catching up.

## What it does

- Draws the ten fastest-growing projects as comets: the longer the tail, the more stars a day. Places 11 to 30 follow below
- Switches between stars per day and total stars, and says how many places each project moves
- Explains the ranking with the real numbers of two projects, and shows the sum for any project you choose
- Lists the most-starred projects for eight topics, and searches everything loaded so far
- Saves projects in your browser, with no sign-up
- Every view has its own address, so Back, reload and shared links work
- Dark and light theme, phones and keyboard

## How it works

1. The browser asks the [GitHub search API](https://docs.github.com/en/rest/search/search#search-repositories) for two lists of projects with more than 50,000 stars: the 100 most starred of all time, and the 100 most starred created in the past year.
2. The lists are joined and repeats are removed.
3. Total stars are divided by the whole days since the project was created, and the answers are sorted.

It is plain HTML, CSS and JavaScript, with no server and no libraries.

| File | Purpose |
| --- | --- |
| `repos.js` | GitHub requests, stars per day, places, search, sorting, reading saved projects |
| `app.js` | The page: views, rows, details window and buttons |
| `style.css` | Layout and both themes |
| `build.js` | Joins everything into one file for publishing, so a cached page never meets newer code |
| `tests/` | Tests for `repos.js` and the build |

## Run it locally

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/sps-exe/dev-resource-dashboard.git
cd dev-resource-dashboard
npx serve
```

Run the tests with `npm test`. They also run before every deploy.

## Limits

- Stars per day is an average over the project's whole life. It does not show what happened this week.
- Stars are counted as GitHub reports them, including any that were bought or automated.
- GitHub allows about 10 searches a minute without an account. Opening the page uses two and each new topic uses one. If you reach the limit, the page says how long to wait.
- Places are counted among the projects compared (about 150), so a project with fewer than 50,000 stars never appears.
- Search covers the projects already loaded, not all of GitHub.
- A saved project keeps the numbers from the last time it was loaded.

## License

MIT, see [LICENSE](LICENSE). The Bricolage Grotesque font is under the [SIL Open Font License](fonts/OFL.txt).

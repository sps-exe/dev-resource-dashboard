# DevPulse

Ranks popular GitHub projects by the average number of stars they gain per day, so newer projects that are growing fast are not hidden behind older ones with bigger totals.

**Try it: https://sps-exe.github.io/dev-resource-dashboard/** (no account or key needed)

![The DevPulse home page, with the three projects that gain the most stars per day in the first row](docs/app.webp)

*Real GitHub data from 23 December 2026.*

## Why

Sorting GitHub by total stars favours projects that have been around for years. Dividing the total by the project's age gives a different and more current picture.

## What it does

- Shows the top 30 projects by stars per day, total stars or latest update
- Lists the most-starred projects for eight GitHub topics: AI, gaming, design, data, security, finance, maps and music
- Searches everything loaded so far by name, owner, description or language
- Saves favorites in your browser, with no sign-up
- Has a dark and a light theme, and works on phones and with a keyboard

## How it works

1. The browser asks the [GitHub search API](https://docs.github.com/en/rest/search/search#search-repositories) for two lists of projects with more than 50,000 stars: the 100 most starred of all time, and the 100 most starred created in the past year.
2. The lists are joined and repeats are removed.
3. Each project's total stars are divided by the days since it was created. The 30 highest are shown.

There is no server and no build step. It is plain HTML, CSS and JavaScript.

| File | Purpose |
| --- | --- |
| `repos.js` | GitHub requests, stars per day, search, sorting and reading saved favorites |
| `app.js` | The page: tabs, cards, the details window and buttons |
| `style.css` | Layout and both themes |
| `tests/` | Tests for `repos.js` |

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
- Search covers the projects already loaded, not all of GitHub.
- A saved favorite keeps the numbers from the last time it was loaded.

## License

MIT

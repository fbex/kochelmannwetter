# Kochelmannwetter

A weather app that runs entirely in the browser, built with SvelteKit and TypeScript. A hobby project with the ambition of a state-of-the-art product: few features, each done very well. When in doubt, leave it out.

Read before you change the matching part:

- [docs/architecture.md](docs/architecture.md): structure, adapter rules, decisions and their reasons
- [docs/apis/](docs/apis/): behaviour and pitfalls of Open-Meteo, Bright Sky and OpenFreeMap
- [docs/deployment.md](docs/deployment.md): hosting on Cloudflare

## Commands

```sh
npm run dev            # development server
npm run format         # fix code style
npm run lint           # formatting and ESLint
npm run check          # types
npm run test:coverage  # unit tests, at least 90 % line coverage of the logic
npm run test:e2e       # browser tests, builds the app first
```

If Chromium is already installed outside of Playwright, as in Claude Code cloud sessions, set `CHROMIUM_PATH` to its executable for the browser tests.

## Language

- Everything technical is English: code, comments, docs, commits and pull requests.
- All text in the user interface is German.
- Talk to the maintainer in German.

## Design

The design is modern and high-quality, never generic. A screen that could belong to any other weather app is not finished.

- The live sky and the temperature curve as its horizon are the signature of the app. New features build on them and do not compete with them.
- Avoid stock solutions: grids of identical cards, default component libraries, decorative gradients, emoji as icons.
- Less is more: typography, space and precise details carry the design. Effects stay subtle and show something about the weather.
- Use the colours and sizes defined in `src/app.css`. Every change has to work in light and dark mode, on phones and on desktops, with the keyboard and with reduced motion.
- Look at the result before you call it done: take screenshots in both modes and at both sizes.

## Code

- Prefer established tools and built-in features to code of our own. Every dependency still needs a good reason.
- There is no backend. Only `src/lib/weather/` knows the weather services, so that they stay replaceable.
- Never let a failure look like good news: if alerts cannot be loaded, the app says so.

## Tests

- Never call the live weather services in tests. Use the recorded responses in `src/lib/weather/fixtures/`. Open-Meteo limits requests per IP address, and shared cloud addresses are often blocked.
- Test controls with the mouse as well as the keyboard. The time slider once worked with the keyboard only, because the drawing above it caught the pointer.

## Workflow

- Changes reach `main` only through pull requests with green checks.
- Update the matching document in the same pull request.
- Never write the address of the live app into the repository. It can change without the repository noticing.
- The maintainer is the author of every commit, Claude is the co-author in a `Co-Authored-By` trailer. If git is configured with Claude's identity, as in cloud sessions, take the author from the signed-in GitHub account:

  ```sh
  git commit --author="$(gh api user --jq '"\(.login) <\(.id)+\(.login)@users.noreply.github.com>"')"
  ```

  Never write personal names, usernames or email addresses into the repository.

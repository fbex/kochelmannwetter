# Deployment

The app is a set of static files, hosted on Cloudflare Workers. The build writes them to `.cloudflare/output/v1/`, and Cloudflare's command line tool `cf` uploads that folder. `cloudflare.config.ts` holds the name of the Worker.

## Automatic builds

Cloudflare builds the app from GitHub. A push to `main` updates the live app, and pull requests get a preview. The settings are part of the Cloudflare dashboard, not of this repository:

| Setting           | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| Project name      | `kochelmannwetter`, must match `cloudflare.config.ts` |
| Production branch | `main`                                                |
| Build command     | `npx cf build`                                        |
| Deploy command    | `npx cf deploy --prebuilt`                            |
| Preview command   | `npx cf previews deploy`                              |

- `cf build` detects SvelteKit and runs `vite build`, the same as `npm run build`.
- The preview command has no `--prebuilt`, because `cf` only accepts builds made for a preview there. It creates its own.
- **Enable Preview builds** is on. **Protect with Cloudflare Access** is off, because the app is public.

To set it up again, open **Workers & Pages** in the [Cloudflare dashboard](https://dash.cloudflare.com/), select **Create application** and **GitHub**, choose this repository and enter the values above ([Cloudflare documentation](https://developers.cloudflare.com/workers/ci-cd/builds/)).

## Address for link previews

The [preview of a shared link](architecture.md#link-preview) needs the full address of its image. The address of the app must not be part of the repository, so the build reads it from the variable `SITE_ORIGIN`, for example `https://example.com`.

Add it for production in the same place as the [operator details](#operator-details) and start a new build. Without the variable, for example in previews of pull requests, links are shown without an image. With an invalid address, the build fails.

## Operator details

The Impressum and the privacy policy show who runs the app. These values are personal and must never be written into the repository. The build reads them from variables:

| Variable       | Value                   | Required |
| -------------- | ----------------------- | -------- |
| `LEGAL_NAME`   | First and last name     | yes      |
| `LEGAL_STREET` | Street and house number | yes      |
| `LEGAL_CITY`   | Postal code and town    | yes      |
| `LEGAL_EMAIL`  | Email address           | yes      |
| `LEGAL_PHONE`  | Phone number            | no       |

1. In the Cloudflare dashboard, open **Workers & Pages** and select the Worker.
2. Go to **Settings** > **Build** > **Build variables and secrets** and add the variables for production ([Cloudflare documentation](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#build-variables-and-secrets)). The section **Variables and Secrets** outside of **Build** does not work: it only reaches server code, and the app has none.
3. Start a new build. The values become part of the pages when they are built.

If a required value is missing, the build still succeeds, but it logs a warning and both pages say what is missing. That is expected in previews, in CI and on other computers. For a manual deployment, put the values into a `.env` file, which git ignores.

The file `_headers` asks search engines not to list both pages, including the JSON files that SvelteKit writes next to them. Do not block the pages in `robots.txt`: search engines would then never see that request.

### Bot check

A security rule of the domain keeps scrapers away from the operator's address. It is part of the Cloudflare dashboard, not of this repository, and has to exist before the operator details are entered:

1. Select the domain, open **Security** > **Security rules** and create a **Custom rule**.
2. Select **Edit expression** and enter `starts_with(http.request.uri.path, "/impressum") or starts_with(http.request.uri.path, "/datenschutz")`.
3. Select the action **Managed Challenge** and deploy the rule.

- Rules apply to the app's own domain only, so `cloudflare.config.ts` turns off the public `workers.dev` address. The domain must be connected to the Worker, otherwise the app cannot be reached.
- Previews stay on `workers.dev` without the check. Never enter the operator details as variables for previews.
- The check sets the cookie `cf_clearance`. The privacy policy mentions the check and the cookie. If the rule is removed, change the text as well.

## Updates on devices

Devices keep a copy of the app for offline use. [Architecture](architecture.md#how-a-new-version-arrives) explains how they get a new version. Never change the address of `service-worker.js` and never let it be cached for long: devices look for updates there.

## Manual deployment

`npm run deploy` builds and uploads the app from your computer and asks you to sign in to Cloudflare. Add `-- --dry-run` to check everything without uploading.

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

## Updates on devices

Devices keep a copy of the app for offline use. [Architecture](architecture.md#how-a-new-version-arrives) explains how they get a new version. Never change the address of `service-worker.js` and never let it be cached for long: devices look for updates there.

## Manual deployment

`npm run deploy` builds and uploads the app from your computer and asks you to sign in to Cloudflare. Add `-- --dry-run` to check everything without uploading.

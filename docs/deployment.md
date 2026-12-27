# Deployment

The app is a set of static files, hosted on Cloudflare Workers. `npm run build` writes them to `.cloudflare/output/v1/`, and the `cf` command line tool uploads that folder. `cloudflare.config.ts` holds the name of the Worker.

## Automatic builds

Cloudflare builds the app from GitHub. The settings are part of the Cloudflare dashboard, not of this repository:

| Setting           | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| Project name      | `kochelmannwetter`, must match `cloudflare.config.ts` |
| Production branch | `master`                                              |
| Build command     | `npm run build`                                       |
| Deploy command    | `npx cf deploy --prebuilt`                            |
| Preview command   | `npx cf previews deploy --prebuilt`                   |

To set it up, open **Workers & Pages** in the [Cloudflare dashboard](https://dash.cloudflare.com/), select **Create application** and **GitHub**, choose this repository and enter the values above ([Cloudflare documentation](https://developers.cloudflare.com/workers/ci-cd/builds/)).

## Manual deployment

`npm run deploy` builds and uploads the app from your computer and asks you to sign in to Cloudflare. Add `-- --dry-run` to check everything without uploading.

## Netlify

`netlify.toml` keeps the previous Netlify site running during the move. Once the app runs on Cloudflare, unlink the repository in Netlify and delete the file.

# KozhiCare

On-demand home services for Kozhikode, Kerala.

| App | Path | Stack | Audience |
| --- | --- | --- | --- |
| Customer web app | `/` (this folder) | SvelteKit · Svelte 5 · Tailwind | Customers booking services and buying supplies |
| **Partner mobile app** | [`partner-app/`](partner-app/README.md) | React Native · Expo · TypeScript | Agencies and individual pros registering their services |

---

# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@1.3.0 create --template minimal --types ts --add prettier eslint tailwindcss="plugins:typography" sveltekit-adapter="adapter:node" --install npm ODHS-app
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

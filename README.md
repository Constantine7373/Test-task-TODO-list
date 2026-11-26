## Docker

Build and start the application and PostgreSQL with Docker Compose.

```bash
docker compose up --build -d
```

Open `http://localhost:3000`. Set `APP_PORT` in `.env` to use a different local port.
Compose initializes its own PostgreSQL database and runs the Drizzle migrations before starting Nuxt.
Set `POSTGRES_PASSWORD` in `.env` before the first startup to override the local default `notes-local`.

Stop the services with `docker compose down`. The `postgres-data` volume retains the notes.

To run the application image with an existing, migrated database, set `NUXT_DATABASE_URL` in your shell to a PostgreSQL URL reachable from the container.

```bash
docker build -t notes .
docker run --rm -p 127.0.0.1:3000:3000 -e NUXT_DATABASE_URL notes
```

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

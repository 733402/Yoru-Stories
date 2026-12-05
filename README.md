# Yoru Stories

A fan visual novel app for iPhone/iPad, built with Expo (React Native). Write stories as scripts, as image-only chapters, or a mix of both.

- **Series → Chapters** story select, with locked chapters, endings and progress
- **Choices and multiple endings**, with flags that carry across chapters
- **Save/Load**: 12 slots plus quick save and auto save, a backlog (LOG), AUTO, SKIP (read lines only), BGM and SE
- **PNG sprites or Live2D** characters
- **Assets live on your VPS.** The app downloads only new or changed files and keeps them, so it **works offline**
- **Accounts on your server (MySQL)** back up saves and sync them between devices. Accounts are optional
- **GitHub Actions builds the .ipa** on a Mac runner, ready to sideload

```
app/        the iOS app (Expo / React Native)
server/     Node.js + Express + MySQL: accounts, cloud saves, asset manifest + file hosting
content/    story scripts + your art/music/models (served from the VPS)
docs/       SCRIPT.md (how to write chapters), CONTENT.md (assets, characters, Live2D)
```

---

## 1. Get the IPA (GitHub Actions)

1. Push this repo to GitHub.
2. *(Optional, recommended)* Set your server address: **Settings → Secrets and variables → Actions → Variables → New variable**
   `SERVER_URL` = `https://your-vps.example.com`. You can also type the address in the app under **Account**.
3. Each push to `main` builds the app: **Actions → Build iOS IPA → latest run → Artifacts → YoruStories-ipa**.
   Push a tag (`git tag v1.0.0 && git push --tags`) to publish the IPA as a **Release** as well.
4. Sideload `YoruStories.ipa` with **AltStore / SideStore / Sideloadly** (signed with your Apple ID, re-sign every 7 days on a free account) or **TrollStore** (on supported iOS versions, permanent).

The IPA is unsigned on purpose. The sideloading tool signs it.

## 2. Set up the server on your VPS

You need Node 20+ and MySQL 8 or MariaDB. Alternatively, Docker can run both for you.

### Option A: Docker (easiest)

```sh
git clone https://github.com/<you>/<repo>.git yoru && cd yoru/server
cp .env.example .env
nano .env        # set DB_PASSWORD, JWT_SECRET (and ADMIN_TOKEN if you want HTTP uploads)
docker compose up -d
```

### Option B: Without Docker

```sh
# MySQL: create a database + user
sudo mysql -e "CREATE DATABASE yoru; CREATE USER 'yoru'@'localhost' IDENTIFIED BY 'change-me'; GRANT ALL ON yoru.* TO 'yoru'@'localhost';"

cd yoru/server
cp .env.example .env && nano .env   # DB_*, JWT_SECRET
npm ci
npm run migrate                      # creates tables
npm install -g pm2 && pm2 start src/index.js --name yoru && pm2 save
```

Generate `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

### HTTPS

Put it behind **Caddy** (automatic HTTPS) or nginx and set `TRUST_PROXY=true`:

```
your-vps.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Plain `http://IP:8080` also works for testing (the app allows it), but use HTTPS so passwords aren't sent in the clear.

### Live2D (optional)

```sh
cd server && npm run fetch-runtime    # puts PixiJS + pixi-live2d-display + Cubism Core in content/runtime/
```

Then add models under `content/live2d/` and a `live2d` block in `characters.json` (see `docs/CONTENT.md`).

## 3. Add content

Put files in `content/` on the VPS. The app picks them up on its next launch. See **docs/CONTENT.md** for the folder layout and **docs/SCRIPT.md** for the script format.

Story text is also **bundled into the app at build time**, so a fresh install can be played before it reaches your server. Art, music and models always come from the server.

## Server API (reference)

| Method | Path | |
|---|---|---|
| GET | `/api/manifest` | `{version, files: {path: {hash, size}}}` |
| GET | `/files/<path>` | asset file |
| POST | `/api/auth/register` · `/api/auth/login` | `{username, password}` → `{token, username}` |
| GET / PUT / DELETE | `/api/saves[/:slot]` | cloud saves (Bearer token); newest `updatedAt` wins |
| PUT / DELETE | `/admin/files/<path>` | upload/delete content (Bearer `ADMIN_TOKEN`) |

## Developing

```sh
cd app && npm ci
npm run bundle-content    # after editing content/story
npm run test-story        # play every branch, catch script mistakes
npm run typecheck
```

The app uses native modules (WebView, audio, secure storage), so it won't run in Expo Go's store version. Use a development build or the IPA.

---

This is unofficial fan work and not affiliated with SEGA, Colorful Palette or Crypton Future Media.
The repository contains no game assets.

### Already running nginx on the VPS?

Set `SERVER_BIND=127.0.0.1` in `server/.env`, run `./setup.sh` again, and add a site to nginx:

```nginx
server {
    listen 443 ssl;
    server_name vn.example.com;
    # ssl_certificate ... (certbot --nginx -d vn.example.com sets these up)
    client_max_body_size 200m;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Note: Docker opens published ports even when `ufw` blocks them, so with `SERVER_BIND=0.0.0.0` port 8080 is public.

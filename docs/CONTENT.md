# Content on your VPS

Everything in the `content/` folder is served by the server and downloaded by the app.
**Add or replace a file → the app downloads it on its next launch** (or Account → Check for updates).
Files stay on the phone after that, so the app works offline.

```
content/
├── story/
│   ├── series.json          # series → chapters list
│   ├── characters.json      # names, colours, sprites, Live2D
│   └── n25/ul-1.vn ...      # chapter scripts (see SCRIPT.md)
├── backgrounds/             # kanade_room_night.png ...
├── chars/<id>/<expr>.png    # PNG sprites (transparent, tall; ~1200–2000px high works well)
├── live2d/<id>/...          # Live2D models (.model3.json + .moc3 + textures + motions)
├── bgm/  se/                # music / sound effects (.mp3 or .m4a)
├── covers/                  # series cover images (square)
└── runtime/                 # Live2D runtime scripts (npm run fetch-runtime on the server)
```

Anything not uploaded yet shows a placeholder, so you can write the story first and add art later.

## Series and chapters (`story/series.json`)

```json
{
  "series": [
    {
      "id": "n25-untitled-lullaby",
      "title": "Untitled Lullaby",
      "subtitle": "Nightcord at 25:00 — fan story",
      "cover": "covers/untitled-lullaby.png",
      "color": "#8a6fb3",
      "chapters": [
        { "id": "ul-1", "title": "Ch.1 ...", "file": "story/n25/ul-1.vn", "summary": "..." },
        { "id": "ul-2", "title": "Ch.2 ...", "file": "story/n25/ul-2.vn", "requires": ["ul-1"] }
      ]
    }
  ]
}
```

`requires` locks a chapter until those chapters are finished. Chapter ids must be unique across all series.

## Image chapters (PNG panels)

A chapter can be just a folder of finished scene images, such as the scenes you make in SEKAI-Stories.
Each image fills the screen, and tapping goes to the next one.

1. Save each scene as an image and name them in order: `001.png`, `002.png`, `003.png` …
   (`2.png` comes before `10.png`, but zero-padding is easiest).
2. Upload them to a folder on the VPS, e.g. `content/panels/episode-1/`.
3. Point a chapter at the folder in `series.json`:
   ```json
   { "id": "msk-1", "title": "Episode 1", "panels": "panels/episode-1/" }
   ```

To add a new episode, create a new folder and add a chapter line. The app picks it up on its next launch.
Images are downloaded once and work offline. AUTO, SKIP, LOG, saves and chapter unlocking all work the same.

You can also mix images into a normal `.vn` script (for choices, music, captions):

```text
@bgm night_quiet
@panel panels/episode-1/001.png      # full-screen image, waits for a tap
@panel panels/episode-1/002.png
Mizuki: (a caption shown over the image)
@choice
- Go to the SEKAI -> sekai
- Stay home -> home
```

## Characters (`story/characters.json`)

PNG sprites:

```json
"mafuyu": {
  "name": "Mafuyu",
  "color": "#8f8fd6",
  "sprites": { "normal": "chars/mafuyu/normal.png", "smile": "chars/mafuyu/smile.png" }
}
```

Live2D (used instead of sprites when the model and runtime are downloaded):

```json
"mafuyu": {
  "name": "Mafuyu",
  "color": "#8f8fd6",
  "sprites": { "normal": "chars/mafuyu/normal.png" },
  "live2d": {
    "model": "live2d/mafuyu/mafuyu.model3.json",
    "scale": 1.0,
    "offsetY": 0.0,
    "expressions": {
      "normal": { "motion": "Idle" },
      "smile":  { "motion": "Happy:0", "expression": "smile" },
      "sad":    { "motion": "sad_01" }
    }
  }
}
```

- `motion` is a motion group (`"Idle"`), a group and index (`"Happy:0"`) or part of a motion file name (`"sad_01"`).
- `expression` is an expression name from the `.model3.json`.
- If an expression isn't listed, the script's expression name is tried as a motion name.
- Motions must be listed in the model's `.model3.json` under `FileReferences.Motions`.
- Tune `scale` / `offsetY` per model so characters stand at the same height.

Live2D needs the runtime scripts once: on the VPS run `npm run fetch-runtime` in `server/`.

## Uploading files

Any of these works:

- **SFTP / scp** into `content/` (FileZilla, WinSCP, `scp -r`). Changes are picked up within 5 seconds.
- **HTTP upload** with your `ADMIN_TOKEN`:
  ```sh
  curl -X PUT -H "Authorization: Bearer $ADMIN_TOKEN" --data-binary @smile.png \
       https://your-vps.example.com/admin/files/chars/mafuyu/smile.png
  ```
- **git**: commit to `content/` and `git pull` on the VPS.

## About art and rights

This repo ships with **no** game art, music or models, only the story text. What you put on your
server is up to you. Original art, commissioned art and OC designs are safest to share. Project SEKAI's
official assets belong to SEGA, Colorful Palette and Crypton, and Live2D's Cubism Core has its own license.

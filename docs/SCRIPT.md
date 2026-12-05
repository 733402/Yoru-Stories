# Writing story scripts (`.vn` files)

One chapter is one `.vn` text file. Each line is either dialogue, narration or an `@command`.

```text
# Lines starting with # are comments.

@bg kanade_room_night          # background → content/backgrounds/kanade_room_night.png (.jpg/.webp also fine)
@bgm night_quiet               # looping music → content/bgm/night_quiet.mp3 (.m4a/.wav also fine)
@show kanade center normal     # character, position, expression

> 25:00. The monitor is the only light.        # narration (no name box)
Kanade: The bridge still isn't right.            # dialogue
Kanade [serious]: If I move this chord...       # dialogue + change Kanade's expression
Mizuki: WAIT. {big}                              # bigger text  ({small} for quiet lines)
```

## Images

There are four ways to put images in a story:

| You want… | Use | Files go in |
|---|---|---|
| A background behind characters | `@bg classroom` | `content/backgrounds/` |
| A picture in the scene while people keep talking | `@image phone_screen` (add `left`, `right`, `top` or `full`) | `content/images/` |
| A finished scene image that fills the screen, tap to continue | `@panel episode-1/001.png` | `content/panels/` |
| A whole chapter made only of images | `"panels": "panels/episode-1/"` in series.json | `content/panels/episode-1/` |

```text
@bg kanade_room_night
@show kanade center normal
Kanade: Look at this.
@image old_photo                 # framed picture in the middle
Kanade: We took it the day we met.
@image old_photo full            # the same picture filling the screen, text still on top
Kanade: ...
@image none                      # remove it
```

The extension (`.png`, `.jpg`, `.webp`) is optional.

## Commands

| Command | What it does |
|---|---|
| `@bg name` / `@bg none` | Change the background. |
| `@image name [center\|left\|right\|top\|full]` / `@image none` | Show a picture in the scene (a photo, a phone screen, a CG) while dialogue continues. Files go in `content/images/`. |
| `@panel path.png` / `@panel none` | Show a full-screen finished scene image and wait for a tap (dialogue after it shows as a caption). |
| `@bgm name` / `@bgm stop` | Play or stop looping music. |
| `@se name` | Play a sound effect once (`content/se/name.mp3`). |
| `@show char pos [expr]` | Show a character. Positions: `farleft left center right farright`. |
| `@expr char expr` | Change a character's expression. |
| `@move char pos` | Move a character that is on screen. |
| `@hide char` / `@hide all` | Remove one character, or everyone. |
| `@wait 800` | Pause (milliseconds) with the text box hidden. |
| `@label name` | A place to jump to. |
| `@jump name` | Go to a label. |
| `@choice` + `- Text -> label` lines | Show choices. Add `[flag=value]` to remember the choice. |
| `@set flag=value` | Remember something. Flags carry over into later chapters. |
| `@if flag==value -> label` | Jump if a flag matches (`!=` also works). |
| `@ending id Title text` | End the chapter with a named ending (shown in Story select). |
| `@end` | End the chapter. |

### Choices and routes

```text
@choice
- Ask Mafuyu directly -> ask [route=honest]
- Finish the song first -> build [route=surprise]

@label ask
Kanade: We should ask her.
@jump after

@label build
Kanade: Let's finish it first.

@label after
```

In a later chapter:

```text
@if route==surprise -> surprise_route
```

## Testing your scripts

From `app/`: `npm run test-story`. It plays every chapter through every choice and reports
typos (unknown labels, unknown commands, characters missing from `characters.json`).
GitHub Actions runs the same check before building the IPA.

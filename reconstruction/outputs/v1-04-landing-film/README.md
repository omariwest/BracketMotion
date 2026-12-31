# V1-04: Landing page, film and installation

Status: **engineering complete · founder and manager review pending.** Branch `claude/v1-04-landing-film`, from `acab197`. Final code: **`dda4d7e`**. Every account used here is synthetic. Nothing was pushed, merged or deployed.

## Answer

1. **The first screen is the product.** A reflection runs along our polished archwire into a bracket slot, and the view draws back. It loops for 8 seconds without a visible join.
2. **"Watch the film" plays 29.5 seconds of real footage:** slot, archwire, ligature, continuous chain, the whole arch, the name. Only our own appliances are in it.
3. **The Case 0 film is finished and stays off GitHub.** It is a local file for review, because the right to publish that case is unconfirmed.
4. **BracketMotion is installed before it is used.** `/app` in an ordinary tab explains how to install or reopen it, and never opens the workspace. The installed window opens straight to work.
5. **The page promises only what exists.** It no longer offers patient-matched 3D or simulated treatment.

No appliance, crown, clinical frame, bite calculation, clinical rule, account storage or backend function changed.

## Films and boards

| What | Where |
| --- | --- |
| Public film | `public/film/bracketmotion-film.mp4` |
| Opening loop, wide and square | `public/film/opening-wide.mp4`, `public/film/opening-tall.mp4` |
| **Case 0 review film, local only** | `D:\Business\BracketMotion\BracketMotion-Review-Media\v1-04-landing-film\bracketmotion-case0-review-film.mp4` |
| Desktop | `board1-desktop.jpg` **(start here)** |
| Phone and tablet | `board2-phone-tablet.jpg` |
| Film contact sheet, loop first and last frames | `board3-film.jpg` |
| Installation and account states | `board4-installation.jpg` |

The Case 0 film shows seven attachment conflicts, opens the bite-raiser preview, shows none, inspects the wire 43–44 obstruction that remains, and returns to the original bite with seven again. "Prepared example" is on screen throughout the viewer footage. The viewer's clinician-review line is visible except during the close-ups of the panel, and the last frame repeats it. The numbers are read from the viewer while it is filmed.

## For founder approval

1. The look of the loop, the film and the page.
2. The words: "See how the wire sits.", "Your plan, in the order you work.", "Install it once."
3. **The headline and the public app do not meet yet.** The page says "Explore fixed appliances in 3D". The public build holds no 3D example, because the prepared examples are closed until their rights are settled. Either settle an example before release or change that line.
4. Whether Case 0 may be shown publicly. Until then the public film has no teeth in it.
5. The browser and app title bar colour is now white. It was purple.

## Rights

| Item | Source | Public use |
| --- | --- | --- |
| Brackets, tubes | BracketMotion's own frozen files in `public/appliances`, read only | Yes |
| Archwire, ligatures, chain | Made by the product's own code | Yes |
| Arch they stand on | A mathematical curve drawn for this film. Not a patient or a prepared case | Yes |
| Light and camera | Drawn for this film in Blender 5.3. No downloaded lighting, texture or model | Yes |
| Lettering | Inter, SIL Open Font License, loaded from Google Fonts | Yes |
| Encoding | FFmpeg 6.1.1 with x264, on this computer. Not shipped | Yes |
| Case 0 review film | SJTU five-photo research model and illustrative gums | **Unconfirmed. Local only** |

There is no music, generated imagery or copied footage. LightForce was looked at for pacing and lighting only.

**Existing issue, unchanged here:** the prepared models in `public/appliance-preview` are copied into every public build. No public page opens them, but anyone who knows the address can download them. That needs a decision with the example rights.

## Sizes

| File | Size | When it is fetched |
| --- | --- | --- |
| Still picture, wide / square | 23 kB / 17 kB | With the page |
| Opening loop, wide / square, 8 s | 870 kB / 509 kB | After the still picture. Not with reduced motion, data saving or a slow connection |
| Arch picture | 27 kB | With the page |
| Sharing picture | 40 kB | By other sites only |
| Public film, 1920 × 1080, 29.5 s | 4.2 MB | Only when someone presses "Watch the film" |
| Case 0 review film, 33.9 s | 10.6 MB | Never. Local only |

Code, styles and pictures before the loop: 235 kB. The approved base page was 183 kB, without pictures.

First visit with nothing stored, connection and processor slowed on purpose, while this computer was otherwise idle:

| Visit | First words, approved base | First words, now | Bracket visible | Moving |
| --- | --- | --- | --- | --- |
| Computer, 1.6 Mbit/s | 1.9 s | **1.6 s** | 1.7 s | 2.5 s |
| Phone size, 1.6 Mbit/s, processor four times slower | 3.5 s | **3.1 to 3.2 s** | 3.3 to 3.5 s | 4.3 to 4.4 s |
| Computer, 10 Mbit/s | not measured | **0.6 s** | 0.6 s | 0.75 s |

- The loop is requested only after the still picture has arrived. The full film is requested only when someone asks for it.
- Neither is kept for offline use. The page requests no clinical 3D.

## Installation

| State | What happens |
| --- | --- |
| Chrome or Edge can install | One press opens the browser's own prompt |
| Dismissed | The button is there again. No message |
| Pressed before the browser is ready | "Preparing install…", then the prompt from the same press |
| No prompt available | The steps for that browser |
| Installed | "How to open BracketMotion": Start menu, or Launchpad and Applications |
| Firefox, phone | Says plainly that it cannot install there |
| Tab, after an install event or in full screen | Still no workspace |
| Installed, but set by the user to open in a tab | Still no workspace |
| Confirmation link in a tab | Account confirmed, then the way to the app. The link is cleared from the address |
| Expired link, or service unreachable | Says so, with a way on |
| Research build, installed | Settings has "Open prepared example". No upload needed |

This is a choice about how the product is used, not a security measure. Account rules still protect the records.

## Found and fixed on the way

- After an update, opening the public page offline showed the version from the day the app was installed. It now shows the last one visited.
- On a phone held sideways, a blurred bracket passed behind "Watch the film".
- An app window reloaded in full screen could be taken for a tab.
- Film captions first stood where metal passed behind them.

## Checks on the final code

| Check | Result |
| --- | --- |
| `npm run validate:v1`, `tsc -b`, public and gated production builds | Pass |
| Node suites, 15 of them new for account links and installation | 211 of 211 |
| Python contracts | 25 of 25 |
| Public build: tab, app window, install, account links, film, routes, sizes, contrast | 290 of 290 |
| Gated build: tab, app window, routes and the prepared example | 39 of 39 |
| Update, offline and first visit on a slow connection | 13 of 13, twice |
| Real installation in Chrome on Windows | 8 of 8 |
| Clinical workflow in the app window | 122 of 122 |
| Saving races | 52 of 52 |
| Public build, clinical workflow | 14 of 14 |
| Clinical screens at 1366 and 390 | 126 of 126 |
| Clinical screens at 1920, 1024, 768, 844 × 390 and 360 | 315 of 315, before the last edits to the public page |
| Approved viewer checks | 2,668 of 2,668 in 56 runs |

Lowest contrast of any word on the first screen, over every half second of the loop and eleven window sizes: 7.7 to 1.

**Real:** Chrome on this Windows computer installed the app, made the Start menu shortcut, opened the window, opened it again with no connection, and removed it. The installation was started through Chrome's testing interface, not by pressing its prompt by hand.
**Emulated:** every other browser, phone, tablet, touch and slow connection.

**Retries, for the record:** two viewer runs at 1024 × 768 failed three checks while four browsers were running at once, and passed alone. A 57th run, Case 1 findings, asks for Case 0's own obstruction. It is not applicable, as already recorded, and gives the same five failures on the approved base. The page checks timed out once when about twenty pages were opened beside a render, and passed when run in turn. The offline check failed once and showed the limit described next.

## Not tested, and limits

- **First visit after this update.** If the connection is lost in the seconds before the browser has replaced the earlier background worker, the public page can still show its old version. It corrects itself on the next online visit. Code already on people's computers cannot be changed from here.
- An installed app that its user set to open in a tab gets the install page there. They must set it back to open in a window.
- Edge, Safari, Firefox and macOS were not run. Their steps come from the browsers' current menus and can change.
- No real phone or tablet, and no screen reader.
- Real account emails were not sent. Links were answered by a stand-in for the account service.
- The Terms and Privacy pages still mention "stage planned tooth movement" and "uploaded dental models". Legal wording was left for the founder.

## Make it again

See [film/](film) and [checks/](checks); each file starts with how to run it. Raw frames and masters are not in Git.

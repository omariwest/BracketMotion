# V1-04: Final public interface corrections

Status: **engineering complete · founder and manager review pending.** Branch `claude/v1-04-landing-film`, from `79049cd`. Final code: **`9ea4080`**. Every account and record used here is synthetic. Nothing was pushed, merged or deployed. The [first report](../README.md) is historical.

## Answer

1. **The footer has its own finish.** The four social accounts sit on a steel archwire that crosses the page, under a large black wordmark. Support and legal links stand opposite.
2. **Privacy, Terms and Clinical Disclaimer belong to the same site.** The title stays in view beside a readable column of text. Statements about features the public build does not have were corrected.
3. **The film is 24.5 seconds.** Its opening is 3 seconds, then a cut into the empty slot. Everything after the cut is the approved film.
4. **A phone never gets an install prompt.** It is told to use a computer, even when its browser offers to install.
5. **The public build no longer contains the prepared research cases.** They still work in development and in the gated research build.

The hero loops, their still pictures, appliance geometry, clinical code, saving and backend settings are unchanged.

## Boards and film

| What | Where |
| --- | --- |
| Footer, every size | `board1-footer.jpg` **(start here)** |
| Legal pages | `board2-legal.jpg` |
| Film, opening before and after | `board3-film.jpg` |
| Installation, social accounts, build contents | `board4-installation-social.jpg` |
| Updated film | `public/film/bracketmotion-film.mp4` |

The film is 3.7 MB, from 4.2 MB, and is still fetched only on request. It has its own still picture (21 kB). The Case 0 review film is unchanged and stays outside Git.

## Social accounts

Opened signed out on 31 December 2026. Nobody logged in or posted.

| Account | Address used | Result |
| --- | --- | --- |
| LinkedIn | `linkedin.com/company/bracketmotion/` | Opens as BracketMotion and names bracketmotion.com. The supplied link led to a login page |
| Facebook | `facebook.com/people/BracketMotion/61597614335653/` | Opens as BracketMotion. The supplied share link leads to this page |
| Instagram | `instagram.com/bracket_motion/` | Opens as BracketMotion |
| X | `x.com/BracketMotion`, as supplied | **Not confirmed.** X refused the automated browser. Its public embed service recognises the handle but gives no name. Please open it once by hand |

LinkedIn, Facebook and Instagram place a login window over the page for signed-out visitors.

## For the founder and manager

**Policy questions. Nothing was changed for these.**

1. Fonts load from Google, which sees each visitor's IP address. Privacy does not name Google Fonts.
2. Privacy section 7 promises account deletion controls. Settings says "Not available yet".
3. Privacy commits to an appropriate production setup for Google Gemini. Someone must confirm which service tier is in use.
4. An account shared with DentAIstudy is not described in Privacy.

**Prepared research cases: remaining exposure.**

- They are still in the public GitHub repository and its history, and in every earlier deployment that remains reachable. This change withdraws none of that.
- The right to publish the cases derived from SJTU data is still unresolved.
- On the live site a missing model address answers with the web page and status 200, not 404. No model data is returned.
- A 9 kB research screen without data is still in the public code.

## Checks on the final code

| Check | Result |
| --- | --- |
| `npm run build` (validation, TypeScript, public build) and the gated build | Pass |
| Node suites | 214 of 214, none skipped |
| Python contracts | 25 of 25 |
| Public site: tab, app window, install, account links, film, routes | 177 of 177 |
| Public site: reading pages, keyboard, 200% zoom | 236 of 236 |
| Public site: who may install, with and without a prompt | 199 of 199 |
| Public site: 12 window sizes; contrast | 108 of 108; 66 of 66 |
| Build contents: nine research files, 45 addresses, gated build, control on the earlier build | 9 of 9 |
| Update, offline and slow first visit | Pass |
| Real installation in Chrome on Windows, with the title bar measured white | 10 of 10 |
| Gated site | 80 of 80 |
| Both prepared cases, gated build and development server | 12 of 12 |
| Clinical workflow in the app window | 122 of 122 |
| Saving races | 52 of 52 |
| Clinical screens at 1366 and 390 | 126 of 126 |
| Public build, clinical workflow | 14 of 14 |
| Approved viewer checks, a sample | 179 of 179 in 8 runs, both cases, after the correction to one check described below |

- **Film.** The 516 frames after the cut match the approved film (at least 51.9 dB, 59.8 dB on average).
- **Phone prompt.** With an install prompt on offer, the earlier build opened it on an emulated Android phone. This build opened none.
- **First words** on a first visit at 1.6 Mbit/s: computer 1.7 s (earlier build 1.6 s), phone size with a slower processor 3.7 s (3.4 s). At 10 Mbit/s, 0.7 s. Single runs, and an earlier pair gave 1.6 s and 3.4 s for this build. The page is 1 kB heavier.

**Real:** Chrome on this Windows computer installed the app, opened it in its own window, opened it again offline and removed it. The installation was started through Chrome's testing interface, not by hand.
**Emulated:** every other browser, phone, tablet, touch, slow connection and account reply.

## Failures and retries

- The "who may install" check first failed 7 of 199 while another suite ran beside it. It timed the reply from outside the page. It now times it inside the page and also watches for any "Preparing" message.
- The first viewer run was pointed at the production build, where its tools cannot work, and proved nothing. It was repeated on the development server.
- One inherited viewer check for Case 0 ("same findings with every layer hidden") failed twice, once with the computer otherwise idle. It read the panel while it still said "Comparing neighbours…". With a wait for that comparison it passed twice, 47 of 47. No viewer code changed. The inherited check needs that wait added.
- Two board pictures first showed the wrong page and were taken again.

## Not tested, and limits

- Edge, Safari, Firefox and macOS were not run. No real phone or tablet, and no screen reader.
- The full set of 56 viewer runs was not repeated, because no viewer code changed since it passed.
- No real account emails were sent.
- An Android user can still install the page from the browser's own menu. The site does not offer it.
- The policy text was compared with the code, not reviewed by a lawyer.

## Make it again

See [checks/](checks); each file starts with how to run it. The film edit is [compose.mjs](../film/compose.mjs). It needs the raw frames, which are not in Git.

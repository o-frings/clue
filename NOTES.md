# Clue — developer notes

Scaffold of a knowledge/debate trainer, derived from `../yalla`. Same architecture:
single-file PWA, vanilla JS, no build step, local-first storage, optional dormant
Supabase sync, iOS-native look with a four-page swipe pager.

## Mapping from Yalla

| Yalla | Debate |
|---|---|
| `evidence.json` (studies + advice) | `knowledge.json` (fields + cards + motions) |
| Workout → log sets | Learn → Discover / Review / Quiz |
| Muscle-balance radar | Field-balance radar |
| Progress charts (volume) | Activity chart (cards/day) |
| Coaching objective / focus / weak spots | Learning objective / focus fields / pace |
| Achievements, streak, celebrate/toast | same, retuned for learning |
| Tabs: Overview · Workout · Me | Tabs: Today · Learn · Debate · Me |
| Library sheet | Library sheet (browse/search all cards) |

## Data model

- `knowledge.json` → `{ fields[], depths[], cards[], motions[] }`.
  - **card**: `{id, field, depth(fact|event|concept|book), level(1–3), title, fact,
    detail, source{who,year,title,where,url}, year?, tags[], deploy, counter, quiz?{q,choices[],answer}}`.
  - `deploy` = how to use it in an argument; `counter` = the steelman/caveat (also
    the "against" side in Debate mode).
- `progress` (persisted) → `cardId → {ease, interval(days), due(ms), reps, lapses, learned, seen, last}`.
- `settings` (persisted) → name, objective, focus[], pace, theme, xp, streak,
  bestStreak, lastSessionDay, daily{day,count}, activity{day→{l,r,q}}, counters, fotd, onboarded.

## Spaced repetition

`schedule(id, q)` in app.js — SM-2-lite. q: 0 Again · 1 Hard · 2 Good · 3 Easy.
Again resurfaces within the session (due +60s) and drops ease; Good/Easy grow the
interval by ease factor. A quiz miss reschedules the card as "Hard".

## Session

`startSession()` builds Review (all due, cap 40) + Discover (today's remaining new,
= pace − daily.count). Phase order **Review → Discover → Quiz**; the quiz pool is
built from cards learned this session + already-learned cards that have a `quiz`.

## XP / level / streak

`awardXp()`; `levelFor(xp)=floor(sqrt(xp/100))+1` (L2@100, L5@1600). `touchDay()`
updates the day-streak and the activity map on the first action of each day.

## Gamification knobs

- `ACHIEVEMENTS[]` — id/icon/title/desc/test(stats). `checkAchievements()` after
  each action; new unlocks celebrate + toast.
- Discover weighting: `candidateScore(c)` blends level (easier first), focus-field
  bonus, and objective bonus. `general`/`sharp` round-robin across fields for spread.

## Canvas

`drawRing` (streak), `drawFieldRadar` (Me), `drawProgress` (activity bars). Canvases
use 2× attribute resolution scaled down by CSS for crispness — no devicePixelRatio
juggling. Colours pulled from CSS custom properties at draw time (theme-aware).

## Figures, maps, podcast (v150)

- `figures.js` — interactive figures and maps, one function per `kind` in `window.FIGS`; `buildViz()` hands over to it. A card uses one with `media:[{type:'plot', kind:'dilemma', caption}]`. Kinds: dilemma, commons, freeride, armsrace, drift, superpose, twoslit, islm, tiles, screening (false alarms among 1,000 people), coinrun (coin flips), map (`map:'hu'|'hormuz'|'malacca'|'sykes'`), plus the shaded views listed in `maps.json` under `views`: year1960, scramble, cfa, sahel, aes, iransaudi, libya, levant, heartland, rimland).
- `figures-math.js`, `figures-stats.js`, `figures-logic.js` — figures for the formal sciences (v155): every maths, linear algebra, probability and algorithm card has its own, and so do the logic cards where one helps. They share `window.FIGKIT` (shell from `figures.js`; `plot`, `plane`, `row`, `tween` and the drawing helpers from `figures-math.js`), so the script order in `index.html` matters. Three kinds need only JSON on the card: `truthlab` (`vars`, `forms` with `arg`, `same` or `show`), `choice` (`claim`, `options` with steps and a verdict, optional `end`) and `tally` (`items`, `on`, `off`, `claims`, `say`). Rules: use the card's own everyday example, one sentence of result under the figure, orange for what the reader controls and plum for the comparison, exact formulas where they exist, seeded `rng()` elsewhere, and say in the caption when data are invented or simulated.
- Card order: `pathOrder(field)` in `app.js` puts a field's cards in learning order (foundations first, then the easiest unlocked card that continues the last one). `buildThreads()` cuts these into short threads for Explore; no unlearned card may appear before a card in its `prereq`. "Learn next" on Web uses the same order. A new card above level 1 needs a `prereq` wherever one exists.
- Look: same recipe as Yalla. One palette (`--accent`, `--grad`, `--second` plum, `--third` amber, `--fourth` grey), used on surfaces; text stays ink or grey. Red and green only mean wrong and right. No stripes down the left edge. Show each fact once, and fold detail away (sources, fields inside an area, the learned filter).
- Podcast exercises: `podcast/exercises.json`, one per episode. The figure reports its state through `tell()` in `figures.js` and the player checks it against `goal`. They open when an episode ends. With the screen locked the next episode starts by itself.
- `maps.json` — prepared outlines from Natural Earth (public domain), de facto borders.
- iOS sends a tap on the lock-screen player to the wrong home-screen app when an app has no plain-name `id` in its manifest (WebKit bug 267810, open). `"id": "clue"` is there for that; keep it a bare name, a path did not help the reporter. iOS reads it only when the app is added to the home screen. `icon-square-*.png` are full-bleed because iOS rounds the corners itself. Yalla shares the origin, so `sw.js` touches only `clue-` caches and Clue windows.
- `podcast.js` plus `podcast/` — the player, scripts and builder; see `podcast/README.md`. Episodes are separate files of about two minutes, five to a series (v154); progress is stored per episode in `settings.pod`. `sw.js` serves saved episodes from the `clue-audio` cache, which survives version bumps.
- Podcast audio is off the site since v156 (2026-12-23): the Edge voices come without a right to publish. `podcast/index.json` is empty, so the shelf is hidden and saved offline copies are cleared. The builder now uses Azure Speech, paid tier S0; setup and the licence text are in `podcast/README.md`. Never commit an Azure key or anything from `podcast/.edge/`.
- Account start-up order (v156): `__cloudInit` waits for `appReady`, which resolves when `init()` ends, and saves made during the first comparison with the account wait in `_late`. Without this, the save inside `init()` stamped an old local copy as new and overwrote newer progress in the account. If sign-in stops working, see `ACCOUNTS.md`.
- Typed answers (v157): `numReadings()` reads comma and point as the decimal sign, thousands groups, every kind of minus, fractions, percent and currency signs. An ambiguous `1,250` counts as 1.25 or 1250. Number fields get a ± button because phone number pads have no minus key. Formula answers go through `normFormula()`.
- Quiz options are shuffled at display time by `optionOrder()`; `answer` stays the index into `choices`. Write wrong answers about as long as the right one: `lengthGivesAway()` keeps guessable questions out of exams where a card has another.
- `example` on a card (593 cards) is an everyday example of 18 to 60 words, shown as "In everyday life" after the second layer. Write one for every new abstract concept.
- Sources: entries in `evidence.json` whose id starts with `src-` are original works, standard books or institutions, listed before the Wikipedia overview. Each was matched in Crossref or Open Library, or its page was opened. That confirms the work exists; it does not confirm every sentence on the card.

## Dormant cloud (`SUPA` in app.js)

Blank keys ⇒ `cloudConfigured()` false ⇒ everything local, the Account panel says
"local only". To enable: set `SUPA.url/key`, create a Supabase `kv` table
`(user_id uuid, k text, v jsonb, updated_at timestamptz, primary key(user_id,k))`,
flesh out `cloudMark`/`__cloudInit`/auth, and reconcile `CLOUD_KEYS` last-write-wins.

## Tested

`/tmp/smoke.js` runs app.js under DOM stubs (no browser available here): init,
knowledge load, dashboard renders, a full session (discover→quiz→done), SRS
scheduling, debate case-building, and Library all pass (19/19). For visual/touch
QA, open in Safari and Add to Home Screen.

## Next obvious steps

- Grow `knowledge.json` to hundreds of cards (keep `counter` honest + sources real).
- Per-card "explain like I'm arguing this" / longer book summaries.
- Debate mode: timed drills, claim→evidence chaining, a saved "case" you can review.
- Push reminders for due reviews (sw.js `push` handler is ready; needs a server).
- Turn on cloud sync + friends (leaderboards, shared decks) per the Yalla pattern.

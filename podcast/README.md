# Clue podcast

Episodes are about two minutes long, explain one card each and stand alone. Five of them make a series: four cards that share one idea, and a closing example that uses all four. One host explains for the whole series and the other asks. The roles alternate between series: Owen explains the odd ones, Maya the even ones.

## Script rules

1. Every episode starts inside its case, in the first sentence. No welcome, no list of what is coming. The names and the show get one line in the first episode of a series, once the case has landed.
2. Four beats per card, taken from the card's own fields: the claim (`fact`), the evidence (`detail` or `layers`), how to use it (`deploy`), the strongest objection (`counter`).
3. After each important point the asking host restates it in plainer words. That line is the one the listener will remember, so it has to be accurate.
4. Facts come from the cards. A comparison or a number from an on-screen figure is introduced as one.
5. Put every gain and loss in terms a listener has felt: years of life, money in your pocket, milk on the table, a free evening, a good night's sleep. No points, units, utility or bare payoffs. Say what a choice costs or brings one person, then add up the total. An invented amount is introduced as an example, and the figure on screen uses the same stakes and numbers.
6. Every concept gets a clear everyday example, such as cafés, flats, a shared kitchen or a noisy restaurant. Give the situation first and the technical term after it. The example has to work the same way as the concept, part by part, and it is introduced as a comparison.
7. The last episode of a series is one longer everyday story that contains all four concepts, step by step, and then shows the way out. It names each concept and says in a few words what it is, so it works for someone who heard none of the others.
8. Written for the ear: no symbols, brackets, URLs or abbreviations that a voice would trip over. One turn per line, and no host speaks twice in a row.
9. A script file holds one series, and `[episode: Title]` starts each episode. No episode refers to another: it explains its own terms and brings its own examples. Every episode ends with the explainer setting an exercise.
10. Talk about the figure on screen directly: name the slider or button, say what to do, and say what happens. Take every number from the figure itself, and add enough for someone listening with the phone locked. Then set the exercise from `exercises.json`: `task`, a `goal` checked against the state the figure reports (`tell()` in `figures.js`), `done`, and a `hint` that gives the answer.
11. Keep turns long enough to follow, around ten per episode, so the voices don't ping-pong.
12. After the exercise the app asks a recall question on the card. Listening alone never marks a card as learned.

## Build

`python build_episode.py ep01 --dry` checks a script. `--only 1` records one episode, and leaving it off records the whole series. `--text` updates titles and exercises and leaves the audio alone. Recorded lines are kept in `.parts/`, so after an edit only the changed lines are recorded again. Record one episode and get it approved before a new series or a voice change.

## Voices and licence

The voices are Azure Speech prebuilt neural voices: Andrew is Owen and Ava is Maya. Microsoft's [product terms](https://www.microsoft.com/licensing/terms/productoffering/MicrosoftAzure/MCA) (read on 2026-12-23) say: "For Customers of the paid tier TTS Service only, Customer may use the audio output of prebuilt neural voices generated using the TTS Service, including for commercial purposes." Record with a paid Speech resource, pricing tier S0. The free tier F0 does not come with this right.

Microsoft also asks that listeners are told the voices are synthetic. The player shows that line above every transcript; keep it.

The first ten episodes were made with the Edge browser voices, which come without a right to publish. They were taken off the site on 2026-12-23. Copies are in `.edge/`, which git ignores. Do not publish them.

## Set up Azure Speech

1. In the Azure portal, create a Speech resource with pricing tier Standard S0. Note its region, for example `westeurope`.
2. Copy one of its two keys, then store it in the macOS keychain: `security add-generic-password -a tts -s azure-speech -w`. The command asks for the key, so it stays out of the shell history. On another system, set `AZURE_SPEECH_KEY`. Never put the key in a file here, because the repository is public.
3. If the region is not `westeurope`, change `region` in `series.json`.
4. Run `python build_episode.py --check`. It tests the key and both voices and records nothing.
5. Record one episode with `python build_episode.py ep01 --only 1` and listen to it before the rest. The shelf in the app comes back by itself once `index.json` lists an episode.

Azure bills by the character. `--dry` prints the count for each episode.

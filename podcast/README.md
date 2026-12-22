# Clue podcast

Two hosts talk through a small group of cards that share one idea. One host explains for the whole episode and the other asks. The roles never switch inside an episode. They alternate between episodes: Owen explains the odd ones, Maya the even ones.

## Script rules

1. Start inside the first case, in the first sentence. No welcome, no list of what is coming. The names, the pattern and the show get one line once the first case has landed. Every later case also opens on its situation, with no lead-in.
2. Four beats per card, taken from the card's own fields: the claim (`fact`), the evidence (`detail` or `layers`), how to use it (`deploy`), the strongest objection (`counter`).
3. After each important point the asking host restates it in plainer words. That line is the one the listener will remember, so it has to be accurate.
4. Facts come from the cards. A comparison or a number from an on-screen figure is introduced as one.
5. Put every gain and loss in terms a listener has felt: years of life, money in your pocket, milk on the table, a free evening, a good night's sleep. No points, units, utility or bare payoffs. Say what a choice costs or brings one person, then add up the total. An invented amount is introduced as an example, and the figure on screen uses the same stakes and numbers.
6. Every concept gets a clear everyday example, such as cafés, flats, a shared kitchen or a noisy restaurant. Give the situation first and the technical term after it. The example has to work the same way as the concept, part by part, and it is introduced as a comparison.
7. End on one longer everyday story that contains every concept of the episode, step by step, and then shows the way out. Give it about a fifth of the episode. It replaces a recap.
8. Written for the ear: no symbols, brackets, URLs or abbreviations that a voice would trip over. One turn per line, and no host speaks twice in a row.
9. Split the episode into parts with `[part: Title]`, one per card plus the closing example, about two minutes each. Listeners can start or stop at any part, so each one opens on its own situation and explains its own terms. A look back at an earlier part gets a few words that make sense to someone who skipped it. Every part ends with the explainer setting an exercise.
10. Talk about the figure on screen directly: name the slider or button, say what to do, and say what happens. Take every number from the figure itself, and add enough for someone listening with the phone locked. Then set the exercise from `exercises.json`: `task`, a `goal` checked against the state the figure reports (`tell()` in `figures.js`), `done`, and a `hint` that gives the answer.
11. Keep turns long enough to follow, around 50 in ten minutes, so the voices don't ping-pong.
12. The episode ends with recall questions in the app. Listening alone never marks a card as learned.

## Build

`python build_episode.py ep01 --dry` checks a script. `--sample` renders up to `[sample ends]`. `--parts` updates the part list of a finished episode and leaves the audio alone. Leave both off for the full episode. Render a sample and get it approved before a full build or a voice change.

The voices come from Microsoft's online service through edge-tts, an unofficial client. Check the terms before publishing audio made with it.

"""Build a series of short Clue podcast episodes: one MP3 each, plus the timed transcripts the in-app player reads.

Usage: python build_episode.py ep01 [--only 2] [--dry] [--text]     (needs: pip install edge-tts)
Adapted from the thesis-defence podcast builder. scripts/epNN.txt has "# Series NN: Title" on line 1, then one "SPEAKER: text" turn per line.
"[episode: Title]" starts a new episode, "[try: id]" gives it an exercise from exercises.json, and "[card: id]" switches the card on screen from the next turn on. Rules for writers are in README.md.
Writes audio/epNN-1.mp3, epNN-2.mp3, … and updates index.json. --only N records and writes just that episode. --dry checks the script and calls no voice service. --text updates titles and exercises and leaves the audio alone.
Voices are Microsoft's online neural voices through edge-tts, so the script text is sent to Microsoft.
"""
import asyncio, hashlib, json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
FRAME_MS, FRAME_BYTES = 24, 144          # MPEG-2 Layer III, 24 kHz, 48 kbps, mono: what edge-tts returns
SILENT = bytes.fromhex("fff364c4") + bytes(140)
BANNED = re.compile(r"%|\bet al\b|\(|—|–|rather than|, not |\b(crucial|pivotal|highlight|underscore|delve|robust|landscape|valuable|fascinating|journey)\w*|^(Notably|Importantly|Interestingly)", re.I)

def parse(path, voices, cards):
    """The series title and its episodes: {n, title, try, card, cards, turns}."""
    lines = path.read_text(encoding="utf-8").splitlines()
    series = re.sub(r"^#\s*Series \d+:\s*", "", lines[0]).strip()
    tries = json.loads((HERE / "exercises.json").read_text(encoding="utf-8"))
    eps, card, prev, errs = [], None, None, []
    for i, ln in enumerate(lines[1:], 2):
        ln = ln.strip()
        if not ln:
            continue
        if m := re.fullmatch(r"\[episode: (.+)\]", ln):
            eps.append({"n": len(eps) + 1, "title": m[1], "turns": []}); prev = card = None
            continue
        if not eps:
            sys.exit(f"line {i}: the script needs [episode: Title] before its first turn")
        if m := re.fullmatch(r"\[try: ([\w-]+)\]", ln):
            if m[1] in tries:
                eps[-1]["try"] = tries[m[1]]
            else:
                errs.append(f"line {i}: no exercise {m[1]} in exercises.json")
            continue
        if m := re.fullmatch(r"\[card: ([\w-]+)\]", ln):
            card = m[1]
            if card not in cards:
                errs.append(f"line {i}: no card {card}")
            continue
        m = re.match(r"^([A-Z]+): (.+)$", ln)
        if not m or m[1] not in voices:
            errs.append(f"line {i}: no known speaker"); continue
        if m[1] == prev:
            errs.append(f"line {i}: {prev} speaks twice in a row")
        if b := BANNED.search(m[2]):
            errs.append(f"line {i}: avoid {b[0]!r}")
        prev = m[1]
        eps[-1]["turns"].append({"s": m[1].title(), "t": m[2], "card": card})
    for e in eps:
        e["cards"] = list(dict.fromkeys(t["card"] for t in e["turns"] if t["card"]))
        if len(e["cards"]) == 1:                     # the card this episode explains; a closing example uses several
            e["card"] = e["cards"][0]
        if not e["cards"] or "try" not in e:
            errs.append(f"episode {e['n']}: needs a card and an exercise")
    if errs:
        sys.exit("\n".join(errs))
    return series, eps

async def speak(text, voice, rate, out, sem):
    if out.exists() and out.stat().st_size:
        return
    import edge_tts
    async with sem:
        for attempt in range(6):
            try:
                tmp = out.with_suffix(".tmp")          # renamed when complete, so a stopped run leaves no half clip
                await edge_tts.Communicate(text, voice, rate=rate).save(str(tmp))
                if tmp.stat().st_size:
                    tmp.replace(out)
                    return
            except Exception as e:
                print(f"  retry {attempt + 1}: {e}", file=sys.stderr)
                await asyncio.sleep(3 * (attempt + 1))
    raise RuntimeError("voice service failed; run again to resume")

async def main():
    args = sys.argv[1:]; only = int(args.pop(args.index("--only") + 1)) if "--only" in args else None
    sid = next(a for a in args if not a.startswith("--"))
    cfg = json.loads((HERE / "series.json").read_text(encoding="utf-8"))
    cards = {c["id"] for c in json.loads((HERE.parent / "knowledge.json").read_text(encoding="utf-8"))["cards"]}
    series, eps = parse(HERE / "scripts" / f"{sid}.txt", cfg["voices"], cards)
    for e in eps:
        print(f"{sid}-{e['n']} {e['title']}: {len(e['turns'])} turns, {sum(len(t['t'].split()) for t in e['turns'])} words")
    if "--dry" in args:
        return
    idx = HERE / "index.json"; data = json.loads(idx.read_text(encoding="utf-8")) if idx.exists() else {}
    old = {e["id"]: e for e in data.get("episodes", [])}; done = {}
    if "--text" in args:
        for e in eps:
            was = old[f"{sid}-{e['n']}"]
            if [(t["s"], t["t"], t["card"]) for t in e["turns"]] != [(t["s"], t["t"], t["card"]) for t in was["turns"]]:
                sys.exit(f"episode {e['n']}: the script no longer matches the recording, so build it again")
            done[was["id"]] = {**was, "title": e["title"], "try": e["try"]}
    else:
        eps = [e for e in eps if only in (None, e["n"])]
        parts = HERE / ".parts"; parts.mkdir(exist_ok=True); (HERE / "audio").mkdir(exist_ok=True)
        sem = asyncio.Semaphore(2)                   # more than two at a time trips the service's rate limit
        clip = lambda t: parts / (hashlib.sha1(json.dumps([cfg["voices"][t["s"].upper()], cfg["rate"], t["t"]]).encode()).hexdigest()[:16] + ".mp3")
        await asyncio.gather(*(speak(t["t"], cfg["voices"][t["s"].upper()], cfg["rate"], clip(t), sem) for e in eps for t in e["turns"]))
        gap = round(cfg["pause_ms"] / FRAME_MS)
        for e in eps:
            ms = 0; blob = b""; eid = f"{sid}-{e['n']}"
            for t in e["turns"]:
                b = clip(t).read_bytes()
                if len(b) % FRAME_BYTES or b[:2] != b"\xff\xf3":
                    raise RuntimeError(f"{clip(t).name}: unexpected audio format, so the transcript timing would be wrong")
                t["at"] = round(ms / 1000, 2)
                blob += b + SILENT * gap; ms += (len(b) // FRAME_BYTES + gap) * FRAME_MS
            (HERE / "audio" / f"{eid}.mp3").write_bytes(blob)
            done[eid] = {"id": eid, "series": sid, "n": e["n"], "title": e["title"], "audio": f"podcast/audio/{eid}.mp3", "bytes": len(blob), "dur": round(ms / 1000, 1),
                         "v": hashlib.sha1(blob).hexdigest()[:8], **({"card": e["card"]} if "card" in e else {}), "cards": e["cards"], "try": e["try"], "turns": e["turns"]}
            print(f"{eid}.mp3: {ms / 60000:.1f} min, {len(blob) / 1e6:.2f} MB")
    keep = {**{i: e for i, e in old.items() if e.get("series") and (e["series"] != sid or only)}, **done}
    data = {"series": sorted([x for x in data.get("series", []) if x["id"] != sid] + [{"id": sid, "title": series}], key=lambda x: x["id"]),
            "episodes": sorted(keep.values(), key=lambda e: (e["series"], e["n"]))}
    idx.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

asyncio.run(main())

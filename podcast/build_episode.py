"""Build a Clue podcast episode: MP3 plus the timed transcript the in-app player reads.

Usage: python build_episode.py ep01 [--sample] [--dry] [--parts]     (needs: pip install edge-tts)
Adapted from the thesis-defence podcast builder. scripts/epNN.txt has "# Episode NN: Title" on line 1, then one "SPEAKER: text" turn per line.
"[card: id]" switches the card on screen from the next turn on, and "[sample ends]" marks where --sample stops. Rules for writers are in README.md.
"[part: Title]" starts a new part, which the player lists and can stop after. "[try: id]" gives that part an exercise from exercises.json. --parts updates only the part list and exercises of a finished episode; the audio stays as it is.
Writes audio/epNN.mp3 (or epNN-sample.mp3) and updates index.json. --dry checks the script and calls no voice service.
Voices are Microsoft's online neural voices through edge-tts, so the script text is sent to Microsoft.
"""
import asyncio, hashlib, json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
FRAME_MS, FRAME_BYTES = 24, 144          # MPEG-2 Layer III, 24 kHz, 48 kbps, mono: what edge-tts returns
SILENT = bytes.fromhex("fff364c4") + bytes(140)
BANNED = re.compile(r"%|\bet al\b|\(|—|–|rather than|, not |\b(crucial|pivotal|highlight|underscore|delve|robust|landscape|valuable|fascinating|journey)\w*|^(Notably|Importantly|Interestingly)", re.I)

def parse(path, voices, cards, sample):
    lines = path.read_text(encoding="utf-8").splitlines()
    title = re.sub(r"^#\s*Episode \d+:\s*", "", lines[0]).strip()
    tries = json.loads((HERE / "exercises.json").read_text(encoding="utf-8"))
    turns, card, prev, errs, parts = [], None, None, [], []
    for i, ln in enumerate(lines[1:], 2):
        if not ln.strip():
            continue
        if ln.strip() == "[sample ends]":
            if sample:
                break
            continue
        if m := re.fullmatch(r"\[part: (.+)\]", ln.strip()):
            parts.append({"i": len(turns), "title": m[1]}); prev = None      # a new part may open with the voice that closed the last one
            continue
        if m := re.fullmatch(r"\[try: ([\w-]+)\]", ln.strip()):
            if m[1] in tries and parts:
                parts[-1]["try"] = tries[m[1]]
            else:
                errs.append(f"line {i}: no exercise {m[1]} in exercises.json, or no part before it")
            continue
        if m := re.fullmatch(r"\[card: ([\w-]+)\]", ln.strip()):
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
        turns.append({"s": m[1].title(), "t": m[2], "card": card})
    if not parts or parts[0]["i"] or any(a["i"] >= b["i"] for a, b in zip(parts, parts[1:] + [{"i": len(turns)}])):
        errs.append("every episode needs [part: Title] before its first turn, and at least one turn in each part")
    seen = set()
    for p in parts:                                  # the card a part introduces; a closing example has none of its own
        c = turns[p["i"]]["card"] if p["i"] < len(turns) else None
        if c and c not in seen:
            p["card"] = c; seen.add(c)
    if errs:
        sys.exit("\n".join(errs))
    return title, turns, parts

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
    ep = next(a for a in sys.argv[1:] if not a.startswith("--")); sample = "--sample" in sys.argv
    cfg = json.loads((HERE / "series.json").read_text(encoding="utf-8"))
    cards = {c["id"] for c in json.loads((HERE.parent / "knowledge.json").read_text(encoding="utf-8"))["cards"]}
    title, turns, chapters = parse(HERE / "scripts" / f"{ep}.txt", cfg["voices"], cards, sample)
    words = sum(len(t["t"].split()) for t in turns)
    print(f"{ep}: {len(turns)} turns, {words} words, {len(chapters)} parts")
    if "--dry" in sys.argv:
        return
    if "--parts" in sys.argv:
        idx = HERE / "index.json"; data = json.loads(idx.read_text(encoding="utf-8")); e = next(e for e in data["episodes"] if e["id"] == ep)
        if [(t["s"], t["t"], t["card"]) for t in e["turns"]] != [(t["s"], t["t"], t["card"]) for t in turns]:
            sys.exit("the script no longer matches the recording: build the episode again")
        e["parts"] = chapters; idx.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        return
    parts = HERE / ".parts"; parts.mkdir(exist_ok=True); (HERE / "audio").mkdir(exist_ok=True)
    sem = asyncio.Semaphore(2); files = []          # more than two at a time trips the service's rate limit
    for t in turns:
        v = cfg["voices"][t["s"].upper()]
        files.append(parts / (hashlib.sha1(json.dumps([v, cfg["rate"], t["t"]]).encode()).hexdigest()[:16] + ".mp3"))
    await asyncio.gather(*(speak(t["t"], cfg["voices"][t["s"].upper()], cfg["rate"], f, sem) for t, f in zip(turns, files)))
    gap = round(cfg["pause_ms"] / FRAME_MS); ms = 0; blob = b""
    for t, f in zip(turns, files):
        b = f.read_bytes()
        if len(b) % FRAME_BYTES or b[:2] != b"\xff\xf3":
            raise RuntimeError(f"{f.name}: unexpected audio format, so the transcript timing would be wrong")
        t["at"] = round(ms / 1000, 2)
        blob += b + SILENT * gap; ms += (len(b) // FRAME_BYTES + gap) * FRAME_MS
    name = f"{ep}-sample" if sample else ep
    (HERE / "audio" / f"{name}.mp3").write_bytes(blob)
    idx = HERE / "index.json"; data = json.loads(idx.read_text(encoding="utf-8")) if idx.exists() else {"episodes": []}
    entry = {"id": ep, "title": title, "sample": sample, "audio": f"podcast/audio/{name}.mp3", "bytes": len(blob), "dur": round(ms / 1000, 1),
             "v": hashlib.sha1(blob).hexdigest()[:8], "cards": list(dict.fromkeys(t["card"] for t in turns if t["card"])), "parts": chapters, "turns": turns}
    data["episodes"] = sorted([e for e in data["episodes"] if e["id"] != ep] + [entry], key=lambda e: e["id"])
    idx.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{name}.mp3: {ms / 60000:.1f} min, {len(blob) / 1e6:.2f} MB")

asyncio.run(main())

"""Build a series of short Clue podcast episodes: one MP3 each, plus the timed transcripts the in-app player reads.

Usage: python build_episode.py ep01 [--only 2] [--dry] [--text]     or: python build_episode.py --check
Adapted from the thesis-defence podcast builder. scripts/epNN.txt has "# Series NN: Title" on line 1, then one "SPEAKER: text" turn per line.
"[episode: Title]" starts a new episode, "[try: id]" gives it an exercise from exercises.json, and "[card: id]" switches the card on screen from the next turn on. Rules for writers are in README.md.
Writes audio/epNN-1.mp3, epNN-2.mp3, … and updates index.json. --only N records and writes just that episode. --dry checks the script and calls no voice service. --text updates titles and exercises and leaves the audio alone. --check tests the key, the region and the two voices, and records nothing.
The voices are Azure Speech prebuilt neural voices, so the script text is sent to Microsoft. Only the paid tier (S0) allows publishing the audio; the free tier (F0) does not. Setup is in README.md.
"""
import hashlib, json, os, pathlib, re, ssl, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from xml.sax.saxutils import escape

HERE = pathlib.Path(__file__).resolve().parent
FRAME_MS, FRAME_BYTES = 24, 144          # MPEG-2 Layer III, 24 kHz, 48 kbps, mono: the format asked for in speak()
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

def key():
    """The Azure key, from AZURE_SPEECH_KEY or the macOS keychain. It is never written to a file or printed."""
    k = os.environ.get("AZURE_SPEECH_KEY", "").strip()
    if not k and sys.platform == "darwin":
        k = subprocess.run(["security", "find-generic-password", "-s", "azure-speech", "-w"], capture_output=True, text=True).stdout.strip()
    return k or sys.exit("No Azure Speech key found. README.md says how to store it.")

TLS = ssl.create_default_context()
if os.path.exists("/etc/ssl/cert.pem"):          # the system's trusted roots: Python on macOS does not load them itself
    TLS.load_verify_locations("/etc/ssl/cert.pem")

def azure(path, k, region, ssml=None):
    """One call to the Speech service, repeated when the service is busy or the connection drops."""
    head = {"Ocp-Apim-Subscription-Key": k, "User-Agent": "tts-builder"}
    if ssml:
        head |= {"Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3"}
    why = {400: "the request was refused; check the voice names in series.json", 401: f"the key was refused; check that it belongs to the region {region}", 403: "the key has no access to this service"}
    for attempt in range(6):
        try:
            req = urllib.request.Request(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/{path}", ssml and ssml.encode("utf-8"), head)
            with urllib.request.urlopen(req, timeout=60, context=TLS) as r:
                if body := r.read():
                    return body
            err = "empty answer"
        except urllib.error.HTTPError as e:
            if e.code in why:
                raise RuntimeError(f"Azure Speech: {why[e.code]} ({e.code})")
            err = f"status {e.code}"
        except OSError as e:
            if isinstance(getattr(e, "reason", e), ssl.SSLCertVerificationError):
                raise RuntimeError(f"Azure Speech: the connection is not trusted ({e})")
            err = e
        print(f"  retry {attempt + 1}: {err}", file=sys.stderr)
        time.sleep(2 * (attempt + 1))
    raise RuntimeError("Azure Speech did not answer; run again to resume")

def speak(text, voice, rate, out, k, region):
    if out.exists() and out.stat().st_size:
        return
    ssml = f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{voice[:5]}"><voice name="{voice}"><prosody rate="{rate}">{escape(text)}</prosody></voice></speak>'
    tmp = out.with_suffix(".tmp")                # renamed when complete, so a stopped run leaves no half clip
    tmp.write_bytes(azure("v1", k, region, ssml))
    tmp.replace(out)

def main():
    args = sys.argv[1:]; only = int(args.pop(args.index("--only") + 1)) if "--only" in args else None
    cfg = json.loads((HERE / "series.json").read_text(encoding="utf-8")); region = os.environ.get("AZURE_SPEECH_REGION") or cfg["region"]
    if "--check" in args:
        have = {v["ShortName"] for v in json.loads(azure("voices/list", key(), region))}
        for who, v in cfg["voices"].items():
            print(f"{who}: {v} {'is available' if v in have else 'is NOT available'} in {region}")
        sys.exit(0 if have.issuperset(cfg["voices"].values()) else 1)
    sid = next((a for a in args if not a.startswith("--")), None) or sys.exit("which series? for example: build_episode.py ep01")
    cards = {c["id"] for c in json.loads((HERE.parent / "knowledge.json").read_text(encoding="utf-8"))["cards"]}
    series, eps = parse(HERE / "scripts" / f"{sid}.txt", cfg["voices"], cards)
    for e in eps:
        print(f"{sid}-{e['n']} {e['title']}: {len(e['turns'])} turns, {sum(len(t['t'].split()) for t in e['turns'])} words, {sum(len(t['t']) for t in e['turns'])} characters")
    if "--dry" in args:
        return
    idx = HERE / "index.json"; data = json.loads(idx.read_text(encoding="utf-8")) if idx.exists() else {}
    old = {e["id"]: e for e in data.get("episodes", [])}; done = {}
    if "--text" in args:
        for e in eps:
            was = old.get(f"{sid}-{e['n']}") or sys.exit(f"episode {e['n']}: not recorded yet")
            if [(t["s"], t["t"], t["card"]) for t in e["turns"]] != [(t["s"], t["t"], t["card"]) for t in was["turns"]]:
                sys.exit(f"episode {e['n']}: the script no longer matches the recording, so build it again")
            done[was["id"]] = {**was, "title": e["title"], "try": e["try"]}
    else:
        eps = [e for e in eps if only in (None, e["n"])]
        parts = HERE / ".parts"; parts.mkdir(exist_ok=True); (HERE / "audio").mkdir(exist_ok=True)
        k = key()
        clip = lambda t: parts / (hashlib.sha1(json.dumps(["azure", cfg["voices"][t["s"].upper()], cfg["rate"], t["t"]]).encode()).hexdigest()[:16] + ".mp3")
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(lambda t: speak(t["t"], cfg["voices"][t["s"].upper()], cfg["rate"], clip(t), k, region), [t for e in eps for t in e["turns"]]))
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

if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        sys.exit(str(e))

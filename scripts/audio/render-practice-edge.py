# RR-442 (owner, 17 Dec) · Render the 60 PRACTICE listening clips once with the free Microsoft Edge voices (edge-tts:
# no key, no account, no per-play cost). The app only ever plays the files; nothing is rendered at runtime, and the
# browser's own speech voice is no longer used anywhere.
#
#   python scripts/audio/render-practice-edge.py              render every practice listening item without a file
#   python scripts/audio/render-practice-edge.py --all        re-render all 60
#   python scripts/audio/render-practice-edge.py --only <id> [...]
#   python scripts/audio/render-practice-edge.py --dry-run
#
# Needs: pip install edge-tts imageio-ffmpeg
#
# - The file is named by the item's STABLE ID (src/lib/nl/item-id.ts: FNV-1a of track|exam|skill|title, base 36),
#   because five practice titles repeat across exams. Served at /audio/nl/practice/<id>.mp3.
# - Practice transcripts are monologues (announcements, voicemails, a narrator who says "Samira zegt: ..."), with no
#   Man/Vrouw labels, so each clip has ONE voice: Vrouw = nl-NL-ColetteNeural or Man = nl-NL-MaartenNeural, chosen by
#   the id (even/odd) so the bank has both. The text is spoken exactly as written.
# - Pace by level: A1 -10 %, A2 -8 %, B1 -5 %, B2 normal.
# - Output 24 kHz mono 48 kbit/s, leading/trailing silence trimmed. Record: scripts/audio/practice-renders.json.
import argparse
import asyncio
import json
import pathlib
import re
import subprocess
import sys
import tempfile

import edge_tts
import imageio_ffmpeg

ROOT = pathlib.Path(__file__).resolve().parents[2]
ITEMS = ROOT / "src" / "data" / "items"
OUT = ROOT / "public" / "audio" / "nl" / "practice"
REPORT = ROOT / "scripts" / "audio" / "practice-renders.json"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
VOICES = ["nl-NL-ColetteNeural", "nl-NL-MaartenNeural"]
RATE = {"A1": -10, "A2": -8, "B1": -5, "B2": 0}
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0


def fnv1a(s):
    # the same as hashSeed() in src/lib/nl/item-id.ts: over UTF-16 code units, 32-bit
    h = 2166136261
    units = s.encode("utf-16-le")
    for i in range(0, len(units), 2):
        h ^= units[i] | (units[i + 1] << 8)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def base36(n):
    d = "0123456789abcdefghijklmnopqrstuvwxyz"
    out = ""
    while True:
        n, r = divmod(n, 36)
        out = d[r] + out
        if n == 0:
            return out


def item_id(it):
    return base36(fnv1a(f"{it['track']}|{it['exam']}|{it['skill']}|{it['title']}"))


def bank():
    out = []
    for f in sorted(ITEMS.glob("*.json")):
        for it in json.loads(f.read_text(encoding="utf-8")):
            if it["skill"] == "LISTENING":
                out.append({**it, "id": item_id(it), "file": f.name})
    return out


def run(args):
    r = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", *args], capture_output=True, text=True, creationflags=NO_WINDOW)
    if r.returncode != 0:
        raise SystemExit(f"ffmpeg failed: {r.stderr[-400:]}")


def duration(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path), "-f", "null", "-"], capture_output=True, text=True, creationflags=NO_WINDOW)
    m = re.findall(r"time=(\d+):(\d+):(\d+\.\d+)", r.stderr)
    if not m:
        raise SystemExit(f"could not read the duration of {path}")
    h, mi, s = m[-1]
    return int(h) * 3600 + int(mi) * 60 + float(s)


async def synth(text, voice, rate, path):
    err = None
    for attempt in range(6):
        try:
            await asyncio.wait_for(edge_tts.Communicate(text, voice, rate=f"{rate:+d}%").save(str(path)), timeout=45)
            if path.stat().st_size > 0:
                return
        except Exception as e:
            err = e
        await asyncio.sleep(2 + attempt * 3)
    raise SystemExit(f"edge-tts failed for {voice}: {err!r}")


def voice_of(it):
    return VOICES[int(it["id"], 36) % 2]


async def render(it, tmp):
    raw = tmp / "raw.mp3"
    await synth(it["payload"]["transcript"], voice_of(it), RATE.get(it.get("cefr"), 0), raw)
    trim = "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"
    out = OUT / f"{it['id']}.mp3"
    run(["-i", str(raw), "-af", f"aresample=24000,aformat=channel_layouts=mono,{trim}", "-ac", "1", "-ar", "24000", "-b:a", "48k", "-codec:a", "libmp3lame", "-y", str(out)])
    return out


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    items = bank()
    ids = [i["id"] for i in items]
    if len(set(ids)) != len(ids):
        raise SystemExit("two practice listening items share an id")
    report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else {}
    if a.only:
        todo = [i for i in items if i["id"] in a.only]
    elif a.all:
        todo = items
    else:
        todo = [i for i in items if not ((OUT / f"{i['id']}.mp3").exists() and i["id"] in report)]
    print(f"{len(todo)} of {len(items)} clip(s) to render", flush=True)
    if a.dry_run:
        for i in todo:
            print("  ", i["id"], i["exam"], i.get("cefr"), voice_of(i), i["title"])
        return
    OUT.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(max(1, a.jobs))
    done = [0]

    def record(it, out):
        report[it["id"]] = {
            "url": f"/audio/nl/practice/{it['id']}.mp3",
            "title": it["title"],
            "exam": it["exam"],
            "bundle": it["file"],
            "voice": voice_of(it),
            "durationSec": round(duration(out), 1),
            "bytes": out.stat().st_size,
        }
        REPORT.write_text(json.dumps(dict(sorted(report.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        done[0] += 1
        print(f"  [{done[0]}/{len(todo)}] {it['id']}  {report[it['id']]['durationSec']}s  {it['title']}", flush=True)

    async def one(it):
        async with sem:
            with tempfile.TemporaryDirectory() as t:
                out = await render(it, pathlib.Path(t))
            record(it, out)

    await asyncio.gather(*(one(i) for i in todo))
    print("done", flush=True)


if __name__ == "__main__":
    asyncio.run(main())

# RR-442 · Render the AlmiDutch Mock A listening clips (NT2 I + NT2 II, 51 fragments) with the free Microsoft Edge
# voices (edge-tts: no key, no account, no per-play cost). Run once, offline; the app only ever plays the files.
# Practice listening is not touched (it still uses the browser's own voice, see the RR-442 report).
#
#   python scripts/audio/render-mock-a-edge.py              render every Mock A listening item without a file + record
#   python scripts/audio/render-mock-a-edge.py --all        re-render all 51
#   python scripts/audio/render-mock-a-edge.py --only NL1-MA-LU-01 [...]
#   python scripts/audio/render-mock-a-edge.py --dry-run
#
# Needs: pip install edge-tts imageio-ffmpeg (imageio-ffmpeg ships the ffmpeg binary).
#
# - Voice by speaker role, from the line prefix: Man → nl-NL-MaartenNeural; Vrouw → nl-NL-ColetteNeural.
#   No fragment has two women or two men, so one voice per role is enough. The prefix is cut off before synthesis,
#   so a speaker label is never spoken.
# - Turns are joined with 0.6 s of silence; edge-tts pads every turn with silence, which is trimmed first.
# - Pace: NT2 I (B1) -5 %, NT2 II (B2) normal.
# - Output: public/audio/nl/<title>.mp3, 24 kHz mono 48 kbit/s. Served at /audio/nl/<title>.mp3. A per-clip record
#   is written to scripts/audio/mock-a-renders.json.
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
BANK = ROOT / "src" / "data" / "mock-a.json"
OUT = ROOT / "public" / "audio" / "nl"
REPORT = ROOT / "scripts" / "audio" / "mock-a-renders.json"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

VOICE = {"Man": "nl-NL-MaartenNeural", "Vrouw": "nl-NL-ColetteNeural"}
PREFIX = re.compile(r"^\s*(Man|Vrouw)\s*:\s*")
TURN_GAP = 0.6
EXAM_RATE = {"PROGRAMMA_I": -5, "PROGRAMMA_II": 0}
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW: no console windows pop up


def turns(item):
    out = []
    for line in item["payload"]["audioScript"].split("\n"):
        if not line.strip():
            continue
        m = PREFIX.match(line)
        if not m:
            raise SystemExit(f"{item['title']}: a line has no Man/Vrouw prefix: {line[:30]!r}")
        out.append((m.group(1), line[m.end():].strip()))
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
            # a stalled websocket never raises on its own, so every request gets a hard limit
            await asyncio.wait_for(edge_tts.Communicate(text, voice, rate=f"{rate:+d}%").save(str(path)), timeout=45)
            if path.stat().st_size > 0:
                return
        except Exception as e:  # network hiccup or timeout: retry
            err = e
        await asyncio.sleep(2 + attempt * 3)
    raise SystemExit(f"edge-tts failed for {voice}: {err!r}")


async def render(item, tmp):
    rate = EXAM_RATE[item["exam"]]
    ts = turns(item)
    parts = []
    for n, (role, text) in enumerate(ts):
        p = tmp / f"t{n}.mp3"
        await synth(text, VOICE[role], rate, p)
        parts.append(p)
    inputs, filters, labels = [], [], []
    trim = "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"
    for i, p in enumerate(parts):
        inputs += ["-i", str(p)]
        if i > 0:
            filters.append(f"anullsrc=r=24000:cl=mono,atrim=duration={TURN_GAP}[s{i}]")
            labels.append(f"[s{i}]")
        filters.append(f"[{i}:a]aresample=24000,aformat=channel_layouts=mono,{trim}[a{i}]")
        labels.append(f"[a{i}]")
    filters.append(f"{''.join(labels)}concat=n={len(labels)}:v=0:a=1[out]")
    out = OUT / f"{item['title']}.mp3"
    run([*inputs, "-filter_complex", ";".join(filters), "-map", "[out]", "-ac", "1", "-ar", "24000", "-b:a", "48k", "-codec:a", "libmp3lame", "-y", str(out)])
    return out, ts


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--jobs", type=int, default=4, help="clips rendered at the same time")
    a = ap.parse_args()
    items = [i for i in json.loads(BANK.read_text(encoding="utf-8")) if i["skill"] == "LISTENING"]
    report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else {}
    if a.only:
        todo = [i for i in items if i["title"] in a.only]
    elif a.all:
        todo = items
    else:
        # done = the file exists AND it has a record (an interrupted run can leave a partial file without one)
        todo = [i for i in items if not ((OUT / f"{i['title']}.mp3").exists() and i["title"] in report)]
    print(f"{len(todo)} of {len(items)} clip(s) to render", flush=True)
    if a.dry_run:
        for i in todo:
            print("  ", i["title"], len(turns(i)), "turn(s)")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(max(1, a.jobs))
    done = [0]

    def record(item, out, ts):
        report[item["title"]] = {
            "url": f"/audio/nl/{item['title']}.mp3",
            "durationSec": round(duration(out), 1),
            "voices": sorted({VOICE[r] for r, _ in ts}),
            "turns": len(ts),
            "bytes": out.stat().st_size,
        }
        # written after every clip, so an interrupted run keeps what it made
        REPORT.write_text(json.dumps(dict(sorted(report.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        done[0] += 1
        print(f"  [{done[0]}/{len(todo)}] {item['title']}  {report[item['title']]['durationSec']}s", flush=True)

    async def one(item):
        async with sem:
            with tempfile.TemporaryDirectory() as t:
                out, ts = await render(item, pathlib.Path(t))
            record(item, out, ts)

    await asyncio.gather(*(one(i) for i in todo))
    print("done", flush=True)


if __name__ == "__main__":
    asyncio.run(main())

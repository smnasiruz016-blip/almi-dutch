"""RR-484 - put a quiet room or street sound behind the NT2 clips that are set in a public place, as in the real exam
(staatsexamensnt2.nl: natural speech, with some background noise). Run ONCE, after render-audio.py.

    python scripts/seed/room-tone.py <mocks-2026.json> <audio folder>

The sound is made by ffmpeg (filtered noise): no recording is used. It sits far below the voice. A clip that has it
carries the tag comment=room-tone, so a second run changes nothing.
"""
import json, os, re, subprocess, sys

import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
HIDE = 0x08000000 if os.name == "nt" else 0
PUBLIC = re.compile(
    r"treinstation|schoolplein|winkel|markt|supermarkt|zwembad|bouwplaats|sportschool|luchthaven|congres|autogarage|museum"
    r"|receptie|werkvloer|kantoortuin|rondleiding|wandeling|balie|zelfscankassa|ziekenhuis|koffieautomaat|trappenhuis",
    re.I,
)

items = json.load(open(sys.argv[1], encoding="utf8"))
done = kept = 0
for it in items:
    if it["skill"] != "LISTENING" or not it["exam"].startswith("PROGRAMMA") or not PUBLIC.search(it["payload"].get("setting", "")):
        continue
    if "telefoon" in it["payload"]["setting"].lower():
        continue
    p = os.path.join(sys.argv[2], it["title"] + ".mp3")
    info = subprocess.run([FF, "-i", p], capture_output=True, text=True, encoding="utf8", errors="replace", creationflags=HIDE).stderr
    if "room-tone" in info:
        kept += 1
        continue
    tmp = p + ".part.mp3"
    # brown noise, 120-1800 Hz, slowly swelling; about 30 dB under the voice; the mix keeps the voice at its own level
    r = subprocess.run(
        [FF, "-v", "error", "-y", "-i", p, "-f", "lavfi", "-i", "anoisesrc=color=brown:amplitude=0.5:sample_rate=24000:seed=484",
         "-filter_complex", "[1:a]highpass=f=120,lowpass=f=1800,tremolo=f=0.2:d=0.4,volume=0.10[n];[0:a][n]amix=inputs=2:duration=first:normalize=0[o]",
         "-map", "[o]", "-metadata", "comment=room-tone", "-b:a", "48k", "-ar", "24000", "-ac", "1", tmp],
        capture_output=True, text=True, creationflags=HIDE)
    if r.returncode:
        sys.exit(f"{it['title']}: {r.stderr[:300]}")
    os.replace(tmp, p)
    done += 1
print(f"room sound added to {done} clips, {kept} already had it")

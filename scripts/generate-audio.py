"""Generate Arabic lesson audio for Sirah & Islamic History Studio
(ar-EG-ShakirNeural @ -8% + Sheikh Al-Husary Quran recitation)."""
import asyncio
import json
import os
import subprocess
import sys
import urllib.request
import edge_tts
import imageio_ffmpeg

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS_DIR = os.path.join(ROOT, "scripts")
AUDIO_DIR = os.path.join(ROOT, "audio")
WORK_DIR = os.path.join(SCRIPTS_DIR, "_work")
os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(WORK_DIR, exist_ok=True)

FF = imageio_ffmpeg.get_ffmpeg_exe()
VOICE = "ar-EG-ShakirNeural"
RATE = "-8%"

with open(os.path.join(ROOT, "data", "sirah-history.json"), encoding="utf-8") as f:
    DATA = json.load(f)

with open(os.path.join(SCRIPTS_DIR, "pronunciation_dict.json"), encoding="utf-8") as f:
    PRON_DICT = json.load(f)

QURAN_MAP = {
    "makkan-foundation": [{"surah": 96, "ayahFrom": 1, "ayahTo": 2, "surahName": "العَلَق"}],
    "hijrah-madinah-society": [{"surah": 9, "ayahFrom": 40, "ayahTo": 40, "surahName": "التَّوْبَة"}],
    "major-battles-fiqh": [{"surah": 3, "ayahFrom": 123, "ayahTo": 123, "surahName": "آل عِمْرَان"}],
    "hudaybiyyah-fath-farewell": [
        {"surah": 48, "ayahFrom": 1, "ayahTo": 1, "surahName": "الفَتْح"},
        {"surah": 5, "ayahFrom": 3, "ayahTo": 3, "surahName": "المَائِدَة"},
    ],
    "shamail-physical-beauty": [{"surah": 68, "ayahFrom": 4, "ayahTo": 4, "surahName": "القَلَم"}],
    "shamail-mercy-humility": [{"surah": 3, "ayahFrom": 159, "ayahTo": 159, "surahName": "آل عِمْرَان"}],
    "shamail-worship-zuhd": [{"surah": 73, "ayahFrom": 1, "ayahTo": 2, "surahName": "المُزَّمِّل"}],
    "shamail-courage-companionship": [{"surah": 9, "ayahFrom": 128, "ayahTo": 128, "surahName": "التَّوْبَة"}],
    "rashidun-caliphate": [{"surah": 9, "ayahFrom": 100, "ayahTo": 100, "surahName": "التَّوْبَة"}],
    "umayyad-era": [{"surah": 24, "ayahFrom": 55, "ayahTo": 55, "surahName": "النُّور"}],
    "abbasid-civilization": [{"surah": 58, "ayahFrom": 11, "ayahTo": 11, "surahName": "المُجَادَلَة"}],
    "historical-laws-sunan": [
        {"surah": 3, "ayahFrom": 137, "ayahTo": 137, "surahName": "آل عِمْرَان"},
        {"surah": 13, "ayahFrom": 11, "ayahTo": 11, "surahName": "الرَّعْد"},
    ],
    "lesson-planning-tawakkul": [{"surah": 3, "ayahFrom": 159, "ayahTo": 159, "surahName": "آل عِمْرَان"}],
    "lesson-crisis-management": [{"surah": 3, "ayahFrom": 139, "ayahTo": 139, "surahName": "آل عِمْرَان"}],
    "lesson-shura-leadership": [{"surah": 42, "ayahFrom": 38, "ayahTo": 38, "surahName": "الشُّورَى"}],
    "lesson-daily-shamail": [{"surah": 33, "ayahFrom": 21, "ayahTo": 21, "surahName": "الأَحْزَاب"}],
}


def fix_pronunciation(text: str) -> str:
    for src, dst in PRON_DICT.items():
        text = text.replace(src, dst)
    return text


def run_ff(*args):
    subprocess.run([FF, "-y", "-loglevel", "error", *args], check=True)


def get_husary(surah: int, ayah: int) -> str:
    out = os.path.join(WORK_DIR, f"husary_{surah:03d}{ayah:03d}.mp3")
    if not os.path.exists(out) or os.path.getsize(out) < 500:
        url = f"https://everyayah.com/data/Husary_128kbps/{surah:03d}{ayah:03d}.mp3"
        urllib.request.urlretrieve(url, out)
    return out


async def tts_segment(text: str, out_path: str, sem: asyncio.Semaphore):
    if os.path.exists(out_path) and os.path.getsize(out_path) > 500:
        return
    clean_text = fix_pronunciation(text)
    async with sem:
        for attempt in range(10):
            try:
                tmp = out_path + ".tmp"
                await edge_tts.Communicate(clean_text, VOICE, rate=RATE).save(tmp)
                if os.path.exists(tmp) and os.path.getsize(tmp) > 500:
                    os.replace(tmp, out_path)
                    return
            except Exception as exc:
                if attempt == 9:
                    raise RuntimeError(f"TTS failed for {out_path}: {exc}") from exc
            await asyncio.sleep(min(1.5 + attempt * 0.6, 5.0))


async def build_lesson(lesson: dict, sem: asyncio.Semaphore):
    lesson_id = lesson["id"]
    out_mp3 = os.path.join(AUDIO_DIR, f"{lesson_id}.mp3")
    if os.path.exists(out_mp3) and os.path.getsize(out_mp3) > 1000:
        print(f"SKIP {lesson_id} (exists, {round(os.path.getsize(out_mp3)/1024)} KB)", flush=True)
        return

    intro = f"{lesson['title']}. {lesson['subtitle']}. {lesson['summary']}"
    post_text = (
        f"من السنة والسيرة الموثقة: {lesson['hadithEvidence']}. "
        f"فائدة علمية: {lesson['scholarlyNote']}. "
        f"أبرز المحاور والمحطات: {' '.join(lesson['keyPoints'])}. "
        f"الخطوة العملية والتطبيق اليومي: {lesson['practicalStep']}"
    )

    qurans = QURAN_MAP.get(lesson_id, [])
    plan = []
    if qurans:
        first_q = qurans[0]
        plan.append(("tts", f"{intro}. قال الله تعالى في سورة {first_q['surahName']}."))
        for a in range(first_q["ayahFrom"], first_q["ayahTo"] + 1):
            plan.append(("file", get_husary(first_q["surah"], a)))
        for q in qurans[1:]:
            plan.append(("tts", f"وقال الله تعالى في سورة {q['surahName']}."))
            for a in range(q["ayahFrom"], q["ayahTo"] + 1):
                plan.append(("file", get_husary(q["surah"], a)))
    else:
        plan.append(("tts", intro))

    plan.append(("tts", post_text))

    tasks = []
    seg_files = []
    for i, (kind, val) in enumerate(plan):
        norm = os.path.join(WORK_DIR, f"{lesson_id}_{i}.wav")
        if kind == "tts":
            raw = os.path.join(WORK_DIR, f"{lesson_id}_{i}_raw.mp3")
            tasks.append(tts_segment(val, raw, sem))
            seg_files.append((raw, norm, True))
        else:
            seg_files.append((val, norm, False))

    await asyncio.gather(*tasks)

    parts = []
    for raw, norm, _ in seg_files:
        run_ff("-i", raw, "-ar", "24000", "-ac", "1", norm)
        parts.append(norm)

    sil = os.path.join(WORK_DIR, "sil.wav")
    if not os.path.exists(sil):
        run_ff("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.6", sil)

    lst = os.path.join(WORK_DIR, f"{lesson_id}.txt")
    with open(lst, "w", encoding="utf-8") as f:
        for p in parts:
            f.write(f"file '{p.replace(os.sep, '/')}'\nfile '{sil.replace(os.sep, '/')}'\n")

    run_ff("-f", "concat", "-safe", "0", "-i", lst, "-b:a", "48k", out_mp3)

    for raw, norm, is_tts in seg_files:
        if is_tts and os.path.exists(raw):
            os.remove(raw)
        if os.path.exists(norm):
            os.remove(norm)
    if os.path.exists(lst):
        os.remove(lst)

    kb = round(os.path.getsize(out_mp3) / 1024)
    print(f"OK {lesson_id}.mp3 ({kb} KB)", flush=True)


async def main():
    sem = asyncio.Semaphore(2)
    lesson_sem = asyncio.Semaphore(2)

    async def run_one(lesson):
        async with lesson_sem:
            await build_lesson(lesson, sem)

    await asyncio.gather(*(run_one(lesson) for lesson in DATA["lessons"]))
    print("ALL_DONE", len(DATA["lessons"]), flush=True)


if __name__ == "__main__":
    asyncio.run(main())

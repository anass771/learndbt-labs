#!/usr/bin/env python3
"""
Places the whiteboard explanation videos of chapters 6 and 7 into the lessons that they explain.

    python3 scripts/videos/place-whiteboard.py "/mnt/c/Users/adnan/Downloads/whiteboard-factory/videos" [THUMBS_DIR]

SRC holds one folder per chapter (c06/, c07/) with files named en_<chapter>_<section>.mp4 (en_c06_s01.mp4 explains
lesson c06-s01). For each video this script:
  - re-encodes it (H.264 / AAC, same resolution, "faststart" so it starts before it is fully loaded),
  - writes the preview image: YOUR thumbnail of that video if there is one (an image whose name starts with the video's
    name, e.g. en_c06_s01.jpg, en_c06_s01_thumb.png, found anywhere under SRC or under the optional second folder),
    otherwise a frame at 85 % of the video, where the drawing is complete,
  - copies both into apps/web/public/videos/lessons/ as <lesson>.en.mp4 and <lesson>.en.jpg,
  - writes apps/web/src/lib/lessonVideos.whiteboard.data.ts (titles, durations).
The videos are English only: French learners see them with the mention "in English" until French versions are added
(when French versions exist: add <lesson>.mp4 and <lesson>.jpg and remove "only" from the entry).
Needs ffmpeg and ffprobe. Re-running is safe (files are overwritten).
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DST = os.path.join(ROOT, 'apps', 'web', 'public', 'videos', 'lessons')
CRF = os.environ.get('CRF', '23')

# lesson -> (English title, French title), as in the lessons themselves (without the section number)
TITLES = {
    'c06-s01': ("What dbt does when you type a command", "Ce que fait dbt quand tu tapes une commande"),
    'c06-s02': ("Before you start: check your workspace", "Avant de commencer : vérifie ton workspace"),
    'c06-s03': ("Creating a project with dbt init", "Créer un projet avec dbt init"),
    'c06-s04': ("Anatomy of a dbt project", "Anatomie d'un projet dbt"),
    'c06-s05': ("dbt_project.yml, line by line", "dbt_project.yml, ligne par ligne"),
    'c06-s06': ("profiles.yml: how dbt connects to the warehouse", "profiles.yml : comment dbt se connecte au warehouse"),
    'c06-s07': ("dbt debug: is everything connected?", "dbt debug : tout est-il connecté ?"),
    'c06-s08': ("Your first dbt run", "Ton premier dbt run"),
    'c06-s09': ("Inside target/ and logs/", "À l'intérieur de target/ et logs/"),
    'c06-s10': ("The DuckDB file lock", "Le verrou de fichier DuckDB"),
    'c06-s11': ("Removing the example models", "Supprimer les models d'exemple"),
    'c06-s12': ("Put the project under Git", "Mettre le projet sous Git"),
    'c06-s13': ("The dbt platform path", "Le chemin de la dbt platform"),
    'c07-s01': ("What a model is", "Ce qu'est un model"),
    'c07-s02': ("Sources: declaring the raw data", "Les sources : déclarer les données brutes"),
    'c07-s03': ("Verifying raw object dependencies", "Vérifier les dépendances aux objets bruts"),
    'c07-s04': ("Staging models: one clean copy per raw table", "Staging models : une copie propre par table brute"),
    'c07-s05': ("ref() and the DAG", "ref() et le DAG"),
    'c07-s06': ("The marts: fct_orders and dim_customers", "Les marts : fct_orders et dim_customers"),
    'c07-s07': ("The commands of this chapter", "Les commandes de ce chapitre"),
    'c07-s08': ("Seeing the lineage: dbt docs and Catalog", "Voir le lineage : dbt docs et Catalog"),
    'c07-s09': ("The classic scenario: a hard-coded table name", "Le scénario classique : un nom de table écrit en dur"),
    'c07-s10': ("Common errors and how to read them", "Les erreurs courantes et comment les lire"),
    'c07-s11': ("The same work in the dbt platform", "Le même travail dans la dbt platform"),
}


def duration(path):
    s = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True).stdout)
    return s, f'{int(s // 60)}:{int(round(s % 60)):02d}'


IMAGES = ('.jpg', '.jpeg', '.png', '.webp')


def find_thumbnail(stem, roots):
    """An image whose name starts with the video's name (en_c06_s01 -> en_c06_s01.jpg, en_c06_s01_thumb.png, ...)."""
    best = None
    for root in roots:
        for folder, _, names in os.walk(root):
            for n in names:
                base, ext = os.path.splitext(n)
                if ext.lower() in IMAGES and (base == stem or re.fullmatch(re.escape(stem) + r'[-_.].*', base)):
                    path = os.path.join(folder, n)
                    if best is None or len(base) < len(os.path.splitext(os.path.basename(best))[0]): best = path
    return best


def main():
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    src = sys.argv[1]
    roots = [src] + sys.argv[2:3]
    os.makedirs(DST, exist_ok=True)
    files = []
    for chapter in sorted(os.listdir(src)):
        folder = os.path.join(src, chapter)
        if not os.path.isdir(folder) or not re.fullmatch(r'c\d\d', chapter): continue
        for name in sorted(os.listdir(folder)):
            m = re.fullmatch(r'en_(c\d\d)_(s\d\d)\.mp4', name)
            if m: files.append((f'{m.group(1)}-{m.group(2)}', os.path.join(folder, name)))
    # Chapters that are not listed in TITLES yet (only 6 and 7 for now) are left out, not an error.
    chapters = {l.split('-')[0] for l in TITLES}
    left_out = sorted({l.split('-')[0] for l, _ in files if l.split('-')[0] not in chapters})
    if left_out: print(f'Ignored (not placed yet): {", ".join(left_out)}')
    files = [(l, p) for l, p in files if l.split('-')[0] in chapters]
    unknown = [l for l, _ in files if l not in TITLES]
    if unknown: raise SystemExit(f'no lesson for: {unknown}')
    out, total = {}, 0
    for lesson, path in files:
        dst = os.path.join(DST, f'{lesson}.en.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-c:v', 'libx264', '-crf', CRF, '-preset', 'slow', '-pix_fmt', 'yuv420p',
                        '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', dst], check=True)
        secs, minutes = duration(dst)
        thumb = find_thumbnail(os.path.splitext(os.path.basename(path))[0], roots)
        poster = os.path.join(DST, f'{lesson}.en.jpg')
        if thumb:   # your thumbnail, resized to 1280 px wide
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', thumb, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', poster], check=True)
        else:       # no thumbnail given: a frame of the video
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{secs * 0.85:.2f}', '-i', dst, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', poster], check=True)
        en, fr = TITLES[lesson]
        out[lesson] = [{'file': lesson, 'only': 'en', 'en': {'title': en, 'minutes': minutes}, 'fr': {'title': fr, 'minutes': minutes}}]
        mb = os.path.getsize(dst) / 1e6
        total += mb
        print(f'{lesson}: {minutes}  {mb:.1f} MB  miniature: {os.path.basename(thumb) if thumb else "image de la video"}  {en}')
    path = os.path.join(ROOT, 'apps', 'web', 'src', 'lib', 'lessonVideos.whiteboard.data.ts')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('// Generated by scripts/videos/place-whiteboard.py: the whiteboard videos of chapters 6 and 7 (English only for now).\n\n')
        fh.write('export interface WhiteboardVideo { file: string; only?: \'en\'; fr: { title: string; minutes: string }; en: { title: string; minutes: string } }\n')
        fh.write('export const WHITEBOARD_VIDEOS: Record<string, WhiteboardVideo[]> = ' + json.dumps(out, ensure_ascii=False, indent=2) + ';\n')
    print(f'{len(out)} videos, {total:.0f} MB in total')


if __name__ == '__main__':
    main()

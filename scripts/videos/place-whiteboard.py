#!/usr/bin/env python3
"""
Places the whiteboard explanation videos of chapters 6 to 10 into the lessons that they explain, in English and French.

    python3 scripts/videos/place-whiteboard.py "/mnt/c/Users/adnan/Downloads/whiteboard-factory/videos" [THUMBS_DIR] [--skip-existing]

SRC holds one folder per chapter (c06/ ... c10/) with files named <language>_<chapter>_<section>.mp4, where language is
en or fr (en_c06_s01.mp4 explains lesson c06-s01 in English). Next to each video, a thumbnail with the same name
(en_c06_s01.png). The player shows the video of the learner's language; a lesson with one language only is shown in both, with a mention.
For each video this script:
  - re-encodes it (H.264 / AAC, same resolution, "faststart" so it starts before it is fully loaded),
  - writes the preview image: YOUR thumbnail of that video if there is one (an image whose name starts with the video's
    name, found anywhere under SRC or under the optional second folder), otherwise a frame at 85 % of the video,
  - copies both into apps/web/public/videos/lessons/ as <lesson>.<language>.mp4 and <lesson>.<language>.jpg,
  - writes apps/web/src/lib/lessonVideos.whiteboard.data.ts (titles, durations per language).
Chapters that are not listed in TITLES are left out. Needs ffmpeg and ffprobe. Re-running is safe (files are
overwritten); --skip-existing keeps the files already encoded and only reads their duration (a quick re-run).
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DST = os.path.join(ROOT, 'apps', 'web', 'public', 'videos', 'lessons')
CRF = os.environ.get('CRF', '23')
LANGS = ('en', 'fr')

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
    'c08-s01': ("What a materialization is", "Ce qu'est une materialization"),
    'c08-s02': ("Where you configure a materialization", "Où configurer une materialization"),
    'c08-s03': ("View and table: the SQL behind them", "View et table : le SQL derrière elles"),
    'c08-s04': ("Ephemeral models", "Les models ephemeral"),
    'c08-s05': ("Which config wins? A first look at precedence", "Quelle config l'emporte ? Un premier regard sur la priorité"),
    'c08-s06': ("Changing the materialization of an existing model", "Changer la materialization d'un model existant"),
    'c08-s07': ("Incremental models: a preview", "Les models incrémentaux : un aperçu"),
    'c08-s08': ("Materialized views and dynamic tables", "Materialized views et dynamic tables"),
    'c08-s09': ("What `--full-refresh` does to each materialization", "Ce que fait `--full-refresh` à chaque materialization"),
    'c08-s10': ("Choosing a materialization", "Choisir une materialization"),
    'c08-s11': ("Python models and custom materializations", "Python models et materializations personnalisées"),
    'c08-s12': ("In the dbt platform", "Dans la dbt platform"),
    'c09-s01': ("Modularity and DRY, in plain words", "Modularité et DRY, en mots simples"),
    'c09-s02': ("The three layers", "Les trois couches"),
    'c09-s03': ("The rules of a clean DAG", "Les règles d'un DAG propre"),
    'c09-s04': ("Reading the lineage to spot problems", "Lire le lineage pour repérer les problèmes"),
    'c09-s05': ("The refactoring method", "La méthode de refactoring"),
    'c09-s06': ("Step 1: migrate the legacy query as it is", "Étape 1 : migrer la requête legacy telle quelle"),
    'c09-s07': ("Step 2: replace the hard-coded tables by sources", "Étape 2 : remplacer les tables écrites en dur par des sources"),
    'c09-s08': ("Step 3: CTE groupings and cosmetic clean-up", "Étape 3 : regroupement en CTEs et nettoyage cosmétique"),
    'c09-s09': ("Step 4: move the logic into staging and intermediate models", "Étape 4 : déplacer la logique dans des models staging et intermediate"),
    'c09-s10': ("Step 5: audit the result", "Étape 5 : auditer le résultat"),
    'c09-s11': ("Step 6: DRY again, `fct_orders` reuses the new model", "Étape 6 : DRY encore, `fct_orders` réutilise le nouveau model"),
    'c09-s12': ("Step 7: delete the legacy model", "Étape 7 : supprimer le model legacy"),
    'c09-s13': ("In the dbt platform", "Dans la dbt platform"),
    'c10-s01': ("Configs and properties: two kinds of settings", "Configs et propriétés : deux sortes de réglages"),
    'c10-s02': ("A tour of dbt_project.yml", "Un tour de dbt_project.yml"),
    'c10-s03': ("The + prefix", "Le préfixe +"),
    'c10-s04': ("Custom schemas, databases and aliases", "Schemas, databases et alias personnalisés"),
    'c10-s05': ("Tags, meta, docs and enabled", "Tags, meta, docs et enabled"),
    'c10-s06': ("Precedence: which value wins?", "Priorité : quelle valeur l'emporte ?"),
    'c10-s07': ("Environment-aware code: target, vars and env_var", "Du code conscient de l'environment : target, vars et env_var"),
    'c10-s08': ("Hooks", "Les hooks"),
    'c10-s09': ("Grants: who may read your models", "Grants : qui peut lire tes models"),
    'c10-s10': ("Quoting, persist_docs and other configs", "Quoting, persist_docs et autres configs"),
    'c10-s11': ("Configuration on the dbt platform", "La configuration sur la dbt platform"),
    'c10-s12': ("Finish the chapter: build, commit, compare", "Terminer le chapitre : construire, commiter, comparer"),
}

IMAGES = ('.jpg', '.jpeg', '.png', '.webp')


def duration(path):
    s = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True).stdout)
    total = int(round(s))   # round first, so 179.6 s reads 3:00, never 2:60
    return s, f'{total // 60}:{total % 60:02d}'


def find_thumbnail(stem, roots):
    """An image whose name starts with the video's name (en_c06_s01 -> en_c06_s01.png, en_c06_s01_thumb.jpg, ...)."""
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
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    skip = '--skip-existing' in sys.argv
    if not args: raise SystemExit(__doc__)
    src, roots = args[0], args[:2]
    os.makedirs(DST, exist_ok=True)
    found = []   # (lesson, language, path)
    for chapter in sorted(os.listdir(src)):
        folder = os.path.join(src, chapter)
        if not os.path.isdir(folder) or not re.fullmatch(r'c\d\d', chapter): continue
        for name in sorted(os.listdir(folder)):
            m = re.fullmatch(r'(en|fr)_(c\d\d)_(s\d\d)\.mp4', name)
            if m: found.append((f'{m.group(2)}-{m.group(3)}', m.group(1), os.path.join(folder, name)))
            elif name.lower().endswith('.mp4'): print(f'Not recognised (expected en_c06_s01.mp4 or fr_c06_s01.mp4): {chapter}/{name}')
    chapters = {l.split('-')[0] for l in TITLES}
    left_out = sorted({l.split('-')[0] for l, _, _ in found if l.split('-')[0] not in chapters})
    if left_out: print(f'Ignored (not placed yet): {", ".join(left_out)}')
    found = [f for f in found if f[0].split('-')[0] in chapters]
    unknown = sorted({l for l, _, _ in found if l not in TITLES})
    if unknown: raise SystemExit(f'no lesson for: {unknown}')
    out, total = {}, 0
    for lesson, lang, path in found:
        dst = os.path.join(DST, f'{lesson}.{lang}.mp4')
        poster = os.path.join(DST, f'{lesson}.{lang}.jpg')
        if not (skip and os.path.exists(dst) and os.path.exists(poster)):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-c:v', 'libx264', '-crf', CRF, '-preset', 'slow', '-pix_fmt', 'yuv420p',
                            '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', dst], check=True)
            secs = duration(dst)[0]
            thumb = find_thumbnail(os.path.splitext(os.path.basename(path))[0], roots)
            if thumb:   # your thumbnail, resized to 1280 px wide
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', thumb, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', poster], check=True)
            else:       # no thumbnail given: a frame of the video
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{secs * 0.85:.2f}', '-i', dst, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', poster], check=True)
        else:
            thumb = None
        minutes = duration(dst)[1]
        entry = out.setdefault(lesson, {'file': lesson, 'titles': {'en': TITLES[lesson][0], 'fr': TITLES[lesson][1]}, 'langs': {}})
        entry['langs'][lang] = minutes
        mb = os.path.getsize(dst) / 1e6
        total += mb
        print(f'{lesson} [{lang}]: {minutes}  {mb:.1f} MB  miniature: {os.path.basename(thumb) if thumb else ("(deja faite)" if skip else "image de la video")}  {TITLES[lesson][0]}')
    ordered = {k: [dict(v, langs={l: v['langs'][l] for l in LANGS if l in v['langs']})] for k, v in sorted(out.items())}
    path = os.path.join(ROOT, 'apps', 'web', 'src', 'lib', 'lessonVideos.whiteboard.data.ts')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('// Generated by scripts/videos/place-whiteboard.py: the whiteboard videos of chapters 6 to 10, in English and French.\n\n')
        fh.write("export type VideoLang = 'en' | 'fr';\n")
        fh.write('/** langs: the languages that exist for this lesson, with the duration of each. */\n')
        fh.write('export interface WhiteboardVideo { file: string; titles: { en: string; fr: string }; langs: Partial<Record<VideoLang, string>> }\n')
        fh.write('export const WHITEBOARD_VIDEOS: Record<string, WhiteboardVideo[]> = ' + json.dumps(ordered, ensure_ascii=False, indent=2) + ';\n')
    by = {l: sum(1 for e in out.values() if l in e['langs']) for l in LANGS}
    print(f'{len(found)} videos ({by["en"]} EN, {by["fr"]} FR) in {len(out)} lessons, {total:.0f} MB in total')


if __name__ == '__main__':
    main()

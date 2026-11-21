#!/usr/bin/env python3
"""
Places the lesson videos uploaded to videos_platforme/dbms/out/<NN>/ into apps/web/public/videos/lessons/ and writes
apps/web/src/lib/lessonVideos.data.ts. Folder NN = SQL Bootcamp module sbNN; each video goes to the lesson it explains.

    python3 scripts/videos/place-dbms.py

A lesson can have several videos: the first is <lesson>.mp4, the next ones <lesson>-2.mp4, <lesson>-3.mp4…
(French), with .en.mp4 for English and a .jpg preview (frame at 85 %, as the first videos).
"""
import json, os, shutil, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'videos_platforme', 'dbms', 'out')
DST = os.path.join(ROOT, 'apps', 'web', 'public', 'videos', 'lessons')

# (folder/file stem, lesson, French title, English title). Videos already on the platform keep their files.
MAP = [
    ('01/01-intro', 'sb01-s01', 'Bienvenue dans le SQL Bootcamp', 'Welcome to the SQL Bootcamp'),
    ('02/01-introduction', 'sb02-s01', 'Qu’est-ce que SQL ?', 'What is SQL?'),
    ('02/02-dbms-sql-server', 'sb02-s02', 'Qui parle à la base ? SGBD et serveur', 'Who talks to the database? DBMS and server'),
    ('02/03-database-types', 'sb02-s03', 'Les types de bases de données', 'Types of databases'),
    ('02/04-database-structure', 'sb02-s04', 'Comment une base relationnelle est organisée', 'How a relational database is organized'),
    ('02/05-sql-commands', 'sb02-s05', 'Les familles de commandes SQL', 'The families of SQL commands'),
    ('02/06-why-learn-sql', 'sb02-s06', 'Pourquoi apprendre SQL ?', 'Why learn SQL?'),
    ('03/01-setup-environment', 'sb03-s00', 'Préparer l’environnement', 'Setting up the environment'),
    ('04/01-introduction', 'sb04-s00', 'Interroger les données', 'Querying data'),
    ('04/02-query-clauses', 'sb04-s01', 'Les clauses d’une requête', 'The clauses of a query'),
    ('04/03-select-star', 'sb04-s03', 'SELECT * : toutes les colonnes', 'SELECT *: all the columns'),
    ('04/04-select-columns', 'sb04-s03', 'SELECT : choisir ses colonnes', 'SELECT: choosing columns'),
    ('04/05-where', 'sb04-s04', 'WHERE : filtrer les lignes', 'WHERE: filtering rows'),
    ('04/06-order-by', 'sb04-s05', 'ORDER BY : trier le résultat', 'ORDER BY: sorting the result'),
    ('04/07-nested-order-by', 'sb04-s05', 'ORDER BY sur plusieurs colonnes', 'ORDER BY on several columns'),
    ('04/08-group-by', 'sb04-s06', 'GROUP BY : regrouper et agréger', 'GROUP BY: grouping and aggregating'),
    ('04/09-having', 'sb04-s07', 'HAVING : filtrer après l’agrégation', 'HAVING: filtering after aggregation'),
    ('04/10-distinct', 'sb04-s08', 'DISTINCT : supprimer les doublons', 'DISTINCT: removing duplicates'),
    ('04/11-top', 'sb04-s09', 'TOP : limiter le nombre de lignes', 'TOP: limiting the number of rows'),
    ('04/12-execution-order', 'sb04-s10', 'Ordre d’écriture et ordre d’exécution', 'Writing order and execution order'),
    ('04/13-multi-queries', 'sb04-s11', 'Exécuter plusieurs requêtes', 'Running several queries'),
    ('04/14-static-values', 'sb04-s11', 'Sélectionner des valeurs fixes', 'Selecting static values'),
    ('04/15-highlight-execute', 'sb04-s11', 'Surligner et exécuter une partie', 'Highlighting and running a part'),
    ('05/01-create-table', 'sb05-s02', 'CREATE : créer une table', 'CREATE: creating a table'),
    ('05/02-alter-table', 'sb05-s03', 'ALTER : modifier une table', 'ALTER: changing a table'),
    ('05/03-drop-table', 'sb05-s04', 'DROP : supprimer une table', 'DROP: deleting a table'),
    ('06/01-insert', 'sb06-s03', 'INSERT : ajouter des lignes', 'INSERT: adding rows'),
    ('06/02-insert-using-select', 'sb06-s04', 'INSERT à partir d’un SELECT', 'INSERT from a SELECT'),
    ('06/03-update', 'sb06-s05', 'UPDATE : modifier des lignes', 'UPDATE: changing rows'),
    ('06/04-delete', 'sb06-s06', 'DELETE : supprimer des lignes', 'DELETE: removing rows'),
    ('07/01-introduction', 'sb07-s01', 'Les opérateurs de filtrage', 'Filtering operators'),
    ('07/02-comparison-operators', 'sb07-s02', 'Les opérateurs de comparaison', 'Comparison operators'),
    ('07/03-and', 'sb07-s03', 'L’opérateur AND', 'The AND operator'),
    ('07/04-or', 'sb07-s04', 'L’opérateur OR', 'The OR operator'),
    ('07/05-not', 'sb07-s05', 'L’opérateur NOT', 'The NOT operator'),
    ('08/01-introduction', 'sb08-s01', 'Les jointures', 'Joins'),
    ('08/02-what-are-sql-joins', 'sb08-s02', 'Qu’est-ce qu’une jointure ?', 'What is a join?'),
    ('08/03-when-to-use-joins', 'sb08-s02', 'Quand utiliser une jointure ?', 'When to use a join?'),
    ('08/04-join-types', 'sb08-s02', 'Les types de jointures', 'The types of joins'),
    ('08/05-two-results-no-join', 'sb08-s03', 'Deux résultats, sans jointure', 'Two results, no join'),
    ('08/06-inner-join', 'sb08-s04', 'INNER JOIN', 'INNER JOIN'),
    ('08/07-left-join', 'sb08-s05', 'LEFT JOIN', 'LEFT JOIN'),
    ('08/08-right-join', 'sb08-s06', 'RIGHT JOIN', 'RIGHT JOIN'),
    ('08/09-full-join', 'sb08-s07', 'FULL JOIN', 'FULL JOIN'),
    ('09/01-left-anti-join', 'sb09-s01', 'LEFT ANTI JOIN', 'LEFT ANTI JOIN'),
    ('09/02-right-anti-join', 'sb09-s02', 'RIGHT ANTI JOIN', 'RIGHT ANTI JOIN'),
    ('09/03-full-anti-join', 'sb09-s03', 'FULL ANTI JOIN', 'FULL ANTI JOIN'),
    ('09/04-challenge-inner-without-inner', 'sb09-s04', 'Défi : un INNER JOIN sans l’écrire', 'Challenge: an INNER JOIN without writing it'),
    ('09/05-cross-join', 'sb09-s05', 'CROSS JOIN', 'CROSS JOIN'),
    ('09/06-how-to-choose-join', 'sb09-s06', 'Choisir la bonne jointure', 'Choosing the right join'),
    ('09/07-multi-table-join', 'sb09-s07', 'Joindre plusieurs tables', 'Joining several tables'),
    ('10/01-syntax-rules', 'sb10-s02', 'Les règles des opérateurs ensemblistes', 'The rules of set operators'),
    ('10/02-union', 'sb10-s03', 'UNION', 'UNION'),
    ('10/03-union-all', 'sb10-s04', 'UNION ALL', 'UNION ALL'),
    ('10/04-except', 'sb10-s05', 'EXCEPT', 'EXCEPT'),
    ('10/05-intersect', 'sb10-s06', 'INTERSECT', 'INTERSECT'),
    ('10/06-union-use-case', 'sb10-s07', 'Cas d’usage : combiner des sources avec UNION', 'Use case: combining sources with UNION'),
    ('10/07-except-delta-detection', 'sb10-s07', 'Cas d’usage : détecter les nouveautés avec EXCEPT', 'Use case: finding new rows with EXCEPT'),
    ('10/08-except-completeness-check', 'sb10-s07', 'Cas d’usage : vérifier une migration avec EXCEPT', 'Use case: checking a migration with EXCEPT'),
    ('10/09-summary', 'sb10-s08', 'Synthèse des opérateurs ensemblistes', 'Set operators: summary'),
    ('11/01-introduction', 'sb11-s01', 'Les fonctions SQL', 'SQL functions'),
    ('11/03-types-of-functions', 'sb11-s02', 'Les types de fonctions', 'Types of functions'),
    ('11/02-nested-functions', 'sb11-s03', 'Imbriquer des fonctions', 'Nesting functions'),
    ('12/01-concat', 'sb12-s02', 'CONCAT', 'CONCAT'),
    ('12/02-lower-upper', 'sb12-s03', 'UPPER et LOWER', 'UPPER and LOWER'),
    ('12/03-trim', 'sb12-s04', 'TRIM', 'TRIM'),
    ('12/04-replace', 'sb12-s05', 'REPLACE', 'REPLACE'),
    ('12/05-len', 'sb12-s06', 'LEN', 'LEN'),
    ('12/06-left-right', 'sb12-s07', 'LEFT et RIGHT', 'LEFT and RIGHT'),
    ('12/07-substring', 'sb12-s08', 'SUBSTRING', 'SUBSTRING'),
    ('13/01-round', 'sb13-s01', 'ROUND', 'ROUND'),
    ('13/02-abs', 'sb13-s02', 'ABS', 'ABS'),
]


def duration(path):
    s = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True).stdout)
    return s, f'{int(s // 60)}:{int(round(s % 60)):02d}'


def main():
    os.makedirs(DST, exist_ok=True)
    count, out = {}, {}
    for stem, lesson, fr_title, en_title in MAP:
        n = count[lesson] = count.get(lesson, 0) + 1
        name = lesson if n == 1 else f'{lesson}-{n}'
        entry = {'file': name}
        for lang, suffix, title in (('fr', '', fr_title), ('en', '.en', en_title)):
            src = os.path.join(SRC, f'{stem}-{lang}.mp4')
            dst = os.path.join(DST, f'{name}{suffix}.mp4')
            if not os.path.exists(src): raise SystemExit(f'missing {src}')
            shutil.copy2(src, dst)
            secs, minutes = duration(dst)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{secs * 0.85:.2f}', '-i', dst, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3',
                            os.path.join(DST, f'{name}{suffix}.jpg')], check=True)
            entry[lang] = {'title': title, 'minutes': minutes}
        out.setdefault(lesson, []).append(entry)
    path = os.path.join(ROOT, 'apps', 'web', 'src', 'lib', 'lessonVideos.data.ts')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('// Generated by scripts/videos/place-dbms.py: the explanation videos of each lesson, in order.\n')
        fh.write('\n')
        fh.write('export interface LessonVideoFile { file: string; fr: { title: string; minutes: string }; en: { title: string; minutes: string } }\n')
        fh.write('export const LESSON_VIDEOS: Record<string, LessonVideoFile[]> = ' + json.dumps(out, ensure_ascii=False, indent=2) + ';\n')
    print(sum(len(v) for v in out.values()), 'videos in', len(out), 'lessons')


if __name__ == '__main__':
    main()

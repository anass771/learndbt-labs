dbt n'est pas difficile à apprendre, mais il s'appuie sur quelques autres compétences. Si tu commences dbt sans elles, chaque message d'erreur paraît mystérieux. Voici ce qu'il faut apprendre d'abord, dans quel ordre, et comment démarrer ton premier projet.

## Ce qu'il faut savoir avant dbt

Le guide d'étude de la certification dbt Analytics Engineering liste les mêmes prérequis, souvent appelés *Checkpoint 0* :

- **SQL** — le plus important. Un model dbt *est* une requête `select`. Il te faut les jointures, les agrégations (`group by`), les CTE (`with … as`) et les fonctions de fenêtrage.
- **Git** — branches, commits et pull requests. Les projets dbt vivent dans un dépôt Git et les modifications passent en revue de code.
- **La ligne de commande** — se déplacer dans les dossiers, lire les sorties et les codes de retour, car tu lances `dbt build`, `dbt test` ou `dbt run` dans un terminal.
- **YAML** — le format de configuration de dbt (`dbt_project.yml`, sources, tests, documentation). L'indentation compte.
- **Jinja** — le langage de templates qui rend le SQL dynamique : `{{ ref('stg_orders') }}`, `{% if %}`, macros.
- **Un peu de Python** — seulement pour lire les Python models ; pas besoin d'être développeur.

## Dans quel ordre

1. **SQL d'abord.** Si tu sais écrire une requête qui joint trois tables, regroupe le résultat et utilise une CTE, tu es prêt pour dbt. Sinon, consacre quelques semaines à SQL avant tout le reste.
2. **Ligne de commande et Git** en parallèle, un peu chaque jour.
3. **Ton premier projet dbt** : installer dbt, créer un projet, écrire un model sur une source, l'exécuter, regarder le DAG.
4. **Tests et documentation** tout de suite : un model sans tests n'est pas terminé.
5. Puis le reste : materializations, modèles incrémentaux, snapshots, macros et packages, et enfin déploiement, CI et state.

## Apprendre en construisant

Lire la documentation ne suffit pas : on apprend dbt en construisant un projet, en le cassant et en le réparant. Travaille sur un projet réaliste (des commandes, des clients et des paiements bruts, par exemple) qui grandit chapitre après chapitre : models de staging, puis marts, puis tests, documentation et pipeline de CI.

## Démarrer sans rien installer

Sur LearnDBT Labs, chaque apprenant dispose de **VS Code avec dbt Core et DuckDB dans le navigateur**, déjà configurés : tu écris ton premier model en quelques minutes. Si SQL est nouveau pour toi, le **SQL Bootcamp** t'emmène du premier `SELECT` aux fonctions de fenêtrage et aux CTE, avec des exercices corrigés dans le navigateur. Ensuite, les chapitres dbt suivent l'ordre des prérequis ci-dessus, avec des labs qui vérifient ton travail automatiquement.

Consulte [le programme complet](/paths?lang=fr), ou lis [ce qu'est dbt](/guides/what-is-dbt?lang=fr) si tu le découvres.

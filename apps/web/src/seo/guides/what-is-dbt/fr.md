**dbt** (data build tool) est un outil open source qui transforme les données **directement dans le data warehouse** avec SQL. Les entreprises copient les données brutes de leurs applications dans un data warehouse (Snowflake, BigQuery, Databricks, Redshift, Postgres, DuckDB…) ; dbt en fait des tables propres, testées et documentées, auxquelles les analystes et les tableaux de bord peuvent se fier. C'est le « T » de **ELT** : extraire, charger, puis transformer.

## L'idée en trois phrases

Tu écris chaque transformation sous la forme d'une requête `select` dans un fichier. dbt détermine dans quel ordre les construire et crée les tables ou les vues dans le data warehouse. Au passage, il teste les données et génère la documentation.

## Les briques principales

- **Models** — un model est un fichier `.sql` qui contient un `select`. Quand dbt s'exécute, il le construit dans le data warehouse sous forme de vue ou de table.
- **Sources** — les tables brutes chargées dans le data warehouse, déclarées en YAML pour que dbt sache d'où viennent les données et puisse vérifier qu'elles sont à jour.
- **`ref()` et le DAG** — au lieu d'écrire un nom de table, un model lit un autre model avec `{{ ref('stg_orders') }}`. À partir de ces références, dbt dessine le **DAG**, le graphe des dépendances, et construit tout dans le bon ordre.
- **Materializations** — la façon dont un model est stocké : `view`, `table`, `incremental` (seules les nouvelles lignes sont ajoutées aux exécutions suivantes) ou `ephemeral` (inséré dans les models qui l'utilisent).
- **Tests** — les tests de données (`unique`, `not_null`, `accepted_values`, `relationships`, ou les tiens) vérifient les données à chaque exécution ; les tests unitaires vérifient la logique d'un model sur de petits exemples.
- **Documentation** — les descriptions écrites à côté du code deviennent un site consultable, avec le lignage de chaque table.
- **Jinja et macros** — rendent le SQL réutilisable : boucles, conditions et fonctions écrites une seule fois.
- **Snapshots** — conservent l'historique des lignes qui changent dans le temps.

## dbt Core et la plateforme dbt

**dbt Core** est le moteur gratuit et open source que tu lances en ligne de commande (`dbt build`, `dbt test`). La **plateforme dbt** (dbt Cloud) de dbt Labs ajoute un IDE dans le navigateur, la planification des exécutions, la CI et une documentation hébergée. La certification porte sur les concepts communs aux deux.

## Pourquoi les équipes l'utilisent

dbt apporte aux données les pratiques du génie logiciel : gestion de versions avec Git, revue de code, tests automatisés, environnements de développement et de production, et CI. Le résultat : des données fiables, et un métier construit autour de ces compétences, l'[Analytics Engineer](/guides/analytics-engineer?lang=fr).

Pour l'apprendre en pratique, lis [comment apprendre dbt de zéro](/guides/learn-dbt-from-scratch?lang=fr) ou consulte [le programme complet](/paths?lang=fr).

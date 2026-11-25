L'**Analytics Engineer** se situe entre le data engineer et le data analyst. Son travail : transformer les données brutes en jeux de données propres, testés et documentés, utilisables par toute l'entreprise, avec les pratiques d'un ingénieur logiciel. Le métier s'est développé avec dbt, qui est aujourd'hui son outil principal.

## Ce que fait un Analytics Engineer

- **Modélise les données** : conçoit des models de staging qui nettoient chaque source, puis des marts (faits et dimensions) qui répondent aux questions métier.
- **Écrit les transformations en SQL** avec dbt, dans un dépôt Git, et les fait relire par des pull requests.
- **Teste les données** : unicité, valeurs manquantes, relations entre tables, valeurs acceptées, tests unitaires sur la logique délicate.
- **Documente** chaque model et chaque colonne, pour que les analystes sachent ce que signifie chaque champ et d'où il vient.
- **Garde les pipelines en bonne santé** : corrige les builds en échec, surveille la fraîcheur des sources, met en place des environnements et une CI pour qu'une modification ne casse jamais la production.
- **Échange avec le métier** pour se mettre d'accord sur les définitions : qu'est-ce exactement qu'un « client actif » ou le « chiffre d'affaires » ?

## Ce qui le distingue de ses voisins

| Métier | Rôle principal |
|---|---|
| Data engineer | Acheminer les données : ingestion, infrastructure, pipelines des applications vers le data warehouse |
| Analytics Engineer | Transformer et modéliser les données dans le data warehouse en jeux de données fiables |
| Data analyst | Répondre aux questions métier avec ces données : analyses, tableaux de bord, recommandations |

## Les compétences à acquérir

1. **SQL**, à un bon niveau : jointures, agrégations, CTE, fonctions de fenêtrage.
2. **dbt** : models, sources, tests, documentation, materializations, macros, snapshots, modèles incrémentaux, state et CI.
3. **Git** et la revue de code, et la **ligne de commande**.
4. **La modélisation des données** : faits et dimensions, granularité, conventions de nommage.
5. **YAML et Jinja**, et assez de Python pour lire des Python models.
6. La communication : écrire des définitions partagées par tous.

## Comment se former

Commence par SQL, apprends ensuite dbt en construisant un vrai projet, et valide tes compétences avec la **certification dbt Analytics Engineering**, la référence pour ce métier. Sur LearnDBT Labs, tu suis ce chemin dans ton navigateur : le SQL Bootcamp, les chapitres dbt avec des labs corrigés automatiquement, un projet capstone et trois examens blancs. Consulte [les parcours](/paths?lang=fr) et le [guide de la certification](/guides/dbt-analytics-engineering-certification?lang=fr).

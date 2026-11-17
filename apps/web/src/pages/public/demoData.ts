/** Content of the guided tour (/demo). Texts are English keys, translated through t(). Generated once; edit freely. */
export interface DemoItem { key: string; label: string; title: string; desc: string; bullets: string[] }
export interface DemoGroup { title: string; sub: string; items: DemoItem[] }
export const DEMO: DemoGroup[] = [
  {
    "title": "Learn",
    "sub": "A clear goal every day, short lessons and a search bar to find anything.",
    "items": [
      {
        "key": "today",
        "label": "Today",
        "title": "Your mission of the day",
        "desc": "The platform tells you what to do, and how long it takes.",
        "bullets": [
          "Spaced review of your mistakes",
          "This week's lessons, labs and quizzes",
          "Exam date and countdown"
        ]
      },
      {
        "key": "plan",
        "label": "My path",
        "title": "A plan that adapts to you",
        "desc": "Five plans (Starter, Analytics Engineer, Certification, Intensive, Custom), changeable at any time.",
        "bullets": [
          "10 dbt parts + the SQL Bootcamp",
          "Remaining effort and target date",
          "Your progress is kept if you change plan"
        ]
      },
      {
        "key": "module",
        "label": "Chapters",
        "title": "Each chapter at a glance",
        "desc": "Objectives, lessons, labs, quiz and the skills you work on.",
        "bullets": [
          "Objectives tied to the official guide",
          "Clear prerequisites",
          "Skills you build"
        ]
      },
      {
        "key": "lesson",
        "label": "Lessons",
        "title": "Short lessons, step by step",
        "desc": "One idea at a time, with analogies, examples and code.",
        "bullets": [
          "English ↔ French glossary in tooltips",
          "Notes and highlights to keep",
          "Whole lesson or step by step"
        ]
      },
      {
        "key": "search",
        "label": "Search",
        "title": "Ctrl + K: find anything",
        "desc": "Chapters, lessons, labs and questions in a single bar.",
        "bullets": [
          "Results grouped by type",
          "Keyboard shortcuts",
          "Excerpts that show the passage"
        ]
      }
    ]
  },
  {
    "title": "Practice",
    "sub": "Real code, in a real environment, with automatic checking.",
    "items": [
      {
        "key": "labs",
        "label": "Labs",
        "title": "Hands-on labs in a real dbt project",
        "desc": "21 labs with difficulty, duration and status.",
        "bullets": [
          "Beginner to advanced",
          "Pick up where you left off",
          "Estimated duration shown"
        ]
      },
      {
        "key": "lab",
        "label": "Guided lab",
        "title": "Steps, hints, checks",
        "desc": "Each lab is split into steps that say what to produce.",
        "bullets": [
          "Files, compiled SQL, DAG, data and tests are checked",
          "Progressive hints, never the answer first",
          "Workspace opens next to the instructions"
        ]
      },
      {
        "key": "workspace",
        "label": "Workspace",
        "title": "Your VS Code and a real terminal",
        "desc": "An isolated environment per learner, in the browser.",
        "bullets": [
          "SQL/YAML editor with autocompletion",
          "Terminal with dbt, Git and DuckDB",
          "Autosave and version history"
        ]
      },
      {
        "key": "quiz",
        "label": "Quiz",
        "title": "A quiz at the end of every chapter",
        "desc": "Several question formats, with explanations.",
        "bullets": [
          "Single or multiple choice",
          "Spot the line in the code",
          "An explanation after each answer"
        ]
      },
      {
        "key": "sqllab",
        "label": "SQL Bootcamp",
        "title": "SQL exercises in your browser",
        "desc": "Write a query, run it, and the platform checks it.",
        "bullets": [
          "An exercise database that runs on your side",
          "Run (Ctrl + Enter) and Check",
          "Hint and database reset"
        ]
      }
    ]
  },
  {
    "title": "Prepare for the certification",
    "sub": "An honest score and mock exams under real conditions.",
    "items": [
      {
        "key": "cert",
        "label": "Certification Center",
        "title": "Your readiness score",
        "desc": "Progress, quizzes, labs, mock exams and regularity, domain by domain.",
        "bullets": [
          "Levels from not ready to ready for the certification",
          "Progress per exam domain",
          "Revision recommendations"
        ]
      },
      {
        "key": "mocks",
        "label": "Mock exams",
        "title": "Three full exams and a quick drill",
        "desc": "65 questions, 120 minutes, detailed correction.",
        "bullets": [
          "Exam mode: timed, no correction",
          "Practice mode with instant correction",
          "Results per domain"
        ]
      },
      {
        "key": "errors",
        "label": "Error Notebook",
        "title": "Your mistakes become revision",
        "desc": "Every wrong answer lands here with its explanation.",
        "bullets": [
          "Retry until you get it right",
          "Frequent mistakes per skill",
          "Nothing is lost"
        ]
      },
      {
        "key": "practice",
        "label": "Traps & flashcards",
        "title": "The classic exam traps",
        "desc": "382 traps from the book, with spaced repetition.",
        "bullets": [
          "Leitner boxes",
          "Filter by domain",
          "Missed questions and glossary terms"
        ]
      }
    ]
  },
  {
    "title": "Reference and follow-up",
    "sub": "Everything you need to revise, and to stay motivated.",
    "items": [
      {
        "key": "reference",
        "label": "Glossary & cheat sheets",
        "title": "A bilingual glossary and 15 cheat sheets",
        "desc": "366 English ↔ French terms, and pages to print.",
        "bullets": [
          "Technical terms stay in English",
          "Definitions linked to the chapters",
          "Cheat sheets to print"
        ]
      },
      {
        "key": "notes",
        "label": "My notes",
        "title": "Your highlights, in one place",
        "desc": "Go back to a passage in one click and export your notes.",
        "bullets": [
          "Link to the original lesson",
          "Export",
          "Remove in one click"
        ]
      },
      {
        "key": "badges",
        "label": "Badges",
        "title": "Badges for your rhythm",
        "desc": "One badge per finished part, and regularity badges.",
        "bullets": [
          "Path and rhythm",
          "Streak tracking",
          "Shown on your profile"
        ]
      },
      {
        "key": "profile",
        "label": "Profile",
        "title": "Your progress, skill by skill",
        "desc": "Time spent, quizzes, average score, recent activity.",
        "bullets": [
          "Overview of your skills",
          "Recent activity",
          "Badges earned"
        ]
      },
      {
        "key": "settings",
        "label": "Settings",
        "title": "FR / EN, light / dark, plan",
        "desc": "Your account and preferences, including your data.",
        "bullets": [
          "Language of the site and of the emails",
          "Light, dark or system theme",
          "Download or delete your data"
        ]
      }
    ]
  },
  {
    "title": "For trainers",
    "sub": "A portal to follow learners and manage the content.",
    "items": [
      {
        "key": "admin-learners",
        "label": "Trainer portal",
        "title": "Follow every learner",
        "desc": "Progress, scores, activity, cohorts.",
        "bullets": [
          "Access requests to approve",
          "Cohorts, discussions and feedback",
          "Audit log and emails"
        ]
      }
    ]
  }
];

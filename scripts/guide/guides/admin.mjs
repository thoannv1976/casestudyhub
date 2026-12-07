/** The administrator guide. Blocks: [kind, value, caption?]; see build-guides.mjs. */
export const ADMIN = {
  file: 'CaseStudyHub_Admin_Guide_EN',
  title: 'Administrator Guide',
  subtitle: 'Academic structure, accounts, the AI model, frameworks, Moodle and operations',
  coverLines: [
    'For administrators of CaseStudy Hub (https://casestudyhub.web.app)',
    'Version: December 2026',
    'The screenshots come from a demo installation with fictional data.',
  ],
  blocks: [
    ['h1', '1. What the administrator does'],
    [
      'table',
      [
        ['Area', 'Administrator', 'Lecturer'],
        ['Academic years, semesters, courses', 'Creates', 'Uses'],
        ['Lecturer accounts', 'Creates, resets, suspends', '—'],
        ['Student accounts', 'Can create in bulk', 'Usually imported with the class list'],
        ['AI model, monthly AI limit, self-registration', 'Sets', '—'],
        ['Assessment frameworks', 'Publishes new versions', 'Can start a framework of their own'],
        [
          'Moodle activities',
          'Usually sets up the first course',
          'Adds activities in their own courses',
        ],
        [
          'Classes, cases, marking',
          'Can do everything a lecturer can, except publish marks',
          'Owns them; publishes marks',
        ],
      ],
    ],
    [
      'note',
      'Publishing a mark is the **lecturer’s** decision: an administrator can open the marking page but is not offered the publish button.',
    ],
    ['p', 'Red numbered boxes on each screenshot match the numbered notes under it.'],

    ['h1', '2. Signing in and the Administration menu'],
    ['shot', 'a01-login'],
    ['shot', 'a02-admin-home'],

    ['h1', '3. Academic structure'],
    [
      'p',
      'Set this up once a year, before lecturers create their classes: **year → semester → course**. A class belongs to one course and one semester.',
    ],
    ['shot', 'a03-academic-year'],
    ['shot', 'a04-academic-course'],
    ['p', 'The new year, semester and course are listed at the bottom of the page.'],
    [
      'tip',
      'The course language (English / Vietnamese) is the default for its classes and cases. The ECOM OCT 2026 class is taught in English.',
    ],

    ['h1', '4. Accounts'],
    ['h2', '4.1 A lecturer account'],
    [
      'p',
      'Lecturer accounts are only ever created here: a lecturer arriving from Moodle without an account is told to contact the administrator.',
    ],
    ['shot', 'a06-create-lecturer'],
    [
      'p',
      'Give the lecturer their e-mail and the temporary password by a private channel. At first sign-in they must choose their own password.',
    ],
    ['shot', 'a07-user-table'],
    ['h2', '4.2 Many accounts at once'],
    ['shot', 'a08-bulk-accounts'],
    [
      'note',
      [
        'Students rarely need this: the lecturer’s **class list import** creates their accounts and puts them in the class and their groups.',
        'Students coming from **Moodle** need no account beforehand: they are matched by e-mail, or created at their first visit, with no password.',
      ],
    ],

    ['h1', '5. System settings'],
    ['h2', '5.1 Figures'],
    ['shot', 'a09-system-figures'],
    ['h2', '5.2 The AI model'],
    [
      'p',
      'AI suggests answers to students’ questions, groups questions into themes and helps lecturers prepare. It **never marks**: no AI score ever reaches a grade.',
    ],
    ['shot', 'a10-system-provider'],
    ['shot', 'a11-system-model'],
    [
      'warn',
      'Each provider needs its key stored on the server (Secret Manager). If **Test the model** fails, check the key and the provider’s billing before anything else.',
    ],
    ['h2', '5.3 Platform settings'],
    ['shot', 'a12-system-settings'],
    [
      'p',
      'Every change on this page asks for a **reason**, and is recorded with who made it and when. There is no page to browse that record; it is kept in the database for audits.',
    ],

    ['h1', '6. Assessment frameworks'],
    [
      'p',
      'A framework holds the rules a mark is computed from: what groups hand in, time limits, the rubric, weights and penalties. Two are built in:',
    ],
    [
      'table',
      [
        ['Framework', 'Hand in (required)', 'Used for'],
        [
          'Standard 2026.1',
          'Slides (PDF), source slides, role allocation sheet, reference list, AI usage disclosure; report and video optional',
          'Classes with a presentation date per group',
        ],
        [
          'Presenters drawn by lot 2026.1',
          'Presentation (file or link) + YouTube video; the rest optional',
          'Classes that draw presenting groups on the day (ECOM OCT 2026)',
        ],
      ],
    ],
    ['shot', 'a13-framework'],
    [
      'note',
      'A framework version is **never overwritten**: a new version is published alongside. A class keeps the version it started with, so a published mark can never move.',
    ],

    ['h1', '7. Moodle (LTI 1.3 through UniGame Hub)'],
    [
      'p',
      'CaseStudy Hub is reached from Moodle through **UniGame Hub**, the LTI tool already registered in the university Moodle. No separate LTI registration is needed.',
    ],
    ['h2', '7.1 Add the activities to a Moodle course'],
    [
      'steps',
      [
        'In the Moodle course, turn **Edit mode** on and choose **Add an activity or resource → UniGame Hub**.',
        'Press **Select content**, choose **CaseStudy Hub**, then the type of activity (table below).',
        'Give it a clear name (e.g. “CaseStudy Hub – Vào lớp (ECOM-OCT)”), set its grade settings, and save.',
        'Restrict it to the right Moodle group if the course holds several cohorts.',
        'Open the **class entry** activity once as the lecturer: the app asks which class the course belongs to. That link is made **once per course**.',
      ],
    ],
    [
      'table',
      [
        ['Activity type', 'What it does', 'Grade'],
        ['Class entry (Vào lớp)', 'Opens the class; students are signed in and join it', 'None'],
        [
          'Case study mark',
          'Grade column: average of the student’s published case-study marks',
          'Yes',
        ],
        ['Project mark', 'Grade column: the group project mark', 'Yes'],
        [
          'Attendance',
          'Grade column: attendance score, sent when the lecturer presses send',
          'Yes',
        ],
      ],
    ],
    ['shot', 'm02-moodle-activity', 'The class entry activity in course “Ecommerce 2026 OCT”'],
    [
      'warn',
      [
        '**One Moodle course = one class.** A new cohort in the same Moodle course? The lecturer moves the course to the new class in the class’s **Moodle connection** panel (not possible once the old class has published marks).',
        'Only final, published marks are sent, on the 0–100 scale (Moodle rescales to the column). Drafts, AI suggestions and per-criterion scores are never sent.',
      ],
    ],

    ['h1', '8. Operations'],
    [
      'table',
      [
        ['What', 'How it is set up'],
        [
          'Where it runs',
          'Google Cloud project casestudy1-509414, region asia-southeast1 (Cloud Run + Firestore + Cloud Storage)',
        ],
        ['Backups', 'Daily Firestore backup, kept 14 weeks; database delete protection on'],
        [
          'Monitoring',
          'Uptime check on the site; alerts by e-mail to the administrator when it is down or erroring',
        ],
        [
          'Updates',
          'Deployed from the main branch (Cloud Shell script); each deploy is a new Cloud Run revision that can be rolled back',
        ],
        ['Files', 'Never public: every download goes through the app, which checks who is asking'],
      ],
    ],
    ['h2', 'Before a term'],
    [
      'bullets',
      [
        'Academic year, semester and course created.',
        'Lecturer accounts created; lecturers have signed in once.',
        'AI model tested; monthly AI call limit set.',
        'Moodle activities added and the course linked to the right class.',
        'A rehearsal on production with test accounts (checklist: `docs/tong-duyet-production.md` in the repository), then its test data removed.',
      ],
    ],
    ['h2', 'If something goes wrong'],
    [
      'table',
      [
        ['Symptom', 'First check'],
        [
          'Students from Moodle land in the wrong class',
          'The class’s Moodle connection panel: is the course linked to last term’s class?',
        ],
        [
          'AI features silent',
          'System page: model on? Test the model; monthly limit not reached; provider billing',
        ],
        [
          'A lecturer cannot reach a class',
          'Add them under Class settings → Teaching staff in the class',
        ],
        [
          'A student is locked out',
          'Reset their password in Users, or tell them to enter from Moodle',
        ],
      ],
    ],
  ],
};

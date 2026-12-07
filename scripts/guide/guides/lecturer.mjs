/** The lecturer guide. Blocks: [kind, value, caption?]; see build-guides.mjs. */
export const LECTURER = {
  file: 'CaseStudyHub_Lecturer_Guide_EN',
  title: 'Lecturer Guide',
  subtitle: 'Cases, the class, the draw, the room, marking and Moodle',
  coverLines: [
    'For lecturers of courses run on CaseStudy Hub (e.g. E-Commerce, ECOM OCT 2026)',
    'Version: December 2026',
    'The screenshots come from a demo class (ECOM DEMO 2026) with fictional students and a demo lecturer.',
  ],
  blocks: [
    ['h1', '1. Overview'],
    [
      'p',
      'A term on CaseStudy Hub, for a class whose presenting groups are drawn by lot, goes like this:',
    ],
    [
      'table',
      [
        ['Stage', 'You', 'Students'],
        [
          'Before term',
          'Add the cases to the library; create the class; choose the framework and the case set; import the class list',
          '—',
        ],
        [
          'First weeks',
          'Let groups form and choose cases (or assign them); set one shared deadline',
          'Open the app from Moodle; join a group; choose a case',
        ],
        [
          'Before the deadline',
          'Follow the tracking table: who has handed in what',
          'Hand in the presentation and the YouTube video',
        ],
        [
          'Each session',
          'Draw 1–2 groups; start the presentation; open scoring; end the session',
          'Ask one question; score the group 1–10',
        ],
        [
          'After each session',
          'Mark and publish; settle answers; read participation',
          'Read the mark; answer remaining questions',
        ],
        [
          'End of term',
          'Send marks and attendance to Moodle; open the class for the next cohort',
          '—',
        ],
      ],
    ],
    ['p', 'Red numbered boxes on each screenshot match the numbered notes under it.'],

    ['h1', '2. Signing in'],
    [
      'p',
      'From the Moodle course, open the **CaseStudy Hub – Vào lớp** activity: you are signed in with your Moodle account. Or go to **https://casestudyhub.web.app** and sign in with the e-mail and temporary password the administrator gave you. The first time, the app asks you to choose your own password.',
    ],
    ['shot', 'l01-change-password'],
    [
      'p',
      'The menu on the left: **Teaching** (your classes), **Assessment framework**, **Case study library**.',
    ],
    ['shot', 'l02-dashboard'],

    ['h1', '3. The case study library'],
    [
      'p',
      'The library is shared by every class and every term: a case uploaded once is reused next term instead of being uploaded again.',
    ],
    ['h2', '3.1 Add a case'],
    ['shot', 'l03-case-form'],
    [
      'tip',
      'Many cases at once? **Create several cases from files** (on the same page) makes one draft case per file.',
    ],
    ['h2', '3.2 Upload the material and publish'],
    [
      'p',
      'A new case is a **draft**: only lecturers see it. Upload its material, then publish it.',
    ],
    ['shot', 'l04-case-upload'],
    ['shot', 'l05-case-library'],
    [
      'note',
      'Editing a case writes a new **version**; a group already working on it keeps the version it was given. Attached files are not versioned.',
    ],

    ['h1', '4. Setting up the class'],
    ['h2', '4.1 Create the class'],
    [
      'p',
      'Under **Teaching**, create the class. The course and semester are set up by the administrator.',
    ],
    ['shot', 'l06-create-class'],
    [
      'p',
      'Open the class: it opens on the **Class home**. Under the class name, a menu leads to each part of the class, and the same menu is on every page of it, so you are never more than one click from anywhere in the class.',
    ],
    [
      'table',
      [
        ['Menu', 'What is there'],
        ['Class home', 'Four figures, what is waiting on you, what falls due in the next 14 days'],
        [
          'Students & groups',
          'The class list (import, approve, remove), the groups, placing students',
        ],
        [
          'Case study',
          'Framework and shared deadline, the class case set, who chooses, each group’s case',
        ],
        ['Presentations', 'The draw, the presentation rooms; under it, Questions & answers'],
        ['Group project', 'Deadline and brief, what each group handed in, who presents'],
        ['Tracking', 'Class overview (hand-in table), Class report, Participation & attendance'],
        ['Class settings', 'Teaching staff, the Moodle connection, a new cohort from this class'],
      ],
    ],
    ['shot', 'l07-class-page'],
    [
      'tip',
      'A red number beside **Students & groups** or **Case study** counts what is waiting there: join requests and students without a group, or chosen cases you have not yet confirmed.',
    ],
    ['h2', '4.2 The framework: presenters drawn by lot'],
    [
      'p',
      'Under **Case study**: the framework sets what groups hand in, the time limits and the rubric. For a class that draws presenters on the day, choose **Presenters drawn by lot — presentation + YouTube video**: groups must hand in the presentation (file or link) and a YouTube video; the four supporting documents become optional.',
    ],
    ['shot', 'l08-framework'],
    [
      'warn',
      'The framework can only be switched **before any case is set** for a group. After that it is fixed, so that marks are always computed under the rules students were given.',
    ],
    ['h2', '4.3 The class case set'],
    [
      'p',
      'Also under **Case study**: pick the cases this class works from, and how many groups may share a case.',
    ],
    ['shot', 'l09-case-set'],
    ['h2', '4.4 Import the class list'],
    [
      'p',
      'Under **Students & groups**, paste the list from Excel (or choose a CSV). Once the class has students, the import sits behind the button **Import or update the class list**. Columns: **Student ID, Full name, Email** (required), **Group, Case** (optional; Case is the case code).',
    ],
    [
      'bullets',
      [
        'Use the **university e-mail**: it is what joins up a student coming from Moodle with the account on the list.',
        'Tick **Create accounts** to give students without an account a temporary password (for signing in without Moodle).',
        'Press **Preview** first: nothing is written until you import.',
      ],
    ],
    ['shot', 'l10-import-preview'],
    ['shot', 'l11-import-done'],
    [
      'warn',
      'Temporary passwords are shown **once**. Download the CSV and hand them out; students signing in through Moodle do not need them.',
    ],
    ['h2', '4.5 Groups'],
    [
      'p',
      'Groups from the import contain exactly the students listed for them, and students cannot join them. For students without a group:',
    ],
    ['shot', 'l12-groups'],
    [
      'p',
      'Each group is one line showing who is in it. **Edit** opens the group: capacity, roles, lock, removing a member. To let students form groups themselves, press **Add more groups** and create groups with **Students join themselves**:',
    ],
    ['shot', 'l12b-create-group'],
    [
      'p',
      'Further down, **Place and move students** shows the students without a group; **Everybody** lists the whole class, to move someone. Search by name or student ID. Lock the groups when group formation is over.',
    ],
    ['h2', '4.6 How cases are chosen'],
    [
      'p',
      'Under **Case study**, either you assign each group a case, or groups take one each, first come first served:',
    ],
    ['shot', 'l12c-case-choice'],
    ['h2', '4.7 One shared deadline for the whole class'],
    [
      'p',
      'In a draw class nobody knows who presents when, so there is no presentation date per group: every group gets its case with **one shared deadline**.',
    ],
    ['shot', 'l13-deadline'],
    [
      'tip',
      'Press the button **again** after a group chooses late (it is given its case with the same deadline), or to move the shared deadline.',
    ],
    ['h2', '4.8 Follow who has handed in what'],
    ['shot', 'l14-tracking'],
    [
      'p',
      'The filters above the table (Not handed in, Overdue, Ready to mark…) narrow it down. **Tracking → Class overview** shows the missing items for the whole class, with a button to remind a group.',
    ],
    ['h2', '4.9 Open the group project'],
    [
      'p',
      'Under **Group project**: the class group project is a separate piece of work from the case studies, with **one deadline for every group**. Students see it as block 2 (orange) on their class page, apart from the case study block.',
    ],
    ['shot', 'l15-project'],
    [
      'table',
      [
        ['Project brief', 'What each group hands in'],
        ['Group Project A — business plan', 'Pitch deck, project report, team video link'],
        [
          'ECOM OCT 2026 — build an app',
          'Report (Word + PDF), slides (PPTX + PDF), team video link, video timing sheet, app URL, source code link, handover pack (README + screenshots); AI log optional',
        ],
      ],
    ],
    [
      'note',
      'Once set, the deadline and brief fold into one line; **Change the deadline or brief** opens the form again. The brief can be changed until the first group hands something in; after that it is fixed. Moving the deadline is always possible, with a reason. Groups that volunteer to present the project, the presentation room and marking work as before, from the same page.',
    ],
    ['h2', '4.10 The class home: what is waiting on you'],
    [
      'p',
      'Open **Class home** at the start of each session. Each line under **Waiting on you** opens the page where it is dealt with, and disappears once it is done.',
    ],
    ['shot', 'l16-class-home'],

    ['h1', '5. Presentation day'],
    ['h2', '5.1 Draw the presenting groups'],
    [
      'p',
      'Under **Presentations**, **Draw the presenting groups**: choose one or two groups. Only groups that have handed in every required item are drawn, unless you tick the box to include the others.',
    ],
    ['shot', 'c01-draw'],
    ['shot', 'c02-draw-result'],
    [
      'p',
      'If a drawn group is absent, redraw it with a reason: another waiting group is drawn in its place (or, if none is left, the group goes back to the waiting list).',
    ],
    ['shot', 'c03-redraw'],
    ['h2', '5.2 The presentation room'],
    [
      'p',
      '**Start the presentation** opens the room for everybody: the clock, the group’s slides and video, the question wall. Then **Open quick scoring (1–10)** so the audience can score.',
    ],
    ['shot', 'c04-room-lecturer'],
    [
      'bullets',
      [
        'The clock shows the target time (18–20 minutes) and warns when the hard stop (22 minutes) is passed.',
        '**Move to Q&A**, **Close questions**, **Pause** are in the same bar.',
        '**Who has not asked yet** lists, by name, the students who still owe the group a question.',
      ],
    ],
    ['h2', '5.3 End the session'],
    [
      'p',
      'Close scoring and press **End session**. The room keeps what the class gave: the mean score and each presenter’s.',
    ],
    ['shot', 'c05-room-ended'],
    [
      'p',
      'Back under **Presentations**, start the next group drawn. The draw progress shows who has presented and who is waiting.',
    ],
    ['shot', 'c06-draw-progress'],

    ['h1', '6. Marking and publishing'],
    ['p', 'Under **Presentations**, each finished session has **Open** (the room) and **Mark**.'],
    ['shot', 'c06b-presentations'],
    ['h2', '6.1 The evidence'],
    [
      'p',
      'The marking page lays out what the room produced: on time or late, questions asked and answered, the audience’s scores, and everything handed in.',
    ],
    ['shot', 'c07-grade-evidence'],
    ['h2', '6.2 The rubric and individual scores'],
    [
      'table',
      [
        ['Criterion', 'Points'],
        ['Understanding the case', '20'],
        ['Quality of analysis', '25'],
        ['Evidence and figures', '15'],
        ['Critique', '15'],
        ['Transfer and decision', '15'],
        ['Delivery and coordination', '10'],
        ['**Group score**', '**100**'],
      ],
    ],
    [
      'p',
      'Each member’s mark = **group score × 80% + individual score × 20%**. A member who did not present, or could not answer a question about their own role, forfeits the individual part. Late hand-in of a required item: −10 points.',
    ],
    ['shot', 'c08-grade-form'],
    ['h2', '6.3 Preview, then publish'],
    ['shot', 'c09-grade-preview'],
    [
      'warn',
      [
        'Saving is a draft: students see nothing.',
        '**Publish to students** shows every member their mark, notifies them, and sends it to the Moodle gradebook. A published mark **cannot be edited**.',
      ],
    ],

    ['h1', '7. Questions, answers and attendance'],
    ['h2', '7.1 Settle the answers the class keeps'],
    [
      'p',
      'Open **Presentations → Questions & answers**. For each question you see the group’s answer and, if an AI model is configured, a suggested answer. You settle the answer students keep.',
    ],
    ['shot', 'c10-qa'],
    [
      'note',
      'AI suggests; you decide. A suggestion never reaches students on its own, and AI never touches marks.',
    ],
    ['h2', '7.2 Participation and attendance'],
    [
      'p',
      'Open **Tracking → Participation & attendance**: for each student, the presentations watched, asked at and scored, and the attendance score out of 10. You can change the weights (asking, scoring, bonus per good question).',
    ],
    ['shot', 'c11-participation'],

    ['h1', '8. Moodle'],
    [
      'bullets',
      [
        '**Linking**: the first time you open the CaseStudy Hub activity from a Moodle course, the app asks which class the course belongs to. Choose it once; every activity of the course then points to that class.',
        '**Students** opening the activity from Moodle are signed in and join the linked class. The **Moodle connection** panel under **Class settings** shows how many came from Moodle, and warns if most of them are not on your class list (a sign the course is linked to the wrong class).',
        '**Marks** go to the Moodle gradebook as soon as you publish them. **Send class marks to Moodle** sends every published mark again (for students who first opened Moodle later).',
        '**Attendance** goes to Moodle only when you press send (participation page or Moodle panel): it changes after every presentation.',
        '**New cohort**: under **Class settings**, **Open a class for a new cohort from this one** copies the settings and case set (not students or marks); then move the Moodle course to the new class in the Moodle panel.',
      ],
    ],

    ['h1', '9. Checklists'],
    ['h2', 'Before term'],
    [
      'table',
      [
        ['Task', 'Done'],
        ['Cases added, material uploaded, published', '☐'],
        ['Class created; framework = Presenters drawn by lot', '☐'],
        ['Class case set saved', '☐'],
        ['Class list imported (university e-mails); temporary passwords downloaded', '☐'],
        ['Groups ready (imported, or self-join groups created); case choice mode set', '☐'],
        ['Moodle course linked to the class (open the activity once from Moodle)', '☐'],
        ['Group project opened: brief chosen (ECOM OCT 2026 — build an app) and deadline set', '☐'],
      ],
    ],
    ['h2', 'Each presentation session'],
    [
      'table',
      [
        ['Task', 'Done'],
        ['Class home checked: nothing left under Waiting on you', '☐'],
        ['Tracking table checked: which groups are complete', '☐'],
        ['Draw 1–2 groups on the projector; redraw with a reason if absent', '☐'],
        ['Start the presentation; open quick scoring', '☐'],
        ['Q&A; close scoring; end the session', '☐'],
        ['Mark, preview, publish', '☐'],
        ['Settle answers; mark good questions', '☐'],
      ],
    ],
  ],
};

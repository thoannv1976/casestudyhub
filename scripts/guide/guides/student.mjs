/** The student guide. Blocks: [kind, value, caption?]; see build-guides.mjs. */
export const STUDENT = {
  file: 'CaseStudyHub_Student_Guide_EN',
  title: 'Student Guide',
  subtitle: 'Sign in, join your group, hand in, ask, score — and read your mark',
  coverLines: [
    'Course: E-Commerce · Class ECOM OCT 2026',
    'Version: December 2026',
    'The screenshots come from a demo class (ECOM DEMO 2026) with fictional students. Your class looks the same, with your own names and cases.',
  ],
  blocks: [
    ['h1', '1. What CaseStudy Hub is for'],
    ['p', 'CaseStudy Hub is where this course runs its case-study presentations. In short:'],
    [
      'bullets',
      [
        'Your **group** gets one **case study** (a company and a business decision).',
        'Before the deadline, your group hands in **two things**: the **presentation** (a PDF/PowerPoint file, or a Google Slides / Canva link) and the **presentation video on YouTube**.',
        'On presentation day, the lecturer **draws the presenting groups by lot**. Any group that has handed everything in can be drawn, so every group must be ready from the first session.',
        'While a group presents, **everyone else asks it one question** and **scores it from 1 to 10** on their phone.',
        'The lecturer marks the group, publishes the mark, and it goes to the **Moodle gradebook** automatically. Asking and scoring also count towards your **attendance**.',
      ],
    ],
    [
      'p',
      'How to read the pictures: the **red numbered boxes** on each screenshot match the **numbered notes** right under it.',
    ],

    ['h1', '2. Signing in'],
    [
      'p',
      'There are two ways in. The **usual way is through Moodle**: no extra password. The second way, with your student ID, is for when Moodle is not at hand.',
    ],
    ['h2', '2.1 Sign in to Moodle'],
    [
      'steps',
      [
        'Go to **https://aiedu2026.com** and sign in with your Moodle account.',
        'Open the course **Ecommerce 2026 OCT**.',
      ],
    ],
    ['shot', 'm01-moodle-login', 'The Moodle sign-in page'],
    ['h2', '2.2 Open CaseStudy Hub from the course'],
    [
      'p',
      'In the course page, find the activity **CaseStudy Hub – Vào lớp (ECOM-OCT)** and press **Open**.',
    ],
    ['shot', 'm02-moodle-activity', 'The CaseStudy Hub activity in the Moodle course'],
    [
      'bullets',
      [
        'CaseStudy Hub opens in a new tab and **signs you in with your Moodle account** (you will see “Signing you in with your Moodle account…”). No password is asked.',
        'You arrive in **your class**. The first time, you are added to the class automatically.',
        'Always enter from this activity during the course: it is what links your work and your marks to Moodle.',
      ],
    ],
    [
      'note',
      'The other three CaseStudy Hub items you may see in Moodle (case study mark, project mark, attendance) are **grade columns**. Your marks appear there once the lecturer publishes them; there is nothing to open.',
    ],
    ['h2', '2.3 The other way: your student ID and password'],
    [
      'p',
      'Your lecturer may also give you a **temporary password**. Then go to **https://casestudyhub.web.app**, and sign in with your **student ID** (or university e-mail):',
    ],
    ['shot', 's01-login'],
    ['p', 'The first time you sign in with a temporary password, you must choose your own:'],
    ['shot', 's02-change-password'],
    [
      'tip',
      [
        'Forgot your password? Press **Forgot your password?** on the sign-in page, type your student ID or e-mail, and a reset link goes to your university e-mail (check Spam too).',
        'Signing in through Moodle never needs this password.',
      ],
    ],
    ['h2', '2.4 Your dashboard and your class'],
    [
      'p',
      'After signing in you land on the dashboard. For each class it shows what is **still to do**, what is **done** and the **class statistics** (section 4.4).',
    ],
    ['shot', 's03-dashboard'],
    ['p', 'Open **My classes** and then your class:'],
    ['shot', 's04-classes'],
    [
      'note',
      'The app works in English and Vietnamese: switch with **VI / EN** at the top. It also works on a phone, which is how you will use it in class.',
    ],

    ['h1', '3. Your group and your case'],
    [
      'p',
      'Your lecturer either **places you in a group** (from the class list) or lets you **join a group yourself**. If you already see “Your group” on your class page, skip 3.1.',
    ],
    ['h2', '3.1 Join your group'],
    [
      'steps',
      [
        'Agree with your classmates which group you are in.',
        'On your class page, under **Groups**, press **Join this group** on that group.',
      ],
    ],
    ['shot', 's05-groups'],
    [
      'p',
      'A full or locked group cannot be joined. Joined the wrong one? Press **Leave this group** while the group is not locked, or ask your lecturer to move you.',
    ],
    ['h2', '3.2 Choose your group’s case'],
    [
      'p',
      'If your lecturer lets groups choose, **one member** chooses for the whole group, **first come, first served**. If your group already has a case, skip this step.',
    ],
    ['shot', 's06-choose-case'],
    [
      'bullets',
      [
        'Talk to your group first: once chosen, only the lecturer can change it.',
        'After your group chooses, the lecturer confirms the case and the **deadline**. The hand-in boxes (section 4) appear on your class page.',
      ],
    ],

    ['h1', '4. Handing in your work: two assignments'],
    [
      'p',
      'Your group hands in **two separate pieces of work**, each in its own block on your class page:',
    ],
    [
      'table',
      [
        ['Block', 'Assignment', 'When'],
        [
          '**1 — blue**',
          'Case study presentation: the slides and the video your group presents in class',
          'By the case study deadline',
        ],
        [
          '**2 — orange**',
          'Group project: the app your group builds, with its report, slides and video',
          'By the project deadline (final weeks)',
        ],
      ],
    ],
    ['h2', '4.1 Find the two blocks'],
    [
      'p',
      'At the top of your class page, two summary boxes show how far each assignment has got and its deadline. Click one to jump to its block.',
    ],
    ['shot', 's08b-two-blocks'],
    [
      'note',
      'A block that has nothing to hand in yet says why: your group has no case yet, or the lecturer has not opened the group project yet. It never disappears.',
    ],

    ['h2', '4.2 Assignment 1 — the case study presentation'],
    [
      'p',
      'The blue block shows your case, the deadline and what to hand in. Two items are **required**:',
    ],
    [
      'table',
      [
        ['Item', 'What to hand in', 'Format'],
        [
          'Presentation',
          'Your slide deck',
          'PDF or PowerPoint file, **or** a link to Google Slides, Canva or OneDrive',
        ],
        [
          'Presentation video',
          'A recording of your group presenting',
          'A **YouTube** link (Unlisted is fine; not Private)',
        ],
      ],
    ],
    ['shot', 's07-hand-in'],
    [
      'p',
      'Any member can hand in for the group. A file is uploaded as soon as you choose it. Handing in again creates a **new version**; the latest one counts and every version is kept. The bar at the top of the block shows how many required items are in.',
    ],
    ['shot', 's08-handed-in'],
    [
      'warn',
      [
        'Only groups that have handed in **both** required items are drawn to present. Hand in early.',
        'You can still hand in after the deadline, but it is recorded as **late** and the framework deducts **10 points** from the group score.',
        'A link must open for everybody: set Google Slides / Canva to “anyone with the link can view”, and the YouTube video to **Unlisted** or Public.',
      ],
    ],
    [
      'p',
      'The other boxes (role allocation sheet, reference list, AI usage disclosure, case analysis report) are optional unless your lecturer asks for them.',
    ],

    ['h2', '4.3 Assignment 2 — the group project'],
    [
      'p',
      'The orange block appears once your lecturer opens the project. It has its own deadline. For ECOM OCT 2026 (build an app) it asks for:',
    ],
    [
      'table',
      [
        ['Item', 'Format'],
        ['Product report — Word file (15–20 pages) *', 'Upload .docx'],
        ['Product report — PDF *', 'Upload .pdf'],
        ['Product slides — PowerPoint file (12–15 slides) *', 'Upload .pptx'],
        ['Product slides — PDF *', 'Upload .pdf'],
        [
          'Team video — 3 minutes per member *',
          'Paste a YouTube, Google Drive or OneDrive link the lecturer can open',
        ],
        ['Video timing sheet — who speaks from when to when *', 'Upload PDF, Word or an image'],
        ['App URL on Google Cloud (Cloud Run) *', 'Paste the link'],
        ['Source code *', 'Paste a repository link, or a Drive link to the ZIP'],
        ['Handover pack — README plus cloud and Firebase screenshots *', 'Upload one PDF'],
        ['AI usage log and disclosure (optional)', 'Upload PDF or Word'],
      ],
    ],
    ['p', '* required. Files are uploaded; links are pasted and submitted.'],
    ['shot', 's08c-project'],
    [
      'warn',
      [
        '**Never** hand in passwords or demo accounts here. Send the demo accounts to your lecturer privately, as the project brief says.',
        'Keep the app URL and the video link working until marking is finished.',
        'Do not hand the project in the blue case study block, or the case study in the orange block.',
      ],
    ],

    ['h2', '4.4 Your dashboard: done, still to do, class statistics'],
    ['p', 'The dashboard keeps track for you, one panel per class:'],
    ['shot', 's08d-student-board'],
    [
      'bullets',
      [
        '**Still to do** (red): every item your group still owes, for both assignments, overdue first; a question or a score you still owe in a presentation that is running. Click an item to go straight to it.',
        '**Done** (green): what your group has handed in, with version and time; how many presentations you asked a question in and scored.',
        '**Class statistics** (purple): how many groups have handed in everything, how many presentations have been held, and your questions and attendance against the class average. No other group or student is named.',
      ],
    ],

    ['h1', '5. Presentation day'],
    ['h2', '5.1 The draw'],
    [
      'p',
      'At the start of the session the lecturer draws one or two groups on the projector. The draw is done by the server and recorded, so nobody can steer it. A group drawn but absent can be redrawn, with the reason recorded.',
    ],
    ['tip', 'Bring your phone (or laptop), charged and signed in, to every session.'],
    ['h2', '5.2 Open the presentation room on your phone'],
    [
      'p',
      'When the lecturer starts a presentation, it appears on your class page under **In class now**. Tap it to open the room.',
    ],
    ['shot', 's09-in-class-now'],
    [
      'p',
      'In the room you can open the group’s slides and video on your own screen. A yellow reminder stays until you have asked your question.',
    ],
    ['shot', 's10-room'],
    ['h2', '5.3 Ask the presenting group your question'],
    [
      'p',
      'Every student asks **one question** to each group they watch. You can change it while the question window is open.',
    ],
    ['shot', 's11-ask'],
    ['h3', 'How to ask a good question'],
    [
      'table',
      [
        ['Type', 'What it asks', 'Example'],
        [
          'Clarification',
          'What exactly the group means',
          '“On slide 5, does ‘active sellers’ count sellers with at least one sale this month?”',
        ],
        [
          'Evidence',
          'Where a claim comes from, which figure proves it',
          '“Which figure shows that free shipping pays for itself?”',
        ],
        [
          'Critique',
          'A weakness, a risk, an assumption',
          '“What if TikTok Shop matches your seller fees: does your plan still work?”',
        ],
        [
          'Application',
          'Whether it works elsewhere',
          '“Would this model work for a Vietnamese fashion brand selling only online?”',
        ],
        [
          'Decision',
          'What management should do, and why',
          '“If you had one budget line to cut, which one and why?”',
        ],
      ],
    ],
    [
      'bullets',
      [
        'Be **specific**: name the slide, the number or the claim you are asking about.',
        'Ask **one thing** at a time, in one or two sentences.',
        'Prefer **why** and **what if** over yes/no questions.',
        'Do not repeat a question already on the wall: **upvote** it instead.',
        'Tick **Hide my name from classmates** if you prefer; the lecturer still sees who asked.',
        'Good questions can be marked **Good question** by the lecturer, which adds a bonus to your attendance.',
      ],
    ],
    ['h2', '5.4 The question wall'],
    [
      'p',
      'All questions appear on the wall. Upvote those you also want answered: the group sees which ones matter most.',
    ],
    ['shot', 's12-question-wall'],
    ['h2', '5.5 Score the presenting group (1–10)'],
    [
      'p',
      'When the lecturer opens scoring, a form appears in the room. Score the **whole group**, and each **presenter** you can judge (you may skip any).',
    ],
    ['shot', 's13-quick-score'],
    ['h3', 'How to score fairly'],
    [
      'table',
      [
        ['Score', 'Meaning'],
        ['9–10', 'Excellent: clear recommendation, strong evidence, confident answers'],
        ['7–8', 'Good: solid analysis with a few gaps'],
        ['5–6', 'Acceptable: the basics are there, but thin evidence or unclear logic'],
        ['3–4', 'Weak: hard to follow, little evidence'],
        ['1–2', 'Very weak or not prepared'],
      ],
    ],
    [
      'bullets',
      [
        'Judge the **work**, not friendship: understanding of the case, analysis, evidence, critique, the final decision, and delivery.',
        'Score each presenter on **their own part**.',
        'Sending again **replaces** your score.',
        'Your scores are **evidence** for the lecturer. They are never added to a mark automatically, and once there are 10 or more scores the highest and lowest 10% are set aside, so a few careless scores do not pull the result.',
      ],
    ],
    ['h2', '5.6 When your group presents: answering questions'],
    [
      'p',
      'After your presentation the group answers two or three questions aloud. In the room, your group **chooses** the questions it answers and **records** the answer it gave.',
    ],
    ['shot', 's14-answer'],
    [
      'bullets',
      [
        'Each member should answer at least one question, ideally about their own role.',
        'After the session ends, your group can answer the remaining questions **in writing in the app**, for as many days as your lecturer allows.',
      ],
    ],

    ['h1', '6. After the presentation'],
    ['h2', '6.1 Notifications'],
    [
      'p',
      'The bell at the top counts what is new: your mark, an answer settled by the lecturer, a reminder.',
    ],
    ['shot', 's15-bell'],
    ['h2', '6.2 Your mark'],
    [
      'p',
      'Once the lecturer publishes the mark, it appears on your class page: the group part (80%) and your individual part (20%), with feedback and what the audience scored your group.',
    ],
    ['shot', 's16-mark'],
    [
      'note',
      'The mark is also sent to the **Moodle gradebook** (the CaseStudy Hub case study column). A published mark cannot be edited; if you think there is a mistake, talk to your lecturer.',
    ],
    ['h2', '6.3 Your participation and attendance'],
    [
      'p',
      'For every presentation you watch, asking a question and scoring the group both count. Your class page shows your attendance score so far.',
    ],
    ['shot', 's17-participation'],
    ['h2', '6.4 The question wall after class'],
    [
      'p',
      'Questions stay with the case. The answer the group gave, and later the answer the lecturer settles, appear under each question: useful for revising.',
    ],
    ['shot', 's18-wall-after'],

    ['h1', '7. Quick checklist and help'],
    ['h2', 'Checklist'],
    [
      'table',
      [
        ['When', 'What to do', 'Done'],
        ['First week', 'Open CaseStudy Hub from Moodle; check your class and your group', '☐'],
        ['First week', 'Group agreed; case chosen (or given by the lecturer)', '☐'],
        ['Before the deadline', 'Presentation handed in (file or link)', '☐'],
        ['Before the deadline', 'YouTube video link handed in (Unlisted or Public)', '☐'],
        [
          'Before the project deadline',
          'All required group project items handed in (orange block)',
          '☐',
        ],
        [
          'Every session',
          'Phone charged; one question to each presenting group; score each group',
          '☐',
        ],
        ['After your presentation', 'Answer remaining questions in the app', '☐'],
      ],
    ],
    ['h2', 'Common problems'],
    [
      'table',
      [
        ['Problem', 'What to do'],
        [
          'I cannot see the CaseStudy Hub activity in Moodle',
          'It is shown only to students of the class (Moodle group ECOM-OCT). Ask your lecturer to add you.',
        ],
        [
          'Moodle opens CaseStudy Hub but shows an error',
          'Go back to Moodle and open the activity again. If it still fails, tell your lecturer.',
        ],
        [
          'I cannot see my class',
          'Enter from the Moodle activity. Or, under My classes, type the class code your lecturer gives you.',
        ],
        [
          'I cannot join a group',
          'The group is full or locked, or your lecturer places students: ask your lecturer.',
        ],
        [
          'There are no hand-in boxes',
          'Your group has no case yet: choose one (section 3.2) or ask your lecturer.',
        ],
        [
          'My YouTube link is refused',
          'Use a youtube.com or youtu.be link to one video, not a channel or playlist.',
        ],
        ['I forgot my password', 'Use Moodle, or press Forgot your password? on the sign-in page.'],
      ],
    ],
  ],
};

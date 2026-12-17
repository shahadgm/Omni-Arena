/**
 * Single Source of Truth for Omni Arena (OmniArena) SEO metadata, Schema.org JSON-LD builders,
 * and static fallback HTML blocks used by both runtime RouteSEO.jsx and build-time prerender-seo.mjs.
 */

export const SITE_URL = 'https://omni-arena.vercel.app';
export const SITE_NAME = 'Omni Arena';

export const ROUTE_SEO_CONFIG = {
  '/': {
    title: 'Omni Arena (OmniArena) — Live Quiz, Speed Typing & Map Arena',
    description:
      'Official Omni Arena (OmniArena) platform. Host live TV-style quizzes, English/Arabic/Urdu typing & blind typing exams, India map trivia, puzzles & strategy.',
    breadcrumb: 'Home',
    schemaType: 'HomePage',
    h1: 'Omni Arena (OmniArena) — Free Online Typing, Live Quiz, Maps & Strategy Platform',
    lead:
      'Omni Arena (also styled OmniArena) is a free browser-based academic esports and interactive quiz competition platform combining Reality Show Live Quiz stages, multilingual typing sprints and blind typing exams, interactive vector geography maps, puzzles, and strategy boards.',
    highlights: [
      { href: '/live-quiz', label: 'Reality Show Live Quiz Mode', text: 'Synchronized TV broadcast stage, organizer countdown/leaderboard controls, mobile phone answering, and 5 question formats plus images.' },
      { href: '/typing', label: 'Speed Typing & Blind Typing Exams', text: 'English, Arabic, and Nastaliq Urdu timed sprints plus printed-passage Blind Typing exams with server alignment scoring.' },
      { href: '/geography', label: 'India & World Geography Map Arena', text: 'Unlabeled vector maps for all 28 Indian states & 8 UTs, 60 major cities, 60 tourist monuments, and 176 world countries.' },
      { href: '/puzzles', label: 'Crosswords & Logic Grids', text: 'Interactive across/down crosswords, 9x9 Sudoku, Nonograms, and Shikaku puzzle competitions.' },
      { href: '/strategy', label: 'PATHLOCK & CROWNLOCK Strategy Boards', text: '2-player 9x9 and 4-player 11x11 tactical barricade games with BFS path checking, AI bots, and live multiplayer.' },
      { href: '/compare', label: 'Platform Comparisons', text: 'Compare Omni Arena against Kahoot!, Quizizz, Monkeytype, TypeRacer, and Seterra.' },
      { href: '/guides', label: 'Host & Player Guides', text: 'Step-by-step guides for hosting live TV quizzes, running blind typing exams, and formatting multi-type quizzes.' }
    ]
  },
  '/live-quiz': {
    title: 'Reality Show Live Quiz Maker & Buzzer Join — Omni Arena',
    description:
      'Host or join a TV-style live quiz free online. Sync organizer controls, projector stage, and mobile phones with MCQ, True/False, Match, Blank & Images.',
    breadcrumb: 'Live Show Quiz',
    schemaType: 'WebPage',
    h1: 'Reality Show–Style Live Quiz Stage & Mobile Joining — Omni Arena',
    lead:
      'Run television-style quiz shows in classrooms, auditoriums, and academic competitions using a dedicated Organizer Control Desk, full-screen Projector/TV Stage, and mobile phone participant interfaces synced in real time.',
    highlights: [
      { href: '/live-quiz/create', label: 'Host Live Show Quiz', text: 'Create a session with a unique 6-character join code and import MCQ, Typed, True/False, Match Pairs, Fill-in-Blank, and Image questions.' },
      { href: '/guides', label: 'Live Quiz Hosting Playbook', text: 'Manage Open/Close/Reopen registration locks, pause/adjust countdown timers manually, and toggle public standings without losing scores.' },
      { href: '/compare', label: 'Compare Live Quiz Platforms', text: 'See how Omni Arena Live Show compares to Kahoot!, Quizizz, Slido, and AhaSlides.' }
    ]
  },
  '/typing': {
    title: 'English, Arabic & Urdu Speed Typing & Blind Typing — Omni Arena',
    description:
      'Practice English, Arabic, and Nastaliq Urdu speed typing tests or host printed-passage Blind Typing exams with live Net WPM, accuracy & server grading.',
    breadcrumb: 'Speed Typing',
    schemaType: 'WebPage',
    h1: 'English, Arabic & Nastaliq Urdu Speed Typing & Blind Typing Arena',
    lead:
      'Measure real typing speed and Net WPM across English, Arabic, and Nastaliq Urdu calligraphy scripts, or organize formal printed-passage Blind Typing examinations where reference text stays hidden on the server.',
    highlights: [
      { href: '/arena/practice-english?duration=1', label: 'English 1-Minute Typing Sprint', text: 'Timed word & paragraph drills with Net WPM, Gross WPM, and live error telemetry.' },
      { href: '/arena/practice-arabic?duration=1', label: 'Arabic RTL Speed Typing', text: 'Right-to-left Arabic typing sprints with natural character joining.' },
      { href: '/arena/practice-urdu?duration=1', label: 'Nastaliq Urdu Typing Drills', text: 'Authentic Urdu script typing practice and multilingual competition support.' },
      { href: '/guides', label: 'Blind Typing Examination Guide', text: 'Learn how organizers create secret printed-passage exams scored via server-side character alignment.' }
    ]
  },
  '/geography': {
    title: 'India & World Geography Map Quiz (States, Cities, Capitals) — Omni Arena',
    description:
      'Test geography on unlabeled India and world vector maps. Locate 28 Indian states, 8 UTs, 60 major cities, 60 landmarks, 176 countries & landforms free.',
    breadcrumb: 'Geography Map Quiz',
    schemaType: 'WebPage',
    h1: 'India & World Vector Map Geography Quiz Arena',
    lead:
      'Master spatial geography on clean unlabeled SVG/D3 vector maps without software installs. Play Spot-Location or Name-the-Place rounds solo or inside timed competitive classrooms.',
    highlights: [
      { href: '/arena/practice-map', label: 'Launch India & World Map Trainer', text: 'Practice Indian States & Union Territories, 60 Major Cities, 60 Tourist Monuments, World Countries, and Physical Landforms.' },
      { href: '/compare', label: 'Compare Map Quiz Tools', text: 'Compare Omni Arena Maps against Seterra, GeoGuessr, JetPunk, and Sporcle.' },
      { href: '/guides', label: 'Map Competition Host Guide', text: 'Build custom coordinate pin sets and host timed classroom geography rounds.' }
    ]
  },
  '/puzzles': {
    title: 'Free Online Crosswords, Sudoku, Nonograms & Shikaku — Omni Arena',
    description:
      'Solve daily interactive crosswords, 9x9 Sudoku, 5x5 Nonograms, Shikaku grids, plus PATHLOCK & CROWNLOCK strategy games free on Omni Arena.',
    breadcrumb: 'Puzzles & Logic',
    schemaType: 'WebPage',
    h1: 'Interactive Crosswords, Sudoku, Nonograms & Shikaku Puzzle Arena',
    lead:
      'Train deductive reasoning and vocabulary with browser-based Crosswords, Nonogram Picross grids, Shikaku geometric partitioning puzzles, and 9x9 Sudoku boards.',
    highlights: [
      { href: '/arena/practice-crossword', label: 'Crossword Puzzle Arena', text: 'Across and Down intersecting clue grids with keyboard navigation and completion scoring.' },
      { href: '/arena/practice-nonogram-5x5', label: 'Nonogram Picross Grids', text: 'Deduce hidden grid patterns from numeric row and column constraints.' },
      { href: '/arena/practice-shikaku-5x5', label: 'Shikaku Partitioning', text: 'Divide grids into exact rectangles matching numbered area clues.' },
      { href: '/arena/practice-sudoku-medium', label: '9x9 Sudoku Arena', text: 'Fast browser Sudoku with keyboard support and tournament timer tracking.' }
    ]
  },
  '/strategy': {
    title: 'PATHLOCK & CROWNLOCK Online Strategy Board Games — Omni Arena',
    description:
      'Play PATHLOCK (9x9 2-player barricade duel) and CROWNLOCK (11x11 4-player Crown race) vs AI, local pass-and-play, or live online multiplayer rooms.',
    breadcrumb: 'Strategy Boards',
    schemaType: 'WebPage',
    h1: 'PATHLOCK (2P) & CROWNLOCK (4P) Tactical Barricade Strategy Arenas',
    lead:
      'Original Omni Arena barricade board games inspired by corridor-blocking tactical strategy. Every wall placement verifies shortest-path BFS reachability so no contestant is ever illegally sealed off.',
    highlights: [
      { href: '/arena/practice-pathlock?mode=bot', label: 'PATHLOCK (9x9 · 2 Players)', text: 'Opposite-edge tactical duel with 10 barricades each, straight & diagonal pawn jumps, AI levels, local 2P, and online rooms.' },
      { href: '/arena/practice-crownlock?mode=bot', label: 'CROWNLOCK (11x11 · 4 Players)', text: 'Red, Blue, Yellow, and Green race toward the central Crown square with per-player clocks and turn rotation.' }
    ]
  },
  '/compare': {
    title: 'Omni Arena vs Kahoot, Quizizz, Monkeytype & Seterra Comparison',
    description:
      'Honest side-by-side comparison of Omni Arena against Kahoot!, Quizizz, Monkeytype, TypeRacer, and Seterra across features, free limits & exam security.',
    breadcrumb: 'Compare Platforms',
    schemaType: 'Article',
    h1: 'Omni Arena vs Kahoot!, Quizizz, Monkeytype & Seterra — Feature Comparison',
    lead:
      'Evaluate Omni Arena objectively alongside specialized classroom quiz, typing, geography, and logic puzzle platforms to choose the right fit for schools, events, and solo practice.',
    highlights: [
      { href: '/live-quiz', label: 'Try Live Show Quiz', text: 'Compare synchronized projector + mobile buzzer controls with zero per-seat upgrades.' },
      { href: '/typing', label: 'Try Multilingual Typing', text: 'Test English, Arabic, Nastaliq Urdu, and Blind Typing exams in one platform.' },
      { href: '/geography', label: 'Try India & World Maps', text: 'Explore dedicated Indian states, cities, landmarks, and world vector maps.' }
    ]
  },
  '/guides': {
    title: 'Guides: Live Quiz Hosting, Blind Typing Exams & Quiz Syntax — Omni Arena',
    description:
      'Practical step-by-step guides for hosting TV-style live quizzes, running printed-passage Blind Typing exams, and formatting 5-type quizzes on Omni Arena.',
    breadcrumb: 'Guides & Playbooks',
    schemaType: 'Article',
    h1: 'Omni Arena Organizer Playbooks & Competition Guides',
    lead:
      'Complete documentation for teachers, quiz masters, and contestants covering Reality Show Live Quiz management, Blind Typing exam security, multi-format quiz block syntax, and typing/map practice.',
    highlights: [
      { href: '/live-quiz/create', label: 'Create a Live Show Quiz', text: 'Step-by-step show launch with registration window controls and manual TV reveal.' },
      { href: '/typing', label: 'Blind Typing Examination Workflow', text: 'Server-side passage secrecy, printed sheets, and edit-distance alignment WPM grading.' },
      { href: '/compare', label: 'Platform Feature Matrix', text: 'Understand when Omni Arena excels for multi-discipline school competitions.' }
    ]
  },
  '/leaderboard': {
    title: 'Global Leaderboards & Tournament Standings — Omni Arena',
    description:
      'Browse verified tournament standings, practice high scores, WPM speed records, and Olympic podium winners across all Omni Arena events.',
    breadcrumb: 'Standings',
    schemaType: 'WebPage',
    h1: 'Omni Arena Global Leaderboards & Tournament Standings',
    lead:
      'Inspect live, upcoming, and completed public tournament podiums, Net WPM typing records, geography accuracy scores, and solo practice high scores.',
    highlights: [
      { href: '/typing', label: 'Speed Typing Benchmarks', text: 'Compare English, Arabic, and Urdu typing sprint records.' },
      { href: '/geography', label: 'Geography Trivia Standings', text: 'Check top India and world map quiz accuracy rankings.' }
    ]
  },
  '/about': {
    title: 'About Omni Arena (OmniArena) — Platform Architecture & Mission',
    description:
      'Learn about Omni Arena: 7 competition disciplines, server-verified scoring, Spark-scale architecture, and free classroom & tournament hosting.',
    breadcrumb: 'About',
    schemaType: 'WebPage',
    h1: 'About Omni Arena (OmniArena)',
    lead:
      'Omni Arena unifies speed typing, blind typing exams, Reality Show live quizzes, vector geography maps, crosswords, logic grids, and tactical strategy boards inside one lightweight web application.',
    highlights: [
      { href: '/privacy', label: 'Privacy & Anti-Cheat Disclosure', text: 'Review exact browser telemetry rules and data handling.' },
      { href: '/contact', label: 'Contact & Issue Tracker', text: 'Connect with Omni Arena maintainers or report issues.' }
    ]
  },
  '/contact': {
    title: 'Contact & Support — Omni Arena',
    description:
      'Get competition hosting support, report issues, or request features via the Omni Arena Feedback Portal or official GitHub repository.',
    breadcrumb: 'Contact',
    schemaType: 'WebPage',
    h1: 'Contact Omni Arena Support & Open-Source Maintainers',
    lead:
      'Reach the Omni Arena maintainers directly through the built-in Community Feedback Portal or open an issue on GitHub.',
    highlights: [
      { href: '/feedback', label: 'Open Feedback Portal', text: 'Submit bug reports, tournament requests, and user reviews.' },
      { href: '/about', label: 'About Omni Arena', text: 'Read platform overview and supported formats.' }
    ]
  },
  '/privacy': {
    title: 'Privacy & Anti-Cheat Telemetry Disclosure — Omni Arena',
    description:
      'Transparent disclosure of Omni Arena anti-cheat signals, Blind Typing passage secrecy, server-verified scoring, and aggregate GA4 traffic analytics.',
    breadcrumb: 'Privacy Policy',
    schemaType: 'WebPage',
    h1: 'Privacy Policy & Anti-Cheat Telemetry Disclosure',
    lead:
      'Exact breakdown of tournament anti-cheat signals, account storage in Firebase Firestore, Blind Typing exam secrecy, and optional aggregate analytics.',
    highlights: [
      { href: '/about', label: 'About Omni Arena', text: 'Understand platform integrity principles.' },
      { href: '/contact', label: 'Contact Support', text: 'Reach out with privacy questions.' }
    ]
  },
  '/feedback': {
    title: 'Community Reviews & Feature Requests — Omni Arena',
    description:
      'Read verified player reviews and share suggestions or bug reports to help shape upcoming Omni Arena disciplines and competition features.',
    breadcrumb: 'Feedback',
    schemaType: 'WebPage',
    h1: 'Omni Arena Community Feedback & Reviews',
    lead:
      'Share feature suggestions, competition hosting feedback, and user reviews with the Omni Arena development team.',
    highlights: [
      { href: '/', label: 'Return to Omni Arena Home', text: 'Enter practice arenas or join live rooms.' }
    ]
  }
};

export const NON_INDEXED_META = {
  '/dashboard': {
    title: 'Competitions & Practice Dashboard — Omni Arena',
    description: 'Browse live tournaments, enter room codes, and launch solo practice arenas on Omni Arena.'
  },
  '/history': {
    title: 'Player Match History & Stats — Omni Arena',
    description: 'Review your personal match history, speed progression, and completed tournaments on Omni Arena.'
  },
  '/tournament/create': {
    title: 'Host New Tournament (6-Character Code Access) — Omni Arena',
    description: 'Create private or public competition rooms with 6-character access codes and custom question sets on Omni Arena.'
  },
  '/live-quiz/create': {
    title: 'Create Live Show Quiz — Omni Arena',
    description: 'Configure a Reality Show–style Live Quiz session with projector stage, manual timer, and 6-character join code.'
  },
  '/admin': {
    title: 'Admin Login — Omni Arena',
    description: 'Administrator authentication portal for Omni Arena.'
  },
  '/admin/login': {
    title: 'Admin Login — Omni Arena',
    description: 'Administrator authentication portal for Omni Arena.'
  },
  '/admin/dashboard': {
    title: 'Organizer Management Portal — Omni Arena',
    description: 'Manage tournaments, inspect scores, and oversee competition integrity on Omni Arena.'
  }
};

/**
 * Resolve SEO metadata + indexability for any SPA pathname.
 */
export function resolveRouteSeoMeta(pathname) {
  const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const exact = ROUTE_SEO_CONFIG[cleanPath];
  if (exact) {
    return {
      ...exact,
      canonical: `${SITE_URL}${cleanPath === '/' ? '/' : cleanPath}`,
      isNoIndex: false
    };
  }

  if (NON_INDEXED_META[cleanPath]) {
    return {
      ...NON_INDEXED_META[cleanPath],
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: true
    };
  }

  if (cleanPath.startsWith('/arena/practice-')) {
    const slug = cleanPath.replace('/arena/practice-', '');
    const mapTitles = {
      english: 'English Typing Speed Sprint — Practice Free | Omni Arena',
      arabic: 'Arabic Speed Typing Sprint — Practice Free | Omni Arena',
      urdu: 'Nastaliq Urdu Typing Drill — Practice Free | Omni Arena',
      map: 'India & World Vector Map Trainer — Practice | Omni Arena',
      'quiz-gk': 'General Knowledge Practice Quiz — Omni Arena',
      'quiz-tech': 'Tech & Science Multi-Format Practice Quiz — Omni Arena',
      crossword: 'Free Online Crossword Practice — Omni Arena',
      'nonogram-5x5': '5x5 Nonogram Picross Practice — Omni Arena',
      'shikaku-5x5': '5x5 Shikaku Logic Puzzle Practice — Omni Arena',
      'sudoku-easy': 'Easy 9x9 Sudoku Practice — Omni Arena',
      'sudoku-medium': 'Medium 9x9 Sudoku Practice — Omni Arena',
      pathlock: 'Play PATHLOCK (9x9 2P Strategy) — Omni Arena',
      crownlock: 'Play CROWNLOCK (11x11 4P Strategy) — Omni Arena'
    };
    return {
      title: mapTitles[slug] || 'Solo Practice Arena — Omni Arena',
      description: 'Train free in browser on the official Omni Arena platform with instant feedback, timers, and zero sign-up barriers.',
      breadcrumb: 'Practice Arena',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: false
    };
  }

  if (cleanPath.startsWith('/leaderboard')) {
    return {
      title: 'Tournament Leaderboard & Podium — Omni Arena',
      description: 'Live competition rankings, speed benchmarks, accuracy scores, and medal winners on Omni Arena.',
      breadcrumb: 'Standings',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: false
    };
  }

  if (cleanPath.startsWith('/live-quiz/')) {
    const isHost = cleanPath.endsWith('/host');
    const isPresent = cleanPath.endsWith('/present');
    return {
      title: isPresent
        ? 'Live Quiz TV Broadcast Stage — Omni Arena'
        : (isHost ? 'Live Quiz Organizer Desk — Omni Arena' : 'Live Show Quiz Session — Omni Arena'),
      description: 'Real-time interactive quiz session stage and contestant buzzer on Omni Arena.',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: isHost || isPresent || cleanPath === '/live-quiz/create' || cleanPath.startsWith('/live-quiz/')
    };
  }

  if (cleanPath === '/tournament/create' || cleanPath === '/admin/tournament/create') {
    return {
      title: 'Create Tournament — Omni Arena',
      description: 'Configure and publish a timed competition on Omni Arena.',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: true
    };
  }

  if (cleanPath.startsWith('/tournament/edit') || cleanPath.startsWith('/admin/tournament/edit')) {
    return {
      title: 'Edit Tournament — Omni Arena',
      description: 'Edit tournament configuration and access controls on Omni Arena.',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: true
    };
  }

  if (cleanPath.startsWith('/admin')) {
    return {
      title: 'Admin Console — Omni Arena',
      description: 'Platform management console for Omni Arena administrators.',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: true
    };
  }

  if (cleanPath.startsWith('/tournament/') || cleanPath.startsWith('/arena/')) {
    return {
      title: 'Live Competition Room — Omni Arena',
      description: 'Timed live tournament session on Omni Arena.',
      canonical: `${SITE_URL}${cleanPath}`,
      isNoIndex: true
    };
  }

  return {
    title: 'Page Not Found (404) — Omni Arena',
    description: 'The requested page or tournament link does not exist on Omni Arena.',
    canonical: `${SITE_URL}${cleanPath}`,
    isNoIndex: true
  };
}

/**
 * Build accurate Schema.org JSON-LD graph matching the route's visible page content.
 * Omits deprecated rich-result types (e.g. FAQPage retired May 2026) and keeps WebSite/Organization consistent.
 */
export function buildRouteJsonLd(pathname, meta) {
  const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');

  const orgNode = {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ['OmniArena', 'Omni Arena Official'],
    url: `${SITE_URL}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/icon-512.png`,
      width: 512,
      height: 512
    },
    sameAs: ['https://github.com/shahadgm/Omni-Arena']
  };

  const websiteNode = {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    alternateName: ['OmniArena', 'Omni Arena Platform', 'Omni Arena Online'],
    description:
      'Official Omni Arena (OmniArena) web platform for Reality Show Live Quizzes, English/Arabic/Urdu Typing & Blind Typing exams, India & World Map Trivia, Crosswords, Logic Grids, and PATHLOCK/CROWNLOCK Strategy.',
    inLanguage: 'en-US',
    publisher: { '@id': `${SITE_URL}/#organization` }
  };

  if (cleanPath === '/') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        websiteNode,
        orgNode,
        {
          '@type': 'SoftwareApplication',
          '@id': `${SITE_URL}/#webapp`,
          name: SITE_NAME,
          alternateName: ['OmniArena', 'Omni Arena Platform'],
          url: `${SITE_URL}/`,
          applicationCategory: 'EducationalApplication, GameApplication',
          operatingSystem: 'All modern web browsers (Desktop, Tablet, Mobile)',
          browserRequirements: 'Requires JavaScript and modern HTML5 support',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock'
          },
          featureList: [
            'Reality Show Live Quiz Mode with Projector/TV Screen, Organizer Desk & Mobile Phones',
            '5 Quiz Question Formats (MCQ, Multi-Answer Typed, True/False, Match Pairs, Fill-in-Blank) & Image Questions',
            'Speed Typing Contests in English, Arabic & Nastaliq Urdu plus Blind Typing Printed-Passage Exams',
            'Interactive India & World Vector Geography Map Quizzes (States, Cities, Monuments & Capitals)',
            'Crosswords, 9x9 Sudoku, Nonograms & Shikaku Logic Puzzles',
            'PATHLOCK (2P 9x9) & CROWNLOCK (4P 11x11) Tactical Barricade Games',
            'Private 6-Character Room Codes & Server-Verified Leaderboards'
          ],
          screenshot: `${SITE_URL}/og-image.png`
        }
      ]
    };
  }

  const graph = [
    orgNode,
    {
      '@type': meta?.schemaType === 'Article' ? 'Article' : 'WebPage',
      '@id': `${meta.canonical}#webpage`,
      url: meta.canonical,
      name: meta.title,
      description: meta.description,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      publisher: { '@id': `${SITE_URL}/#organization` },
      ...(meta?.schemaType === 'Article'
        ? {
            headline: meta.h1 || meta.title,
            datePublished: '2026-12-01',
            dateModified: '2026-12-11',
            author: { '@id': `${SITE_URL}/#organization` }
          }
        : {})
    }
  ];

  if (meta?.breadcrumb) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${meta.canonical}#breadcrumbs`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Omni Arena',
          item: `${SITE_URL}/`
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: meta.breadcrumb,
          item: meta.canonical
        }
      ]
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph
  };
}

# Same Floor

**The cheapest elevator is a room swap.**

A student breaks a leg, or uses a wheelchair. The school has three floors and no elevator. Too often the answer is to carry the student up, or to leave them downstairs with a worksheet.

There is another way: bring the whole class down. But every room downstairs is taken, so somebody has to give theirs up, and they need a room too. Same Floor takes the school's timetable and finds the **fewest room changes** that do it, proves that fewer is impossible, and tells every class where to go.

**[Open it](https://asthhh.github.io/same-floor/)**. It starts with a made-up school, so there is something to press right away.

| Before: one student stays at the stairs | After: 9B has its algebra downstairs |
| --- | --- |
| ![The model of the school with class 9B on the third floor and one figure alone in the hall](docs/left-behind.png) | ![The same school with 9B on the ground floor and two other classes in new rooms](docs/down.png) |

## The problem

- About a third of New York City's public schools are fully accessible ([Advocates for Children, 2026](https://advocatesforchildren.org/policy-resource/arise-calls-for-increased-investments-in-school-accessibility-2026/)).
- In Kazakhstan, Human Rights Watch met students who were carried up the stairs, or pulled themselves up by the railing, because their school had no elevator ([2019](https://www.hrw.org/ru/report/2019/03/14/327863)).
- An elevator takes money and years. A room swap takes a morning, if somebody can work it out. In the United States the rules for public schools name moving a service to an accessible place as one way to comply ([28 CFR 35.150](https://www.law.cornell.edu/cfr/text/28/35.150); this is not legal advice).

Working it out by hand is hard: a week has some 35 hours, each with its own puzzle of labs, class sizes and teachers.

## What it does

- **Brings a class down.** Pick a class or a teacher and what they can manage: no stairs at all, or one climb a day (then it picks the best floor for each day).
- **Says why it can't be fewer.** For every hour there is a short table: each room that would do, who is in it, and where they could go. It can be checked with a finger on the timetable.
- **Takes no for an answer.** "Don't move 5B", "leave this lesson here", "room 104 is closed", "hold it without the lab this once": the plan is made again around it.
- **Tells everybody.** A link, a code or a sheet for each class and teacher, and a sign for every door. The lists never say for whom the rooms were changed.
- **Asks before it happens.** The same question for every class in the school, and which single change to the building would help the most: which lab to trade with which room, or which floor to make reachable.
- **Reads your timetable.** Paste the one from the wall or a list of lessons, or open a CSV, an FET export or an aSc TimeTables XML file.
- **Keeps it at home.** No server, no account. The page isn't allowed to send anything anywhere, and it works offline. English, Russian and Kazakh.

![The list of changes, with the reasons for one hour opened](docs/changes.png)

## How the search works

For one hour of the week, `src/core/search.ts` puts a lesson that has to move into a room it may use. If somebody is in there, they have to move too, and so on, until nobody is left without a room. The search is allowed exactly *k* changes. It starts with the smallest *k* that could work and goes up by one. The first *k* that works is the smallest number there is, and the failed tries before it are the proof.

- **Hours are separate puzzles.** A change on Monday morning doesn't touch Tuesday, so the smallest number for the week is the sum over its hours. A double lesson ties its two hours into one puzzle.
- **It gives up early where it can.** The lesson with the fewest empty rooms goes first. The last step isn't tried room by room: a matching tells whether everybody still waiting can have an empty room. The same matching, asked before the search, tells whether an hour can be solved at all; if it can't, as many lessons as possible come down.
- **Among the smallest plans it disturbs the fewest classes.** Every hour gives a list of groups of classes that could move. The program looks for the smallest set of classes that is enough for all hours: nobody, then one class, then two. That is a hitting set problem, solved by the same trick.
- **Then it picks the plan that is easiest to follow**: the same rooms every day, clean swaps, few floors.
- **A plan is checked by code that doesn't trust it.** `src/core/check.ts` knows nothing about the search. It goes through the finished plan and looks for clashes, wrong rooms and broken promises.

```mermaid
flowchart LR
  T[Timetable: pasted, CSV, FET, aSc] --> R[read/ understands it] --> S[(School: rooms, floors, lessons)]
  S --> W[worker: core/search, core/week]
  Y[Your wishes] --> W
  W --> C[core/check]
  C --> B[model/ the building]
  C --> L[Changes and their reasons]
  C --> N[Links, codes, door signs]
```

## How it was checked

| Check | Result |
| --- | --- |
| 400 tiny random schools against brute force, which tries every arrangement | the same number every time |
| 300 bigger random schools against [HiGHS](https://highs.dev/), an independent optimiser | the same number every time |
| Every plan in the tests goes through `check.ts` | no clashes |
| The timetable written out and read back in, from the wall, as a list, with mistakes in it | the same school |
| 14 walks through the built page in Chrome: planning, objections, import, links, printing, keyboard, a phone, no network; first on the built page, then on the live site | all pass |
| axe on six pages, WCAG 2.2 A and AA | nothing found |

Automatic checks find only part of the access problems. The page has not been tried by people who use a screen reader yet.

## Real schools

The planner was also run on 14 timetables for 12 real schools from the XHSTT research archive. The lessons, teachers and rooms are the schools' own; the timetables were put together by researchers' programs. For everybody in the files, one at a time: suppose this person can't take the stairs.

| School | Country | Rooms | People | Upstairs lessons that can come down | without moving anyone else | People with a whole week without stairs |
| --- | --- | --: | --: | --: | --: | --: |
| College | Finland | 34 | 31 | 100% | 100% | 100% |
| Secondary school | Finland | 25 | 14 | 100% | 80.6% | 100% |
| High school | Finland | 13 | 10 | 100% | 33.7% | 100% |
| BGHS 1998 | Australia | 45 | 14 | 94.5% | 35.3% | 66.7% |
| SAHS 1996 | Australia | 36 | 12 | 81.2% | 46% | 33.3% |
| TES 1999 | Australia | 26 | 13 | 98.7% | 76.5% | 94.9% |
| FalkonG 2012 | Denmark | 69 | 278 | 87.3% | 76.4% | 42.3% |
| HasserG 2012 | Denmark | 71 | 515 | 83.7% | 80% | 36.4% |
| VejenG 2009 | Denmark | 53 | 162 | 100% | 100% | 100% |
| Kottenpark 2003 | Netherlands | 41 | 104 | 97.9% | 93.5% | 91.3% |
| Kottenpark 2005 | Netherlands | 42 | 388 | 99.3% | 78.2% | 97.6% |
| Kottenpark 2009 | Netherlands | 53 | 45 | 91.2% | 74.5% | 29.6% |
| St Paul's | England | 67 | 54 | 100% | 100% | 100% |
| Westside High School 2009 | USA | 108 | 124 | 100% | 90.9% | 100% |

All in all 91.9% of the upstairs lessons can come down, 83.8% without moving anyone else, and 67.9% of the people get a whole week without stairs. Every answer is proven to be the smallest.

What to keep in mind: the archive says which floor a room is on only in the three Finnish schools, where the number on the door shows it. For the others the rooms were dealt out to three floors, six times over, and the table shows the average. The archive has no class sizes either. The numbers are in [`docs/real-schools.json`](docs/real-schools.json) and can be made again with `npm run real -- <folder with the archive>`.

## Run it

You need Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # the search against its referees, reading timetables
npm run build      # the page, in dist/
npm run preview    # serves dist/ on http://localhost:4173
npm run e2e        # in a second window: walks through the built page in your Chrome
```

There are no keys and nothing to set up. `dist/` works from any folder of any web server.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/core` | The school, the search, the reasons, what to fix first, the check, the links. No browser, no libraries. |
| `src/read` | Understands timetables: the grid from the wall, lists, FET, aSc. |
| `src/model` | The building in 3D (three.js). It only shows, it doesn't plan. |
| `src/ui`, `src/words` | The page (React) and everything it says, in three languages. |
| `src/data/sample.json` | School 21, made up by `tools/make-school.ts`. |
| `test`, `e2e` | The referees and the walks through the page. |
| `tools` | The made-up school, the real schools, the cover picture. |

## What it doesn't know

- Whether a room is really step-free. Thresholds, doors and toilets have to be checked on foot.
- What teachers keep in their rooms. Ask before you move them.
- It changes rooms, never the hour of a lesson.
- The aSc reader was written from the format's description and tried on a file made for the test, not on one from a school.
- The words in Kazakh have not been read by a teacher yet.

## Credits

- [XHSTT](https://www.utwente.nl/en/eemcs/dmmp/hstt/): Gerhard Post, Jeffrey Kingston and the people who gave their schools' data. The archive is not included here.
- [three.js](https://threejs.org/), [React](https://react.dev/), [uqr](https://github.com/unjs/uqr), [Vite](https://vite.dev/), [Vitest](https://vitest.dev/), [HiGHS](https://highs.dev/) (tests only), [axe-core](https://github.com/dequelabs/axe-core) (tests only).
- Fonts: [Golos Text](https://fonts.google.com/specimen/Golos+Text) and [Oswald](https://fonts.google.com/specimen/Oswald), SIL Open Font License.

[MIT](LICENSE), Asadulla Yarulin, 2026

# Scoring rules

These are the rules from your original `Personal_Tracker.html`, ported line for line into
`packages/shared/src/scoring.ts`. A test (`packages/shared/test/scoring.test.ts`) runs both the old code
(copied verbatim into `test/legacy-reference.js`) and the new code on 5,000 random days and checks that
every number matches. Two rules are newer than the original, both marked below: a block without a clock time
is never late, and one missed day a week doesn't end a streak.

## Items

A day's **items** are its time blocks plus the tasks that score on that day.

| Item  | Status      | Credit it earns                                                                   |
| ----- | ----------- | --------------------------------------------------------------------------------- |
| Block | **Done**    | 1 (less if you started late and the lateness ate into it, see below)              |
| Block | **Partly**  | actual ÷ planned minutes, between 0 and 1; 0.5 if you didn't enter actual minutes |
| Block | **Missed**  | 0, and it counts as a miss                                                        |
| Block | not set yet | 0                                                                                 |
| Task  | done        | 1                                                                                 |
| Task  | missed      | 0, and it counts as a miss                                                        |
| Task  | open        | 0                                                                                 |

## The day score

```
score = max(0, round( (credit − 0.5 × misses) ÷ items × 100 ))
```

- Every miss costs an extra half point on top of earning nothing. Missing something is worse than not
  getting to it yet.
- Open items still count in the total, so a half-finished day shows a low score until you finish it.
- A day with no items has **no score** (shown as "–"), which is different from 0%.

### Worked example

Blocks: Study 60 min **done**, Gym 60 min **partly** (45 actual), Call 30 min **missed**, Reading 60 min not set.
Tasks due today: one **done**, one open.

- credit = 1 + 45/60 + 0 + 0 + 1 + 0 = **2.75**
- misses = **1**, items = **6**
- score = (2.75 − 0.5) ÷ 6 = 0.375 → **38%**

## Which day a task belongs to

A task scores on its **due date**. If you mark it **missed**, it moves to the day you marked it
(`missedOn`), so an old forgotten task hurts the day you admit it, not a day in the past.
A task with no due date doesn't score anywhere until you give it one or mark it missed.

## Timing: start, late, saved and lost minutes

The Today page lays blocks out one after another from your **day start** (default 06:00):

- A block starts where the previous one ended, unless it has a **fixed start** (then it starts at that
  clock time; a fixed time much earlier than the previous block, like 06:30 after 23:00, means tomorrow).
- Its length is the **actual** minutes if you entered them, otherwise the planned minutes. So typing real
  minutes moves every later block.
- Pressing the lock records the real start time. If the block has a fixed start and you begin after it, you
  are **late**. A block without a clock time is never late: it is done whenever its turn comes. (The original
  tracker also counted those as late, measured from the end of the block before.)

Then for each block:

- **Saved** (done blocks only): planned − actual − late minutes that ate into it. Negative means you ran over.
- **Lost**: missed → all planned minutes; partly → the shortfall (planned − actual, or half if no actual);
  done → late minutes that ate into it.
- **Late penalty on credit**: if a done block lost minutes to lateness, its credit is
  (planned − lost) ÷ planned. Example: planned 60, started 15 minutes late, finished in 50 →
  10 late minutes ate into it → credit 50/60 = 0.83, day score 83% if it's the only block.

These timing numbers feed the readout cards on Today (time saved, time lost, free gaps).

## Week, month and other periods

Not an average of daily percentages. All credit, misses and items in the period are added up and the same
formula is applied once (`periodScore()`). A busy day therefore weighs more than a light one. A period with
nothing planned scores 0.

## Streaks

- A day **counts** when its score is at least your **streak line** (`streakAt`, default 60%).
- Your **current streak** is the number of counting days in a row up to today. Today only adds to it once
  it reaches the line, so the streak isn't shown as broken at 9 AM.
- **One free day a week.** One missed day (under the line, or nothing planned) in any 7 days doesn't end the
  streak. It isn't counted either: 5 good days, one missed, 2 good days is a streak of 7. A second missed day
  within 7 days of the first cuts the streak back to the days since the first one, so two in a row end it.
  This is newer than the original tracker, where every missed day ended the streak. To go back to that rule,
  set `STREAK_FREE_DAY` to `false` in `packages/shared/src/scoring.ts`.
- **Best streak** is the longest run ever. It is stored on your account and never goes down.

## Qualifying for leaderboards (used from step 6)

A day only competes on leaderboards if it has at least 240 planned minutes **or** at least 5 items,
so a single 10-minute block can't score 100% and top the board.

## Where the official score is calculated

The browser calculates the score instantly while you edit, with the same function. The server recalculates
it from the database after every change (`recomputeDay()` in `apps/api/src/modules/scores/service.ts`)
and stores it in `DailyScore`. Only the server's number is used for stats, streaks and leaderboards, so
nobody can send a fake score.

# The seating solver, measured

`src/seating/solve.ts` (`@jfrusher/knotwork/seating`) seats a wedding in two stages: a packed start
(households whole, largest groups first), then random moves and swaps of single
guests, kept only when the whole plan scores higher. It is seeded, so the same
wedding gives the same plan.

`npm test -w suite -- benchmark` scores it on eight made-up weddings whose
households and tables do not tile neatly, and fails if plans get worse.

## Where the score comes from

Mean score over the eight weddings, two seeds each, on a 4-core cloud machine
(December 2026). Times vary by machine; scores do not.

| Plan | Score | Time a plan |
| --- | --- | --- |
| Packed start alone | 3793 | |
| Solver as it ships | 3815 | about 140 ms |
| Ten times the search | 3832 | about 1.4 s |

The packed start does most of the work. The search adds about 0.6%.

## Tried and rejected

The theory: the search moves one guest at a time, so it cannot move a household
of four without first breaking it, and gets stuck. On one test wedding, adding a
move that shifts a whole household (with simulated annealing) looked like a 6%
gain. Across eight weddings it was not.

| Change | Score | Time a plan |
| --- | --- | --- |
| Household moves | 3844 | about 200 ms |
| Simulated annealing | 3797 | about 160 ms |
| Both | 3822 | about 220 ms |
| Household moves, ten times the search | 3898 | about 1.7 s |

At the same search budget the best gain was 0.8% for 40% more time, which is not
worth the extra code. Ten times the search finds 2% more, so revisit this if the
solver ever runs somewhere a second or two does not matter.

The lesson kept: one test case is not a benchmark.

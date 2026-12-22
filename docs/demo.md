# prismantis

**Furious Five status:** Mantis cleared 3 dumplings in 6m 20s, kick power up 18% to 82 kicks/min. Notes in ~/jade-palace/training.md, scroll at https://github.com/NahumLitvin/prismantis

Type /kick to start; /srv/dojo/moves.md has the moves.

With `slackTeams` set, [the dojo thread](https://example.slack.com/archives/C0123456789/p1700000000000100) opens in the Slack app. With `namedFileLinks` on, [the scroll](file:///home/po/scroll.md) shows its name alone when `/home/po` is your home folder.

## Roster

| Mantis | Movie | Superpower | Size |
| :--- | :--- | :--- | ---: |
| Mantis | Kung Fu Panda | acupuncture kicks | 5cm |
| Mantis | Guardians of the Galaxy | empathy, awkward hugs | 168cm |
| mantis shrimp | real life | punches at 23 m/s | 10cm |

## Attachments

Long paths and checksums never split mid-word, so a column cannot shrink below them. When those minimum widths no longer fit the reply, `tableLayout` `auto` and `stacked` draw the table as one card per row, and `compact` keeps the columns at their longest word:

| Scroll | Checksum |
|:-------|:---------|
| ~/jade-palace/noodle-scrolls/scrolls/scroll-07-training-notes.md | 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 |
| /srv/dojo/moves.md | 2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae |

## Status matrix

When a table has a status column — the one whose cells are things like ✓, passed, failed or pending — `statusMatrix` `color` draws those cells in theme colors: green for a pass, red for a failure, amber for a warning, gray for a wait. `summary` adds a count line under the table and `group` reorders rows by status with a heavy rule where the status changes. The default `off` keeps tables as written:

| Suite | Cases | Result |
|:------|------:|:-------|
| Unit | 412 | ✓ |
| Propagation | 88 | failed |
| Smoke | 24 | pending |
| Regression | 130 | ✓ |

## Test report

When a table draws a run — a status column of things like ✓ or failed next to durations like 120 ms — `testMatrix` `report` adds a line under the table with how much of the run passed, a count of every other kind of result and the time all of it took. The line reuses the status colors and replaces the `statusMatrix` count line when both draw. The default `off` keeps tables as written:

| Check | Time | Result |
|:------|-----:|:-------|
| parse | 120 ms | ✓ |
| draw | 4 s | ✓ |
| scan | 130 ms | failed |
| typeset | 2.6 s | pending |

## Benchmarks

When a table compares benchmarks — a column of changes like -10% or +3% beside two columns of runs — `benchTable` draws each change in theme colors, green for an improvement and red for a regression; timings read as lower is better unless a header speaks of req/s, throughput or a score. `trend` also draws a sparkline of the runs under the table, each step colored by whether it improved. The default `off` keeps tables as written:

| Benchmark | Before | After | Change |
|:----------|-------:|------:|:-------|
| parse | 12.4 ms | 11.1 ms | -10% |
| layout | 19.6 ms | 22.4 ms | +14% |
| paint | 2.1 ms | 0.8 ms | -62% |

## Schema

When a table describes a database schema — a column of fields beside a column of types — `schemaTable` draws the type cells by their family: text types like varchar in the string color, numeric types like int in the number color, booleans in the emphasis color, time types like timestamp in the link color. `keys` draws the constraint cells — PK in the accent color, FK in the link color, unique and index cells in gray — and `full` does both. The default `off` keeps tables as written:

| Column | Type | Key | Default |
|:-------|:-----|:----|:--------|
| id | uuid | PK | |
| email | varchar(255) | UNIQUE | |
| org_id | bigint | FK → orgs.id | |
| created_at | timestamp | | now() |

## Comparison

When a table compares options — a column of scores beside a column of ranks — `compareTable` draws the rank cells as a medal: 1 in the accent color, 2 and 3 in the link color, the same pairing the schema table's PK and FK use. `pick` draws the score cell of the top score in the improvement green, the hue `benchTable` gives an improvement, and bolds it so it stands out even in a theme where that green is also the number color, and `full` does both. The default `off` keeps tables as written:

| Option | Score | Rank |
|:-------|------:|-----:|
| mantis | 9.2 | 1 |
| origami | 7.8 | 2 |
| noodle | 6.1 | 3 |
| tofu | 4.4 | 4 |

## API reference

When a table documents an API — a method column whose cells read like HTTP verbs — `apiTable` draws the method cells by what the verb does: reads like GET in the link color, writes like POST in the string color, DELETE in the removed color, other verbs in gray. `auth` draws the scheme cells of an auth column — Bearer, OAuth, API key, JWT — in the accent color, and `full` does both. The default `off` keeps tables as written:

| Method | Endpoint | Auth | Description |
|:-------|:---------|:-----|:------------|
| GET | /v1/scrolls | Bearer | List the scrolls |
| POST | /v1/scrolls | Bearer | Add a scroll |
| DELETE | /v1/scrolls/:id | API key | Remove a scroll |
| GET | /v1/health | none | Liveness check |

## Key-value

When a table lists configuration — a column of options beside columns of values, sources and defaults — `kvTable` draws the source cells by where it says the value comes from: env in the link color, config in the string color, default in gray. `overrides` draws the value cell in the accent color when the row's value differs from its default, and `full` does both. The default `off` keeps tables as written:

| Option | Value | Source | Default |
|:-------|:------|:-------|:--------|
| retries | 5 | env | 3 |
| format | json | config | json |
| timeout | 30s | default | 30s |
| token | abc123 | env | unset |

## Groups

When a table groups its rows — the first column whose cells repeat in runs, like a column of services or teams — `groupTable` draws each group once: `merge` labels the group in the accent color and blanks the repeats under it, `count` also adds the group's size to its label, and `full` also draws a heavy rule where one group ends and the next begins. A column of numbers never groups, and a table already grouped by status keeps its status grouping. The default `off` keeps tables as written:

| Service | Region | Requests | p99 |
|:--------|:-------|---------:|----:|
| api | us-east | 1.2M | 84 ms |
| api | us-west | 900k | 91 ms |
| worker | us-east | 2.4M | 120 ms |
| worker | us-west | 1.8M | 132 ms |
| cron | us-east | 96k | 40 ms |

## Heatmap

When a table holds a matrix of numbers — a column of requests beside a column of latencies, each number carrying the same suffix down its column — `heatTable` draws each number by where it sits between its column's lowest and highest: `color` puts the lowest in the table's text color, the next in the number color, the next in the accent color and the highest in the accent color and bold, and `bars` also adds one block glyph after each number, `▁`, `▄`, `▆` or `█` by the same four steps, so size reads without color. A column whose values are all equal stays as written, and a cell another table look already colored keeps that color. The default `off` keeps tables as written:

| Region | Requests | p99 |
|:-------|---------:|----:|
| us-east | 1200 | 84 ms |
| us-west | 900 | 91 ms |
| eu-west | 640 | 120 ms |
| ap-south | 480 | 132 ms |
| sa-east | 96 | 140 ms |

## Tree

When a table nests its rows — a column of areas beside a column of services and their tasks — `treeTable` draws each run of a repeated first column once, in the accent color, and the rows under it as branches: `branch` prefixes each row with `├─` or `└─`, the last row of the run taking the corner, and when the next column repeats too it merges the same way and carries one `│` per continuing parent before its branch, so three levels draw as a tree. `full` also draws a heavy rule where one top-level group ends and the next begins. A column of numbers never nests, a table already grouped by status keeps its status grouping, and stacked tables stay as they are. The default `off` keeps tables as written:

| Area | Service | Task |
|:-----|:--------|:-----|
| core | api | boot |
| core | api | sync |
| core | worker | draw |
| web | ui | paint |
| web | ui | route |

## Pivot

When a table holds metrics and periods — a column of names beside a header of quarters — `pivotTable` `transpose` draws it with rows and columns swapped, so the quarters read down the side and each metric has a column of its own, which fits a narrow terminal better than a long row. It adds no totals and no averages, so what you copy as markdown stays exactly what was written. The default `off` keeps tables as written:

| Metric | Q1 | Q2 |
|:-------|----:|----:|
| Revenue | 120 | 148 |
| Cost | 80 | 96 |
| Margin | 40 | 52 |

1. Wake up, stretch all 6 legs
2. Pray to the noodle gods
   - extra dumplings
   - no tofu

```mermaid
graph LR
  Po --> Noodles --> Training
  Training --> Mantis
  Training --> Tigress
```

```mermaid
sequenceDiagram
  Shrimp->>Crab: punch at 23 m/s
  Crab->>Shrimp: why
  Shrimp-->>Crab: I see 16 colors
```

```mermaid
xychart-beta
  title "Color receptors"
  x-axis [Dog, Human, Pigeon, Shrimp]
  bar [2, 3, 4, 16]
```

```mermaid
xychart-beta
  title "Mantis hug acceptance"
  x-axis [GotG2, IW, EG, GotG3]
  line [2, 4, 6, 9]
```

```mermaid
quadrantChart
  title Training plan
  x-axis Easy --> Hard
  y-axis Dull --> Fun
  quadrant-1 Boss fights
  quadrant-2 Warm-ups
  quadrant-3 Chores
  quadrant-4 Grind
  Dumplings: [0.15, 0.9]
  Kicks: [0.7, 0.75]
  Stairs: [0.8, 0.2]
```

```mermaid
mindmap
  root((Trip))
    Clothes
      Jacket
      Boots
    Food
      Snacks
      Water
    Gear[Night gear]
      Map
      Torch
```

```mermaid
journey
  title Morning run
  section Start
    Alarm: 1: Me
    Stretch: 3: Me
  section Run
    Park loop: 5: Me, Dog
    Hill: 2: Me
```

```mermaid
kanban
  todo[To pack]
    a[Tent poles]@{ assigned: 'Bo', priority: 'Very High' }
    b[Stove fuel]@{ ticket: CAMP-3 }
  doing[Packing]
    c[First aid kit]@{ assigned: 'Mei' }
  done[Packed]
```

```mermaid
gitGraph
  commit id: "draft" tag: "v0.1"
  branch edits
  commit id: "trim"
  branch art
  commit id: "cover"
  checkout edits
  commit id: "typos" type: HIGHLIGHT
  merge art
  checkout main
  merge edits id: "print" tag: "v1.0"
```

```mermaid
graph LR
  A[<i>Reply</i>] --> B[<b>Draw</b>]
```

```mermaid
flowchart TD
  Q[Queue] --> W1[Worker 1] & W2[Worker 2] & W3[Worker 3] & W4[Worker 4] & W5[Worker 5] & W6[Worker 6] & W7[Worker 7] & W8[Worker 8] & W9[Worker 9] & W10[Worker 10] & W11[Worker 11] & W12[Worker 12]
```

```figure
{dim:timeout at 10 s, handler books at 12 s, retry books again}
          {note:0 s}           {note:10 s}  {note:12 s}              {note:later}
          {accent:▏─────────────▏─────▏─────────────────▏}
Provider  {accent:██████████████}{warn:✗} timeout               {accent:█} retry
Handler   {ok:████████████████████} 200, nobody waits
Bookings  0                   {ok:1}                 {warn:2 twice}
```

```ts
const master = "Shifu" // wise, short
export function train(student: string, dumplings = 3) {
  return `${student} ate ${dumplings} dumplings`
}
```

```bash
kungfu train --student "Po" --master shifu --dumplings 3 && echo "skadoosh"
```

> [!TIP]
> If `inner peace` returns 404, try `snacks` first.

> Mantis wisdom: small bug, big kick.
>
> - stretch all **6** legs
> - then `kick`

<tldr>
Kick at ~/dojo/mat, then rest.
</tldr>

## עברית

**שלום חברים**, התוסף מצייר גם עברית עם מונחים באנגלית כמו `kubectl`, מספרים כמו 99.9% ו-250ms, וגם [קישור](https://github.com/NahumLitvin/prismantis).

- פרוסים ב-us-east ו-eu-west (שני אזורים)
- מחליפים ערכת נושא עם `/prismantis theme nord`

1. מתעוררים ומותחים את כל 6 הרגליים
2. מתפללים לאלי הנודלס

> עברית נקראת מימין לשמאל, גם בטרמינל בלי תמיכה בכיווניות

| לוחם | סרט | כוח על |
| :--- | :--- | :--- |
| מנטיס | קונג פו פנדה | בעיטות דיקור |
| שרימפ | מציאות | אגרוף ב-23 m/s |

```bash
ls -la # רשימת הקבצים
```

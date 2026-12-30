# click-counter.html: expected results

This page is the end-to-end acceptance test for the first sangre-js hookup in Sangre.

## Page

- `#inc` adds 1 to the count.
- `#plus10` has the attribute handler `onclick="addTen(event)"`, which adds 10.
- `#reset` sets the count to 0 and calls `preventDefault()`.
- `#panel` contains all three buttons and has a bubbling `click` listener that adds 1 to the total for every click inside it.
- `#count` and `#total` both start at `0`.

A click means `dispatch_event` on that button with `Event { kind: "click" }`, followed by `run_microtasks`. The page starts no timers, so no tasks are needed.

## Sequence

Page load, then inc x3, plus10 x1, inc x2, reset x1, inc x1.

| Step | Action | `#count` | `#total` | `default_prevented` |
| --- | --- | --- | --- | --- |
| 0 | page load | `0` | `0` | n/a |
| 1 | click `#inc` | `1` | `1` | false |
| 2 | click `#inc` | `2` | `2` | false |
| 3 | click `#inc` | `3` | `3` | false |
| 4 | click `#plus10` | `13` | `4` | false |
| 5 | click `#inc` | `14` | `5` | false |
| 6 | click `#inc` | `15` | `6` | false |
| 7 | click `#reset` | `0` | `7` | true |
| 8 | click `#inc` | `1` | `8` | false |

## Final state

After the full sequence, `#count` is `1` and `#total` is `8`.

No step throws an error, and `console` stays empty.

The values are the `textContent` of each span, compared as strings.

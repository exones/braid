# Keyboard and screen-reader check (0180/B)

`braid board --demo` with a temporary home, `?project=demo`, in a browser tab; keys sent as real key presses, the state read with page scripts.

| Step | Read | Result |
| --- | --- | --- |
| Focus the first Continue… button | its accessible name | "Continue…: ios-beta is held; choose how" |
| Press Enter | `role="dialog"`, its `aria-labelledby` text, `aria-describedby` present, focus inside | dialog, "Continue 0005 how?", yes, yes (on "Only 0005") |
| | the line's list | `ol` labelled "The line of ios-beta after the release" |
| Press Escape | dialog, focus | closed, back on "Continue…: ios-beta is held; choose how" |
| Focus the fold "1 held braid keeps a place · place 4" | `aria-expanded` | false |
| Press Enter | `aria-expanded`, the list `aria-controls` names, its rows and buttons | true, `ul` labelled "1 held braid keeps a place", 1 row, "Move 0038 up", "Move 0038 down" |

## 2026-12-11 10:24Z

Decided: A new reason `unreadable` for the card (marks tooltip, push tag) instead of reusing `action` (its tooltip says the PM asks) or `stalled`; the need has verb `for` and no time, so the push rule sends nothing. Items whose folder name or number/letter is bad get no card (no id to show); the Not ready note lists them.

## 2026-12-11 10:24Z

Fixed: the first gate run failed test/board.test.ts (a broken brief expected 0 cards) and then board-projects.test.ts (a rejected braids read was no longer swallowed): readInputs caught every error of the loader when braid check had a problem. With the lenient loader that catch only hid other errors, so it is removed; the tests now expect the Needs You card.

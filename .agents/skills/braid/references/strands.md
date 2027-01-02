# Strands

Read this only when your braid doesn't fit in one piece. You stay its owner; the skill and the commands stay the same, with the strand's id, `0012/A`.

```
SPLIT
  FOR EACH part:                       braid strand new <braid_id> "<short_title>"
  write the brief of the first one in full, of the others only the goal
  the plan needs the user's yes if your autonomy says so
  commit

ONE AFTER ANOTHER
  FOR EACH strand:
      braid take <strand_id>, complete its brief
      BUILD, REVIEW, VERDICT, DELIVER with <strand_id>        up to three reviews, as for a braid
      deliver merges it into the braid's branch; the user is asked only if your autonomy says so
      reread the rest of the plan: does it still fit? Change or drop what doesn't

THE WHOLE
  braid take <braid_id>, its folder now has all of them
  try the braid's own boxes with everything together
  braid request-review <braid_id>      the reviewer looks at what the strands do together, not at each again;
                                       up to three reviews, counted anew
  braid deliver <braid_id> --file <result_page_file>
```

**At the same time** only when two strands touch different files and neither needs the other's result. Build one yourself and start an agent for each other one: "Use the braid skill. Take <strand_id>. Bring your questions to me, not to the user." You deliver the whole.

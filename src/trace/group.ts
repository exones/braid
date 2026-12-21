// Linear grouping for the trace metrics: appending to a group's array in place. (`[...old, x]` copies the group on every call, so a group
// of n calls costs n² element copies: the Metrics page spent minutes in it on a range of one programme's worth of calls.)

/** Appends `value` to the array under `key`, creating it when absent; returns the array. */
export function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): V[] {
  const had = map.get(key);
  if (had !== undefined) {
    had.push(value);
    return had;
  }
  const made = [value];
  map.set(key, made);
  return made;
}

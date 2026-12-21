"""What can a two-sample comparison with n runs per side show at best?

With n runs of A and n of B and no real difference, every ordering of the 2n
values is equally likely (assumes independent, identically distributed runs).
The chance that the two sets do not overlap at all (every A below every B, or
every B below every A) is 2 / C(2n, n). That is also the smallest two-sided
p-value an exact Mann-Whitney test can reach with n per side.
"""
from math import comb

print("n_per_side  P(no overlap by chance) = min two-sided p")
for n in (2, 3, 4, 5, 6, 8, 10):
    print(f"{n:>10}  {2 / comb(2 * n, n):.5f}")

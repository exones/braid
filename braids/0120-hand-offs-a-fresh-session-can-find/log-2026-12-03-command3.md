## 2026-12-03 20:20Z

Found: braid next 0119 and 0104 took 28 s and 30 s here, no hang. Per phase: GitHub 11.0 s, T3 4.8 s (parallel), branches 4.3 s, signals 0.55 s. Each gh/t3 call is capped at 30 s but T3 makes several, so its total was unbounded; added a 60 s limit on that read (inferred as the hang source).

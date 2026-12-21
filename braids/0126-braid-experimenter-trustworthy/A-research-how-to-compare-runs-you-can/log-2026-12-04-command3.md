## 2026-12-04 14:32Z

Fixed: Web fetches of the core papers (Kalibera and Jones 2013 and 2020, Georges 2007, Mytkowicz 2009, Laaber 2019, Duplyakin 2023, Hoefler 2015) came back as undecoded PDF bytes, so the fetch agents could quote nothing from them. The fetcher saves the raw PDF; pdftotext (MinGW, in Git Bash) extracts it in reading order (without -layout, which interleaves the two columns). All seven papers were then read by section and quoted from the extracted text.

## 2026-12-04 14:32Z

Tried: Sources set aside: ACM artifact badging page (HTTP 403), the BenchmarkDotNet statistical-test page (404), Abedi and Brecht ICPE 2017 on RMIT (no accessible copy found; used only through Duplyakin 2023 and Laaber 2019, which describe it), the JVM MaxRAMPercentage and cgroup v2 memory.peak text (only a model summary came back, not verbatim), and datafold data-diff (archived, README has no usage text).

## 2026-12-04 14:32Z

Measured: What 3 to 10 runs per side can show at all: python -I run/small-n.py (exact combinatorics, Python 3.11.9). With no real difference, the chance that A and B do not overlap at all is 0.333 at 2 runs per side, 0.100 at 3, 0.029 at 4, 0.008 at 5. So with 3 runs per side even a clean separation is not evidence at the 5% level; 5 per side is the smallest count where a clean separation means something. Output in run/small-n.out.txt.

## 2026-12-04 14:32Z

Found: The literature splits the six user rules mostly into sharpenings, not contradictions. The one real tension is the quiet machine (L4): Laaber 2019 shows a noisy cloud machine still detects slowdowns of 10% or less when both variants run interleaved on the same instance in randomized order, so the rule becomes prefer a quiet machine, and where you cannot have one, interleave on the same machine and measure the A/A noise. The other strong addition is from Lakens 2017 and Kalibera 2020: no significant difference is not the same as same; a same verdict needs a bound set before the run.

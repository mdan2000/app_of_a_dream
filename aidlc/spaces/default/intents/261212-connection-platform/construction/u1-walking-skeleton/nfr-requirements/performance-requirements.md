# Performance Requirements — u1-walking-skeleton

**Builds on:** `functional-spec.md` and `rules.md` (`construction/u1-walking-skeleton/functional-design/`), NFR1-NFR2 and NFR7 in `inception/requirements-analysis/requirements.md`, and contract C9 (LlmPort) in `inception/contract-design/contract-summary.md`.

| ID | Requirement | Check |
|---|---|---|
| NFR2.1 | `LlmPort.complete` times out after 20 s by default and throws `LlmTimeout`, which the callers turn into the retryable chat error. | Unit test with a fake slow model |
| NFR7.1 | S1 and the screen shells load in under 3 s on a warm instance over a normal mobile connection. | Playwright smoke test measures page load |
| NFR10.4 | Cold start after the free tier has slept: the first request is allowed up to 15 s; a warm-up request is run before the demo. | Manual checklist before the demo |
| NFR1.1 | Matching speed (60 s over 114 people) is not U1's target; the skeleton's naive stub handles at most 5 people. | N/A here; owned by U3 |

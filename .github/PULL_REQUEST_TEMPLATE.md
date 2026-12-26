## Summary
Briefly describe what this PR changes and why.

Related issue: closes #

## Verification
- [ ] `node --test "tests/*.test.mjs"` passes locally
- [ ] Added or updated regression tests in `tests/pantryguard.test.mjs` for behavior changes
- [ ] Preserves deterministic zero-DOM screening and conservative safety verdicts
- [ ] Preserves `sly_data` PII isolation and `scanOutboundForPii()` checks
- [ ] Does not interpolate untrusted product/recall data into `innerHTML`
- [ ] Leaves vendored `runtime/` files untouched (unless dedicated runtime upgrade)

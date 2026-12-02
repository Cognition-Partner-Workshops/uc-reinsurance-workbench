# RCA: declining a quoted submission returns HTTP 500

| | |
|---|---|
| Severity | P1 (post-production) |
| Component | `Reinsurance.Services.Submissions.SubmissionService.Transition` |
| Endpoint | `POST /api/submissions/{id}/transition` with `{"status":4}` (Declined) |
| Status | Fixed |

## Summary

Underwriters could not decline a Quoted submission that had never been priced.
The API returned HTTP 500 and the submission stayed Quoted. The decline path
asked the database for the latest pricing date with a non-nullable `Max`, which
fails when there are no pricing rows.

## Timeline

| When | Event |
|---|---|
| 2026-09-11 | Commit `ef0ecfab6` ("feat: add deterministic incident fixtures") adds the decline note that appends the last quote date, using `.Max(x => x.CalculatedOn)`. |
| 2026-12-02 | User report: "Declining a quoted submission shows an error and it stays Quoted." Raised as P1. |
| 2026-12-02 | Reproduced against the Docker stack, in the UI (`/submissions/6`, Transition → Declined) and with `POST /api/submissions/6/transition {"status":4}`: HTTP 500, submission still Quoted. |
| 2026-12-02 | Root cause found, regression test added and shown failing, fix applied, unit suite and browser flow green. |

## Impact

- Any Quoted submission whose treaty layers have no `PricingResult` rows could
  not be declined. In the seeded data this is `SUB-2026-0006` (Sakura General).
- Users saw the raw EF error in the workflow card: "The cast to value type
  'System.DateTime' failed because the materialized value is null…".
- No data corruption: the exception was thrown before `entity.Status` changed
  and before `_repository.Update`, so nothing was written. The submission stayed
  Quoted, and declines had to wait for a fix.
- Bind and Withdraw were not affected.

## Root cause

`src/Reinsurance.Services/Submissions/SubmissionService.cs:102-104` (before the fix):

```csharp
var lastQuotedOn = _pricingResults.Table
    .Where(x => layerIds.Contains(x.TreatyLayerId))
    .Max(x => x.CalculatedOn);   // line 104
```

`CalculatedOn` is a non-nullable `DateTime`. On an empty set, SQL `MAX` returns
`NULL`, and EF6 cannot cast `NULL` to `DateTime`, so it throws
`InvalidOperationException`. LINQ-to-Objects throws the same exception type
("Sequence contains no elements"). A Quoted submission does not always have
pricing results: `SUB-2026-0006` was quoted without a stored pricing run.
The global exception filter turned the exception into HTTP 500.

## Fix

- Query a nullable maximum, `.Max(x => (DateTime?)x.CalculatedOn)`, so an empty
  set gives `null` instead of throwing.
- When there is no pricing, the decline note says `no quote on file`. Otherwise
  it keeps `last quote yyyy-MM-dd`.

## Verification

- `src/Reinsurance.Tests/Incidents/DeclineTransitionIncidentTests.cs`:
  the planted test that asserted the throw is now
  `DecliningQuotedSubmissionWithoutPricingTransitionsToDeclined`. It failed on
  the unfixed code with `InvalidOperationException: Sequence contains no
  elements` and passes after the fix. `DecliningQuotedSubmissionWithPricingRecordsLastQuoteDate`
  checks that the latest date for the submission's own layers is used.
- Unit suite (`TestCategory != Integration`): 33/33 passing.
- Browser: Transition → Declined on `SUB-2026-0006` returns 200, the status pill
  shows Declined and the note reads "Declined 2026-12-02; no quote on file."

## Prevention

- Use nullable aggregates (`Max`/`Min`/`Average` cast to `T?`) or `DefaultIfEmpty`
  whenever the source set can be empty, and check for a missing value.
- Test every workflow transition with a submission that has no optional child
  data (no pricing, no layers, no treaties), not only fully seeded cases.
- Write audit notes like this one so they cannot block the state change they
  describe.
- Keep regression tests asserting correct behaviour. Planted tests that pin a
  failure (`Assert.Throws`) should be turned around when the incident is fixed.

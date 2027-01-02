# ADR-0044 Ids are the session's random name and a count

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |
| Source | Owner's answer of 1 January 2027; [D010](../designs/D010-document-model.md) decision 2 |

## Context

[ADR-0031](0031-definitions-and-instances-that-nest.md) gave every record and version label 20 random characters.
Random characters do not compress.
In a saved record of 20,000 placed objects they are more than half of the bytes: 0.88 MB, against 0.38 to 0.43 MB with names and counts ([measured](../reviews/2026-12/measurements.md)).
The kernel already names its faces and edges by a session's name and a count.
The owner answered the proposal to do the same for records: "The paint and short id recommendations seem reasonable."

## Decision

- **D1.** At each start the core gets a random name of 12 characters: a letter `a` to `y`, then 11 lowercase letters or digits. It is also the kernel's writer name, which begins every entity id.
- **D2.** Each record and version label gets that name, a hyphen and a count in base 36.
- **D3.** The document's own id is 20 random characters (100 bits).
- **D4.** No reader takes an id apart. Ids in existing files stay valid.

This record supersedes D7 of ADR-0031.

## Consequences

- People and sessions still need not agree on ids. Among 10,000 sessions, two share a name with a chance of about 1 in 65 billion.
- Ids show which objects were made in one session, and in which order. The kernel's ids already did.
- Each loaded kernel needs a name of its own. Two cores on one kernel share its name and its count.
- A test that supplies the name gets the same ids in every run.

## Rejected alternatives

- **A random id for each record.** Larger files, for independence that the name already gives.
- **Shorter random ids.** 10 characters would clash once in a while in large, old documents.
- **A count for each document.** Two sessions would have to agree on it.
- **A clock and a counter.** Files would hold clock time.

## In the code

- Not yet built: D010-2, Phase 1. Until then `newId` in `src/app.js` uses the clock.

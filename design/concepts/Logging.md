# Logging

## Purpose

Record an append-only audit trail of household actions with timestamps and optional affected subjects, so members stay accountable and are notified when another member acts on their behalf.

## Principle

Alice adjusts Bob's share on a communal item, and the application records an entry with actor `alice`, target `bob`, action `"adjust_stake"`, detail, and the flow timestamp. `_listRecent` includes the entry newest-first, and `_forTarget` for `bob` surfaces it because `actor` (`alice`) differs from `target` (`bob`).

## Types

```types
external Actor
  The household member who performed the action.
external Subject
  An optional member affected by the action.
```

## State

```state
a seq of Entries with
  an actor Actor
  an action String
  a detail String
  an optional target Subject
  an occurredAt DateTime
```

## Actions

```actions
record(actor: Actor, action: String, detail: String, occurredAt: DateTime, target?: Subject) : returns (entry: Entry)
  where action is blank or detail is blank
  then
    refuses INVALID_LOG_ENTRY "Log action and detail must not be blank."
  where action and detail are non-blank
  then
    append a new Entry with actor, action, detail, occurredAt, and optional target
    returns entry
```

## Queries

```queries
_listRecent(limit?: Number) : many (entry: Entry, actor: Actor, action: String, detail: String, target: Subject | null, occurredAt: DateTime)
  answers recent Entries ordered deterministically newest-first (by occurredAt descending, then insertion order descending), bounded by limit if provided

_listInRange(startTime?: DateTime, endTime?: DateTime, limit?: Number) : many (entry: Entry, actor: Actor, action: String, detail: String, target: Subject | null, occurredAt: DateTime)
  answers Entries whose occurredAt is within [startTime, endTime] inclusive (unbounded on either side when omitted), ordered deterministically newest-first (by occurredAt descending, then insertion order descending), bounded by limit if provided (no rows when startTime is after endTime)

_forTarget(target: Subject) : many (entry: Entry, actor: Actor, action: String, detail: String, occurredAt: DateTime)
  answers Entries whose target equals target and whose actor differs from target, ordered deterministically newest-first
```

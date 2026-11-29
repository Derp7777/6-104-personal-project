# Sessioning

## Purpose

Maintain short-lived opaque sessions for an external subject, so authenticated access can expire or be ended without changing that subject's identity.

## Principle

Alice starts a session for subject `alice`. While the session has not expired, `_active` returns `alice` and `current` resolves the session to `alice`. Calling `end` invalidates the session so subsequent `current` calls are refused. Invented or expired sessions are refused with `UNKNOWN_SESSION` and return no row from `_active`.

## Types

```types
external Subject
  The external identity represented by a session.
```

## State

```state
a set of Sessions with
  a subject Subject
  an expiresAt DateTime
```

## Actions

```actions
start(subject: Subject, now: DateTime) : returns (session: Session, expiresAt: DateTime)
  where true
  then
    delete expired sessions relative to now
    add a new opaque Session for subject with expiresAt after now
    returns session, expiresAt

current(session: Session, now: DateTime) : returns (subject: Subject)
  where session is unknown, ended, or expired at now
  then
    delete the session if expired
    refuses UNKNOWN_SESSION "This session is not active."
  where session is active at now
  then
    bind subject to the Session's subject
    returns subject

end(session: Session, now: DateTime) : returns (ended: Flag)
  where session is unknown, ended, or expired at now
  then
    delete the session if expired
    refuses UNKNOWN_SESSION "This session is not active."
  where session is active at now
  then
    delete session
    set ended to true
    returns ended
```

## Queries

```queries
_active(session: Session, now: DateTime) : optional (subject: Subject, expiresAt: DateTime)
  answers no row for an unknown, ended, or expired Session without mutating state
```

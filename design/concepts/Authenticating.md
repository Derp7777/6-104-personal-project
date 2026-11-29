# Authenticating

## Purpose

Establish an account identity from a username and password and control whether that account is active, so an unverified identity claim cannot act as proof of identity.

## Principle

Alice registers the first account with username `alice` and a valid password, receiving account `alice`. `_hasAny` now reports true, `_registered` reports `alice` as registered, and a second registration for `alice` is refused. Authenticating `alice` with an incorrect password is refused, while the correct password returns `alice`. If `alice` is deactivated, authentication is refused until `alice` is reactivated.

## Types

```types
opaque Secret
  A salted password verifier whose cryptographic representation belongs to the implementation.
```

## State

```state
a set of Accounts with
  a unique username String
  a salt String
  a passwordVerifier Secret
  an active Flag
```

## Actions

```actions
register(username: String, password: String) : returns (account: Account)
  where username is not 3 to 32 letters, digits, underscores, or hyphens
  then
    refuses INVALID_USERNAME "Username must be 3 to 32 letters, numbers, underscores, or hyphens."
  where password is shorter than 8 characters or longer than 128 characters
  then
    refuses WEAK_PASSWORD "Password must be 8 to 128 characters."
  where username is already registered
  then
    refuses USERNAME_TAKEN "That username is already registered."
  where username and password are accepted
  then
    add a new active Account with username, a fresh random salt, and passwordVerifier derived from password and salt
    bind account to that Account
    returns account

authenticate(username: String, password: String) : returns (account: Account)
  where username is unknown or password does not verify
  then
    refuses INVALID_CREDENTIALS "Invalid username or password."
  where account exists and active is false
  then
    refuses ACCOUNT_INACTIVE "This account has been deactivated."
  where password verifies and active is true
  then
    bind account to the verified Account
    returns account

deactivate(account: Account) : returns (account: Account)
  where account is unknown
  then
    refuses ACCOUNT_NOT_FOUND "Account does not exist."
  where account is already inactive
  then
    refuses ALREADY_INACTIVE "Account is already inactive."
  where account is active
  then
    set active to false
    returns account

reactivate(account: Account) : returns (account: Account)
  where account is unknown
  then
    refuses ACCOUNT_NOT_FOUND "Account does not exist."
  where account is already active
  then
    refuses ALREADY_ACTIVE "Account is already active."
  where account is inactive
  then
    set active to true
    returns account
```

## Queries

```queries
_registered(username: String) : one (registered: Flag)
  answers true if an Account with username exists, otherwise false

_hasAny() : one (hasAny: Flag)
  answers true if at least one Account exists, otherwise false

_get(account: Account) : optional (username: String, active: Flag)
  answers no row for an unknown Account

_listActive() : many (account: Account, username: String)
  answers active Accounts ordered deterministically by username ascending, or no rows when none are active
```

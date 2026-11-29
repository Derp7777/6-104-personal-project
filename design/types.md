# Communal Item Tracker Application Types

All concepts share `Authenticating.Account` identities for household members and `ItemTracking.Item` identities for tracked communal items.

```types
```

```instances
instantiate Authenticating

instantiate Sessioning with
  Subject is Authenticating.Account

instantiate ItemTracking

instantiate StakePaying with
  Item is ItemTracking.Item
  Member is Authenticating.Account

instantiate Logging with
  Actor is Authenticating.Account
  Subject is Authenticating.Account
```

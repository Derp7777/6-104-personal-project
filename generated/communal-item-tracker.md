<!-- Generated from the Communal Item Tracker assembly. Do not edit. -->
<!-- Manifest producer: @mit-sdg/sync-engine@1.2.0; concept specification: sync-engine.concept-specification@1; renderer: @mit-sdg/sync-engine@1.2.0. -->

# Communal Item Tracker — assembled read-back

_Assembled by sync-engine from registered concepts and composition. Edit the concept_
_specifications and composition source, then regenerate this file._

## Concepts

### Authenticating

Defined in [Authenticating](../design/concepts/Authenticating.md), line 1.

#### Actions

- `register(username: String, password: String) : returns (account: Account)`
  - Refuses `INVALID_USERNAME`: Username must be 3 to 32 letters, numbers, underscores, or hyphens.
  - Refuses `WEAK_PASSWORD`: Password must be 8 to 128 characters.
  - Refuses `USERNAME_TAKEN`: That username is already registered.
- `authenticate(username: String, password: String) : returns (account: Account)`
  - Refuses `INVALID_CREDENTIALS`: Invalid username or password.
  - Refuses `ACCOUNT_INACTIVE`: This account has been deactivated.
- `deactivate(account: Account) : returns (account: Account)`
  - Refuses `ACCOUNT_NOT_FOUND`: Account does not exist.
  - Refuses `ALREADY_INACTIVE`: Account is already inactive.
- `reactivate(account: Account) : returns (account: Account)`
  - Refuses `ACCOUNT_NOT_FOUND`: Account does not exist.
  - Refuses `ALREADY_ACTIVE`: Account is already active.

#### Queries

- `_registered(username: String) : one (registered: Flag)`
- `_hasAny() : one (hasAny: Flag)`
- `_get(account: Account) : optional (username: String, active: Flag)`
- `_listActive() : many (account: Account, username: String)`

#### Instances

- `Authenticating` — instance of `Authenticating` — [Communal Item Tracker Application Types](../design/types.md), line 9.

### ItemTracking

Defined in [ItemTracking](../design/concepts/ItemTracking.md), line 1.

#### Actions

- `register(name: String) : returns (item: Item)`
  - Refuses `INVALID_ITEM_NAME`: Item name must not be blank.
- `rename(item: Item, name: String) : returns (item: Item)`
  - Refuses `ITEM_NOT_FOUND`: Item does not exist.
  - Refuses `INVALID_ITEM_NAME`: Item name must not be blank.
- `setAttribute(item: Item, key: String, value: String) : returns (item: Item)`
  - Refuses `ITEM_NOT_FOUND`: Item does not exist.
  - Refuses `INVALID_ATTRIBUTE_KEY`: Attribute key must not be blank.
- `removeAttribute(item: Item, key: String) : returns (item: Item)`
  - Refuses `ITEM_NOT_FOUND`: Item does not exist.
  - Refuses `ATTRIBUTE_NOT_FOUND`: Attribute does not exist on this item.
- `remove(item: Item) : returns (item: Item)`
  - Refuses `ITEM_NOT_FOUND`: Item does not exist.

#### Queries

- `_get(item: Item) : optional (name: String)`
- `_listAll() : many (item: Item, name: String)`
- `_attributesFor(item: Item) : many (key: String, value: String)`

#### Instances

- `ItemTracking` — instance of `ItemTracking` — [Communal Item Tracker Application Types](../design/types.md), line 14.

### Logging

Defined in [Logging](../design/concepts/Logging.md), line 1.

#### Actions

- `record(actor: Actor, action: String, detail: String, occurredAt: DateTime, target?: Subject) : returns (entry: Entry)`
  - Refuses `INVALID_LOG_ENTRY`: Log action and detail must not be blank.

#### Queries

- `_listRecent(limit?: Number) : many (entry: Entry, actor: Actor, action: String, detail: String, target: Subject | null, occurredAt: DateTime)`
- `_listInRange(startTime?: DateTime, endTime?: DateTime, limit?: Number) : many (entry: Entry, actor: Actor, action: String, detail: String, target: Subject | null, occurredAt: DateTime)`
- `_forTarget(target: Subject) : many (entry: Entry, actor: Actor, action: String, detail: String, occurredAt: DateTime)`

#### Instances

- `Logging` — instance of `Logging` — [Communal Item Tracker Application Types](../design/types.md), line 20.
  - `Actor` is `Authenticating.Account` — [Communal Item Tracker Application Types](../design/types.md), line 21.
  - `Subject` is `Authenticating.Account` — [Communal Item Tracker Application Types](../design/types.md), line 22.

### Sessioning

Defined in [Sessioning](../design/concepts/Sessioning.md), line 1.

#### Actions

- `start(subject: Subject, now: DateTime) : returns (session: Session, expiresAt: DateTime)`
- `current(session: Session, now: DateTime) : returns (subject: Subject)`
  - Refuses `UNKNOWN_SESSION`: This session is not active.
- `end(session: Session, now: DateTime) : returns (ended: Flag)`
  - Refuses `UNKNOWN_SESSION`: This session is not active.

#### Queries

- `_active(session: Session, now: DateTime) : optional (subject: Subject, expiresAt: DateTime)`

#### Instances

- `Sessioning` — instance of `Sessioning` — [Communal Item Tracker Application Types](../design/types.md), line 11.
  - `Subject` is `Authenticating.Account` — [Communal Item Tracker Application Types](../design/types.md), line 12.

### StakePaying

Defined in [StakePaying](../design/concepts/StakePaying.md), line 1.

#### Actions

- `addMember(member: Member) : returns (member: Member)`
  - Refuses `MEMBER_EXISTS`: Member is already registered in StakePaying.
- `setMemberActive(member: Member, active: Flag) : returns (member: Member)`
  - Refuses `MEMBER_NOT_FOUND`: Member does not exist.
- `registerSplit(item: Item, costCents: Number, fronter?: Member) : returns (item: Item)`
  - Refuses `SPLIT_EXISTS`: A cost split already exists for this item.
  - Refuses `INVALID_COST`: Cost must be a non-negative integer in cents.
  - Refuses `NO_ACTIVE_MEMBERS`: At least one active member is required.
  - Refuses `INVALID_FRONTER`: A paid item requires an active member as fronter, and any provided fronter must exist.
- `duplicateSplit(sourceItem: Item, newItem: Item, costCents?: Number, fronter?: Member) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Source item split does not exist.
  - Refuses `SPLIT_EXISTS`: A cost split already exists for the new item.
  - Refuses `INVALID_COST`: Cost must be a non-negative integer in cents.
  - Refuses `NO_ACTIVE_MEMBERS`: At least one active member is required.
  - Refuses `INVALID_FRONTER`: A paid item requires an active member as fronter, and any provided fronter must exist.
- `setStake(item: Item, shares: ShareAllocations) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.
  - Refuses `ZERO_COST_ITEM`: Cannot adjust shares on a zero-cost item.
  - Refuses `INVALID_SHARES`: Shares must contain unique known members with percentages in [0, 100] summing to 100.
- `setStakeIndividual(item: Item, member: Member, percentage: Number, manual: Flag) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.
  - Refuses `ZERO_COST_ITEM`: Cannot adjust shares on a zero-cost item.
  - Refuses `MEMBER_NOT_FOUND`: Member does not exist.
  - Refuses `INVALID_SHARES`: Percentage must be between 0 and 100.
  - Refuses `INSUFFICIENT_FLEXIBLE_SHARES`: Not enough flexible shares remain to adjust automatically; use full override instead.
- `setStakeByCents(item: Item, shares: CentAllocations) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.
  - Refuses `ZERO_COST_ITEM`: Cannot adjust shares on a zero-cost item.
  - Refuses `INVALID_SHARES`: Cent allocations must contain unique known members with non-negative integer cents summing to the item cost.
- `setStakeIndividualByCents(item: Item, member: Member, cents: Number, manual: Flag) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.
  - Refuses `ZERO_COST_ITEM`: Cannot adjust shares on a zero-cost item.
  - Refuses `MEMBER_NOT_FOUND`: Member does not exist.
  - Refuses `INVALID_SHARES`: Cents must be an integer between 0 and the item cost.
  - Refuses `INSUFFICIENT_FLEXIBLE_SHARES`: Not enough flexible shares remain to adjust automatically; use full override instead.
- `updateCost(item: Item, costCents: Number, fronter?: Member) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.
  - Refuses `INVALID_COST`: Cost must be a non-negative integer in cents.
  - Refuses `INVALID_FRONTER`: A positive-cost item requires an active member as fronter, and any provided fronter must exist.
- `recordPayment(payer: Member, payee: Member, amountCents: Number) : returns ()`
  - Refuses `MEMBER_NOT_FOUND`: Payer or payee member does not exist.
  - Refuses `SELF_PAYMENT`: Payer and payee must be different members.
  - Refuses `INVALID_AMOUNT`: Payment amount must be a positive integer in cents.
- `removeSplit(item: Item, refund: Flag) : returns (item: Item)`
  - Refuses `SPLIT_NOT_FOUND`: Item cost split does not exist.

#### Queries

- `_getSplit(item: Item) : optional (costCents: Number, fronter: Member | null)`
- `_sharesFor(item: Item) : many (member: Member, percentage: Number, shareCents: Number, manual: Flag)`
- `_memberBalance(member: Member) : optional (netBalanceCents: Number, active: Flag)`
- `_listBalances() : many (member: Member, netBalanceCents: Number, active: Flag)`

#### Instances

- `StakePaying` — instance of `StakePaying` — [Communal Item Tracker Application Types](../design/types.md), line 16.
  - `Item` is `ItemTracking.Item` — [Communal Item Tracker Application Types](../design/types.md), line 17.
  - `Member` is `Authenticating.Account` — [Communal Item Tracker Application Types](../design/types.md), line 18.

## Computations

- `checkSameMember(actor: String, member: String) : SameMemberResult` — [Household](../design/compositions/Household.md), line 59.
- `formatAttributeLogDetail(verb: String, itemName: String, key: String, value: String) : String` — [Household](../design/compositions/Household.md), line 47.
- `formatItemLogDetail(verb: String, name: String, costCents: Number) : String` — [Household](../design/compositions/Household.md), line 45.
- `formatMemberStatusLogDetail(verb: String, member: String) : String` — [Household](../design/compositions/Household.md), line 57.
- `formatOverrideLogDetail(itemName: String) : String` — [Household](../design/compositions/Household.md), line 53.
- `formatPaymentLogDetail(payer: String, payee: String, amountCents: Number) : String` — [Household](../design/compositions/Household.md), line 55.
- `formatStakeCentsLogDetail(itemName: String, member: String, cents: Number) : String` — [Household](../design/compositions/Household.md), line 51.
- `formatStakePercentLogDetail(itemName: String, member: String, percentage: Number) : String` — [Household](../design/compositions/Household.md), line 49.
- `parseLogTimeRange(startTime: String, endTime: String) : LogTimeRange` — [Household](../design/compositions/Household.md), line 61.

## Formers

_Formers name result shapes evaluated when asked. The source former owns_
_the authored explanation; this section records the generated shape._

### activity feed for (member)

Authored path: `Household.Activity.ActivityFeed`.
- Covered by [Household](../design/compositions/Household.md), line 14.

```former
Former "activity feed for (member)" — inputs (member); bindings (entry, actor, action, detail, target, occurredAt, notifEntry, notifActor, notifAction, notifDetail, notifOccurredAt); promises exactly one record — forms:
  a record of
    entries: each Logging._listRecent (limit: 50) has (action, actor, detail, entry, occurredAt, target)
      form a record of
        action
        actor
        detail
        entry
        occurredAt
        target
    notifications: each Logging._forTarget (target: member) has (action: notifAction, actor: notifActor, detail: notifDetail, entry: notifEntry, occurredAt: notifOccurredAt)
      form a record of
        action: notifAction
        actor: notifActor
        detail: notifDetail
        entry: notifEntry
        occurredAt: notifOccurredAt
```

### filtered activity feed for (member)

Authored path: `Household.Activity.FilteredActivityFeed`.
- Covered by [Household](../design/compositions/Household.md), line 14.

```former
Former "filtered activity feed for (member)" — inputs (member, startTime, endTime); bindings (entry, actor, action, detail, target, occurredAt, notifEntry, notifActor, notifAction, notifDetail, notifOccurredAt); promises exactly one record — forms:
  a record of
    entries: each Logging._listInRange (endTime, limit: 200, startTime) has (action, actor, detail, entry, occurredAt, target)
      form a record of
        action
        actor
        detail
        entry
        occurredAt
        target
    notifications: each Logging._forTarget (target: member) has (action: notifAction, actor: notifActor, detail: notifDetail, entry: notifEntry, occurredAt: notifOccurredAt)
      form a record of
        action: notifAction
        actor: notifActor
        detail: notifDetail
        entry: notifEntry
        occurredAt: notifOccurredAt
```

### household overview

Authored path: `Household.Overview.HouseholdOverview`.
- Covered by [Household](../design/compositions/Household.md), line 14.

```former
Former "household overview" — inputs (); bindings (item, name, costCents, fronter, key, value, member, percentage, shareCents, manual, balanceMember, netBalanceCents, active); promises exactly one record — forms:
  a record of
    balances: each StakePaying._listBalances () has (active, member: balanceMember, netBalanceCents)
      form a record of
        active
        member: balanceMember
        netBalanceCents
    items: each ItemTracking._listAll () has (item, name)
      where whether StakePaying._getSplit (item) has (costCents, fronter)
      form a record of
        attributes: each ItemTracking._attributesFor (item) has (key, value)
          form a record of
            key
            value
        costCents
        fronter
        item
        name
        shares: each StakePaying._sharesFor (item) has (manual, member, percentage, shareCents)
          form a record of
            manual
            member
            percentage
            shareCents
```

## Reactions

### DeliverFaultToAsker

```reaction
when any action is faulted, not asked by DeliverFaultToAsker
where
  earlier, RequestBoundary.request (requestId)
then
  RequestBoundary.respondFramework (error: "INTERNAL_ERROR", requestId)
```

### DeliverRefusalToAsker

```reaction
when any action is refused (message), except RequestBoundary
where
  earlier, RequestBoundary.request (requestId)
then
  RequestBoundary.respond (error: message, requestId)
```

### Household.Activity.ListActivity

Authored path: `Household.Activity.ListActivity`.
- Covered by [Household](../design/compositions/Household.md), line 14.
- Covered by [Household](../design/compositions/Household.md), line 18.

```reaction
when RequestBoundary.request (endTime, path: "/logs/list", requestId, session, startTime)
where
  occurredAt is the current flow's instant
  (end: rangeEnd, start: rangeStart) is parseLogTimeRange (endTime, startTime)
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Activity.ListActivity#2

Authored path: `Household.Activity.ListActivity`.
- Covered by [Household](../design/compositions/Household.md), line 14.
- Covered by [Household](../design/compositions/Household.md), line 18.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Activity.ListActivity
where
  earlier, RequestBoundary.request (endTime, path: "/logs/list", requestId, session, startTime)
  (end: rangeEnd, start: rangeStart) is parseLogTimeRange (endTime, startTime)
then
  RequestBoundary.respond (activity: former "filtered activity feed for (member)" with (endTime: rangeEnd, member: username, startTime: rangeStart), requestId)
```

### Household.Items.CleanupOrphanItemOnSplitRefusal

Authored path: `Household.Items.CleanupOrphanItemOnSplitRefusal`.
- Covered by [Household](../design/compositions/Household.md), line 12.

```reaction
when refused StakePaying.registerSplit (item, error: "INVALID_FRONTER")
then
  ItemTracking.remove (item)
```

### Household.Items.CopyAttributesOnRefill

Authored path: `Household.Items.CopyAttributesOnRefill`.
- Covered by [Household](../design/compositions/Household.md), line 12.

```reaction
when StakePaying.duplicateSplit (sourceItem, item: newItem)
where
  ItemTracking._attributesFor (item: sourceItem) has (key, value)
then
  ItemTracking.setAttribute (item: newItem, key, value)
```

### Household.Items.DeleteItem

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.DeleteItem:item-missing#2

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Items.DeleteItem
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
  no ItemTracking._get (item)
then
  RequestBoundary.respond (error: "ITEM_NOT_FOUND", requestId)
```

### Household.Items.DeleteItem:item-with-split#2

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Items.DeleteItem
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
  ItemTracking._get (item) has (name)
  StakePaying._getSplit (item) has (costCents)
  detail is formatItemLogDetail (costCents, name, verb: "Deleted")
then
  Logging.record (action: "delete_item", actor: username, detail, occurredAt)
```

### Household.Items.DeleteItem:item-with-split#3

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when Logging.record (action: "delete_item", actor: username, detail, occurredAt), asked by Household.Items.DeleteItem:item-with-split#2
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
then
  StakePaying.removeSplit (item, refund)
```

### Household.Items.DeleteItem:item-with-split#4

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when StakePaying.removeSplit (item, refund), asked by Household.Items.DeleteItem:item-with-split#3
then
  ItemTracking.remove (item)
```

### Household.Items.DeleteItem:item-with-split#5

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when ItemTracking.remove (item), asked by Household.Items.DeleteItem:item-with-split#4
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.DeleteItem:item-without-split#2

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Items.DeleteItem
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
  ItemTracking._get (item) has (name)
  no StakePaying._getSplit (item)
  detail is formatItemLogDetail (costCents: 0, name, verb: "Deleted")
then
  Logging.record (action: "delete_item", actor: username, detail, occurredAt)
```

### Household.Items.DeleteItem:item-without-split#3

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when Logging.record (action: "delete_item", actor: username, detail, occurredAt), asked by Household.Items.DeleteItem:item-without-split#2
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
then
  ItemTracking.remove (item)
```

### Household.Items.DeleteItem:item-without-split#4

Authored path: `Household.Items.DeleteItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 29.

```reaction
when ItemTracking.remove (item), asked by Household.Items.DeleteItem:item-without-split#3
where
  earlier, RequestBoundary.request (item, path: "/items/delete", refund, requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.LogRefillItem

Authored path: `Household.Items.LogRefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 12.

```reaction
when StakePaying.duplicateSplit (item: newItem)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item: newItem) has (name)
  StakePaying._getSplit (item: newItem) has (costCents)
  detail is formatItemLogDetail (costCents, name, verb: "Refilled")
then
  Logging.record (action: "refill_item", actor, detail, occurredAt)
```

### Household.Items.LogRegisterItem

Authored path: `Household.Items.LogRegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.

```reaction
when StakePaying.registerSplit (costCents, item)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name)
  detail is formatItemLogDetail (costCents, name, verb: "Registered")
then
  Logging.record (action: "register_item", actor, detail, occurredAt)
```

### Household.Items.LogRemoveAttribute

Authored path: `Household.Items.LogRemoveAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.

```reaction
when ItemTracking.removeAttribute (item, key)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name: itemName)
  detail is formatAttributeLogDetail (itemName, key, value: "", verb: "Removed")
then
  Logging.record (action: "remove_attribute", actor, detail, occurredAt)
```

### Household.Items.LogUpdateItem

Authored path: `Household.Items.LogUpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.

```reaction
when StakePaying.updateCost (costCents, item)
at the flow's settlement frontier
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name)
  detail is formatItemLogDetail (costCents, name, verb: "Updated")
then
  Logging.record (action: "update_item", actor, detail, occurredAt)
```

### Household.Items.RefillItem

Authored path: `Household.Items.RefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 28.

```reaction
when RequestBoundary.request (costCents, fronter, path: "/items/refill", requestId, session, sourceItem)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.RefillItem:source-exists#2

Authored path: `Household.Items.RefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 28.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.RefillItem
where
  earlier, RequestBoundary.request (costCents, fronter, path: "/items/refill", requestId, session, sourceItem)
  ItemTracking._get (item: sourceItem) has (name)
then
  ItemTracking.register (name)
```

### Household.Items.RefillItem:source-exists#3

Authored path: `Household.Items.RefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 28.

```reaction
when ItemTracking.register (name, item: newItem), asked by Household.Items.RefillItem:source-exists#2
where
  earlier, RequestBoundary.request (costCents, fronter, path: "/items/refill", requestId, session, sourceItem)
then
  StakePaying.duplicateSplit (costCents, fronter, newItem, sourceItem)
```

### Household.Items.RefillItem:source-exists#4

Authored path: `Household.Items.RefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 28.

```reaction
when StakePaying.duplicateSplit (costCents, fronter, newItem, sourceItem), asked by Household.Items.RefillItem:source-exists#3
where
  earlier, RequestBoundary.request (costCents, fronter, path: "/items/refill", requestId, session, sourceItem)
then
  RequestBoundary.respond (item: newItem, requestId)
```

### Household.Items.RefillItem:source-missing#2

Authored path: `Household.Items.RefillItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 28.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.RefillItem
where
  earlier, RequestBoundary.request (costCents, fronter, path: "/items/refill", requestId, session, sourceItem)
  no ItemTracking._get (item: sourceItem)
then
  RequestBoundary.respond (error: "ITEM_NOT_FOUND", requestId)
```

### Household.Items.RegisterItem

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.RegisterItem#2

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.RegisterItem
where
  earlier, RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
then
  ItemTracking.register (name)
```

### Household.Items.RegisterItem#3

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when ItemTracking.register (name, item), asked by Household.Items.RegisterItem#2
where
  earlier, RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
then
  StakePaying.registerSplit (costCents, fronter, item)
```

### Household.Items.RegisterItem#4

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when StakePaying.registerSplit (costCents, fronter, item), asked by Household.Items.RegisterItem#3
where
  earlier, RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
then
  ItemTracking.setAttribute (item, key: "location", value: location)
```

### Household.Items.RegisterItem#5

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when ItemTracking.setAttribute (item, key: "location", value: location), asked by Household.Items.RegisterItem#4
where
  earlier, RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
then
  ItemTracking.setAttribute (item, key: "needsRefill", value: needsRefill)
```

### Household.Items.RegisterItem#6

Authored path: `Household.Items.RegisterItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 24.

```reaction
when ItemTracking.setAttribute (item, key: "needsRefill", value: needsRefill), asked by Household.Items.RegisterItem#5
where
  earlier, RequestBoundary.request (costCents, fronter, location, name, needsRefill, path: "/items/register", requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.RemoveAttribute

Authored path: `Household.Items.RemoveAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 27.

```reaction
when RequestBoundary.request (item, key, path: "/items/remove-attribute", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.RemoveAttribute#2

Authored path: `Household.Items.RemoveAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 27.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.RemoveAttribute
where
  earlier, RequestBoundary.request (item, key, path: "/items/remove-attribute", requestId, session)
then
  ItemTracking.removeAttribute (item, key)
```

### Household.Items.RemoveAttribute#3

Authored path: `Household.Items.RemoveAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 27.

```reaction
when ItemTracking.removeAttribute (item, key), asked by Household.Items.RemoveAttribute#2
where
  earlier, RequestBoundary.request (item, key, path: "/items/remove-attribute", requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.ResetRefillStatusOnDuplicate

Authored path: `Household.Items.ResetRefillStatusOnDuplicate`.
- Covered by [Household](../design/compositions/Household.md), line 12.

```reaction
when StakePaying.duplicateSplit (sourceItem, item: newItem)
at the flow's settlement frontier
then
  ItemTracking.setAttribute (item: newItem, key: "needsRefill", value: "false")
```

### Household.Items.ResetRefillStatusOnDuplicate#2

Authored path: `Household.Items.ResetRefillStatusOnDuplicate`.
- Covered by [Household](../design/compositions/Household.md), line 12.

```reaction
when ItemTracking.setAttribute (item: newItem, key: "needsRefill", value: "false"), asked by Household.Items.ResetRefillStatusOnDuplicate
where
  earlier, StakePaying.duplicateSplit (sourceItem, item: newItem)
then
  ItemTracking.setAttribute (item: sourceItem, key: "needsRefill", value: "false")
```

### Household.Items.SetAttribute

Authored path: `Household.Items.SetAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 26.

```reaction
when RequestBoundary.request (item, key, path: "/items/set-attribute", requestId, session, value)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.SetAttribute#2

Authored path: `Household.Items.SetAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 26.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Items.SetAttribute
where
  earlier, RequestBoundary.request (item, key, path: "/items/set-attribute", requestId, session, value)
then
  ItemTracking.setAttribute (item, key, value)
```

### Household.Items.SetAttribute:logged#3

Authored path: `Household.Items.SetAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 26.

```reaction
when ItemTracking.setAttribute (item, key, value), asked by Household.Items.SetAttribute#2
where
  ItemTracking._get (item) has (name: itemName)
  detail is formatAttributeLogDetail (itemName, key, value, verb: "Set")
  earlier, Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Items.SetAttribute
then
  Logging.record (action: "set_attribute", actor: username, detail, occurredAt)
```

### Household.Items.SetAttribute:logged#4

Authored path: `Household.Items.SetAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 26.

```reaction
when Logging.record (action: "set_attribute", actor: username, detail, occurredAt), asked by Household.Items.SetAttribute:logged#3
where
  earlier, ItemTracking.setAttribute (item, key, value), asked by Household.Items.SetAttribute#2
  earlier, RequestBoundary.request (item, key, path: "/items/set-attribute", requestId, session, value)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.SetAttribute:unlogged#3

Authored path: `Household.Items.SetAttribute`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 26.

```reaction
when ItemTracking.setAttribute (item, key, value), asked by Household.Items.SetAttribute#2
where
  no ItemTracking._get (item)
  earlier, RequestBoundary.request (item, key, path: "/items/set-attribute", requestId, session, value)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.UpdateItem

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Items.UpdateItem:item-exists#2

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.UpdateItem
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
  ItemTracking._get (item)
then
  StakePaying.updateCost (costCents, fronter, item)
```

### Household.Items.UpdateItem:item-exists#3

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when StakePaying.updateCost (costCents, fronter, item), asked by Household.Items.UpdateItem:item-exists#2
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
then
  ItemTracking.rename (item, name)
```

### Household.Items.UpdateItem:item-exists#4

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when ItemTracking.rename (item, name), asked by Household.Items.UpdateItem:item-exists#3
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
then
  ItemTracking.setAttribute (item, key: "location", value: location)
```

### Household.Items.UpdateItem:item-exists#5

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when ItemTracking.setAttribute (item, key: "location", value: location), asked by Household.Items.UpdateItem:item-exists#4
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
then
  ItemTracking.setAttribute (item, key: "needsRefill", value: needsRefill)
```

### Household.Items.UpdateItem:item-exists#6

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when ItemTracking.setAttribute (item, key: "needsRefill", value: needsRefill), asked by Household.Items.UpdateItem:item-exists#5
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Items.UpdateItem:item-missing#2

Authored path: `Household.Items.UpdateItem`.
- Covered by [Household](../design/compositions/Household.md), line 21.
- Covered by [Household](../design/compositions/Household.md), line 25.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Items.UpdateItem
where
  earlier, RequestBoundary.request (costCents, fronter, item, location, name, needsRefill, path: "/items/update", requestId, session)
  no ItemTracking._get (item)
then
  RequestBoundary.respond (error: "ITEM_NOT_FOUND", requestId)
```

### Household.Membership.DeactivateMember

Authored path: `Household.Membership.DeactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 8.

```reaction
when RequestBoundary.request (account, path: "/members/deactivate", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Membership.DeactivateMember:other-member#2

Authored path: `Household.Membership.DeactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 8.

```reaction
when Sessioning.current (now: occurredAt, session, subject: actor), asked by Household.Membership.DeactivateMember
where
  earlier, RequestBoundary.request (account, path: "/members/deactivate", requestId, session)
  (same: false) is checkSameMember (actor, member: account)
then
  Authenticating.deactivate (account)
```

### Household.Membership.DeactivateMember:other-member#3

Authored path: `Household.Membership.DeactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 8.

```reaction
when Authenticating.deactivate (account), asked by Household.Membership.DeactivateMember:other-member#2
where
  earlier, RequestBoundary.request (account, path: "/members/deactivate", requestId, session)
then
  RequestBoundary.respond (account, requestId)
```

### Household.Membership.DeactivateMember:self-target#2

Authored path: `Household.Membership.DeactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 8.

```reaction
when Sessioning.current (now: occurredAt, session, subject: actor), asked by Household.Membership.DeactivateMember
where
  earlier, RequestBoundary.request (account, path: "/members/deactivate", requestId, session)
  (same: true) is checkSameMember (actor, member: account)
then
  RequestBoundary.respond (error: "CANNOT_DEACTIVATE_SELF", requestId)
```

### Household.Membership.LogMemberDeactivated

Authored path: `Household.Membership.LogMemberDeactivated`.
- Covered by [Household](../design/compositions/Household.md), line 5.

```reaction
when Authenticating.deactivate (account)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  detail is formatMemberStatusLogDetail (member: account, verb: "Deactivated")
then
  Logging.record (action: "deactivate_member", actor, detail, occurredAt, target: account)
```

### Household.Membership.LogMemberReactivated

Authored path: `Household.Membership.LogMemberReactivated`.
- Covered by [Household](../design/compositions/Household.md), line 5.

```reaction
when Authenticating.reactivate (account)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  detail is formatMemberStatusLogDetail (member: account, verb: "Reactivated")
then
  Logging.record (action: "reactivate_member", actor, detail, occurredAt, target: account)
```

### Household.Membership.ReactivateMember

Authored path: `Household.Membership.ReactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 9.

```reaction
when RequestBoundary.request (account, path: "/members/reactivate", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Membership.ReactivateMember#2

Authored path: `Household.Membership.ReactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 9.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Membership.ReactivateMember
where
  earlier, RequestBoundary.request (account, path: "/members/reactivate", requestId, session)
then
  Authenticating.reactivate (account)
```

### Household.Membership.ReactivateMember#3

Authored path: `Household.Membership.ReactivateMember`.
- Covered by [Household](../design/compositions/Household.md), line 5.
- Covered by [Household](../design/compositions/Household.md), line 9.

```reaction
when Authenticating.reactivate (account), asked by Household.Membership.ReactivateMember#2
where
  earlier, RequestBoundary.request (account, path: "/members/reactivate", requestId, session)
then
  RequestBoundary.respond (account, requestId)
```

### Household.MembershipSync.SyncMemberActiveOnDeactivate

Authored path: `Household.MembershipSync.SyncMemberActiveOnDeactivate`.
- Covered by [Household](../design/compositions/Household.md), line 5.

```reaction
when Authenticating.deactivate (account)
then
  StakePaying.setMemberActive (active: false, member: account)
```

### Household.MembershipSync.SyncMemberActiveOnReactivate

Authored path: `Household.MembershipSync.SyncMemberActiveOnReactivate`.
- Covered by [Household](../design/compositions/Household.md), line 5.

```reaction
when Authenticating.reactivate (account)
then
  StakePaying.setMemberActive (active: true, member: account)
```

### Household.MembershipSync.SyncMemberOnRegister

Authored path: `Household.MembershipSync.SyncMemberOnRegister`.
- Covered by [Household](../design/compositions/Household.md), line 5.

```reaction
when Authenticating.register (account)
then
  StakePaying.addMember (member: account)
```

### Household.Overview.GetOverview

Authored path: `Household.Overview.GetOverview`.
- Covered by [Household](../design/compositions/Household.md), line 14.
- Covered by [Household](../design/compositions/Household.md), line 17.

```reaction
when RequestBoundary.request (path: "/household/overview", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Overview.GetOverview#2

Authored path: `Household.Overview.GetOverview`.
- Covered by [Household](../design/compositions/Household.md), line 14.
- Covered by [Household](../design/compositions/Household.md), line 17.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Household.Overview.GetOverview
where
  earlier, RequestBoundary.request (path: "/household/overview", requestId, session)
then
  RequestBoundary.respond (activity: former "activity feed for (member)" with (member: username), overview: former "household overview", requestId)
```

### Household.Payments.LogRecordPayment

Authored path: `Household.Payments.LogRecordPayment`.
- Covered by [Household](../design/compositions/Household.md), line 32.

```reaction
when StakePaying.recordPayment (amountCents, payee, payer)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  detail is formatPaymentLogDetail (amountCents, payee, payer)
then
  Logging.record (action: "record_payment", actor, detail, occurredAt, target: payee)
```

### Household.Payments.RecordPayment

Authored path: `Household.Payments.RecordPayment`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 39.

```reaction
when RequestBoundary.request (amountCents, path: "/payments/record", payee, payer, requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Payments.RecordPayment#2

Authored path: `Household.Payments.RecordPayment`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 39.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Payments.RecordPayment
where
  earlier, RequestBoundary.request (amountCents, path: "/payments/record", payee, payer, requestId, session)
then
  StakePaying.recordPayment (amountCents, payee, payer)
```

### Household.Payments.RecordPayment#3

Authored path: `Household.Payments.RecordPayment`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 39.

```reaction
when StakePaying.recordPayment (amountCents, payee, payer), asked by Household.Payments.RecordPayment#2
where
  earlier, RequestBoundary.request (amountCents, path: "/payments/record", payee, payer, requestId, session)
then
  RequestBoundary.respond (ok: true, requestId)
```

### Household.Stakes.AdjustStake

Authored path: `Household.Stakes.AdjustStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 35.

```reaction
when RequestBoundary.request (item, manual, member, path: "/stakes/adjust", percentage, requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Stakes.AdjustStake#2

Authored path: `Household.Stakes.AdjustStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 35.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Stakes.AdjustStake
where
  earlier, RequestBoundary.request (item, manual, member, path: "/stakes/adjust", percentage, requestId, session)
then
  StakePaying.setStakeIndividual (item, manual, member, percentage)
```

### Household.Stakes.AdjustStake#3

Authored path: `Household.Stakes.AdjustStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 35.

```reaction
when StakePaying.setStakeIndividual (item, manual, member, percentage), asked by Household.Stakes.AdjustStake#2
where
  earlier, RequestBoundary.request (item, manual, member, path: "/stakes/adjust", percentage, requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Stakes.AdjustStakeByCents

Authored path: `Household.Stakes.AdjustStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 36.

```reaction
when RequestBoundary.request (cents, item, manual, member, path: "/stakes/adjust-cents", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Stakes.AdjustStakeByCents#2

Authored path: `Household.Stakes.AdjustStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 36.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Stakes.AdjustStakeByCents
where
  earlier, RequestBoundary.request (cents, item, manual, member, path: "/stakes/adjust-cents", requestId, session)
then
  StakePaying.setStakeIndividualByCents (cents, item, manual, member)
```

### Household.Stakes.AdjustStakeByCents#3

Authored path: `Household.Stakes.AdjustStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 36.

```reaction
when StakePaying.setStakeIndividualByCents (cents, item, manual, member), asked by Household.Stakes.AdjustStakeByCents#2
where
  earlier, RequestBoundary.request (cents, item, manual, member, path: "/stakes/adjust-cents", requestId, session)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Stakes.LogAdjustStakeCents

Authored path: `Household.Stakes.LogAdjustStakeCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.

```reaction
when StakePaying.setStakeIndividualByCents (cents, item, member)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name: itemName)
  detail is formatStakeCentsLogDetail (cents, itemName, member)
then
  Logging.record (action: "adjust_stake", actor, detail, occurredAt, target: member)
```

### Household.Stakes.LogAdjustStakePercent

Authored path: `Household.Stakes.LogAdjustStakePercent`.
- Covered by [Household](../design/compositions/Household.md), line 32.

```reaction
when StakePaying.setStakeIndividual (item, member, percentage)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name: itemName)
  detail is formatStakePercentLogDetail (itemName, member, percentage)
then
  Logging.record (action: "adjust_stake", actor, detail, occurredAt, target: member)
```

### Household.Stakes.LogOverrideStake

Authored path: `Household.Stakes.LogOverrideStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.

```reaction
when StakePaying.setStake (item)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name: itemName)
  detail is formatOverrideLogDetail (itemName)
then
  Logging.record (action: "override_stake", actor, detail, occurredAt)
```

### Household.Stakes.LogOverrideStakeCents

Authored path: `Household.Stakes.LogOverrideStakeCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.

```reaction
when StakePaying.setStakeByCents (item)
where
  occurredAt is the current flow's instant
  earlier, Sessioning.current (subject: actor)
  ItemTracking._get (item) has (name: itemName)
  detail is formatOverrideLogDetail (itemName)
then
  Logging.record (action: "override_stake", actor, detail, occurredAt)
```

### Household.Stakes.OverrideStake

Authored path: `Household.Stakes.OverrideStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 37.

```reaction
when RequestBoundary.request (item, path: "/stakes/override", requestId, session, shares)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Stakes.OverrideStake#2

Authored path: `Household.Stakes.OverrideStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 37.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Stakes.OverrideStake
where
  earlier, RequestBoundary.request (item, path: "/stakes/override", requestId, session, shares)
then
  StakePaying.setStake (item, shares)
```

### Household.Stakes.OverrideStake#3

Authored path: `Household.Stakes.OverrideStake`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 37.

```reaction
when StakePaying.setStake (item, shares), asked by Household.Stakes.OverrideStake#2
where
  earlier, RequestBoundary.request (item, path: "/stakes/override", requestId, session, shares)
then
  RequestBoundary.respond (item, requestId)
```

### Household.Stakes.OverrideStakeByCents

Authored path: `Household.Stakes.OverrideStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 38.

```reaction
when RequestBoundary.request (item, path: "/stakes/override-cents", requestId, session, shares)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Household.Stakes.OverrideStakeByCents#2

Authored path: `Household.Stakes.OverrideStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 38.

```reaction
when Sessioning.current (now: occurredAt, session), asked by Household.Stakes.OverrideStakeByCents
where
  earlier, RequestBoundary.request (item, path: "/stakes/override-cents", requestId, session, shares)
then
  StakePaying.setStakeByCents (item, shares)
```

### Household.Stakes.OverrideStakeByCents#3

Authored path: `Household.Stakes.OverrideStakeByCents`.
- Covered by [Household](../design/compositions/Household.md), line 32.
- Covered by [Household](../design/compositions/Household.md), line 38.

```reaction
when StakePaying.setStakeByCents (item, shares), asked by Household.Stakes.OverrideStakeByCents#2
where
  earlier, RequestBoundary.request (item, path: "/stakes/override-cents", requestId, session, shares)
then
  RequestBoundary.respond (item, requestId)
```

### Sessions.CurrentAccount.CurrentUser

Authored path: `Sessions.CurrentAccount.CurrentUser`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 16.
- Covered by [Sessions](../design/compositions/Sessions.md), line 19.

```reaction
when RequestBoundary.request (path: "/auth/current", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Sessions.CurrentAccount.CurrentUser#2

Authored path: `Sessions.CurrentAccount.CurrentUser`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 16.
- Covered by [Sessions](../design/compositions/Sessions.md), line 19.

```reaction
when Sessioning.current (now: occurredAt, session, subject: username), asked by Sessions.CurrentAccount.CurrentUser
where
  earlier, RequestBoundary.request (path: "/auth/current", requestId, session)
then
  RequestBoundary.respond (requestId, username)
```

### Sessions.EnteringApplication.Bootstrap:already-initialized

Authored path: `Sessions.EnteringApplication.Bootstrap`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 11.

```reaction
when RequestBoundary.request (password, path: "/auth/bootstrap", requestId, username)
where
  Authenticating._hasAny () has (hasAny: true)
then
  RequestBoundary.respond (error: "ALREADY_INITIALIZED", requestId)
```

### Sessions.EnteringApplication.Bootstrap:first-user

Authored path: `Sessions.EnteringApplication.Bootstrap`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 11.

```reaction
when RequestBoundary.request (password, path: "/auth/bootstrap", requestId, username)
where
  Authenticating._hasAny () has (hasAny: false)
  occurredAt is the current flow's instant
then
  Authenticating.register (password, username)
```

### Sessions.EnteringApplication.Bootstrap:first-user#2

Authored path: `Sessions.EnteringApplication.Bootstrap`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 11.

```reaction
when Authenticating.register (password, username, account), asked by Sessions.EnteringApplication.Bootstrap:first-user
where
  occurredAt is the current flow's instant
then
  Sessioning.start (now: occurredAt, subject: account)
```

### Sessions.EnteringApplication.Bootstrap:first-user#3

Authored path: `Sessions.EnteringApplication.Bootstrap`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 11.

```reaction
when Sessioning.start (now: occurredAt, subject: account, expiresAt, session), asked by Sessions.EnteringApplication.Bootstrap:first-user#2
then
  Logging.record (action: "bootstrap_member", actor: account, detail: "Registered the initial household account", occurredAt)
```

### Sessions.EnteringApplication.Bootstrap:first-user#4

Authored path: `Sessions.EnteringApplication.Bootstrap`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 11.

```reaction
when Logging.record (action: "bootstrap_member", actor: account, detail: "Registered the initial household account", occurredAt), asked by Sessions.EnteringApplication.Bootstrap:first-user#3
where
  earlier, Sessioning.start (now: occurredAt, subject: account, expiresAt, session), asked by Sessions.EnteringApplication.Bootstrap:first-user#2
  earlier, RequestBoundary.request (password, path: "/auth/bootstrap", requestId, username)
then
  RequestBoundary.respond (account, expiresAt, requestId, session)
```

### Sessions.EnteringApplication.SignIn

Authored path: `Sessions.EnteringApplication.SignIn`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 13.

```reaction
when RequestBoundary.request (password, path: "/auth/sign-in", requestId, username)
where
  occurredAt is the current flow's instant
then
  Authenticating.authenticate (password, username)
```

### Sessions.EnteringApplication.SignIn#2

Authored path: `Sessions.EnteringApplication.SignIn`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 13.

```reaction
when Authenticating.authenticate (password, username, account), asked by Sessions.EnteringApplication.SignIn
where
  occurredAt is the current flow's instant
then
  Sessioning.start (now: occurredAt, subject: account)
```

### Sessions.EnteringApplication.SignIn#3

Authored path: `Sessions.EnteringApplication.SignIn`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 13.

```reaction
when Sessioning.start (now: occurredAt, subject: account, expiresAt, session), asked by Sessions.EnteringApplication.SignIn#2
where
  earlier, RequestBoundary.request (password, path: "/auth/sign-in", requestId, username)
then
  RequestBoundary.respond (account, expiresAt, requestId, session)
```

### Sessions.EnteringApplication.Status

Authored path: `Sessions.EnteringApplication.Status`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 5.
- Covered by [Sessions](../design/compositions/Sessions.md), line 10.

```reaction
when RequestBoundary.request (path: "/auth/status", requestId)
where
  Authenticating._hasAny () has (hasAny)
then
  RequestBoundary.respond (initialized: hasAny, requestId)
```

### Sessions.LeavingApplication.SignOut

Authored path: `Sessions.LeavingApplication.SignOut`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 16.
- Covered by [Sessions](../design/compositions/Sessions.md), line 20.

```reaction
when RequestBoundary.request (path: "/auth/sign-out", requestId, session)
where
  occurredAt is the current flow's instant
then
  Sessioning.end (now: occurredAt, session)
```

### Sessions.LeavingApplication.SignOut#2

Authored path: `Sessions.LeavingApplication.SignOut`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 16.
- Covered by [Sessions](../design/compositions/Sessions.md), line 20.

```reaction
when Sessioning.end (now: occurredAt, session, ended), asked by Sessions.LeavingApplication.SignOut
where
  earlier, RequestBoundary.request (path: "/auth/sign-out", requestId, session)
then
  RequestBoundary.respond (requestId, signedOut: ended)
```

### Sessions.Membership.AddMember

Authored path: `Sessions.Membership.AddMember`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 12.

```reaction
when RequestBoundary.request (password, path: "/auth/add-member", requestId, session, username)
where
  occurredAt is the current flow's instant
then
  Sessioning.current (now: occurredAt, session)
```

### Sessions.Membership.AddMember#2

Authored path: `Sessions.Membership.AddMember`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 12.

```reaction
when Sessioning.current (now: occurredAt, session, subject: actor), asked by Sessions.Membership.AddMember
where
  earlier, RequestBoundary.request (password, path: "/auth/add-member", requestId, session, username)
then
  Authenticating.register (password, username)
```

### Sessions.Membership.AddMember#3

Authored path: `Sessions.Membership.AddMember`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 12.

```reaction
when Authenticating.register (password, username, account), asked by Sessions.Membership.AddMember#2
where
  earlier, Sessioning.current (now: occurredAt, session, subject: actor), asked by Sessions.Membership.AddMember
then
  Logging.record (action: "add_member", actor, detail: "Added a new household member", occurredAt, target: account)
```

### Sessions.Membership.AddMember#4

Authored path: `Sessions.Membership.AddMember`.
- Covered by [Sessions](../design/compositions/Sessions.md), line 7.
- Covered by [Sessions](../design/compositions/Sessions.md), line 12.

```reaction
when Logging.record (action: "add_member", actor, detail: "Added a new household member", occurredAt, target: account), asked by Sessions.Membership.AddMember#3
where
  earlier, RequestBoundary.request (password, path: "/auth/add-member", requestId, session, username)
then
  RequestBoundary.respond (account, requestId)
```

## Endpoint input contracts

Before recording an action ask, the boundary rejects a body that is not an
object or lacks a required key. The response uses `INVALID_INPUT` and names
the path or missing key. A declared default fills an absent key. Endpoints
not listed here have no explicit input contract.

- `/auth/add-member` — requires `session`, `username`, `password`
- `/auth/bootstrap` — requires `username`, `password`
- `/auth/current` — requires `session`
- `/auth/sign-in` — requires `username`, `password`
- `/auth/sign-out` — requires `session`
- `/household/overview` — requires `session`
- `/items/delete` — requires `session`, `item`; fills `refund` with false when absent
- `/items/refill` — requires `session`, `sourceItem`, `costCents`; fills `fronter` with "" when absent
- `/items/register` — requires `session`, `name`, `costCents`; fills `fronter` with "" when absent; fills `location` with "" when absent; fills `needsRefill` with "false" when absent
- `/items/remove-attribute` — requires `session`, `item`, `key`
- `/items/set-attribute` — requires `session`, `item`, `key`, `value`
- `/items/update` — requires `session`, `item`, `name`, `costCents`, `location`, `needsRefill`; fills `fronter` with "" when absent
- `/logs/list` — requires `session`; fills `endTime` with "" when absent; fills `startTime` with "" when absent
- `/members/deactivate` — requires `session`, `account`
- `/members/reactivate` — requires `session`, `account`
- `/payments/record` — requires `session`, `payer`, `payee`, `amountCents`
- `/stakes/adjust` — requires `session`, `item`, `member`, `percentage`; fills `manual` with true when absent
- `/stakes/adjust-cents` — requires `session`, `item`, `member`, `cents`; fills `manual` with true when absent
- `/stakes/override` — requires `session`, `item`, `shares`
- `/stakes/override-cents` — requires `session`, `item`, `shares`

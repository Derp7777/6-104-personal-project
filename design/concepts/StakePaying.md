# StakePaying

## Purpose

Track communal item costs, per-member percentage shares, and net household balances in integer cents, so members split expenses equally by default, adjust or disown individual shares asynchronously, reuse established splits on refills, and settle debts accurately.

## Principle

Alice, Bob, and Carol are active members. Alice registers a $15.00 (`1500` cents) item with herself as fronter; shares default to equal parts summing to `100` (`manual: false`), crediting Alice `+$10.00` (`+1000` cents) and debiting Bob and Carol `-$5.00` (`-500` cents) each. Carol adjusts her share to `0` (`manual: true`), shifting her share onto Alice and Bob's flexible shares. When no flexible shares remain to absorb a change, individual adjustment is refused so a member uses `setStake` to specify a full distribution summing to `100`. Recording a payment from Bob to Alice updates both net balances while preserving zero-sum household accounting.

## Types

```types
external Item
  The tracked communal item whose cost is being split.
external Member
  A household participant who shares costs and holds a net balance.
opaque ShareAllocations
  A list of { member, percentage, manual } entries used when explicitly overriding all shares of an item.
opaque CentAllocations
  A list of { member, cents, manual } entries summing to TrackedItem costCents used when overriding shares by exact integer cents.
```

## State

```state
a set of Members with
  a netBalanceCents Number
  an active Flag
  Rule: the sum of netBalanceCents across all Members is always 0
a set of TrackedItems with
  a unique item Item
  a costCents Number
  an optional fronter Member
a set of Shares with
  an item Item
  a member Member
  a percentage Number
  a manual Flag
  unique item and member
  Rule: for every TrackedItem, Share percentages sum to 100 and are each in [0, 100]
  Rule: integer-cent share allocation uses largest-remainder rounding over (costCents * percentage / 100), breaking remainder ties deterministically by member ascending (UTF-16 codepoint order)
```

## Actions

```actions
addMember(member: Member) : returns (member: Member)
  where member already exists in Members
  then
    refuses MEMBER_EXISTS "Member is already registered in StakePaying."
  where member is new
  then
    add Member with netBalanceCents 0 and active true
    returns member

setMemberActive(member: Member, active: Flag) : returns (member: Member)
  where member is unknown
  then
    refuses MEMBER_NOT_FOUND "Member does not exist."
  where member exists
  then
    set member's active to active
    returns member

registerSplit(item: Item, costCents: Number, fronter?: Member) : returns (item: Item)
  where item already has a TrackedItem
  then
    refuses SPLIT_EXISTS "A cost split already exists for this item."
  where costCents is negative or not an integer
  then
    refuses INVALID_COST "Cost must be a non-negative integer in cents."
  where there are zero active Members
  then
    refuses NO_ACTIVE_MEMBERS "At least one active member is required."
  where (costCents is greater than 0 and (fronter is missing or fronter is not an active Member)) or (fronter is provided and not an existing Member)
  then
    refuses INVALID_FRONTER "A paid item requires an active member as fronter, and any provided fronter must exist."
  where inputs are valid
  then
    create equal Shares summing to 100 across all active Members with manual false
    create TrackedItem for item with costCents and fronter
    if costCents is greater than 0, credit fronter netBalanceCents by costCents and debit each Share member by their integer-cent share
    returns item

duplicateSplit(sourceItem: Item, newItem: Item, costCents?: Number, fronter?: Member) : returns (item: Item)
  where sourceItem has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Source item split does not exist."
  where newItem already has a TrackedItem
  then
    refuses SPLIT_EXISTS "A cost split already exists for the new item."
  where resolved costCents is negative or not an integer
  then
    refuses INVALID_COST "Cost must be a non-negative integer in cents."
  where there are zero active Members
  then
    refuses NO_ACTIVE_MEMBERS "At least one active member is required."
  where (resolved costCents is greater than 0 and (resolved fronter is missing or resolved fronter is not an active Member)) or (resolved fronter is provided and not an existing Member)
  then
    refuses INVALID_FRONTER "A paid item requires an active member as fronter, and any provided fronter must exist."
  where inputs are valid
  then
    copy active members' Shares (percentage and manual) from sourceItem to newItem and renormalize active percentages to sum to 100, falling back to equal active-member shares if no active member holds a positive share
    create TrackedItem for newItem with resolved costCents and resolved fronter
    if resolved costCents is greater than 0, credit resolved fronter and debit each Share member by their integer-cent share
    returns item

setStake(item: Item, shares: ShareAllocations) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where TrackedItem costCents is 0
  then
    refuses ZERO_COST_ITEM "Cannot adjust shares on a zero-cost item."
  where shares is empty, contains duplicate members, references unknown members, has any percentage outside [0, 100], or percentages do not sum to 100
  then
    refuses INVALID_SHARES "Shares must contain unique known members with percentages in [0, 100] summing to 100."
  where inputs are valid
  then
    reverse prior Share debits on member netBalanceCents
    replace item's Shares with the provided shares
    apply new Share debits to member netBalanceCents
    returns item

setStakeIndividual(item: Item, member: Member, percentage: Number, manual: Flag) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where TrackedItem costCents is 0
  then
    refuses ZERO_COST_ITEM "Cannot adjust shares on a zero-cost item."
  where member is unknown
  then
    refuses MEMBER_NOT_FOUND "Member does not exist."
  where percentage is not in [0, 100]
  then
    refuses INVALID_SHARES "Percentage must be between 0 and 100."
  where other non-manual Shares cannot absorb the change without leaving [0, 100] or zero other non-manual Shares exist for a nonzero change
  then
    refuses INSUFFICIENT_FLEXIBLE_SHARES "Not enough flexible shares remain to adjust automatically; use full override instead."
  where inputs are valid
  then
    reverse prior Share debits on member netBalanceCents
    set or insert member's Share with percentage and manual, and redistribute the delta equally across the other non-manual Shares
    apply new Share debits to member netBalanceCents
    returns item

setStakeByCents(item: Item, shares: CentAllocations) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where TrackedItem costCents is 0
  then
    refuses ZERO_COST_ITEM "Cannot adjust shares on a zero-cost item."
  where shares is empty, contains duplicate members, references unknown members, has any non-integer or negative cents, or cents do not sum to TrackedItem costCents
  then
    refuses INVALID_SHARES "Cent allocations must contain unique known members with non-negative integer cents summing to the item cost."
  where inputs are valid
  then
    reverse prior Share debits on member netBalanceCents
    replace item's Shares using exact full-precision percentage (cents / costCents * 100) for each member
    apply new Share debits to member netBalanceCents
    returns item

setStakeIndividualByCents(item: Item, member: Member, cents: Number, manual: Flag) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where TrackedItem costCents is 0
  then
    refuses ZERO_COST_ITEM "Cannot adjust shares on a zero-cost item."
  where member is unknown
  then
    refuses MEMBER_NOT_FOUND "Member does not exist."
  where cents is not an integer in [0, TrackedItem costCents]
  then
    refuses INVALID_SHARES "Cents must be an integer between 0 and the item cost."
  where other non-manual Shares cannot absorb the change without leaving [0, 100] or zero other non-manual Shares exist for a nonzero change
  then
    refuses INSUFFICIENT_FLEXIBLE_SHARES "Not enough flexible shares remain to adjust automatically; use full override instead."
  where inputs are valid
  then
    reverse prior Share debits on member netBalanceCents
    set or insert member's Share with full-precision percentage (cents / costCents * 100) and manual, and redistribute the delta equally across the other non-manual Shares
    apply new Share debits to member netBalanceCents
    returns item

updateCost(item: Item, costCents: Number, fronter?: Member) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where costCents is negative or not an integer
  then
    refuses INVALID_COST "Cost must be a non-negative integer in cents."
  where (costCents is greater than 0 and (effective fronter is missing or effective fronter is not an active Member)) or (fronter is provided and not an existing Member)
  then
    refuses INVALID_FRONTER "A positive-cost item requires an active member as fronter, and any provided fronter must exist."
  where inputs are valid
  then
    reverse old costCents fronter credit and Share debits on netBalanceCents
    update TrackedItem costCents and effective fronter (clearing fronter to none when costCents becomes 0 and no fronter is explicitly provided)
    apply new costCents fronter credit and Share debits on netBalanceCents
    returns item

recordPayment(payer: Member, payee: Member, amountCents: Number) : returns ()
  where payer or payee is unknown
  then
    refuses MEMBER_NOT_FOUND "Payer or payee member does not exist."
  where payer equals payee
  then
    refuses SELF_PAYMENT "Payer and payee must be different members."
  where amountCents is not a positive integer
  then
    refuses INVALID_AMOUNT "Payment amount must be a positive integer in cents."
  where inputs are valid
  then
    increase payer's netBalanceCents by amountCents
    decrease payee's netBalanceCents by amountCents
    returns

removeSplit(item: Item, refund: Flag) : returns (item: Item)
  where item has no TrackedItem
  then
    refuses SPLIT_NOT_FOUND "Item cost split does not exist."
  where item exists
  then
    if refund is true and costCents is greater than 0, reverse fronter credit and Share debits on netBalanceCents
    delete TrackedItem and all Shares for item
    returns item
```

## Queries

```queries
_getSplit(item: Item) : optional (costCents: Number, fronter: Member | null)
  answers no row when item has no TrackedItem

_sharesFor(item: Item) : many (member: Member, percentage: Number, shareCents: Number, manual: Flag)
  answers Shares for item ordered deterministically by member ascending, or no rows when item has no split

_memberBalance(member: Member) : optional (netBalanceCents: Number, active: Flag)
  answers no row for an unknown Member

_listBalances() : many (member: Member, netBalanceCents: Number, active: Flag)
  answers all Members ordered deterministically by member ascending, or no rows when empty
```

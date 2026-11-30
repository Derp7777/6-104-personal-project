# Household

Household composition coordinates item tracking, cost splitting, payments, member synchronization, and activity logging under authenticated sessions.

Whenever a household account is created in `Authenticating`, [the member sync reaction](reaction:Household.MembershipSync.SyncMemberOnRegister) registers that member in `StakePaying` with a `$0.00` balance so new housemates automatically participate in default splits. Deactivating an account triggers [the member deactivation sync](reaction:Household.MembershipSync.SyncMemberActiveOnDeactivate) and [the deactivation logger](reaction:Household.Membership.LogMemberDeactivated); reactivating triggers [the member reactivation sync](reaction:Household.MembershipSync.SyncMemberActiveOnReactivate) and [the reactivation logger](reaction:Household.Membership.LogMemberReactivated), invoked via [deactivating a housemate](reaction:Household.Membership.DeactivateMember) and [reactivating a housemate](reaction:Household.Membership.ReactivateMember).

```endpoints
Household.Membership.DeactivateMember at /members/deactivate
Household.Membership.ReactivateMember at /members/reactivate
```

When an item is refilled via `StakePaying.duplicateSplit`, [the attribute copy reaction](reaction:Household.Items.CopyAttributesOnRefill) copies the source item's descriptive attributes onto the newly created item, [the refill status reset reaction](reaction:Household.Items.ResetRefillStatusOnDuplicate) clears `needsRefill` on both items once attributes settle, and [the refill logging reaction](reaction:Household.Items.LogRefillItem) records the formatted refill entry. If initial split registration refuses when adding a new item, [the orphan cleanup reaction](reaction:Household.Items.CleanupOrphanItemOnSplitRefusal) removes the partially created item from `ItemTracking`.

Reading the dashboard uses the [household overview former](former:Household.Overview.HouseholdOverview) and [activity feed former](former:Household.Activity.ActivityFeed) inside [getting the household overview](reaction:Household.Overview.GetOverview), and uses [the filtered activity feed former](former:Household.Activity.FilteredActivityFeed) with optional ISO `startTime` and `endTime` bounds inside [listing activity logs](reaction:Household.Activity.ListActivity).

```endpoints
Household.Overview.GetOverview at /household/overview
Household.Activity.ListActivity at /logs/list
```

Authenticated members [register a new communal item](reaction:Household.Items.RegisterItem) (logged by [the item registration logger](reaction:Household.Items.LogRegisterItem)) with optional attributes (`location`, `needsRefill`) and an initial cost split, [update an item's name, attributes, or cost](reaction:Household.Items.UpdateItem) (validating cost and fronter before mutating item metadata, and logged by [the item update logger](reaction:Household.Items.LogUpdateItem)), [set a custom item attribute](reaction:Household.Items.SetAttribute) (logging after the write succeeds), [remove an item attribute](reaction:Household.Items.RemoveAttribute) (logged by [the attribute removal logger](reaction:Household.Items.LogRemoveAttribute)), [refill an existing item](reaction:Household.Items.RefillItem) while preserving its established share distribution for active members, or [delete an item](reaction:Household.Items.DeleteItem) (with or without an associated split, with an optional balance refund).

```endpoints
Household.Items.RegisterItem at /items/register
Household.Items.UpdateItem at /items/update
Household.Items.SetAttribute at /items/set-attribute
Household.Items.RemoveAttribute at /items/remove-attribute
Household.Items.RefillItem at /items/refill
Household.Items.DeleteItem at /items/delete
```

Members asynchronously claim or adjust a single person's share by percentage via [adjusting an individual stake](reaction:Household.Stakes.AdjustStake) (logged by [the percent stake logger](reaction:Household.Stakes.LogAdjustStakePercent)) or by exact cents via [adjusting an individual stake in cents](reaction:Household.Stakes.AdjustStakeByCents) (logged by [the cent stake logger](reaction:Household.Stakes.LogAdjustStakeCents)), automatically redistributing across other non-manual shares and notifying the target member if modified by someone else. When a complete manual split is needed, members use [overriding item stakes](reaction:Household.Stakes.OverrideStake) (logged by [the override stake logger](reaction:Household.Stakes.LogOverrideStake)) or [overriding item stakes in cents](reaction:Household.Stakes.OverrideStakeByCents) (logged by [the cent override stake logger](reaction:Household.Stakes.LogOverrideStakeCents)). Settling debts is recorded via [recording a payment](reaction:Household.Payments.RecordPayment) (logged by [the payment logger](reaction:Household.Payments.LogRecordPayment)), which updates payer and payee balances and logs the transfer for the payee.

```endpoints
Household.Stakes.AdjustStake at /stakes/adjust
Household.Stakes.AdjustStakeByCents at /stakes/adjust-cents
Household.Stakes.OverrideStake at /stakes/override
Household.Stakes.OverrideStakeByCents at /stakes/override-cents
Household.Payments.RecordPayment at /payments/record
```

Human-readable log messages for `Logging.record` are formatted deterministically by pure computations so every entry names the item, member, percentage, or dollar amount involved:

```computations
formatItemLogDetail(verb: String, name: String, costCents: Number) : String
  Formats an item lifecycle log detail string including item name and dollar amount.
formatAttributeLogDetail(verb: String, itemName: String, key: String, value: String) : String
  Formats an item attribute change detail string naming the item and attribute.
formatStakePercentLogDetail(itemName: String, member: String, percentage: Number) : String
  Formats a percentage stake adjustment detail string naming item, member, and percentage.
formatStakeCentsLogDetail(itemName: String, member: String, cents: Number) : String
  Formats a cent-exact stake adjustment detail string naming item, member, and dollar amount.
formatOverrideLogDetail(itemName: String) : String
  Formats a full share override log detail string naming the affected item.
formatPaymentLogDetail(payer: String, payee: String, amountCents: Number) : String
  Formats a payment log detail string naming payer, payee, and dollar amount.
formatMemberStatusLogDetail(verb: String, member: String) : String
  Formats a member activation or deactivation log detail string naming the member.
checkSameMember(actor: String, member: String) : SameMemberResult
  Returns { same: true } when actor equals member and { same: false } otherwise.
parseLogTimeRange(startTime: String, endTime: String) : LogTimeRange
  Parses optional ISO timestamp strings into inclusive { start: DateTime, end: DateTime } bounds defaulting to the full epoch-to-9999 span when empty.
```

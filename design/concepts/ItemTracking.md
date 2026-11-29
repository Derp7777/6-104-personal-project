# ItemTracking

## Purpose

Track communal items and their descriptive key-value attributes (such as storage location, refill status, and notes), so household members share a single source of truth for what items are communal and where they live.

## Principle

A member registers "RedHot Sauce" and sets attributes `location` = `"kitchen"` and `needsRefill` = `"false"`. Later, a member marks `needsRefill` = `"true"` and lists items to see what needs restocking. Renaming or removing the item updates or deletes the item and all of its attributes. Registering a blank name or mutating an unknown item is refused.

## Types

```types
```

## State

```state
a set of Items with
  a name String
a set of Attributes with
  an item Item
  a key String
  a value String
  unique item and key
```

## Actions

```actions
register(name: String) : returns (item: Item)
  where name is blank after trimming
  then
    refuses INVALID_ITEM_NAME "Item name must not be blank."
  where name is non-blank
  then
    add a new Item with trimmed name
    returns item

rename(item: Item, name: String) : returns (item: Item)
  where item is unknown
  then
    refuses ITEM_NOT_FOUND "Item does not exist."
  where name is blank after trimming
  then
    refuses INVALID_ITEM_NAME "Item name must not be blank."
  where item exists and name is non-blank
  then
    set item's name to trimmed name
    returns item

setAttribute(item: Item, key: String, value: String) : returns (item: Item)
  where item is unknown
  then
    refuses ITEM_NOT_FOUND "Item does not exist."
  where key is blank after trimming
  then
    refuses INVALID_ATTRIBUTE_KEY "Attribute key must not be blank."
  where item exists and key is non-blank
  then
    upsert Attribute for (item, trimmed key) with value
    returns item

removeAttribute(item: Item, key: String) : returns (item: Item)
  where item is unknown
  then
    refuses ITEM_NOT_FOUND "Item does not exist."
  where attribute (item, key) does not exist
  then
    refuses ATTRIBUTE_NOT_FOUND "Attribute does not exist on this item."
  where attribute (item, key) exists
  then
    remove that Attribute
    returns item

remove(item: Item) : returns (item: Item)
  where item is unknown
  then
    refuses ITEM_NOT_FOUND "Item does not exist."
  where item exists
  then
    remove all Attributes for item and remove item
    returns item
```

## Queries

```queries
_get(item: Item) : optional (name: String)
  answers no row for an unknown Item

_listAll() : many (item: Item, name: String)
  answers all Items ordered deterministically by creation order, or no rows when empty

_attributesFor(item: Item) : many (key: String, value: String)
  answers Attributes for item ordered deterministically by key ascending, or no rows when item is unknown or has no attributes
```

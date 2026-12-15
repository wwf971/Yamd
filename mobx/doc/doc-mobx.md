# MobX Document Renderer

The MobX implementation renders and edits markdown-like document data through a store-owned component tree. `DocStore` owns document data, component data, focus state, selection state, event routing, and accepted structure edits. Render components observe store state and submit events upward.


## Document Structure

The document's conecptual structure is a nested list.
The overall hierarchy is (root-->) List --> Row --> Segment(abbreviated as seg).

For `List` and `Row` , see `./comp_list_row.md`.

## Data Representation
For document data shape, see `./doc_data.md`.
For component data shape, see `./comp_data.md`.

## Component Registry

Document data references a component by `compName`; the unified component registry resolves that reference to a registered component and supports type-based queries. See `./comp_registry.md`.

For creating components from the editor (typing `/` in a text segment opens a creation dropdown fed by the registry), see `./comp_create.md`.

## Event System

For document-level event processing, see `./event_doc.md`.


For component event routing, see `./event_comp.md`.

## Selection and Focus System

For logical focus behavior, see `./comp_focus.md`.

For DOM text selection tracking, see `./comp_selection.md`.

## Edit actions

For split, indent, and outdent behavior, see `./comp_indent_split.md`.

For delete, copy, and cut actions, see `./comp_delete_copy_cut.md`.

Accepted content and structure changes run through one document edit transaction. For the transaction boundary, history tree, and undo or redo API, see `./history.md`.

## Bullet Position System

For measured list bullet placement and connector line behavior, see `./comp_bullet.md`.

## Segment Level Components

`TextSeg` is one segment implementation. Document-level processing identifies segments by their direct position inside a `Row` and uses segment query contracts for content-specific behavior.

For the component data, history, and rendering rules shared by custom components, see `./yamd_comp_design.md`.

For row-exclusive segments (a segment that must be the only segment of its Row), see `./comp_seg_exclusive.md`.

For `TextSeg`, see `./comp_text_seg.md`.

For text segment style (bold, italic, colors, font) and the set-style-on-selection action, see `./comp_text_style.md`.

For `TextBlockSeg`, see `./comp_text_block_seg.md`.

For `TableSeg`, see `mobx/src/comp/seg-table/seg_table.md`.

For `TextBasic`, see `./comp_text_basic.md`.

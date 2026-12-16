# Anything as an element of a list

Every block of an item stands at the item's text column. Use the source at the right to see the columns.

- a code block under the text of an item
  ```js
  const a = 1;
    indented();
  ```
  and the text of the item goes on after the block
  - a nested item that is a code block and nothing else:
  - ```text
    two lines
    of an address
    ```
  - a table in an item, third level:
    - | Key | Value |
      | --- | --- |
      | a | 1 |
- a component marked by a comment at the end of the line<!--renderComp=StockTable-->
  ```yaml
  - { name: Apple, price: 182.5, change: 1.2 }
  - { name: Pear, price: 96.1, change: -0.4 }
  ```
  there are two stocks.
- <!--renderComp=FileTree-->
  ```text
  src/
    index.js
    core/
      draw.js
  README.md
  ```
- a formula in an item:
  $$
  a^2 + b^2 = c^2
  $$
- > a quote in an item
  > on two lines
- start with the documents tagged <!--renderComp=Tag-->`guide`, then go on

1. an ordered item
2. another, with a block:
   ```sh
   pnpm dev
   ```
   and text after it
10. a wide marker moves the text column:
    ```json
    { "column": 4 }
    ```

- [ ] a task to do
- [x] a task done, with **bold**
  - [ ] a sub-task

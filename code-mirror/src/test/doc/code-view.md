# The views of a code block

A card, the default:

```js
const total = price * count;
console.log(total);
```

Numbered from 5, with a title:

```py title="area.py" lineNumbers=5
def area(width, height):
    return width * height

print(area(3, 4))
```

Plain lines:

```text view=plain
src/
  index.js
  LiveEditor.jsx
```

An icon, which opens its code:

```js view=icon title="total.js"
const total = price * count;
console.log(total);
```

In a list:

- a numbered block under the text of an item
  ```js lineNumbers
  const a = 1;
  const b = 2;
  ```
- ```sh view=icon title="install"
  pnpm install
  pnpm test
  ```
- text after the tile

The end.

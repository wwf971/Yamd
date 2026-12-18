# media

Four components for the files of a document: `Picture`, `Video`, `Audio` and `FileCard`. Each shows a file where it stands, or as a small icon that opens it, so that a document with many files stays short.

They are written as elements of an `.mdx` document. A Markdown document keeps its own form of a picture (`![what it shows](address)`), which the editor draws itself.

```mdx
<Picture src="asset:w7q3k2b6c5n" alt="A vector field with its curl" caption="The curl of a field" width={420} />

<Video src="talk.mp4" title="The talk" view="icon" />

<Audio src="https://example.org/interview.mp3" title="Interview" />

The report is here: <FileCard src="report.pdf" name="Report 2026" says="final version" />.
```

## Addresses

`src` is an address as the document writes it: a url, or a name that the page resolves. The components never build an address themselves. They ask the page (`assetUrlGet` of the editor's config, through `useAssetUrl`), and the page may take a moment to answer, for example when it has to ask a server for a signed address.

| state | shown |
| --- | --- |
| the address is being asked for | a dashed tile with the name of the file and "Looking for it…" |
| the page refused, or the file is not there | the same tile with the reason the page gave |
| no `src` is written yet | "It has no address yet: set one in its properties" |

So the same document works on every host: only the host knows where its files lie.

## The components

### Picture

| prop | type | what it says |
| --- | --- | --- |
| `src` | address | where the picture lies |
| `alt` | text | what the picture shows, for whoever cannot see it |
| `caption` | text | a line under the picture |
| `width` | number | how wide it is shown, in pixels. Left out: as wide as it is, up to the width of the text |

It stands on a row of its own (`layout: block`).

### Video

| prop | type | what it says |
| --- | --- | --- |
| `src` | address | where the film lies |
| `title` | text | what the film is; shown under it |
| `width` | number | how wide it is shown, in pixels |

Played where it stands, with the controls of the browser. Only its first data is fetched before it is played.

### Audio

| prop | type | what it says |
| --- | --- | --- |
| `src` | address | where the sound lies |
| `title` | text | what is heard; shown above the player |

Nothing of it is fetched before it is played.

### FileCard

A file of any kind, in a line of text (`layout: inline`): its name, and a way to open or save it.

| prop | type | what it says |
| --- | --- | --- |
| `src` | address | where the file lies |
| `name` | text | how it is called. Left out: the name of the file, read from its address |
| `says` | text | a few words about it |

Where the document is only read, a click opens the file. Where it is edited, a plain click puts the caret, and a click with Ctrl or Cmd opens the file, as for every link of the editor.

## Their views

| view | Picture, Video, Audio | FileCard |
| --- | --- | --- |
| `full` | the thing itself, where it stands | its name, with the few words about it and the name of its file |
| `icon` | a tile with its name. A press opens the thing in a panel floating under the tile; Escape or a press outside closes it. Nothing on the page moves | its name alone |

The view is kept in the source (`view="icon"`) and switched in the bar of the component.

## In the slash menu

`/picture` (`/image`, `/img`), `/video` (`/film`, `/movie`), `/audio` (`/sound`) and `/file` (`/attachment`) put an empty one at the caret, in `.mdx` documents. Its address is then set in its **Properties**.

## What they ask of the host

`assetUrlGet(src)` in the config of the editor, answering an address or a Promise of one. Without it, `src` is taken as the address.

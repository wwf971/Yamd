// A folder of the computer as the browser hands one over, read: by a picker of folders (file-pick.js isFolder), or
// by a drop. Pure but for the file system entries a drop carries; no part of the editor is needed here, so what
// draws a button for it loads this alone. What is done with a folder: file-take.js (a folder given whole).
//
//   folder   { name, itemList: [{ file, path }] }   its name, and every file under it, each with the way to it
//            below the folder ("inside/a.txt": the folders on the way, then its name)
//   folderOfPicked(fileList)     the folder a picker of folders answered, or null when it answered none
//   folderListOfDrop(transfer)   null when the drop carried no folder; else a Promise of { folderList, fileList }:
//                                its folders, and the files that lay beside them. Asked in the drop itself (the
//                                browser forgets what it carried once the drop is over)

const pathClean = (path) => String(path ?? '').split('/').filter((step) => step && step !== '.' && step !== '..').join('/');

// the folder a picker of folders answered: every file says where it lay, from the folder chosen
// ("Folder/inside/a.txt"). -> { name, itemList: [{ file, path }] }, or null when it answered none. exported for tests
export function folderOfPicked(fileList) {
  const list = [...(fileList || [])];
  if (list.length === 0) return null;
  const stepsOf = (file) => pathClean(file.webkitRelativePath || file.name).split('/');
  const name = stepsOf(list[0]).length > 1 ? stepsOf(list[0])[0] : '';
  return {
    name: name || 'Folder',
    itemList: list.map((file) => ({ file, path: (name ? stepsOf(file).slice(1) : stepsOf(file)).join('/') || file.name })),
  };
}

// every file under an entry of the file system a drop carried -> [{ file, path }], path from the entry down
async function entryItemListRead(entry, way = '') {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    return [{ file, path: `${way}${entry.name}` }];
  }
  const reader = entry.createReader();
  const itemList = [];
  // a reader answers a part at a time, until it answers none
  for (;;) {
    const partList = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (partList.length === 0) break;
    for (const part of partList) itemList.push(...await entryItemListRead(part, `${way}${entry.name}/`));
  }
  return itemList;
}

// what a drop carried, read: its folders (each with every file under it), and the files that lay beside them.
// The entries are asked for at once, while the drop is being heard
export function folderListOfDrop(transfer) {
  const entryList = [...(transfer?.items || [])].map((item) => (item.kind === 'file' && typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null));
  const fileList = [...(transfer?.files || [])];
  const dirList = entryList.filter((entry) => entry?.isDirectory);
  if (dirList.length === 0) return null;
  // (a file beside a folder: the one of the same place in the list the drop carries)
  const looseList = fileList.filter((file, index) => !entryList[index]?.isDirectory);
  return Promise.all(dirList.map(async (entry) => {
    const itemList = await entryItemListRead(entry);
    // the way to each from below the folder itself
    return { name: entry.name, itemList: itemList.map(({ file, path }) => ({ file, path: path.slice(entry.name.length + 1) })) };
  })).then((folderList) => ({ folderList, fileList: looseList }));
}

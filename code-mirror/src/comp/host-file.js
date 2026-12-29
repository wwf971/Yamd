// What a host knows of the files it keeps, where the editor draws one: its name as the
// host says it (a file has a name of its own, and may have another in this document),
// and what can be done with it, behind the host's own button.
// Design: code-mirror/doc/comp-package.md#files-the-host-keeps
//
//   liveConfigBuild({
//     hostFile: {
//       isOf(src) -> boolean            whether the address names a file the host keeps
//       NameComp  { src, name, isReadOnly }                 in the head of the panel of its label or
//                                       its icon, in the place of its name; name: the words the document
//                                       shows it by. the editor then offers no field for the name
//       MenuComp  { src, name, isReadOnly, place, onOpenChange(isOpen), onClose() }
//                                       its button: at the end of that head (place 'panel'), and in the bar
//                                       of a picture shown full (place 'bar'). onClose closes the panel
//       isOpenInMenu(src) -> boolean    that menu opens the file: the editor then offers no Open of its own
//                                       for a picture, beside the menu or in its bar (absent: it does)
//       boxOpen(src, { name }) -> boolean   a file drawn alone in a box (a cell of a grid) was pressed: the host
//                                       shows it its own way (a dialog of its own), and the editor opens no panel
//                                       under it. false, or absent: the panel, as anywhere
//       isShown(src, { name, type }) -> boolean   the host shows what the file holds, in the panel of its label or
//                                       its icon: ShowComp is drawn there, under the facts of the file, and the panel
//                                       is as large as a thing looked at needs. asked as the panel opens
//       ShowComp  { src, name, type, size }     fills the room it is given (a flex item in a column, its height set)
//     },
//   })
//
// What the host draws over the page from there (a menu, a dialog) carries the attribute
// data-lv-float-part, so that a press in it is no press outside of the panel (float-part.js).
export function hostFileOf(liveConfig, src) {
  const hostFile = liveConfig?.hostFile;
  return src && typeof hostFile?.isOf === 'function' && hostFile.isOf(src) ? hostFile : null;
}

// whether the editor offers to open a file itself: not where the menu of the host does
export const isOpenOffered = (hostFile, src) => !(hostFile?.MenuComp && typeof hostFile.isOpenInMenu === 'function' && hostFile.isOpenInMenu(src));

// what the host shows of a file in the panel of its label: its component, or null
export function hostFileShowOf(hostFile, src, more) {
  return hostFile?.ShowComp && typeof hostFile.isShown === 'function' && hostFile.isShown(src, more) ? hostFile.ShowComp : null;
}

// a file alone in a box pressed: whether the host showed it itself
export function hostFileBoxOpen(hostFile, src, more) {
  if (!src || typeof hostFile?.boxOpen !== 'function') return false;
  try {
    return hostFile.boxOpen(src, more) !== false;
  } catch (error) {
    console.error('[live-editor] the host failed to open a file of a box', error);
    return false;
  }
}

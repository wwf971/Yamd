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

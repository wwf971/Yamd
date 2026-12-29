// The file dialog of the browser, opened by a press on a button of the editor.
//   filePick(done, { accept?, isMany?, isFolder? })   done(fileList) once files were chosen; not called when none was.
//                                    isFolder: a folder is chosen, and its files are answered, every one under it
//                                    (each says where it lay: file.webkitRelativePath, "Folder/inside/a.txt")

export function filePick(done, { accept = '', isMany = false, isFolder = false } = {}) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = isMany;
  if (isFolder) input.webkitdirectory = true;
  input.addEventListener('change', () => { if (input.files.length > 0) done([...input.files]); }, { once: true });
  input.click();
}

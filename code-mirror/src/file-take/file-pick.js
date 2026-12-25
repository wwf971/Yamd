// The file dialog of the browser, opened by a press on a button of the editor.
//   filePick(done, { accept?, isMany? })   done(fileList) once files were chosen; not called when none was

export function filePick(done, { accept = '', isMany = false } = {}) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = isMany;
  input.addEventListener('change', () => { if (input.files.length > 0) done([...input.files]); }, { once: true });
  input.click();
}

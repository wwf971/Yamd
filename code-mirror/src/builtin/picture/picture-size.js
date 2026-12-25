// The size of a picture as its size panel holds it until it is applied (PictureSizePanel.js).
// Design: picture.md#its-size
//
//   pictureSizeDraftBegin({ width, height }, { own, shown })   the draft a panel opens with
//      width, height   what its Markdown says (null: as large as it is)
//      own             { width, height } of the image itself (0 or null: not known yet)
//      shown           { width, height } it takes on the page now
//   pictureSizeDraftWidthSet(draft, width)       its width; with its proportions kept, its height too
//   pictureSizeDraftHeightSet(draft, height)     its height; with its proportions kept, its width too
//   pictureSizeDraftKeptSet(draft, isRatioKept)  its proportions kept or free
//   pictureSizeDraftPartSet(draft, percent)      a part of its own size
//   pictureSizeDraftPartGet(draft)               the part of its own size it is (a whole percent), or null
//   pictureSizeDraftWrite(draft)                 { width, height } to write: height null with proportions kept
//   pictureSizeDraftIsChanged(draft, begin)      whether it differs from what it opened with
//
// Draft = { width, height, isRatioKept, ratio, own }   ratio = height / width of the image, or null

export const PICTURE_SIZE_MIN = 16;
export const PICTURE_SIZE_MAX = 6000;
export const PICTURE_PART_LIST = Object.freeze([25, 50, 75, 100]);

const sizeOf = (size) => (size && size.width > 0 && size.height > 0 ? { width: size.width, height: size.height } : null);
const sizeClamp = (value) => (Number.isFinite(value) ? Math.min(PICTURE_SIZE_MAX, Math.max(PICTURE_SIZE_MIN, Math.round(value))) : null);

export function pictureSizeDraftBegin({ width = null, height = null } = {}, { own = null, shown = null } = {}) {
  const ownSize = sizeOf(own);
  const shownSize = sizeOf(shown);
  const ratio = ownSize ? ownSize.height / ownSize.width
    : (width && height ? height / width : (shownSize ? shownSize.height / shownSize.width : null));
  const widthBegin = sizeClamp(width || shownSize?.width || ownSize?.width || NaN);
  const heightAsRatio = ratio && widthBegin ? sizeClamp(widthBegin * ratio) : null;
  const heightBegin = width && height ? sizeClamp(height) : (heightAsRatio ?? sizeClamp(shownSize?.height ?? NaN));
  // its proportions are free when its Markdown gives a height they would not give
  const isRatioKept = !(width && height && heightAsRatio && Math.abs(heightBegin - heightAsRatio) > 1);
  return { width: widthBegin, height: heightBegin, isRatioKept, ratio, own: ownSize };
}

export function pictureSizeDraftWidthSet(draft, widthRaw) {
  const width = sizeClamp(widthRaw);
  if (width === null) return draft;
  const height = draft.isRatioKept && draft.ratio ? sizeClamp(width * draft.ratio) : draft.height;
  return { ...draft, width, height };
}

export function pictureSizeDraftHeightSet(draft, heightRaw) {
  const height = sizeClamp(heightRaw);
  if (height === null) return draft;
  const width = draft.isRatioKept && draft.ratio ? sizeClamp(height / draft.ratio) : draft.width;
  return { ...draft, width, height };
}

export function pictureSizeDraftKeptSet(draft, isRatioKept) {
  if (!isRatioKept) return { ...draft, isRatioKept: false };
  const height = draft.ratio && draft.width ? sizeClamp(draft.width * draft.ratio) : draft.height;
  return { ...draft, isRatioKept: true, height };
}

export function pictureSizeDraftPartSet(draft, percent) {
  if (!draft.own) return draft;
  return { ...draft, width: sizeClamp(draft.own.width * percent / 100), height: sizeClamp(draft.own.height * percent / 100) };
}

export function pictureSizeDraftPartGet(draft) {
  if (!draft.own || !draft.width) return null;
  const percent = Math.round(draft.width / draft.own.width * 100);
  const isSame = sizeClamp(draft.own.width * percent / 100) === draft.width && sizeClamp(draft.own.height * percent / 100) === draft.height;
  return isSame ? percent : null;
}

export function pictureSizeDraftWrite(draft) {
  if (!draft.width) return { width: null, height: null };
  return { width: draft.width, height: draft.isRatioKept ? null : draft.height };
}

export function pictureSizeDraftIsChanged(draft, begin) {
  return draft.width !== begin.width || draft.height !== begin.height || draft.isRatioKept !== begin.isRatioKept;
}

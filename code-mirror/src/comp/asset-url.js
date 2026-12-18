import { useEffect, useRef, useState } from 'react';

// The address of something a document names: a picture, a film, a file.
// A document writes a name ("asset:w7q3k2b6c5n", "img/curl.png", a url); the
// host says where it lies, with the assetUrlGet(src) of its config. That
// answer may be the address, or a Promise of it, for a host that has to ask
// for one (a signed address that lasts a while).
// Design: code-mirror/doc/comp-package.md#addresses
//
//   assetUrlResolve(assetUrlGet, src) -> Promise<address>
//   useAssetUrl(src, config) -> { url, isLoading, message }
//       config: what a component is given; url: '' until it is known;
//       message: why it could not be known

const thenableIs = (value) => Boolean(value) && typeof value.then === 'function';

// the answer of a host for a name: the address at once, or a Promise of it.
// with no host function, the name is the address
export function assetUrlAsk(assetUrlGet, src) {
  const name = String(src ?? '');
  if (typeof assetUrlGet !== 'function') return name;
  const answer = assetUrlGet(name);
  return thenableIs(answer) ? answer.then((url) => String(url ?? '')) : String(answer ?? '');
}

export function assetUrlResolve(assetUrlGet, src) {
  try {
    return Promise.resolve(assetUrlAsk(assetUrlGet, src));
  } catch (error) {
    return Promise.reject(error);
  }
}

export function useAssetUrl(src, config) {
  const assetUrlGet = config?.assetUrlGet ?? config?.liveConfig?.assetUrlGet;
  // the host is asked once for a name: what it answered is kept while the name stays
  const askRef = useRef(null);
  if (!askRef.current || askRef.current.src !== src || askRef.current.assetUrlGet !== assetUrlGet) {
    const ask = { src, assetUrlGet, answer: '', message: '' };
    try {
      ask.answer = assetUrlAsk(assetUrlGet, src);
      // a refusal is read below; until then it is not left without anyone to hear it
      if (thenableIs(ask.answer)) ask.answer.then(undefined, () => {});
    } catch (error) {
      ask.message = String(error?.message || error) || 'It could not be found';
    }
    askRef.current = ask;
  }
  const ask = askRef.current;
  const isLater = thenableIs(ask.answer);
  // what arrived of an answer that came later: { ask, url, message }
  const [arrived, arrivedSet] = useState(null);
  useEffect(() => {
    if (!isLater) return undefined;
    let isCurrent = true;
    ask.answer.then(
      (url) => { if (isCurrent) arrivedSet({ ask, url: String(url ?? ''), message: url ? '' : 'It has no address' }); },
      (error) => { if (isCurrent) arrivedSet({ ask, url: '', message: String(error?.message || error) || 'It could not be found' }); },
    );
    return () => { isCurrent = false; };
  }, [ask, isLater]);
  if (!isLater) return { src, url: ask.message ? '' : ask.answer, isLoading: false, message: ask.message };
  if (arrived && arrived.ask === ask) return { src, url: arrived.url, isLoading: false, message: arrived.message };
  return { src, url: '', isLoading: true, message: '' };
}

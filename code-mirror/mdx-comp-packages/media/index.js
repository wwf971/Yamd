// The package "media": its components by the names documents write.
// Design: doc/README.md
import { audioDefine, fileCardDefine, pictureDefine, videoDefine } from './Media.jsx';

export default {
  name: 'media',
  compByName: { Picture: pictureDefine, Video: videoDefine, Audio: audioDefine, FileCard: fileCardDefine },
};

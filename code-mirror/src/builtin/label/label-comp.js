// The components shown as a label or expanded: the text panel and the link.
// Design: ./label.md

import { compDefine } from '../../comp/comp-define.js';
import { TextPanel } from './TextPanel.jsx';
import { UrlLink } from './UrlLink.jsx';
import { TEXT_PANEL, URL_LINK, textPanelOptions, urlLinkOptions } from './label-options.js';
import './label.css';

export const labelCompByName = {
  [TEXT_PANEL]: compDefine(TextPanel, textPanelOptions),
  [URL_LINK]: compDefine(UrlLink, urlLinkOptions),
};

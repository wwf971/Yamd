// The MDX block as a component of a document. Design: ./mdx-doc.md

import { compDefine } from '../../comp/comp-define.js';
import { MdxBlockComp, MdxDocComp } from './MdxDocComp.jsx';
import { MDX_BLOCK, MDX_DOC, mdxBlockOptions, mdxDocOptions } from './mdx-doc-options.js';
import './mdx-doc.css';

// the fenced block, and the same block written in one line (a tag)
export const mdxDocCompByName = { [MDX_DOC]: compDefine(MdxDocComp, mdxDocOptions), [MDX_BLOCK]: compDefine(MdxBlockComp, mdxBlockOptions) };

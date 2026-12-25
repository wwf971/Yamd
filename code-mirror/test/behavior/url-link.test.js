// The rules of links (code-mirror/doc/behavior/url-link.md): what one is
// called, what is followed, what a new one is. What is drawn where:
// code-mirror/test/ui/url-link.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compDefine } from '../../src/comp/comp-define.js';
import { slashActionListOfCompGet } from '../../src/slash/slash-comp.js';
import { URL_LINK, urlLinkOptions, urlNameGet, urlOpenableIs } from '../../src/builtin/label/label-options.js';

test('url-link-1: a link with no title is named by its site', () => {
  assert.equal(urlNameGet('https://www.react.dev/learn?x=1'), 'react.dev');
  assert.equal(urlNameGet('http://localhost:3000/a'), 'localhost:3000');
  assert.equal(urlNameGet('mailto:someone@example.com'), 'someone@example.com');
  assert.equal(urlNameGet(''), '');
  assert.equal(urlLinkOptions.layout, 'inline');
});

test('url-link-7: only addresses of the web and of mail are followed', () => {
  for (const url of ['https://react.dev', 'http://example.com/a b'.replace(' ', '%20'), 'mailto:a@b.c', '  https://react.dev  ']) assert.equal(urlOpenableIs(url), true, url);
  for (const url of ['javascript:alert(1)', 'JavaScript:alert(1)', 'ftp://x.org', 'react.dev', 'data:text/html,x', '', 'https://']) assert.equal(urlOpenableIs(url), false, url);
});

test('url-link-9: /url (also found as /link) puts one with no title and no address in the line in MDX, its edit open; not in Markdown', () => {
  assert.equal(urlLinkOptions.sourceDefaultCreate({ compName: URL_LINK, docFormat: 'mdx' }).text, '<UrlLink title="" url="" />');
  assert.equal(urlLinkOptions.sourceDefaultCreate({ compName: URL_LINK, docFormat: 'md' }), undefined);
  const [action] = slashActionListOfCompGet({ [URL_LINK]: compDefine(() => null, urlLinkOptions) }).filter((one) => one.name === 'url');
  assert.ok(action && action.isInLine && action.aliasList.includes('link'));
  assert.equal(action.label, 'URL');
  assert.equal(action.run({ format: 'mdx' }).compEdited, URL_LINK);
  assert.equal(action.isOffered({ format: 'md' }), false);
});

import React from 'react';
import { HtmlRender } from '@wwf971/react-comp-misc';
import './0-cross-el-select.css';

const buildSpanHtml = (text, isEditable, indent = '  ', tagName = 'span') => {
  const attr = isEditable === undefined ? '' : isEditable ? 'contenteditable="true"' : 'contenteditable="false"';
  return text
    .split(' ')
    .map((word) => `${indent}<${tagName} class="test-cross-select-node"${attr ? ` ${attr}` : ''}>${word}</${tagName}>`)
    .join('\n');
};

const buildCaseHtml = (parentEditable, childEditable, text, tagName = 'span') => {
  const parentAttr = parentEditable ? 'contenteditable="true"' : 'contenteditable="false"';
  const spans = buildSpanHtml(text, childEditable, '    ', tagName);
  return [
    `<div class="test-cross-select-parent" ${parentAttr}>`,
    spans,
    `</div>`
  ].join('\n');
};

const CrossElementSelectTest = () => {
  const spanCases = [
    {
      title: 'Case 1: parent contentEditable true, child contentEditable true',
      html: buildCaseHtml(true, true, 'contentEditable=true span elements')
    },
    {
      title: 'Case 2: parent contentEditable true, child contentEditable unset(inherit)',
      html: buildCaseHtml(true, undefined, 'contentEditable unset span elements')
    },
    {
      title: 'Case 3: parent contentEditable true, child contentEditable false',
      html: buildCaseHtml(true, false, 'contentEditable=false span elements')
    },
    {
      title: 'Case 4: parent contentEditable false, child contentEditable true',
      html: buildCaseHtml(false, true, 'contentEditable=true span elements')
    },
    {
      title: 'Case 5: parent contentEditable false, child contentEditable false',
      html: buildCaseHtml(false, false, 'contentEditable=false span elements')
    }
  ];
  const divCases = [
    {
      title: 'Case 6: parent contentEditable true, child contentEditable true',
      html: buildCaseHtml(true, true, 'contentEditable=true div elements', 'div')
    },
    {
      title: 'Case 7: parent contentEditable true, child contentEditable unset(inherit)',
      html: buildCaseHtml(true, undefined, 'contentEditable unset div elements', 'div')
    },
    {
      title: 'Case 8: parent contentEditable true, child contentEditable false',
      html: buildCaseHtml(true, false, 'contentEditable=false div elements', 'div')
    },
    {
      title: 'Case 9: parent contentEditable false, child contentEditable true',
      html: buildCaseHtml(false, true, 'contentEditable=true div elements', 'div')
    },
    {
      title: 'Case 10: parent contentEditable false, child contentEditable false',
      html: buildCaseHtml(false, false, 'contentEditable=false div elements', 'div')
    }
  ];
  const groupList = [
    { label: 'Span elements', caseList: spanCases },
    { label: 'Div elements', caseList: divCases },
  ];

  return (
    <div className="test-cross-select">
      <p className="tester-note">
        Each case shows its HTML at the left and the same HTML rendered at the right: drag a selection across the boxes of a case to see where it can go.
      </p>
      {groupList.map((group) => (
        <section key={group.label} className="tester-section">
          <div className="tester-section-label">{group.label}</div>
          <div className="test-cross-select-list">
            {group.caseList.map((item) => (
              <HtmlRender
                key={item.title}
                className="test-cross-select-case"
                title={item.title}
                rawHtml={item.html}
                isEditable={false}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

export default CrossElementSelectTest;

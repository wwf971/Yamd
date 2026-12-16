import React from 'react';
import { observer } from 'mobx-react-lite';
import { PortalSwitcher } from '@wwf971/react-doc';
import { TesterShell } from './TesterShell.jsx';

// A portal of the test page: the tests of one part of Yamd. The part is the
// parameter of the portal (data.param.partId), so switching parts is
// switching portals, with the switcher of the page at the top left. The
// test shown is the place of the portal: it is kept in the address
// (?portal=…&at=cm-list-edit), so a test is a link, a reload opens it again
// and Back goes to the test before.
export const TesterPortal = observer(function TesterPortal({ data = {}, config = {} }) {
  const portal = config.portal;
  return (
    <TesterShell
      data={{ partId: String(data.param?.partId || ''), itemKey: String(portal?.at || '') }}
      config={{ headSlot: <PortalSwitcher /> }}
      onEvent={(eventType, eventData) => {
        if (eventType === 'itemSelect') portal?.atSet?.(eventData.itemKey);
      }}
    />
  );
});

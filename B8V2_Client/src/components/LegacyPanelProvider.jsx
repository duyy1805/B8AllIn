import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import LegacyDocumentPanel from './LegacyDocumentPanel';

const LegacyPanelContext = createContext(null);

export function LegacyPanelProvider({ children }) {
  const [id, setId] = useState(null);
  const close = useCallback(() => setId(null), []);
  const value = useMemo(() => ({ id, open: setId, close }), [id, close]);
  return <LegacyPanelContext.Provider value={value}>
    <div className={`legacy-panel-layout ${id ? 'has-legacy-panel' : ''}`}>
      <div className="legacy-panel-content" onClickCapture={event => {
        // Selecting a current document returns to its page's own detail panel.
        if (event.target.closest('.process-table .ant-table-tbody > tr') && !event.target.closest('.legacy-workspace')) close();
      }}>{children}</div>
      {id && <LegacyDocumentPanel key={id} id={id} onClose={close} />}
    </div>
  </LegacyPanelContext.Provider>;
}

export const useLegacyPanel = () => useContext(LegacyPanelContext);

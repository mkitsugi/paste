import { useState, useEffect } from 'react';
import { ClipboardPanel } from './components/ClipboardPanel';
import { SettingsPanel } from './components/SettingsPanel';

function App() {
  const [route, setRoute] = useState(window.location.hash);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // 設定画面
  if (route === '#/settings') {
    return <SettingsPanel />;
  }

  // クリップボードパネル（デフォルト）
  return (
    <div className="h-screen w-screen overflow-hidden">
      <ClipboardPanel />
    </div>
  );
}

export default App;

import React, { useState, useEffect } from 'react';
import TitleBar from './components/TitleBar';
import Dashboard from './components/Dashboard';
import VideoRecorder from './components/VideoRecorder';
import SourcePicker from './components/SourcePicker';
import ScheduleDialog from './components/ScheduleDialog';
import AnnotationEditor from './components/AnnotationEditor';
import ScrollCapture from './components/ScrollCapture';
import Settings from './components/Settings';
import RegionSelector from './components/RegionSelector';
import styles from './App.module.css';

type Route = 'dashboard' | 'video' | 'window-picker' | 'screen-picker' | 'schedule' | 'annotate' | 'scroll' | 'settings' | 'region-select';

function App() {
  const [route, setRoute] = useState<Route>('dashboard');
  const [routeParams, setRouteParams] = useState<Record<string, string>>({});
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    // Check hash for initial route (e.g., region-select overlay)
    const hash = window.location.hash.replace('#/', '');
    if (hash.startsWith('region-select')) {
      setRoute('region-select');
      // Parse display index from URL: /region-select?idx=0
      const match = hash.match(/idx=(\d+)/);
      if (match) {
        setRouteParams({ idx: match[1] });
      }
      return;
    }

    // Listen for navigation from main process
    const cleanup = window.electronAPI.on('navigate', (path: string): void => {
      const [routePath, query] = path.split('?');
      const cleanRoute = routePath.replace('/', '') as Route;

      const params: Record<string, string> = {};
      if (query) {
        const searchParams = new URLSearchParams(query);
        searchParams.forEach((value, key) => {
          params[key] = value;
        });
      }

      setRouteParams(params);
      setRoute(cleanRoute || 'dashboard');
    });

    // Load theme
    window.electronAPI.getSettings().then((settings) => {
      setTheme(settings.theme);
    });

    return cleanup;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Region selector is a special full-screen overlay (one per display)
  if (route === 'region-select') {
    return <RegionSelector displayIndex={parseInt(routeParams.idx || '0', 10)} />;
  }

  return (
    <div className={styles.app}>
      <TitleBar />
      <div className={styles.content}>
        {route === 'dashboard' && <Dashboard onNavigate={(r) => setRoute(r as Route)} />}
        {route === 'video' && <VideoRecorder onBack={() => setRoute('dashboard')} />}
        {route === 'screen-picker' && (
          <SourcePicker
            mode="screen"
            onSelect={async (sourceId) => {
              await window.electronAPI.captureFullscreen(sourceId);
              setRoute('dashboard');
            }}
            onBack={() => setRoute('dashboard')}
          />
        )}
        {route === 'window-picker' && (
          <SourcePicker
            mode="screenshot"
            onSelect={async (sourceId) => {
              await window.electronAPI.captureWindow(sourceId);
              setRoute('dashboard');
            }}
            onBack={() => setRoute('dashboard')}
          />
        )}
        {route === 'schedule' && <ScheduleDialog onBack={() => setRoute('dashboard')} />}
        {route === 'annotate' && (
          <AnnotationEditor
            imagePath={routeParams.path || ''}
            onBack={() => setRoute('dashboard')}
          />
        )}
        {route === 'scroll' && <ScrollCapture onBack={() => setRoute('dashboard')} />}
        {route === 'settings' && (
          <Settings
            onBack={() => setRoute('dashboard')}
            onThemeChange={setTheme}
          />
        )}
      </div>
    </div>
  );
}

export default App;

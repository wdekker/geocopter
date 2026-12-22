import { GameMap } from './components/Map';
import { LanguageProvider } from './contexts/LanguageContext';


function App() {
  return (
    <LanguageProvider>
      <div style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#1a1a1a', // Dark theme background
        color: 'white',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        {/* ... application layer */}
        <GameMap />
      </div>
    </LanguageProvider>
  );
}

export default App;

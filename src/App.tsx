import { GameMap } from './components/Map';
import { LanguageProvider } from './contexts/LanguageContext';
import styles from './App.module.css';

function App() {
    return (
        <LanguageProvider>
            <div className={styles.shell}>
                <GameMap />
            </div>
        </LanguageProvider>
    );
}

export default App;

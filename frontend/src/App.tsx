import './App.css'
import './studioControls.css'
import EditorPage from './pages/EditorPage'
import { UiLanguageProvider } from './uiLanguage'

export default function App() {
  return <UiLanguageProvider><EditorPage /></UiLanguageProvider>
}

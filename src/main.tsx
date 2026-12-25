import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles.css'
import { bcp47 } from './i18n'
import { App } from './App'

document.documentElement.lang = bcp47
createRoot(document.getElementById('app')!).render(<App />)

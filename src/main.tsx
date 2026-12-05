import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import App from './App'
import { stripTrackingParams } from './privacy/urlHygiene'
import './styles/tailwind.css'

// Remove click IDs and arbitrary query parameters before anything else reads the URL.
stripTrackingParams()

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)

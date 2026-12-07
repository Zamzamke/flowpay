import { createContext } from 'react'

// Kept in its own file so AuthContext.jsx exports only a component, which
// Vite's hot reload needs during development.
export const AuthContext = createContext(null)

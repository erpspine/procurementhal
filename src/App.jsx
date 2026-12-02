import { useEffect, useState } from 'react'
import ProcurementForm from './ProcurementForm.jsx'
import Admin from './Admin.jsx'
import './App.css'

// Hash routing keeps this working from any folder on Apache:
//   /procurement/          -> form for Heads of Department
//   /procurement/#/admin   -> admin view (login required)
export default function App() {
  const [hash, setHash] = useState(window.location.hash)

  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return hash.startsWith('#/admin') ? <Admin /> : <ProcurementForm />
}

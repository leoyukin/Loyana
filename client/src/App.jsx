import { useState, useEffect } from "react"
import { getHealth } from "./api/health.js"


function App() {

  const [status, setStatus] = useState('loading')
  const [uptime, setUpTime] = useState(null);

  useEffect(() => {
    getHealth()
      .then((data) => {
        setStatus('online')
        setUpTime(Math.round(data.uptime))
      })
      .catch(() => {
        setStatus('offline')
      })

  }, [])

  return (
    <>
      <h1>Loyana</h1>
      {status === 'loading' && <p>Checking server...</p>}
      {status === 'online' && <p> online (uptime {uptime}s)</p>}
      {status === 'offline' && <p> offline</p>}
    </>
  )
}

export default App

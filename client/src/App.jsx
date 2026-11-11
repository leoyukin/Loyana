import { useState, useEffect } from "react"
import { getHealth } from "./api/health.js"
import { getMe } from "./api/auth.js";
import AuthWindow from "./components/AuthWindow.jsx";
import MainHub from "./components/MainHub.jsx";


function App() {

  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true)
  const [status, setStatus] = useState('loading')
  const [uptime, setUpTime] = useState(null);

  useEffect(() => {
    getHealth()
      .then((data) => {
        setStatus('online');
        setUpTime(Math.round(data.uptime));
      })
      .catch(() => setStatus('offline'));

    getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecking(false));

  }, []);

  if (authChecking) {
    return (
      <div className="page-center">
        <div className="hub-badge">
          [booting layona-hub
          <span className="wave-dot">.</span>
          <span className="wave-dot">.</span>
          <span className="wave-dot">.</span>]
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthWindow onAuthSuccess={(loggedinUser) => setUser(loggedinUser)} />
  }

  return (
    <MainHub
      user={user}
      healthStatus={status}
      uptime={uptime}
      onLogout={() => setUser(null)}
    />
  );
}

export default App

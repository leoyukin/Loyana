import { useState, useEffect } from "react"
import { getHealth } from "./api/health.js"
import { getMe } from "./api/auth.js";
import AuthWindow from "./components/AuthWindow.jsx";
import MainHub from "./components/MainHub.jsx";
import NotFoundScreen from "./components/NotFoundScreen.jsx";
import Ps2Orbs from "./components/Ps2Orbs.jsx";


function App() {

  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true)
  const [status, setStatus] = useState('loading')
  const [uptime, setUpTime] = useState(null);

  useEffect(() => {
    const savedPalette = localStorage.getItem('loyana_palette');
    if (savedPalette) {
      document.documentElement.dataset.theme = savedPalette;
    }
    const savedGlass = localStorage.getItem('loyana_glass');
    document.documentElement.dataset.glass = savedGlass === 'false' ? 'off' : 'on';

    function handlePopState() {
      setPathname(window.location.pathname);
    }
    window.addEventListener('popstate', handlePopState);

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

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  if (pathname !== '/') {
    return (
      <NotFoundScreen
        pathname={pathname}
        onGoHome={() => {
          window.history.pushState(null, '', '/');
          setPathname('/');
        }}
      />
    );
  }

  if (authChecking) {
    return (
      <div className="page-center">
        <div className="ps2-boot-stack">
          <Ps2Orbs size={88} />
          <div className="hub-badge">
            [booting loyana-hub
            <span className="wave-dot">.</span>
            <span className="wave-dot">.</span>
            <span className="wave-dot">.</span>]
          </div>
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

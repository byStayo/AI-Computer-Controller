import { useState, useEffect, useCallback } from 'react';
import QRLanding from './components/QRLanding';
import ChatBox from './components/ChatBox';
import VideoCanvas from './components/VideoCanvas';
import { jwtDecode } from 'jwt-decode';
import type { ConnectionMode } from './utils/types';

interface DecodedToken {
  exp: number;
  sub: string;
}

const APP_STATE_KEY = 'oiRemoteAppState';

interface StoredAppState {
  wsUrl: string;
  token: string;
  streamUrl: string;
}

function App() {
  const [wsUrl, setWsUrl] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isPaired, setIsPaired] = useState(false);
  const [showStream, setShowStream] = useState(false);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode | null>(null);

  const constructStreamUrl = useCallback((currentWsUrl: string | null) => {
    if (!currentWsUrl) return null;
    try {
      const url = new URL(currentWsUrl);
      const httpProtocol = url.protocol === 'wss:' ? 'https:' : 'http:';
      const currentToken = localStorage.getItem('oiRemoteToken');
      return `${httpProtocol}//${url.host}/stream${currentToken ? '?token=' + currentToken : ''}`;
    } catch (e) {
      console.error('Error constructing stream URL:', e);
      return null;
    }
  }, []);

  useEffect(() => {
    const savedStateRaw = localStorage.getItem(APP_STATE_KEY);
    if (!savedStateRaw) return;
    try {
      const savedState = JSON.parse(savedStateRaw) as StoredAppState;
      if (savedState.token && savedState.wsUrl) {
        const decoded: DecodedToken = jwtDecode(savedState.token);
        if (decoded.exp * 1000 > Date.now()) {
          setToken(savedState.token);
          setWsUrl(savedState.wsUrl);
          setStreamUrl(constructStreamUrl(savedState.wsUrl));
          setIsPaired(true);
          setConnectionMode('live');
          localStorage.setItem('oiRemoteToken', savedState.token);
        } else {
          localStorage.removeItem(APP_STATE_KEY);
        }
      }
    } catch {
      localStorage.removeItem(APP_STATE_KEY);
    }
  }, [constructStreamUrl]);

  const handleSuccessfulPairing = (newWsUrl: string, newToken: string) => {
    const newStreamUrl = constructStreamUrl(newWsUrl);
    setWsUrl(newWsUrl);
    setToken(newToken);
    setStreamUrl(newStreamUrl);
    setIsPaired(true);
    setConnectionMode('live');
    localStorage.setItem('oiRemoteToken', newToken);
    localStorage.setItem(
      APP_STATE_KEY,
      JSON.stringify({ wsUrl: newWsUrl, token: newToken, streamUrl: newStreamUrl }),
    );
  };

  const handleStartDemo = () => {
    setConnectionMode('demo');
    setIsPaired(true);
    setWsUrl(null);
    setToken(null);
    setStreamUrl(null);
    setShowStream(false);
  };

  const handleDisconnect = useCallback(() => {
    setIsPaired(false);
    setWsUrl(null);
    setToken(null);
    setStreamUrl(null);
    setShowStream(false);
    setConnectionMode(null);
    localStorage.removeItem(APP_STATE_KEY);
    localStorage.removeItem('oiRemoteToken');
  }, []);

  const toggleStreamVisibility = () => {
    setShowStream((prev) => !prev);
  };

  if (!isPaired || !connectionMode) {
    return (
      <QRLanding
        onTokenAndUrlReceived={handleSuccessfulPairing}
        onStartDemo={handleStartDemo}
      />
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#0f1419]">
      <ChatBox
        wsUrl={wsUrl}
        token={token}
        mode={connectionMode}
        onDisconnect={handleDisconnect}
        toggleStream={toggleStreamVisibility}
        isStreamVisible={showStream}
      />
      {streamUrl && <VideoCanvas streamUrl={streamUrl} showStream={showStream} />}
    </div>
  );
}

export default App;

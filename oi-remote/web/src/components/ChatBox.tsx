import React, { useState, useEffect, useRef, FormEvent, useCallback } from 'react';
import {
  FiSend,
  FiVideo,
  FiVideoOff,
  FiPower,
  FiCheckCircle,
  FiAlertTriangle,
  FiZap,
} from 'react-icons/fi';
import MessageBubble from './MessageBubble';
import { buildDemoReply, streamText } from '../utils/demoGenerator';
import type { ChatMessage, ConnectionMode } from '../utils/types';

interface ChatBoxProps {
  wsUrl: string | null;
  token: string | null;
  mode: ConnectionMode;
  onDisconnect: () => void;
  toggleStream: () => void;
  isStreamVisible: boolean;
}

const SUGGESTIONS = [
  'List files on my desktop',
  'Open the browser and search for local weather',
  'Take a screenshot of the active window',
];

const ChatBox: React.FC<ChatBoxProps> = ({
  wsUrl,
  token,
  mode,
  onDisconnect,
  toggleStream,
  isStreamVisible,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(mode === 'demo');
  const [currentMode, setCurrentMode] = useState<'YOLO' | 'SAFE'>('YOLO');
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [demoTurn, setDemoTurn] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const pushMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'timestamp'> & { id?: string }) => {
    const full: ChatMessage = {
      id: msg.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date(),
      ...msg,
    };
    setMessages((prev) => [...prev, full]);
    return full.id;
  }, []);

  const updateMessage = useCallback((id: string, patch: Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  useEffect(() => {
    if (mode === 'demo') {
      setIsConnected(true);
      setMessages([
        {
          id: 'welcome',
          sender: 'system',
          text: 'Demo mode — generation streams locally (no desktop required).',
          timestamp: new Date(),
        },
      ]);
      return;
    }

    if (!wsUrl || !token) return;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      if (cancelled) return;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;
      setError(null);

      socket.onopen = () => {
        setIsConnected(true);
        setWs(socket);
        pushMessage({ sender: 'system', text: 'Connected to desktop agent.' });
        socket.send(JSON.stringify({ type: 'set_mode', payload: { mode: currentMode } }));
      };

      socket.onmessage = (event) => {
        try {
          const received = JSON.parse(event.data as string);

          if (received.type === 'response' || received.type === 'generation_delta') {
            const text =
              received.payload?.text ??
              received.payload?.delta ??
              (typeof received.payload === 'string' ? received.payload : '');
            const streaming = received.type === 'generation_delta' || received.payload?.streaming;

            setMessages((prev) => {
              const lastAi = [...prev].reverse().find((m) => m.sender === 'ai' && m.isStreaming);
              if (streaming && lastAi) {
                return prev.map((m) =>
                  m.id === lastAi.id ? { ...m, text: (m.text || '') + text } : m,
                );
              }
              if (streaming) {
                return [
                  ...prev,
                  {
                    id: `ai-${Date.now()}`,
                    sender: 'ai' as const,
                    text,
                    timestamp: new Date(),
                    isStreaming: true,
                  },
                ];
              }
              if (lastAi) {
                return prev.map((m) =>
                  m.id === lastAi.id
                    ? { ...m, text: text || m.text, isStreaming: false }
                    : m,
                );
              }
              return [
                ...prev,
                {
                  id: `ai-${Date.now()}`,
                  sender: 'ai' as const,
                  text: text || 'No reply from assistant.',
                  timestamp: new Date(),
                },
              ];
            });
            if (!streaming) setIsGenerating(false);
          } else if (received.type === 'generation_start') {
            setIsGenerating(true);
            setMessages((prev) => {
              if (prev.some((m) => m.sender === 'ai' && m.isStreaming)) return prev;
              return [
                ...prev,
                {
                  id: `ai-${Date.now()}`,
                  sender: 'ai' as const,
                  text: '',
                  timestamp: new Date(),
                  isStreaming: true,
                },
              ];
            });
          } else if (received.type === 'generation_end') {
            setMessages((prev) =>
              prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
            );
            setIsGenerating(false);
          } else if (received.type === 'stream_status') {
            pushMessage({
              sender: 'system',
              text: `Screen stream ${received.payload.status}.`,
            });
          } else if (received.type === 'mode_status') {
            pushMessage({
              sender: 'system',
              text: `Mode changed to ${received.payload.mode}.`,
            });
            setCurrentMode(received.payload.mode);
          } else if (received.type === 'error') {
            setIsGenerating(false);
            pushMessage({
              sender: 'system',
              kind: 'error',
              text: `Error: ${received.payload}`,
            });
            setError(`Server error: ${received.payload}`);
          }
        } catch {
          pushMessage({
            sender: 'system',
            kind: 'error',
            text: 'Received unparseable message from server.',
          });
        }
      };

      socket.onerror = () => {
        setError('WebSocket connection error. Attempting to reconnect…');
        pushMessage({ sender: 'system', kind: 'error', text: 'Connection error.' });
        setIsConnected(false);
      };

      socket.onclose = (event) => {
        setIsConnected(false);
        setWs(null);
        if (event.code === 4001) {
          setError(`Connection closed: ${event.reason || 'Authentication failed'}. Please re-pair.`);
          pushMessage({
            sender: 'system',
            kind: 'error',
            text: `Disconnected: ${event.reason || 'auth failed'}. Please re-pair.`,
          });
          onDisconnect();
        } else if (event.wasClean) {
          pushMessage({ sender: 'system', text: 'Disconnected.' });
        } else {
          setError('Connection lost. Retrying in 5 seconds…');
          pushMessage({ sender: 'system', text: 'Connection lost. Retrying…' });
          retryTimer = setTimeout(connect, 5000);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close(1000, 'Client initiated disconnect');
      }
      setWs(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsUrl, token, mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const runDemoGeneration = async (prompt: string) => {
    setIsGenerating(true);
    const reply = buildDemoReply(prompt, demoTurn);
    setDemoTurn((t) => t + 1);
    const id = pushMessage({ sender: 'ai', text: '', isStreaming: true });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      for await (const partial of streamText(reply, {
        chunkSize: 2,
        delayMs: 28,
        signal: controller.signal,
      })) {
        updateMessage(id, { text: partial, isStreaming: true });
      }
      updateMessage(id, { isStreaming: false });
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleSend = async (e?: FormEvent, preset?: string) => {
    e?.preventDefault();
    const text = (preset ?? input).trim();
    if (!text || isGenerating) return;
    if (mode === 'live' && !(ws && isConnected)) return;

    pushMessage({ sender: 'user', text });
    setInput('');

    if (mode === 'demo') {
      await runDemoGeneration(text);
      return;
    }

    setIsGenerating(true);
    // Placeholder so the UI shows generation immediately (server also sends generation_start).
    pushMessage({ sender: 'ai', text: '', isStreaming: true });
    ws?.send(JSON.stringify({ type: 'command', payload: { text } }));
  };

  const handleToggleMode = () => {
    const newMode = currentMode === 'YOLO' ? 'SAFE' : 'YOLO';
    if (mode === 'demo') {
      setCurrentMode(newMode);
      pushMessage({ sender: 'system', text: `Mode changed to ${newMode} (demo).` });
      return;
    }
    if (ws && isConnected) {
      ws.send(JSON.stringify({ type: 'set_mode', payload: { mode: newMode } }));
    }
  };

  const handleStreamToggle = () => {
    if (mode === 'demo') {
      toggleStream();
      pushMessage({
        sender: 'system',
        text: isStreamVisible ? 'Screen stream inactive (demo).' : 'Screen stream active (demo).',
      });
      return;
    }
    if (ws && isConnected) {
      const action = isStreamVisible ? 'STOP' : 'WATCH';
      ws.send(JSON.stringify({ type: 'control_stream', payload: { action } }));
      toggleStream();
    }
  };

  const canSend = (mode === 'demo' || (isConnected && !!ws)) && !isGenerating;

  const hasConversation = messages.some((m) => m.sender === 'user' || m.sender === 'ai');

  return (
    <div className="flex flex-col h-full max-h-screen overflow-hidden relative">
      <div className="app-atmosphere" aria-hidden="true" />

      <header className="relative z-10 border-b border-white/10 bg-[#12161b]/90 backdrop-blur-md">
        <div className="flex justify-between items-center px-4 py-3 gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.22em] text-teal-400/90">OI Remote</p>
            <h2 className="text-lg font-semibold text-stone-50 truncate font-display">
              Desktop Control
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border ${
                mode === 'demo'
                  ? 'border-amber-400/40 text-amber-200 bg-amber-400/10'
                  : isConnected
                    ? 'border-teal-400/40 text-teal-200 bg-teal-400/10'
                    : 'border-stone-500/40 text-stone-400 bg-white/5'
              }`}
            >
              <FiZap size={12} />
              {mode === 'demo' ? 'Demo' : isConnected ? 'Live' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={handleToggleMode}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 text-white ${
                currentMode === 'YOLO'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {currentMode === 'YOLO' ? <FiAlertTriangle size={14} /> : <FiCheckCircle size={14} />}
              <span>{currentMode}</span>
            </button>
            <button
              type="button"
              onClick={handleStreamToggle}
              className="p-2 text-stone-300 hover:text-teal-300 transition-colors"
              title={isStreamVisible ? 'Hide Stream' : 'Watch Stream'}
            >
              {isStreamVisible ? <FiVideoOff size={18} /> : <FiVideo size={18} />}
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              className="p-2 text-stone-300 hover:text-rose-400 transition-colors"
              title="Disconnect"
            >
              <FiPower size={18} />
            </button>
          </div>
        </div>
        {!isConnected && mode === 'live' && (
          <div className="text-center text-xs py-1.5 bg-amber-400 text-amber-950 font-semibold">
            {error || 'Attempting to connect…'}
          </div>
        )}
      </header>

      <div className="relative z-10 flex-grow overflow-y-auto px-3 sm:px-5 py-4 space-y-3.5">
        {messages
          .filter((m) => m.sender === 'system')
          .map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}

        {!hasConversation && (
          <div className="min-h-[45vh] flex flex-col items-center justify-center text-center px-4 animate-fade-in">
            <div className="w-16 h-16 rounded-2xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center mb-5 animate-pulse-soft">
              <FiZap className="text-teal-300" size={28} />
            </div>
            <h3 className="font-display text-2xl text-stone-50 mb-2">Nothing generated yet</h3>
            <p className="text-stone-400 max-w-sm mb-6 text-sm leading-relaxed">
              Send a command and watch the reply stream in. Generation used to fail silently — replies
              now appear as they are produced.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2 justify-center w-full max-w-lg">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!canSend}
                  onClick={() => handleSend(undefined, s)}
                  className="text-left text-sm px-3 py-2.5 rounded-xl border border-white/10 bg-white/5 text-stone-200 hover:border-teal-400/40 hover:bg-teal-500/10 transition-colors disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages
          .filter((m) => m.sender !== 'system')
          .map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}

        {isGenerating && !messages.some((m) => m.isStreaming) && (
          <div className="flex justify-start animate-rise">
            <div className="bg-[#1c2228] border border-white/10 rounded-2xl rounded-bl-md px-4 py-3">
              <div className="flex items-center gap-2 text-stone-400 text-sm">
                <span className="gen-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                Generating…
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="relative z-10 border-t border-white/10 bg-[#12161b]/95 backdrop-blur-md p-3"
      >
        <div className="flex items-end gap-2 bg-[#1c2228] border border-white/10 rounded-2xl px-2 py-1.5 focus-within:border-teal-500/50 transition-colors">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === 'demo'
                ? 'Ask the demo interpreter…'
                : isConnected
                  ? 'Chat with your desktop…'
                  : 'Connecting…'
            }
            className="flex-grow p-3 bg-transparent text-stone-100 placeholder-stone-500 focus:outline-none disabled:opacity-50 text-[15px]"
            disabled={mode === 'live' && !isConnected}
          />
          <button
            type="submit"
            disabled={!canSend || !input.trim()}
            className="m-1 p-2.5 rounded-xl bg-teal-600 text-white hover:bg-teal-500 disabled:bg-stone-700 disabled:text-stone-500 transition-colors"
            aria-label="Send"
          >
            <FiSend size={18} />
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatBox;

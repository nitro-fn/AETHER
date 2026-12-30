import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  History,
  Layers,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AIConversation, AIMessage } from '../types';
import { AttendentGhost, GhostMood } from './AttendentGhost';

interface AttendentPanelProps {
  onClose: () => void;
  onBookmarkCurrent?: () => void;
  onReplayIntro?: () => void;
}

export const AttendentPanel: React.FC<AttendentPanelProps> = ({ onClose, onReplayIntro }) => {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('conv-default');
  const [input, setInput] = useState('');
  const [mood, setMood] = useState<GhostMood>('excited');
  const [loading, setLoading] = useState(false);
  const [includePage, setIncludePage] = useState(true);
  const [includeTabs, setIncludeTabs] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [voiceOutput, setVoiceOutput] = useState(false);
  const [listening, setListening] = useState(false);

  const [aiConfig, setAiConfig] = useState({
    provider: 'aether' as 'aether' | 'auto' | 'gemini' | 'openai' | 'anthropic' | 'custom',
    model: 'aether-core-1',
    apiKey: '',
    baseUrl: '',
    hasKey: false,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setMood('idle'), 700);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    window.aether?.ai.getConversations().then((list: AIConversation[]) => {
      if (list && list.length > 0) {
        setConversations(list);
        setActiveConvId(list[0].id);
      } else {
        const fresh: AIConversation = {
          id: `conv-${Date.now()}`,
          title: 'New Conversation',
          messages: [],
          updatedAt: Date.now(),
        };
        setConversations([fresh]);
        setActiveConvId(fresh.id);
      }
    });
    window.aether?.ai.getConfig().then((cfg: any) => {
      if (cfg) {
        setAiConfig((prev) => ({
          ...prev,
          provider: cfg.provider,
          model: cfg.model,
          baseUrl: cfg.baseUrl || '',
          hasKey: cfg.hasKey,
        }));
      }
    });
  }, []);

  const activeConv = conversations.find((c) => c.id === activeConvId) || {
    id: activeConvId,
    title: 'New Conversation',
    messages: [],
    updatedAt: Date.now(),
  };
  const localMode = aiConfig.provider === 'aether' || (aiConfig.provider === 'auto' && !aiConfig.hasKey);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv.messages.length, loading]);

  const startNewConversation = () => {
    const fresh: AIConversation = {
      id: `conv-${Date.now()}`,
      title: 'New Conversation',
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvId(fresh.id);
    setShowHistory(false);
    setMood('excited');
    setTimeout(() => setMood('idle'), 600);
  };

  const speakText = (text: string) => {
    if (!voiceOutput || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
    utter.rate = 1.02;
    utter.pitch = 1.08;
    window.speechSynthesis.speak(utter);
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || loading) return;

    if (!customText) setInput('');
    const userMsg: AIMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };

    const updatedMessages = [...activeConv.messages, userMsg];
    const updatedConv: AIConversation = {
      ...activeConv,
      title: activeConv.messages.length === 0 ? text.slice(0, 36) : activeConv.title,
      messages: updatedMessages,
      updatedAt: Date.now(),
    };

    setConversations((prev) => {
      const exists = prev.some((c) => c.id === updatedConv.id);
      return exists ? prev.map((c) => (c.id === updatedConv.id ? updatedConv : c)) : [updatedConv, ...prev];
    });
    await window.aether.ai.saveConversation(updatedConv);

    setLoading(true);
    setMood('thinking');

    const res = await window.aether.ai.sendMessage({
      conversationId: updatedConv.id,
      message: text,
      includePageContext: includePage,
      includeTabsContext: includeTabs,
    });

    setLoading(false);

    if (res.error === 'NO_API_KEY') {
      setShowConfig(true);
      setMood('sleepy');
      return;
    }

    const replyText = res.error ? `Connection note: ${res.error}` : res.reply;
    const aiMsg: AIMessage = {
      id: `msg-${Date.now() + 1}`,
      role: 'assistant',
      content: replyText,
      timestamp: Date.now(),
    };

    const finalConv: AIConversation = {
      ...updatedConv,
      messages: [...updatedMessages, aiMsg],
      updatedAt: Date.now(),
    };

    setConversations((prev) => prev.map((c) => (c.id === finalConv.id ? finalConv : c)));
    await window.aether.ai.saveConversation(finalConv);

    setMood('speaking');
    speakText(replyText);
    setTimeout(() => setMood('idle'), 1800);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (listening) {
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await window.aether.ai.setConfig({
      provider: aiConfig.provider,
      model: aiConfig.model,
      apiKey: aiConfig.apiKey,
      baseUrl: aiConfig.baseUrl,
      keepKey: !aiConfig.apiKey && aiConfig.hasKey,
    });
    setAiConfig((prev) => ({ ...prev, hasKey: res.hasKey }));
    setShowConfig(false);
    setMood('excited');
    setTimeout(() => setMood('idle'), 600);
  };

  return (
    <div
      className="animate-panel"
      style={{
        width: 370,
        height: '100%',
        borderLeft: '1px solid var(--border-hairline)',
        background: 'var(--bg-chrome-glass)',
        backdropFilter: 'blur(28px)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* Top Header with Ghost Character */}
      <div
        style={{
          padding: '12px 14px 10px',
          borderBottom: '1px solid var(--border-hairline)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 2 }}>
          <button className="icon-btn" onClick={startNewConversation} title="New Conversation">
            <Plus size={14} />
          </button>
          <button
            className={`icon-btn ${showHistory ? 'active' : ''}`}
            onClick={() => {
              setShowHistory((v) => !v);
              setShowConfig(false);
            }}
            title="Conversation History"
          >
            <History size={14} />
          </button>
        </div>

        <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 2 }}>
          {onReplayIntro && (
            <button className="icon-btn" onClick={onReplayIntro} title="Replay Welcome Tour">
              <RotateCcw size={14} />
            </button>
          )}
          <button
            className={`icon-btn ${voiceOutput ? 'active' : ''}`}
            onClick={() => setVoiceOutput((v) => !v)}
            title="Toggle Spoken Responses"
          >
            {voiceOutput ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button
            className={`icon-btn ${showConfig ? 'active' : ''}`}
            onClick={() => {
              setShowConfig((v) => !v);
              setShowHistory(false);
            }}
            title="AI Model & API Settings"
          >
            <Settings2 size={14} />
          </button>
          <button className="icon-btn" onClick={onClose} title="Close Attendent">
            <X size={14} />
          </button>
        </div>

        <AttendentGhost
          mood={mood}
          size={66}
          onClick={() => {
            setMood('excited');
            setTimeout(() => setMood('idle'), 550);
          }}
        />
        <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.16em', marginTop: 2 }}>ATTENDENT</div>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          {loading ? 'Thinking...' : localMode ? 'Aether Core Â· offline, no key needed' : `${aiConfig.provider} Â· ${aiConfig.model}`}
        </div>
      </div>

      {/* Config View */}
      {showConfig ? (
        <form onSubmit={saveConfig} style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>AI Engine Configuration</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Aether Core is built in and works with no key. External providers are optional overrides.
          </div>
          <label style={labelStyle}>
            Engine
            <select
              value={aiConfig.provider}
              onChange={(e) => {
                const p = e.target.value as any;
                const defaultModels: Record<string, string> = {
                  aether: 'aether-core-1',
                  auto: 'auto',
                  gemini: 'gemini-2.5-flash',
                  openai: 'gpt-4o-mini',
                  anthropic: 'claude-3-5-sonnet-latest',
                  custom: 'llama3.2',
                };
                setAiConfig({ ...aiConfig, provider: p, model: defaultModels[p] });
              }}
              style={inputStyle}
            >
              <option value="aether">Aether Core (built in, no API key)</option>
              <option value="auto">Auto-detect from API key</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="custom">Custom / Local Ollama</option>
            </select>
          </label>

          {!localMode && (
            <>
              <label style={labelStyle}>
                Model
                <input
                  value={aiConfig.model}
                  onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                  style={inputStyle}
                />
              </label>

              <label style={labelStyle}>
                API Key {aiConfig.hasKey ? '(Saved â€” enter new key to replace)' : ''}
                <input
                  type="password"
                  placeholder="Paste your API key..."
                  value={aiConfig.apiKey}
                  onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                  style={inputStyle}
                />
              </label>

              {(aiConfig.provider === 'custom' || aiConfig.provider === 'auto') && (
                <label style={labelStyle}>
                  Base URL {aiConfig.provider === 'auto' ? '(optional, for custom endpoints)' : ''}
                  <input
                    placeholder="http://localhost:11434/v1"
                    value={aiConfig.baseUrl}
                    onChange={(e) => setAiConfig({ ...aiConfig, baseUrl: e.target.value })}
                    style={inputStyle}
                  />
                </label>
              )}
            </>
          )}

          <button type="submit" className="pill-btn" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
            {localMode ? 'Use Aether Core' : 'Save & Connect'}
          </button>
        </form>
      ) : showHistory ? (
        <div style={{ flex: 1, padding: 12, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>CONVERSATIONS</div>
          {conversations.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                setActiveConvId(c.id);
                setShowHistory(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 10px',
                borderRadius: 9,
                border: c.id === activeConvId ? '1px solid var(--border-strong)' : '1px solid var(--border-hairline)',
                background: c.id === activeConvId ? 'var(--bg-tab-active)' : 'var(--bg-surface)',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{c.title}</span>
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  const next = await window.aether.ai.deleteConversation(c.id);
                  setConversations(next);
                  if (c.id === activeConvId && next.length > 0) setActiveConvId(next[0].id);
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Chat Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activeConv.messages.length === 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.5, marginBottom: 8 }}>
                  Hi, I'm Attendent on Aether Core. No API key needed â€” I can summarize this page, compare open tabs, calculate, explain terms, or help you write.
                </div>
                {[
                  'Summarize the current webpage',
                  'Explain the key ideas on this page simply',
                  'Compare information across my open tabs',
                  'Explain HTTPS simply',
                  'What is 15% of 200?',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => handleSend(prompt)}
                    style={{
                      padding: '9px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--border-hairline)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: 12,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {activeConv.messages.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: '9px 12px',
                  borderRadius: 12,
                  border: '1px solid var(--border-hairline)',
                  background: m.role === 'user' ? 'var(--bg-tab-active)' : 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  userSelect: 'text',
                }}
              >
                {m.content}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Context Toggles + Input */}
          <div style={{ padding: 10, borderTop: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="pill-btn"
                onClick={() => setIncludePage((v) => !v)}
                style={{
                  fontSize: 11,
                  padding: '4px 9px',
                  background: includePage ? 'var(--bg-tab-active)' : 'transparent',
                  borderColor: includePage ? 'var(--border-strong)' : 'var(--border-hairline)',
                }}
              >
                <FileText size={11} /> Page Context
              </button>
              <button
                className="pill-btn"
                onClick={() => setIncludeTabs((v) => !v)}
                style={{
                  fontSize: 11,
                  padding: '4px 9px',
                  background: includeTabs ? 'var(--bg-tab-active)' : 'transparent',
                  borderColor: includeTabs ? 'var(--border-strong)' : 'var(--border-hairline)',
                }}
              >
                <Layers size={11} /> Open Tabs
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 8px 6px 12px',
                borderRadius: 12,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-surface)',
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Aether Core..."
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 12.5,
                  fontFamily: 'inherit',
                }}
              />
              <button type="button" className="icon-btn" onClick={toggleVoiceInput} title="Voice Input">
                {listening ? <MicOff size={14} /> : <Mic size={14} />}
              </button>
              <button type="submit" className="icon-btn" disabled={loading || !input.trim()} title="Send">
                <Send size={14} />
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  fontSize: 11.5,
  color: 'var(--text-secondary)',
};

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: 8,
  border: '1px solid var(--border-strong)',
  background: 'var(--bg-surface)',
  color: 'var(--text-primary)',
  fontSize: 12.5,
  outline: 'none',
};

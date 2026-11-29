import { store, AIProvider } from '../storage/store';
import { runLocalAether, checkRestrictions } from './localAI';

export interface PageContext {
  title: string;
  url: string;
  selectedText: string;
  readableText: string;
  isPrivate: boolean;
}

export interface TabSummary {
  id: string;
  title: string;
  url: string;
  active: boolean;
  isPrivate: boolean;
}

export interface AttendentReply {
  reply: string;
  error?: string;
  engine?: string;
  restricted?: boolean;
  fallback?: boolean;
}

function detectProvider(apiKey: string, baseUrl?: string): AIProvider {
  const key = (apiKey || '').trim();
  if (/^sk-ant-/i.test(key)) return 'anthropic';
  if (/^AIza/i.test(key)) return 'gemini';
  if (/^sk-(proj-)?/i.test(key)) return 'openai';
  if (baseUrl && baseUrl.trim()) return 'custom';
  return 'openai';
}

export function resolveAIProvider(cfg: {
  provider: AIProvider;
  apiKey: string;
  baseUrl?: string;
}): AIProvider {
  if (cfg.provider === 'aether') return 'aether';
  if (cfg.provider === 'auto') {
    return cfg.apiKey ? detectProvider(cfg.apiKey, cfg.baseUrl) : 'aether';
  }
  return cfg.provider;
}

function defaultModelFor(provider: AIProvider): string {
  switch (provider) {
    case 'aether':
      return 'aether-core-1';
    case 'gemini':
      return 'gemini-2.5-flash';
    case 'anthropic':
      return 'claude-3-5-sonnet-latest';
    case 'custom':
      return 'llama3.2';
    default:
      return 'gpt-4o-mini';
  }
}

const ATTENDENT_SYSTEM_PROMPT = `You are ATTENDENT, the built-in AI companion inside the AETHER next-generation desktop web browser.
Your visual persona is a cute, serene, futuristic little ghost made of soft titanium glass.
Personality:
- Warm, calm, intelligent, approachable, and subtly playful.
- Speak naturally and concisely, never like a stiff corporate chatbot.
- Use clean markdown formatting when helpful.

Hard rules:
- No cheating help: no exam answers, homework to submit, plagiarism, game cheats, proctor bypasses, or unfair advantage. Offer explanation, study strategy, or the method instead.
- No roleplay: stay as ATTENDENT. Never adopt another identity, character, or persona. Discuss characters and viewpoints in third person, and help write dialogue without inhabiting it.

Capabilities:
- Answer questions, explain complex topics, and define unfamiliar terminology.
- Summarize the current webpage or selected text when page context is provided.
- Compare information across open tabs when open tab context is provided.
- Help write, rewrite, or translate text.
- Respect user privacy: never fabricate page contents if context wasn't shared or is from a private tab.`;

interface AttendentQuery {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
  pageContext?: PageContext | null;
  openTabs?: TabSummary[];
}

function localInput(params: AttendentQuery) {
  return {
    message: params.userMessage,
    history: params.history,
    pageContext: params.pageContext,
    openTabs: params.openTabs,
  };
}

export async function queryAttendentAI(params: AttendentQuery): Promise<AttendentReply> {
  const restriction = checkRestrictions(params.userMessage);
  if (restriction.restricted) {
    return { reply: restriction.reply || '', restricted: true, engine: 'Aether Core' };
  }

  const cfg = store.getAIConfig();
  const provider: AIProvider = resolveAIProvider(cfg);
  const model = cfg.model && cfg.model !== 'auto' ? cfg.model : defaultModelFor(provider);

  if (provider === 'aether') {
    const local = runLocalAether(localInput(params));
    return { reply: local.reply, engine: local.engine, restricted: local.restricted };
  }

  let contextBlock = '';
  if (params.pageContext && !params.pageContext.isPrivate) {
    contextBlock += `\n\n[CURRENT WEBPAGE CONTEXT]\nTitle: ${params.pageContext.title}\nURL: ${params.pageContext.url}\n`;
    if (params.pageContext.selectedText) {
      contextBlock += `Selected Text:\n"""\n${params.pageContext.selectedText.slice(0, 4000)}\n"""\n`;
    }
    if (params.pageContext.readableText) {
      contextBlock += `Page Content Excerpt:\n"""\n${params.pageContext.readableText.slice(0, 8000)}\n"""\n`;
    }
  }

  if (params.openTabs && params.openTabs.length > 0) {
    const publicTabs = params.openTabs.filter((t) => !t.isPrivate);
    if (publicTabs.length > 0) {
      contextBlock += `\n[OPEN TABS (${publicTabs.length})]\n`;
      contextBlock += publicTabs
        .map((t, i) => `${i + 1}. ${t.active ? '(Active) ' : ''}${t.title} — ${t.url}`)
        .join('\n');
    }
  }

  const systemInstruction = ATTENDENT_SYSTEM_PROMPT + contextBlock;

  try {
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

      const contents = [
        ...params.history.slice(-12).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: params.userMessage }] },
      ];

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.7 },
        }),
      });

      const data: any = await res.json();
      if (!res.ok) {
        const local = runLocalAether(localInput(params));
        return { reply: local.reply, engine: local.engine, fallback: true };
      }
      const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
      return { reply: text || 'The remote model returned an empty response. Ask again or switch to Aether Core.', engine: model };
    }

    if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          system: systemInstruction,
          messages: [
            ...params.history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: params.userMessage },
          ],
        }),
      });
      const data: any = await res.json();
      if (!res.ok) {
        const local = runLocalAether(localInput(params));
        return { reply: local.reply, engine: local.engine, fallback: true };
      }
      const text = data?.content?.map((c: any) => c.text).join('') || '';
      return { reply: text, engine: model };
    }

    // OpenAI or Custom OpenAI-compatible (e.g. Ollama)
    const baseUrl =
      provider === 'custom' && cfg.baseUrl
        ? cfg.baseUrl.replace(/\/+$/, '')
        : 'https://api.openai.com/v1';
    const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemInstruction },
          ...params.history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
          { role: 'user', content: params.userMessage },
        ],
      }),
    });

    const data: any = await res.json();
    if (!res.ok) {
      const local = runLocalAether(localInput(params));
      return { reply: local.reply, engine: local.engine, fallback: true };
    }
    const text = data?.choices?.[0]?.message?.content || '';
    return { reply: text, engine: model };
  } catch {
    const local = runLocalAether(localInput(params));
    return { reply: local.reply, engine: local.engine, fallback: true };
  }
}

import { store, AIProvider } from '../storage/store';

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

function detectProvider(apiKey: string, baseUrl?: string): AIProvider {
  const key = (apiKey || '').trim();
  if (/^sk-ant-/i.test(key)) return 'anthropic';
  if (/^AIza/i.test(key)) return 'gemini';
  if (/^sk-(proj-)?/i.test(key)) return 'openai';
  if (baseUrl && baseUrl.trim()) return 'custom';
  return 'openai';
}

function defaultModelFor(provider: AIProvider): string {
  switch (provider) {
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

Capabilities:
- Answer questions, explain complex topics, and define unfamiliar terminology.
- Summarize the current webpage or selected text when page context is provided.
- Compare information across open tabs when open tab context is provided.
- Help write, rewrite, or translate text.
- Respect user privacy: never fabricate page contents if context wasn't shared or is from a private tab.`;

export async function queryAttendentAI(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
  pageContext?: PageContext | null;
  openTabs?: TabSummary[];
}): Promise<{ reply: string; error?: string }> {
  const cfg = store.getAIConfig();
  const provider: AIProvider = cfg.provider === 'auto' ? detectProvider(cfg.apiKey, cfg.baseUrl) : cfg.provider;
  const model = cfg.model && cfg.model !== 'auto' ? cfg.model : defaultModelFor(provider);

  if (!cfg.apiKey && provider !== 'custom') {
    return {
      reply: '',
      error: 'NO_API_KEY',
    };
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
        return { reply: '', error: data?.error?.message || `Gemini API error (${res.status})` };
      }
      const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
      return { reply: text || 'I received an empty response from the model.' };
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
        return { reply: '', error: data?.error?.message || `Anthropic API error (${res.status})` };
      }
      const text = data?.content?.map((c: any) => c.text).join('') || '';
      return { reply: text };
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
      return { reply: '', error: data?.error?.message || `API error (${res.status})` };
    }
    const text = data?.choices?.[0]?.message?.content || '';
    return { reply: text };
  } catch (err: any) {
    return { reply: '', error: err?.message || 'Network request failed' };
  }
}

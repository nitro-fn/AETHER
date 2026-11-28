import { store } from '../storage/store';
import { queryAttendentAI } from './aiService';

export interface AetherSearchResult {
  title: string;
  link: string;
  snippet: string;
  displayLink: string;
}

export interface AetherSearchOutcome {
  query: string;
  results: AetherSearchResult[];
  answer: string;
  error?: string;
  answerError?: string;
  searchConnected: boolean;
  aiConnected: boolean;
}

const MAX_RESULTS = 8;

function buildResultContext(results: AetherSearchResult[]): string {
  return results
    .slice(0, MAX_RESULTS)
    .map(
      (r, i) =>
        `[${i + 1}] ${r.title}\nURL: ${r.link}\n${r.snippet}`
    )
    .join('\n\n');
}

export async function runAetherSearch(rawQuery: string): Promise<AetherSearchOutcome> {
  const query = (rawQuery || '').trim();
  if (!query) {
    return {
      query,
      results: [],
      answer: '',
      error: 'Enter a search query.',
      searchConnected: false,
      aiConnected: false,
    };
  }

  const searchConfig = store.getAetherSearchConfig();
  const aiConfig = store.getAIConfig();
  const aiConnected = Boolean(aiConfig.apiKey || aiConfig.provider === 'custom');

  if (!searchConfig.enabled || !searchConfig.apiKey || !searchConfig.cx) {
    return {
      query,
      results: [],
      answer: '',
      error: 'Aether Search needs a Google API key and Search Engine ID (cx). Add them in Settings → Aether Search.',
      searchConnected: false,
      aiConnected,
    };
  }

  try {
    const endpoint = process.env.AETHER_SEARCH_API_BASE || 'https://www.googleapis.com/customsearch/v1';
    const url = new URL(endpoint);
    url.searchParams.set('key', searchConfig.apiKey);
    url.searchParams.set('cx', searchConfig.cx);
    url.searchParams.set('q', query);
    url.searchParams.set('num', String(MAX_RESULTS));

    const res = await fetch(url.toString());
    const data: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message = data?.error?.message || `Google Search API error (${res.status})`;
      return {
        query,
        results: [],
        answer: '',
        error: message,
        searchConnected: true,
        aiConnected,
      };
    }

    const results: AetherSearchResult[] = Array.isArray(data?.items)
      ? data.items.slice(0, MAX_RESULTS).map((item: any) => ({
          title: String(item?.title || 'Untitled result'),
          link: String(item?.link || ''),
          snippet: String(item?.snippet || ''),
          displayLink: String(item?.displayLink || ''),
        }))
      : [];

    if (results.length === 0) {
      return {
        query,
        results: [],
        answer: '',
        error: 'No results found.',
        searchConnected: true,
        aiConnected,
      };
    }

    let answer = '';
    let answerError: string | undefined;

    if (aiConnected) {
      const response = await queryAttendentAI({
        history: [],
        userMessage: `Using the search results in the context, answer this question accurately and concisely. Cite the supporting results as [1], [2], etc. If the results do not contain the answer, say so plainly.\n\nQuestion: ${query}`,
        pageContext: {
          title: 'Aether Search results',
          url: 'aether://search',
          selectedText: '',
          readableText: buildResultContext(results),
          isPrivate: false,
        },
        openTabs: [],
      });
      answer = response.reply || '';
      if (response.error) answerError = response.error === 'NO_API_KEY' ? undefined : response.error;
    }

    return {
      query,
      results,
      answer,
      answerError,
      searchConnected: true,
      aiConnected,
    };
  } catch (err: any) {
    return {
      query,
      results: [],
      answer: '',
      error: err?.message || 'Search request failed',
      searchConnected: true,
      aiConnected,
    };
  }
}

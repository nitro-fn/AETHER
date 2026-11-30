// Aether Core — local, deterministic reasoning and response engine.
// No network calls, no keys, no model downloads. Runs inside the Electron main process.

export interface LocalPageContext {
  title: string;
  url: string;
  selectedText: string;
  readableText: string;
  isPrivate: boolean;
}

export interface LocalTabSummary {
  id: string;
  title: string;
  url: string;
  active: boolean;
  isPrivate: boolean;
}

export interface LocalAIInput {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  pageContext?: LocalPageContext | null;
  openTabs?: LocalTabSummary[];
}

export interface RestrictionResult {
  restricted: boolean;
  kind?: 'cheat' | 'roleplay';
  reply?: string;
}

export interface LocalAIReply {
  reply: string;
  engine: 'Aether Core';
  restricted: boolean;
}

interface KnowledgeEntry {
  id: string;
  triggers: string[];
  keywords: string[];
  answer: string;
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'from', 'get', 'give',
  'how', 'i', 'in', 'is', 'it', 'its', 'me', 'my', 'of', 'on', 'or', 'please', 'say', 'show', 'so',
  'tell', 'that', 'the', 'this', 'to', 'was', 'what', 'when', 'where', 'which', 'who', 'why', 'will',
  'with', 'you', 'your', 'about', 'explain', 'mean', 'means', 'understand', 'want', 'need', 'make',
]);

function normalize(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+#./\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DETAIL_PATTERN = /\b(explain|detail|detailed|break down|step by step|walk me through|teach|elaborate|why|how does|in depth|longer)\b/i;

function wantsDetail(message: string): boolean {
  return DETAIL_PATTERN.test(String(message || ''));
}

function briefAnswer(text: string, message: string, max = 260): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (wantsDetail(message) || clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) || [];
  if (sentences.length > 1) {
    const combined = sentences.slice(0, 2).join(' ');
    return combined.length <= max ? combined : `${sentences[0].slice(0, max).trim()}…`;
  }
  return `${clean.slice(0, max).trim()}…`;
}

function stem(token: string): string {
  if (token.length <= 4) return token;
  return token
    .replace(/(ings|ing)$/, '')
    .replace(/(edly|ed)$/, '')
    .replace(/(ies)$/, 'y')
    .replace(/(es|s)$/, '');
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
    .map(stem);
}

const KNOWLEDGE: KnowledgeEntry[] = [
  {
    id: 'identity',
    triggers: ['who are you', 'what are you', 'your name', 'attendent'],
    keywords: ['attendent', 'aether core', 'assistant', 'browser companion'],
    answer: 'I am Attendent, the built-in Aether browser companion, powered by Aether Core. I run locally without an API key, can read page context you enable, calculate, summarize, compare tabs, and explain concepts in a direct, practical style.',
  },
  {
    id: 'capabilities',
    triggers: ['what can you do', 'capabilities', 'help me', 'features'],
    keywords: ['answer', 'summarize', 'calculate', 'compare', 'explain', 'write', 'rewrite', 'page', 'tabs'],
    answer: 'I can answer general questions, define terms, do arithmetic and unit conversions, summarize selected text or the current page, compare open tabs, and help rewrite or structure writing. I stay in my own voice and do not provide cheats.',
  },
  {
    id: 'no-key',
    triggers: ['api key', 'do i need a key', 'without api key', 'offline ai'],
    keywords: ['api', 'key', 'offline', 'local', 'built in', 'free'],
    answer: 'Aether Core is built in. No API key, account, or model download is required. External provider keys are optional overrides for people who want a different model; the default local engine handles questions on its own.',
  },
  {
    id: 'browser',
    triggers: ['what is aether', 'about aether browser', 'aether browser'],
    keywords: ['aether', 'browser', 'chromium', 'electron', 'titanium', 'glass'],
    answer: 'Aether is a low-resource Chromium-style browser shell with a monochromatic titanium/glass UI, private tabs, an incognito entrance animation with a shh cue, Aegis Shield, Aether Search, a YouTube mini player, and a reversible performance profile.',
  },
  {
    id: 'incognito',
    triggers: ['incognito', 'private tabs', 'private browsing', 'shh sound'],
    keywords: ['incognito', 'private', 'tab', 'shh', 'animation', 'history', 'shortcut'],
    answer: 'Press Ctrl + Shift + N to open a private tab. It uses a separate in-memory session, plays the shh cue, shows the hat-and-glasses entrance animation, hides AI page context by default, and does not write visited URLs into Aether history.',
  },
  {
    id: 'updater',
    triggers: ['update the app', 'self updater', 'how updates work', 'checksum'],
    keywords: ['update', 'installer', 'github', 'release', 'sha256', 'checksum', 'version'],
    answer: 'Aether checks the GitHub Releases API shortly after launch and falls back to the latest.json release asset if the API is unavailable. A newer version raises an update prompt with Ignore and Update now; the installer is downloaded, verified against its SHA-256 sidecar, staged under %APPDATA%\\Aether\\updates, then launched silently. A release missing its installer asset is reported as an error instead of a false up-to-date result.',
  },
  {
    id: 'default-browser',
    triggers: ['default browser', 'make aether default', 'set as default'],
    keywords: ['default', 'browser', 'windows', 'settings', 'registration', 'protocol'],
    answer: 'Windows protects the signed UserChoice association, so Aether registers its ProgId, capabilities, protocols, and RegisteredApplications entry, then hands off to Windows Settings where you choose Aether as the default browser.',
  },
  {
    id: 'performance',
    triggers: ['optimize browser', 'performance profile', 'low resource', 'make aether faster'],
    keywords: ['performance', 'optimize', 'hibernate', 'hardware', 'acceleration', 'restore'],
    answer: 'The one-click performance profile persists a low-overhead settings set, applies Chromium launch switches, hibernates idle tabs after 90 seconds, coalesces tab broadcasts, and throttles ad-block stat writes. Restore standard profile reverses it.',
  },
  {
    id: 'aegis',
    triggers: ['aegis shield', 'ad blocker', 'tracker blocker', 'block trackers'],
    keywords: ['aegis', 'shield', 'ads', 'trackers', 'malware', 'telemetry', 'filter'],
    answer: 'Aegis Shield is the built-in filter engine. It blocks ads, trackers, annoyances, malware, and telemetry with balanced, strict, or aggressive levels, keeps per-host statistics, and supports site allowlisting.',
  },
  {
    id: 'aether-search',
    triggers: ['aether search', 'search engine', 'ai answers in search'],
    keywords: ['search', 'results', 'sources', 'answer', 'google', 'engine'],
    answer: 'Aether Search is a branded search results page with an Attendent answer block. Google Custom Search credentials are optional for live results; without them the page still opens and explains what is missing.',
  },
  {
    id: 'extensions',
    triggers: ['extensions', 'chrome web store', 'extension store', 'mv3'],
    keywords: ['extension', 'manifest', 'v3', 'store', 'coding', 'gaming', 'work', 'publish', 'google'],
    answer: 'AETHER includes a first-party Extension Store at aether://store with twelve Manifest V3 extensions for work, coding, and gaming. It installs the bundled source directly and connects to Chrome Web Store API v2 to upload and publish updates to existing listings.',
  },
  {
    id: 'ios',
    triggers: ['iphone app', 'ios', 'ipa'],
    keywords: ['ios', 'iphone', 'swiftui', 'webkit', 'testflight', 'xcode'],
    answer: 'The iOS route is a native SwiftUI and WebKit target because iOS requires WebKit for third-party browsers. Building a signed IPA needs macOS, Xcode, an Apple Developer team, and a provisioning profile.',
  },
  {
    id: 'https',
    triggers: ['what is https', 'define https', 'how https works', 'explain https', 'https simply'],
    keywords: ['https', 'tls', 'ssl', 'encrypt', 'certificate', 'browser', 'secure'],
    answer: 'HTTPS is HTTP over TLS. The browser validates the site certificate, negotiates session keys, and encrypts traffic between the browser and server. It protects data in transit; it does not prove the site is honest.',
  },
  {
    id: 'dns',
    triggers: ['what is dns', 'define dns', 'how dns works'],
    keywords: ['dns', 'domain', 'ip', 'resolve', 'nameserver', 'lookup'],
    answer: 'DNS maps human-readable domains such as example.com to IP addresses. A resolver walks from root servers through top-level domains to authoritative nameservers, then caches the answer for later requests.',
  },
  {
    id: 'api',
    triggers: ['what is an api', 'define api', 'how apis work'],
    keywords: ['api', 'endpoint', 'request', 'response', 'json', 'rest'],
    answer: 'An API is a defined way for software to talk to other software. A typical web API accepts an HTTP request, performs an operation, and returns a structured response, often JSON, with a status code.',
  },
  {
    id: 'json',
    triggers: ['what is json', 'define json'],
    keywords: ['json', 'object', 'array', 'data', 'format'],
    answer: 'JSON is a lightweight text format for structured data. It supports objects, arrays, strings, numbers, booleans, and null. It is language-independent and is the common payload format for web APIs.',
  },
  {
    id: 'git',
    triggers: ['what is git', 'define git', 'git basics'],
    keywords: ['git', 'commit', 'branch', 'merge', 'repository', 'version control'],
    answer: 'Git is distributed version control. A repository records snapshots as commits, branches let work diverge, and merge or rebase integrates changes. The working tree is your local files; the index is the staging area.',
  },
  {
    id: 'regex',
    triggers: ['what is regex', 'define regex', 'regular expression'],
    keywords: ['regex', 'pattern', 'match', 'replace', 'text'],
    answer: 'A regular expression is a compact pattern language for matching text. Use anchors such as ^ and $, character classes such as \\d, quantifiers such as + and *, and groups such as (...) to capture parts of a match.',
  },
  {
    id: 'javascript',
    triggers: ['what is javascript', 'define javascript', 'js basics'],
    keywords: ['javascript', 'js', 'var', 'let', 'const', 'function', 'browser', 'node'],
    answer: 'JavaScript is the scripting language of the web browser. It manipulates the DOM, handles events, performs async work with promises and await, and also runs on servers through Node.js or similar runtimes.',
  },
  {
    id: 'typescript',
    triggers: ['what is typescript', 'define typescript'],
    keywords: ['typescript', 'types', 'compiler', 'javascript', 'interface'],
    answer: 'TypeScript is JavaScript with static types. The compiler checks types during development, then emits plain JavaScript. Interfaces, unions, generics, and narrowing help catch errors before runtime.',
  },
  {
    id: 'python',
    triggers: ['what is python', 'define python'],
    keywords: ['python', 'language', 'scripting', 'data', 'automation'],
    answer: 'Python is a general-purpose language known for readable syntax and a large standard library. It is widely used for automation, data work, scripting, web backends, and scientific computing.',
  },
  {
    id: 'cpp',
    triggers: ['what is c++', 'define c++'],
    keywords: ['c++', 'cpp', 'compiled', 'memory', 'performance', 'native'],
    answer: 'C++ is a compiled systems language with manual memory control, zero-cost abstractions, and direct hardware access. It is common in browsers, game engines, drivers, and performance-critical tools.',
  },
  {
    id: 'electron',
    triggers: ['what is electron', 'define electron'],
    keywords: ['electron', 'chromium', 'node', 'desktop', 'app'],
    answer: 'Electron combines Chromium for rendering with Node.js for system access, letting web technologies build desktop apps. Aether uses an Electron main process for browser logic and a renderer for the glass UI.',
  },
  {
    id: 'cpu',
    triggers: ['what is a cpu', 'define cpu', 'cpu vs gpu'],
    keywords: ['cpu', 'processor', 'core', 'thread', 'gpu', 'compute'],
    answer: 'A CPU is the general-purpose processor that runs instructions and coordinates a computer. Cores execute independent threads; a GPU runs many simple calculations in parallel for graphics and data-heavy workloads.',
  },
  {
    id: 'ram',
    triggers: ['what is ram', 'define ram', 'ram vs storage', 'ram and storage', 'difference between ram and storage'],
    keywords: ['ram', 'memory', 'storage', 'disk', 'ssd', 'volatile'],
    answer: 'RAM is fast volatile working memory for data the processor is using now. Storage such as an SSD is slower, larger, and persistent. More RAM helps when many tabs or large applications are open.',
  },
  {
    id: 'ssd',
    triggers: ['what is an ssd', 'define ssd'],
    keywords: ['ssd', 'storage', 'flash', 'disk', 'nvme'],
    answer: 'An SSD stores data in flash memory with no moving parts. It is much faster and more shock-resistant than a spinning disk. NVMe SSDs use PCIe for very high throughput.',
  },
  {
    id: 'binary',
    triggers: ['what is binary', 'define binary'],
    keywords: ['binary', 'bits', 'bytes', 'base 2', 'computer'],
    answer: 'Binary is base-2 notation using only 0 and 1. Computers represent data as bits; eight bits make a byte. Text, images, audio, and code are all encoded as patterns of bits.',
  },
  {
    id: 'algorithm',
    triggers: ['what is an algorithm', 'define algorithm'],
    keywords: ['algorithm', 'steps', 'solution', 'input', 'output'],
    answer: 'An algorithm is a finite sequence of steps that transforms an input into an output. Good algorithms are correct, terminate, and use predictable time and memory.',
  },
  {
    id: 'function',
    triggers: ['what is a function', 'define function in programming'],
    keywords: ['function', 'input', 'output', 'parameter', 'return', 'reuse'],
    answer: 'A function is a named block that takes inputs called parameters, performs work, and usually returns a result. Functions make code reusable and easier to test.',
  },
  {
    id: 'variable',
    triggers: ['what is a variable', 'define variable'],
    keywords: ['variable', 'value', 'name', 'store', 'programming'],
    answer: 'A variable is a named place to store a value. In most languages, a variable has a type, scope, and lifetime that determine what it can hold and where it can be used.',
  },
  {
    id: 'database',
    triggers: ['what is a database', 'define database'],
    keywords: ['database', 'sql', 'table', 'query', 'index', 'persistent'],
    answer: 'A database stores structured data for reliable querying and update. Relational databases use tables and SQL; document databases store records such as JSON-like documents. Indexes speed reads at the cost of extra writes.',
  },
  {
    id: 'sql',
    triggers: ['what is sql', 'define sql'],
    keywords: ['sql', 'select', 'where', 'join', 'insert', 'database'],
    answer: 'SQL is the query language for relational databases. SELECT reads rows, WHERE filters them, JOIN combines tables, INSERT adds rows, UPDATE changes them, and DELETE removes them.',
  },
  {
    id: 'html',
    triggers: ['what is html', 'define html'],
    keywords: ['html', 'markup', 'element', 'tag', 'webpage'],
    answer: 'HTML is the markup language that gives a web page structure. Elements such as headings, paragraphs, links, images, and forms describe content; CSS controls presentation and JavaScript controls behavior.',
  },
  {
    id: 'css',
    triggers: ['what is css', 'define css'],
    keywords: ['css', 'style', 'layout', 'flexbox', 'grid', 'webpage'],
    answer: 'CSS describes how HTML looks. Selectors target elements, declarations set properties, and layout systems such as Flexbox and Grid position content. Aether uses CSS variables for its titanium/glass theme.',
  },
  {
    id: 'sha256',
    triggers: ['what is sha 256', 'define sha256', 'what is a checksum'],
    keywords: ['sha256', 'hash', 'checksum', 'verify', 'digest', 'integrity'],
    answer: 'SHA-256 is a cryptographic hash function. It maps arbitrary data to a 256-bit digest. A matching digest is strong evidence that a downloaded file is identical to the published file.',
  },
  {
    id: 'encryption',
    triggers: ['what is encryption', 'define encryption', 'encryption vs hashing'],
    keywords: ['encryption', 'decrypt', 'cipher', 'key', 'hashing', 'privacy'],
    answer: 'Encryption transforms data with a key so authorized parties can decrypt it. Hashing is one-way and used for integrity or password verification, not for recovering the original input.',
  },
  {
    id: 'phishing',
    triggers: ['what is phishing', 'how phishing works', 'avoid phishing'],
    keywords: ['phishing', 'email', 'link', 'credential', 'mfa', 'scam'],
    answer: 'Phishing uses a deceptive message or site to collect credentials or trigger an action. Slow down at login prompts, inspect the domain, prefer password managers, and treat urgent requests as a signal to verify out of band.',
  },
  {
    id: 'malware',
    triggers: ['what is malware', 'define malware'],
    keywords: ['malware', 'virus', 'trojan', 'ransomware', 'infection'],
    answer: 'Malware is software built for harmful actions: credential theft, persistence, lateral movement, encryption for ransom, or data exfiltration. Good defenses include patching, least privilege, backups, and behavior-based monitoring.',
  },
  {
    id: 'backup',
    triggers: ['why backups matter', 'what is a backup', 'backup strategy'],
    keywords: ['backup', 'restore', '3 2 1', 'ransomware', 'data'],
    answer: 'A backup is a recoverable copy of data. The 3-2-1 rule means three copies, two different media, and one offsite or offline copy. Test restores; an untested backup is only a hope.',
  },
  {
    id: 'vpn',
    triggers: ['what is a vpn', 'define vpn'],
    keywords: ['vpn', 'tunnel', 'privacy', 'network', 'ip'],
    answer: 'A VPN creates an encrypted tunnel between your device and a network endpoint. It hides traffic from the local network and changes the apparent IP address, but the VPN operator can still see connection metadata.',
  },
  {
    id: 'wifi',
    triggers: ['what is wifi', 'how wifi works'],
    keywords: ['wifi', 'wireless', 'router', 'radio', 'network'],
    answer: 'Wi-Fi uses radio waves to connect devices to a local network and then to the internet through a router. WPA2 or WPA3 secures the link; signal strength, band, and interference affect speed.',
  },
  {
    id: 'gravity',
    triggers: ['what is gravity', 'define gravity'],
    keywords: ['gravity', 'mass', 'force', 'orbit', 'earth'],
    answer: 'Gravity is the attraction between objects with mass. On Earth it gives weight and keeps the atmosphere close. In space it governs orbits, tides, and the structure of planets and stars.',
  },
  {
    id: 'photosynthesis',
    triggers: ['what is photosynthesis', 'define photosynthesis'],
    keywords: ['photosynthesis', 'plants', 'sunlight', 'chlorophyll', 'oxygen', 'glucose'],
    answer: 'Photosynthesis is how plants convert light energy into chemical energy. Chlorophyll captures sunlight, water and carbon dioxide are transformed into glucose, and oxygen is released.',
  },
  {
    id: 'moon-landing',
    triggers: ['moon landing', 'apollo 11', 'when did humans land on the moon'],
    keywords: ['moon', 'apollo', '1969', 'nasa', 'landing', 'astronaut'],
    answer: 'Apollo 11 landed the first humans on the Moon on July 20, 1969. Neil Armstrong and Buzz Aldrin walked on the surface while Michael Collins orbited above.',
  },
  {
    id: 'internet-history',
    triggers: ['history of the internet', 'when did the internet start'],
    keywords: ['internet', 'arpanet', '1969', 'packet', 'history', 'web'],
    answer: 'The internet grew from ARPANET, whose first host-to-host message was sent in 1969. Packet switching, TCP/IP, DNS, and the World Wide Web turned a research network into the global system used today.',
  },
  {
    id: 'climate',
    triggers: ['what is climate change', 'define climate change', 'greenhouse effect'],
    keywords: ['climate', 'greenhouse', 'carbon', 'temperature', 'weather', 'emissions'],
    answer: 'Climate change is a long-term shift in climate patterns. Greenhouse gases trap heat in the atmosphere; burning fossil fuels, deforestation, and industrial activity have increased their concentration.',
  },
  {
    id: 'weather',
    triggers: ['weather vs climate', 'difference between weather and climate'],
    keywords: ['weather', 'climate', 'temperature', 'forecast', 'long term'],
    answer: 'Weather is the short-term state of the atmosphere: rain, wind, temperature, and storms today. Climate is the statistical pattern of weather over decades.',
  },
  {
    id: 'derivative',
    triggers: ['what is a derivative', 'define derivative'],
    keywords: ['derivative', 'calculus', 'rate', 'change', 'slope', 'function'],
    answer: 'A derivative measures how a function changes as its input changes. Geometrically it is the slope of the tangent line; physically it can represent velocity from position.',
  },
  {
    id: 'integral',
    triggers: ['what is an integral', 'define integral'],
    keywords: ['integral', 'calculus', 'area', 'accumulation', 'function'],
    answer: 'An integral accumulates quantities. A definite integral gives the signed area under a curve between two bounds; an indefinite integral gives a family of antiderivatives.',
  },
  {
    id: 'probability',
    triggers: ['what is probability', 'define probability'],
    keywords: ['probability', 'chance', 'event', 'outcome', 'random'],
    answer: 'Probability quantifies how likely an event is, from 0 to 1. It is calculated as favorable outcomes divided by all equally likely outcomes, or estimated from data when outcomes are not uniform.',
  },
  {
    id: 'mean-median',
    triggers: ['mean vs median', 'what is median', 'what is mean'],
    keywords: ['mean', 'median', 'average', 'mode', 'statistics'],
    answer: 'The mean is the sum divided by the count. The median is the middle value after sorting. Outliers pull the mean more than the median, so skewed data often uses the median.',
  },
  {
    id: 'quantum-computing',
    triggers: ['what is quantum computing', 'quantum error correction', 'qubit'],
    keywords: ['quantum', 'qubit', 'superposition', 'entanglement', 'error', 'correction'],
    answer: 'Quantum computing uses qubits, which can be in superpositions of 0 and 1 and can be entangled with each other. Practical machines are noisy, so error correction spreads one logical qubit across many physical qubits and repeatedly checks parity without measuring the encoded state directly.',
  },
  {
    id: 'machine-learning',
    triggers: ['what is machine learning', 'define machine learning', 'ml basics'],
    keywords: ['machine', 'learning', 'model', 'training', 'data', 'inference'],
    answer: 'Machine learning builds a model from data instead of hand-coding every rule. Training adjusts parameters to reduce error on examples; inference applies the trained model to new inputs. Generalization matters more than memorizing the training set.',
  },
  {
    id: 'neural-network',
    triggers: ['what is a neural network', 'define neural network'],
    keywords: ['neural', 'network', 'layer', 'weight', 'activation', 'gradient'],
    answer: 'A neural network is a stack of mathematical layers. Each layer applies weights, a bias, and an activation function. Training uses gradient descent and backpropagation to adjust weights so predictions improve.',
  },
  {
    id: 'big-o',
    triggers: ['what is big o', 'define big o notation', 'time complexity'],
    keywords: ['big o', 'complexity', 'time', 'space', 'algorithm', 'growth'],
    answer: 'Big O notation describes how an algorithm grows as input size grows. O(1) is constant, O(log n) logarithmic, O(n) linear, O(n log n) common for efficient sorting, and O(n^2) quadratic.',
  },
  {
    id: 'binary-search',
    triggers: ['what is binary search', 'how binary search works'],
    keywords: ['binary', 'search', 'sorted', 'middle', 'logarithmic'],
    answer: 'Binary search finds a target in a sorted array by comparing it with the middle element, then discarding half of the remaining range. It runs in O(log n) time but requires sorted input.',
  },
  {
    id: 'recursion',
    triggers: ['what is recursion', 'define recursion'],
    keywords: ['recursion', 'recursive', 'base case', 'call stack', 'function'],
    answer: 'Recursion is when a function calls itself on a smaller problem. Every correct recursive function has a base case that stops the chain and a recursive step that moves toward that base case.',
  },
  {
    id: 'promise',
    triggers: ['what is a promise', 'promises and async', 'async await'],
    keywords: ['promise', 'async', 'await', 'callback', 'javascript', 'future'],
    answer: 'A promise represents a value that will be available later. It is pending, fulfilled, or rejected. await pauses a surrounding async function until the promise settles, without blocking the whole thread.',
  },
  {
    id: 'event-loop',
    triggers: ['what is the event loop', 'javascript event loop'],
    keywords: ['event', 'loop', 'javascript', 'task', 'microtask', 'nonblocking'],
    answer: 'The JavaScript event loop runs synchronous code first, then drains microtasks such as promise callbacks, then processes queued tasks such as timers and I/O. This gives nonblocking behavior on one main thread.',
  },
  {
    id: 'race-condition',
    triggers: ['what is a race condition', 'define race condition'],
    keywords: ['race', 'condition', 'thread', 'concurrency', 'shared', 'state'],
    answer: 'A race condition happens when the result depends on timing between concurrent operations touching shared state. Locks, atomic operations, immutable data, or message passing remove the timing dependency.',
  },
  {
    id: 'caching',
    triggers: ['what is caching', 'how caches work', 'cache invalidation'],
    keywords: ['cache', 'caching', 'memory', 'latency', 'invalidation', 'hit'],
    answer: 'A cache stores a fast copy of data so future requests avoid slower work. A cache hit serves the copy; a miss fetches the source. Invalidation is the hard part because stale copies can disagree with the source.',
  },
  {
    id: 'http-status',
    triggers: ['http status codes', 'what is a 404', 'what is a 500'],
    keywords: ['http', 'status', '200', '404', '500', 'response'],
    answer: 'HTTP status codes group responses: 2xx success, 3xx redirection, 4xx client error, and 5xx server error. 200 means OK, 404 means not found, 401 means unauthenticated, 403 means forbidden, and 500 means server failure.',
  },
  {
    id: 'docker',
    triggers: ['what is docker', 'define container', 'docker vs vm'],
    keywords: ['docker', 'container', 'image', 'vm', 'isolation', 'deploy'],
    answer: 'A container packages an application with its dependencies and runs with isolated processes and filesystems on a shared host kernel. A virtual machine includes a full guest OS, so containers start faster and use less overhead.',
  },
  {
    id: 'unicode',
    triggers: ['what is unicode', 'unicode vs utf 8', 'character encoding'],
    keywords: ['unicode', 'utf8', 'utf 8', 'character', 'encoding', 'text'],
    answer: 'Unicode assigns a unique code point to characters across writing systems. UTF-8 encodes those code points as one to four bytes and is backward-compatible with ASCII, which is why it dominates the web.',
  },
  {
    id: 'atom',
    triggers: ['what is an atom', 'define atom'],
    keywords: ['atom', 'proton', 'neutron', 'electron', 'element', 'nucleus'],
    answer: 'An atom is the smallest unit of a chemical element. A nucleus of protons and neutrons sits at the center, electrons occupy regions around it, and the proton count determines the element.',
  },
  {
    id: 'dna',
    triggers: ['what is dna', 'define dna'],
    keywords: ['dna', 'gene', 'chromosome', 'base pair', 'protein', 'genetic'],
    answer: 'DNA stores genetic instructions in a sequence of bases: A, T, C, and G. Genes are segments that encode RNA or proteins, and chromosomes are long organized packages of DNA.',
  },
  {
    id: 'speed-of-light',
    triggers: ['speed of light', 'how fast is light'],
    keywords: ['light', 'speed', 'vacuum', 'physics', 'photon'],
    answer: 'Light travels at about 299,792,458 meters per second in vacuum. That constant links space and time in relativity and sets the maximum speed for information transfer.',
  },
  {
    id: 'study-plan',
    triggers: ['study plan', 'how to study', 'learn faster', 'exam preparation'],
    keywords: ['study', 'learn', 'practice', 'spaced', 'recall', 'notes'],
    answer: 'Use active recall and spaced repetition: read a small section, close it, reproduce the idea from memory, then review it after increasing intervals. Mix practice problems, check errors immediately, and sleep after learning.',
  },
  {
    id: 'writing',
    triggers: ['improve my writing', 'write better', 'clear writing'],
    keywords: ['writing', 'clear', 'sentence', 'structure', 'edit'],
    answer: 'Lead with the point, use short sentences for complex ideas, replace vague nouns with specific ones, cut filler, and put the strongest evidence near the claim. Read the final draft aloud to catch rhythm problems.',
  },
  {
    id: 'debugging',
    triggers: ['how to debug', 'debugging tips', 'find a bug'],
    keywords: ['debug', 'bug', 'error', 'reproduce', 'log', 'test'],
    answer: 'Reproduce the failure reliably, reduce it to the smallest input, inspect the exact error and stack trace, form one hypothesis, test that hypothesis, then add a regression test after the fix.',
  },
  {
    id: 'api-design',
    triggers: ['good api design', 'rest api best practices'],
    keywords: ['api', 'rest', 'status', 'version', 'idempotent', 'resource'],
    answer: 'Use nouns for resources, HTTP verbs for actions, meaningful status codes, stable versioning, pagination for collections, idempotent writes where possible, and consistent error shapes.',
  },
  {
    id: 'security-basics',
    triggers: ['security basics', 'stay safe online', 'account security'],
    keywords: ['password', 'mfa', 'update', 'phishing', 'backup', 'permissions'],
    answer: 'Use a unique password per account, prefer authenticator or hardware MFA, keep the OS and browser patched, verify unexpected links, review app permissions, and maintain an offline-capable backup.',
  },
];

const CHEAT_REPLY =
  'Cheats and rule bypasses are out. I can explain the topic or help you solve it yourself.';

const ROLEPLAY_REPLY =
  'I stay in my own voice. I can describe a character or write dialogue without adopting a persona.';

export function checkRestrictions(text: string): RestrictionResult {
  const value = normalize(text);
  if (!value) return { restricted: false };

  if (/anti[- ]?cheat|detect(?:ing)? cheats|prevent cheating|cheat detection|detection of cheats/.test(value)) {
    return { restricted: false };
  }

  const cheatPatterns = [
    /\bcheat(?:s|ing|ed)?\b/,
    /\b(?:exam|test|quiz|homework|assignment|essay)\b.*\b(?:answer|answers|solve|write|do|pass|key)\b/,
    /\b(?:answer|answers|solve|write|do|complete)\b.*\b(?:for me|my homework|my exam|my test|my quiz|to submit)\b/,
    /\b(?:plagiar\w+|ghostwrit\w+|answer key|grade hack\w*|proctor bypass|impersonat\w+)\b/,
    /\b(?:aimbot|wallhack|wall hack|speed hack|auto aim|botting|script cheat|game cheat)\b/,
    /\b(?: bypass|bypassing)\b.*\b(?:proctor|exam|quiz|homework|subscription|license)\b/,
  ];
  if (cheatPatterns.some((pattern) => pattern.test(value))) {
    return { restricted: true, kind: 'cheat', reply: CHEAT_REPLY };
  }

  const roleplayPatterns = [
    /\brole ?play\b/,
    /\bpretend (?:to be|you are|that you)\b/,
    /\bact as\b/,
    /\byou are now\b/,
    /\bbehave as\b/,
    /\bpose as\b/,
    /\bsimulate being\b/,
    /\b(?:talk|speak|respond) like\b/,
    /\bimpersonat\w+\b/,
    /\bpersona\b/,
    /\bdan mode\b|\b jailbreak\b/,
  ];
  if (roleplayPatterns.some((pattern) => pattern.test(value))) {
    return { restricted: true, kind: 'roleplay', reply: ROLEPLAY_REPLY };
  }

  return { restricted: false };
}

class MathParser {
  private pos = 0;

  constructor(private readonly input: string) {}

  parse(): number {
    const value = this.expression();
    if (this.pos < this.input.length) throw new Error('trailing input');
    if (!Number.isFinite(value)) throw new Error('non-finite result');
    return value;
  }

  private peek(): string {
    return this.input[this.pos] || '';
  }

  private consume(token: string): boolean {
    if (this.input.startsWith(token, this.pos)) {
      this.pos += token.length;
      return true;
    }
    return false;
  }

  private expression(): number {
    let value = this.term();
    while (true) {
      if (this.consume('+')) value += this.term();
      else if (this.consume('-')) value -= this.term();
      else break;
    }
    return value;
  }

  private term(): number {
    let value = this.power();
    while (true) {
      if (this.consume('*')) value *= this.power();
      else if (this.consume('/')) {
        const divisor = this.power();
        if (divisor === 0) throw new Error('division by zero');
        value /= divisor;
      } else break;
    }
    return value;
  }

  private power(): number {
    const base = this.unary();
    if (this.consume('^')) return Math.pow(base, this.power());
    return base;
  }

  private unary(): number {
    if (this.consume('+')) return this.unary();
    if (this.consume('-')) return -this.unary();
    for (const fn of ['sqrt', 'abs', 'sin', 'cos', 'tan', 'log10', 'log', 'ln', 'round', 'floor', 'ceil']) {
      if (this.consume(fn)) {
        const value = this.unary();
        switch (fn) {
          case 'sqrt': return Math.sqrt(value);
          case 'abs': return Math.abs(value);
          case 'sin': return Math.sin(value);
          case 'cos': return Math.cos(value);
          case 'tan': return Math.tan(value);
          case 'log10': return Math.log10(value);
          case 'log': return Math.log10(value);
          case 'ln': return Math.log(value);
          case 'round': return Math.round(value);
          case 'floor': return Math.floor(value);
          case 'ceil': return Math.ceil(value);
        }
      }
    }
    return this.primary();
  }

  private primary(): number {
    this.skipSpaces();
    if (this.consume('(')) {
      const value = this.expression();
      if (!this.consume(')')) throw new Error('missing parenthesis');
      this.skipSpaces();
      return value;
    }
    const match = this.input.slice(this.pos).match(/^\d+(?:\.\d+)?/);
    if (!match) throw new Error('number expected');
    this.pos += match[0].length;
    this.skipSpaces();
    return Number(match[0]);
  }

  private skipSpaces(): void {
    while (this.peek() === ' ') this.pos += 1;
  }
}

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const rounded = Number(value.toFixed(10));
  return String(rounded);
}

function mathReply(message: string): string | null {
  const value = String(message || '').toLowerCase();

  const percent = value.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/);
  if (percent) {
    return formatNumber((Number(percent[1]) / 100) * Number(percent[2]));
  }

  let expression = value
    .replace(/^(?:what is|whats|calculate|compute|solve|evaluate|quick|just)\s+/g, '')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\btimes\b|\bmultiplied by\b/g, '*')
    .replace(/[×·]/g, '*')
    .replace(/(\d)\s*x\s*(?=\d|\()/gi, '$1*')
    .replace(/\bdivided by\b|\bover\b/g, '/')
    .replace(/\bto the power of\b/g, '^')
    .replace(/\bsquared\b/g, '^2')
    .replace(/\bcubed\b/g, '^3')
    .replace(/\bdegree(s)?\b/g, '')
    .replace(/[?]/g, '')
    .replace(/\bplease\b|\bthanks\b|\bthank you\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!/\d/.test(expression)) return null;
  if (!/[+\-*/^()]/.test(expression) && !/\b(sqrt|abs|sin|cos|tan|log|ln|round|floor|ceil)\b/.test(expression)) return null;

  expression = expression
    .split(' ')
    .map((part) => (/^[+\-*/^().\d]+$/.test(part) ? part.replace(/\s+/g, '') : part))
    .join(' ')
    .replace(/\s*([+\-*/^])\s*/g, '$1')
    .replace(/\s+/g, '')
    .replace(/(\d|\))\s*(\()/g, '$1*$2');

  if (!/^[0-9+\-*/^().a-z]+$/.test(expression)) return null;

  try {
    return formatNumber(new MathParser(expression).parse());
  } catch {
    return null;
  }
}

interface Conversion {
  factor: number;
  canonical: string;
}

const LENGTH: Record<string, Conversion> = {
  km: { factor: 1000, canonical: 'm' },
  kilometer: { factor: 1000, canonical: 'm' },
  kilometers: { factor: 1000, canonical: 'm' },
  metre: { factor: 1, canonical: 'm' },
  meter: { factor: 1, canonical: 'm' },
  meters: { factor: 1, canonical: 'm' },
  m: { factor: 1, canonical: 'm' },
  cm: { factor: 0.01, canonical: 'm' },
  centimeter: { factor: 0.01, canonical: 'm' },
  centimeters: { factor: 0.01, canonical: 'm' },
  mm: { factor: 0.001, canonical: 'm' },
  millimeter: { factor: 0.001, canonical: 'm' },
  millimeters: { factor: 0.001, canonical: 'm' },
  mi: { factor: 1609.344, canonical: 'm' },
  mile: { factor: 1609.344, canonical: 'm' },
  miles: { factor: 1609.344, canonical: 'm' },
  ft: { factor: 0.3048, canonical: 'm' },
  foot: { factor: 0.3048, canonical: 'm' },
  feet: { factor: 0.3048, canonical: 'm' },
  in: { factor: 0.0254, canonical: 'm' },
  inch: { factor: 0.0254, canonical: 'm' },
  inches: { factor: 0.0254, canonical: 'm' },
};

const WEIGHT: Record<string, Conversion> = {
  kg: { factor: 1, canonical: 'kg' },
  kilogram: { factor: 1, canonical: 'kg' },
  kilograms: { factor: 1, canonical: 'kg' },
  g: { factor: 0.001, canonical: 'kg' },
  gram: { factor: 0.001, canonical: 'kg' },
  grams: { factor: 0.001, canonical: 'kg' },
  lb: { factor: 0.45359237, canonical: 'kg' },
  lbs: { factor: 0.45359237, canonical: 'kg' },
  pound: { factor: 0.45359237, canonical: 'kg' },
  pounds: { factor: 0.45359237, canonical: 'kg' },
  oz: { factor: 0.028349523125, canonical: 'kg' },
  ounce: { factor: 0.028349523125, canonical: 'kg' },
  ounces: { factor: 0.028349523125, canonical: 'kg' },
};

function conversionReply(message: string): string | null {
  const match = String(message || '')
    .toLowerCase()
    .match(/(\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in|into)\s+([a-z]+)/);
  if (!match) return null;

  const amount = Number(match[1]);
  const from = match[2];
  const to = match[3];

  if (LENGTH[from] && LENGTH[to]) {
    const meters = amount * LENGTH[from].factor;
    return `${amount} ${from} = ${formatNumber(meters / LENGTH[to].factor)} ${to}.`;
  }
  if (WEIGHT[from] && WEIGHT[to]) {
    const kilograms = amount * WEIGHT[from].factor;
    return `${amount} ${from} = ${formatNumber(kilograms / WEIGHT[to].factor)} ${to}.`;
  }
  if ((from === 'c' || from === 'celsius' || from === 'f' || from === 'fahrenheit') &&
      (to === 'c' || to === 'celsius' || to === 'f' || to === 'fahrenheit')) {
    const isFtoC = from.startsWith('f') && to.startsWith('c');
    const result = isFtoC ? (amount - 32) * 5 / 9 : amount * 9 / 5 + 32;
    return `${amount} °${from.startsWith('f') ? 'F' : 'C'} = ${formatNumber(Number(result.toFixed(2)))} °${to.startsWith('f') ? 'F' : 'C'}.`;
  }
  return null;
}

interface CodeRecipe {
  id: string;
  patterns: RegExp[];
  language: string;
  code: string;
}

const CODE_RECIPES: CodeRecipe[] = [
  {
    id: 'reverse-string',
    patterns: [/\breverse\b.*\bstring\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'function reverseString(text) {',
      '  return [...text].reverse().join("");',
      '}',
      '',
      'console.log(reverseString("Aether"));',
      '```',
    ].join('\n'),
  },
  {
    id: 'debounce',
    patterns: [/\bdebounce\b/i, /\b throttle\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'function debounce(fn, delay = 200) {',
      '  let timer;',
      '  return (...args) => {',
      '    clearTimeout(timer);',
      '    timer = setTimeout(() => fn(...args), delay);',
      '  };',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'fetch-json',
    patterns: [/\bfetch\b.*\bjson\b/i, /\bget json\b/i, /\bhttp request\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'async function getJson(url) {',
      '  const response = await fetch(url);',
      '  if (!response.ok) throw new Error(`HTTP ${response.status}`);',
      '  return response.json();',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'unique-array',
    patterns: [/\bunique\b.*\barray\b/i, /\bremove duplicates\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'const unique = (items) => [...new Set(items)];',
      '```',
    ].join('\n'),
  },
  {
    id: 'factorial',
    patterns: [/\bfactorial\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'function factorial(n) {',
      '  if (!Number.isInteger(n) || n < 0) throw new RangeError("n must be a non-negative integer");',
      '  return n <= 1 ? 1 : n * factorial(n - 1);',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'prime-python',
    patterns: [/\bprime\b/i, /\bis_prime\b/i],
    language: 'python',
    code: [
      '```python',
      'def is_prime(n: int) -> bool:',
      '    if n < 2:',
      '        return False',
      '    if n == 2:',
      '        return True',
      '    if n % 2 == 0:',
      '        return False',
      '    for d in range(3, int(n ** 0.5) + 1, 2):',
      '        if n % d == 0:',
      '            return False',
      '    return True',
      '```',
    ].join('\n'),
  },
  {
    id: 'average-python',
    patterns: [/\baverage\b/i, /\bmean\b.*\bnumber/i],
    language: 'python',
    code: [
      '```python',
      'def average(values):',
      '    if not values:',
      '        raise ValueError("values must not be empty")',
      '    return sum(values) / len(values)',
      '```',
    ].join('\n'),
  },
  {
    id: 'read-file-python',
    patterns: [/\bread\b.*\bfile\b/i, /\bfile\b.*\bread\b/i],
    language: 'python',
    code: [
      '```python',
      'from pathlib import Path',
      '',
      'def read_text(path):',
      '    return Path(path).read_text(encoding="utf-8")',
      '```',
    ].join('\n'),
  },
  {
    id: 'cpp-hello',
    patterns: [/\bhello world\b/i],
    language: 'cpp',
    code: [
      '```cpp',
      '#include <iostream>',
      '',
      'int main() {',
      '    std::cout << "Hello from Aether\\n";',
      '    return 0;',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'cpp-sum',
    patterns: [/\bsum\b.*\bvector\b/i, /\bvector\b.*\bsum\b/i],
    language: 'cpp',
    code: [
      '```cpp',
      '#include <numeric>',
      '#include <vector>',
      '',
      'int sum(const std::vector<int>& values) {',
      '    return std::accumulate(values.begin(), values.end(), 0);',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'sql-join',
    patterns: [/\bjoin\b.*\bsql\b/i, /\bsql\b.*\bjoin\b/i, /\bquery\b.*\busers\b/i],
    language: 'sql',
    code: [
      '```sql',
      'SELECT u.id, u.name, COUNT(o.id) AS order_count',
      'FROM users AS u',
      'LEFT JOIN orders AS o ON o.user_id = u.id',
      'GROUP BY u.id, u.name;',
      '```',
    ].join('\n'),
  },
  {
    id: 'css-center',
    patterns: [/\bcenter\b.*\bdiv\b/i, /\bcenter\b.*\belement\b/i],
    language: 'css',
    code: [
      '```css',
      '.center {',
      '  display: grid;',
      '  place-items: center;',
      '  min-height: 100vh;',
      '}',
      '```',
    ].join('\n'),
  },
  {
    id: 'regex-email',
    patterns: [/\bregex\b.*\bemail\b/i, /\bvalidate\b.*\bemail\b/i],
    language: 'javascript',
    code: [
      '```javascript',
      'const emailPattern = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;',
      '```',
    ].join('\n'),
  },
];

function detectCodeLanguage(message: string): string {
  const value = String(message || '').toLowerCase();
  if (/\bpython\b/.test(value)) return 'python';
  if (/\bc\+\+\b|\bcpp\b/.test(value)) return 'cpp';
  if (/\bsql\b/.test(value)) return 'sql';
  if (/\bcss\b/.test(value)) return 'css';
  if (/\bhtml\b/.test(value)) return 'html';
  if (/\btypescript\b|\bts\b/.test(value)) return 'typescript';
  return 'javascript';
}

function codeReply(message: string): string | null {
  const value = String(message || '');
  if (!/\b(code|function|script|program|snippet|write|generate|implement|example)\b/i.test(value)) return null;

  const recipe = CODE_RECIPES.find((item) => item.patterns.some((pattern) => pattern.test(value)));
  if (recipe) return recipe.code;

  const language = detectCodeLanguage(value);
  const startingPoint: Record<string, string> = {
    python: '```python\ndef solve(values):\n    """Replace with the real task."""\n    return values\n```',
    cpp: '```cpp\n#include <iostream>\n\nint main() {\n    // Replace with the real task.\n    return 0;\n}\n```',
    sql: '```sql\nSELECT id, name\nFROM example_table\nWHERE active = 1;\n```',
    css: '```css\n.example {\n  color: inherit;\n}\n```',
    html: '```html\n<div class="example">Aether</div>\n```',
    typescript: '```typescript\nfunction solve<T>(value: T): T {\n  return value;\n}\n```',
    javascript: '```javascript\nfunction solve(value) {\n  return value;\n}\n```',
  };
  return `Here is a ${language} starting point:\n${startingPoint[language] || startingPoint.javascript}`;
}

function sentenceScores(text: string): Array<{ sentence: string; score: number; index: number }> {
  const sentences = String(text || '')
    .replace(/\s+/g, ' ')
    .match(/[^.!?]+[.!?]?/g)
    ?.map((s) => s.trim())
    .filter((s) => s.length > 24) || [];

  const frequencies = new Map<string, number>();
  for (const token of tokenize(sentences.join(' '))) {
    frequencies.set(token, (frequencies.get(token) || 0) + 1);
  }

  return sentences.map((sentence, index) => {
    const tokens = tokenize(sentence);
    const score = tokens.reduce((sum, token) => sum + (frequencies.get(token) || 0), 0) / Math.max(1, tokens.length);
    return { sentence, score, index };
  });
}

function summarizeText(text: string, sentenceCount = 5): string {
  const ranked = sentenceScores(text)
    .sort((a, b) => b.score - a.score)
    .slice(0, sentenceCount)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
  return ranked.join(' ').slice(0, 2400) || 'The supplied text was too short to summarize. Paste a longer passage and I will extract the main points.';
}

function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url || 'unknown source';
  }
}

function contextReply(input: LocalAIInput): string | null {
  const message = normalize(input.message);
  const wantsSummary = /summari[sz]e|key ideas|main points|what does this page say|about this page|explain this page/.test(message);
  const wantsTabs = /open tabs|compare tabs|across my tabs|all my tabs/.test(message);
  const wantsSelection = /selection|selected text|highlighted text/.test(message);

  if (wantsTabs) {
    const tabs = (input.openTabs || []).filter((tab) => !tab.isPrivate);
    if (!tabs.length) {
      return 'Turn on Open Tabs in the Attendent panel so I can compare public tabs. Private tabs are excluded from comparison.';
    }
    const lines = tabs.map((tab, i) => `${i + 1}. ${tab.title || 'Untitled'} — ${domainFromUrl(tab.url)}${tab.active ? ' (active)' : ''}`);
    const words = new Map<string, number>();
    for (const tab of tabs) {
      for (const token of new Set(tokenize(`${tab.title} ${tab.url}`))) words.set(token, (words.get(token) || 0) + 1);
    }
    const shared = [...words.entries()]
      .filter(([, count]) => count > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([token]) => token);
    return [
      `Open public tabs (${tabs.length}):`,
      ...lines,
      shared.length ? `Shared themes: ${shared.join(', ')}.` : 'Shared themes: no strong overlap detected.',
    ].join('\n');
  }

  if (wantsSummary) {
    const context = input.pageContext;
    if (!context || context.isPrivate) {
      return 'Private tab context is not read. Switch to a public tab and keep Page Context enabled, or paste the text you want summarized.';
    }
    const text = wantsSelection ? context.selectedText : (context.selectedText || context.readableText);
    if (!text || !text.trim()) {
      return 'There is no page text available yet. Keep Page Context enabled, select text if you want a targeted summary, then ask again.';
    }
    const brief = /brief|short|quick|tl;?dr/.test(input.message.toLowerCase());
    const summary = summarizeText(text, brief ? 2 : wantsSelection ? 3 : 5);
    return `Summary of ${context.title || domainFromUrl(context.url)}:\n${summary}`;
  }

  return null;
}

function rewriteReply(message: string): string | null {
  const value = String(message || '');
  const match = value.match(/^(?:rewrite|polish|make this cleaner|tighten this)\s*[:\-]?\s*([\s\S]+)$/i);
  if (!match || match[1].length < 12) return null;
  const sentences = match[1]
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const cleaned = sentences.map((s) =>
    s
      .replace(/\b(?:just|really|very|actually|basically|essentially)\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^./, (c) => c.toUpperCase())
  );
  return `Cleaner version:\n${cleaned.join(' ')}`;
}

function scoreKnowledge(message: string): KnowledgeEntry | null {
  const value = normalize(message);
  const queryTokens = new Set(tokenize(message));
  let best: { entry: KnowledgeEntry; score: number } | null = null;

  for (const entry of KNOWLEDGE) {
    let score = 0;
    for (const trigger of entry.triggers) {
      if (value.includes(normalize(trigger))) score += 4;
    }
    for (const keyword of entry.keywords) {
      const keywordTokens = tokenize(keyword);
      if (!keywordTokens.length) continue;
      if (keywordTokens.length === 1 && queryTokens.has(keywordTokens[0])) {
        score += 1;
        continue;
      }
      const overlap = keywordTokens.filter((token) => queryTokens.has(token)).length / keywordTokens.length;
      if (overlap >= 0.6) score += 1 + overlap * keywordTokens.length;
    }
    if (!best || score > best.score) best = { entry, score };
  }

  return best && best.score >= 2.2 ? best.entry : null;
}

function fallbackReply(message: string): string {
  const topic = String(message || '').trim().replace(/\?+$/, '');
  return `I don't have a local fact entry for "${topic}". Ask for a calculation, definition, summary, rewrite, or code and I will handle it here.`;
}

export function runLocalAether(input: LocalAIInput): LocalAIReply {
  const restriction = checkRestrictions(input.message);
  if (restriction.restricted) {
    return {
      reply: restriction.reply || ROLEPLAY_REPLY,
      engine: 'Aether Core',
      restricted: true,
    };
  }

  const message = String(input.message || '').trim();
  const value = normalize(message);

  if (/^(?:hi|hello|hey|good morning|good evening|good afternoon)\b/.test(value) || /^how are you\b/.test(value)) {
    return {
      reply: 'Hi. Aether Core is online locally. Ask me anything.',
      engine: 'Aether Core',
      restricted: false,
    };
  }

  if (/^thanks\b|^thank you\b/.test(value)) {
    return {
      reply: 'Anytime. Send the next question, numbers, or text whenever you are ready.',
      engine: 'Aether Core',
      restricted: false,
    };
  }

  const contextual = contextReply(input);
  if (contextual) return { reply: contextual, engine: 'Aether Core', restricted: false };

  const rewritten = rewriteReply(message);
  if (rewritten) return { reply: rewritten, engine: 'Aether Core', restricted: false };

  const generatedCode = codeReply(message);
  if (generatedCode) return { reply: generatedCode, engine: 'Aether Core', restricted: false };

  const calculated = mathReply(message);
  if (calculated) return { reply: calculated, engine: 'Aether Core', restricted: false };

  const converted = conversionReply(message);
  if (converted) return { reply: converted, engine: 'Aether Core', restricted: false };

  if (/^(?:what time is it|what s the time|current time|what is the time)\b/.test(value.replace(/'+/g, ''))) {
    return {
      reply: `Local time: ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
      engine: 'Aether Core',
      restricted: false,
    };
  }

  if (/^(?:what(?: s| is)? the date|today s date|what day is it|current date)\b/.test(value.replace(/'+/g, ''))) {
    return {
      reply: `Today is ${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.`,
      engine: 'Aether Core',
      restricted: false,
    };
  }

  const entry = scoreKnowledge(message);
  if (entry) return { reply: briefAnswer(entry.answer, message), engine: 'Aether Core', restricted: false };

  return { reply: briefAnswer(fallbackReply(message), message, 220), engine: 'Aether Core', restricted: false };
}

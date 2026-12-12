import React, { useMemo, useState } from 'react';
import {
  Globe, Copy, Check, Play, RefreshCw, Sparkles, Terminal,
  BookOpen, ShieldOff, ShieldCheck, ExternalLink, Code, Layers,
  AlertCircle, Braces, Zap
} from 'lucide-react';
import { setCachedMovie } from '../utils/localCache';

interface ApiDocsPageProps {
  publicApiEnabled: boolean;
  onTogglePublicApi: (enabled: boolean) => Promise<void>;
  savingConfig?: boolean;
}

type PromptFormat = 'agent_markdown' | 'tool_json' | 'compact_system';
type CodeLang = 'curl' | 'javascript' | 'python';
type PlaygroundEndpoint = 'search' | 'video' | 'batch' | 'extract';

export default function ApiDocsPage({
  publicApiEnabled,
  onTogglePublicApi,
  savingConfig = false,
}: ApiDocsPageProps) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.example';
  const apiBase = `${origin}/api/v1`;

  // Copy states
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // AI Agent Prompt state
  const [promptFormat, setPromptFormat] = useState<PromptFormat>('agent_markdown');

  // Code snippet language
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');

  // Interactive Playground state
  const [playgroundEndpoint, setPlaygroundEndpoint] = useState<PlaygroundEndpoint>('search');
  const [testCode, setTestCode] = useState('ROYD-143');
  const [testBatchInput, setTestBatchInput] = useState('ROYD-143, SONE-763');
  const [testExtractText, setTestExtractText] = useState('Missing covers for BACJ-141, ROYD-143 and SONE-763.');
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [playgroundStatus, setPlaygroundStatus] = useState<number | null>(null);
  const [playgroundLatency, setPlaygroundLatency] = useState<number | null>(null);
  const [playgroundResponse, setPlaygroundResponse] = useState<any>(null);
  const [playgroundError, setPlaygroundError] = useState<string | null>(null);

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2200);
  };

  // Generate AI Agent Prompts dynamically using the live origin
  const aiAgentPrompt = useMemo(() => {
    if (promptFormat === 'compact_system') {
      return `You have access to a public, unauthenticated Video Metadata API at ${apiBase} (CORS enabled, no API key or auth headers needed).
- Single lookup: GET ${apiBase}/search?code=<VIDEO_CODE> (or GET ${apiBase}/videos/<VIDEO_CODE>)
- Batch lookup (max 10): POST ${apiBase}/batch with JSON {"codes": ["ROYD-143", "SONE-763"]} or {"text": "..."}
- Extract codes from text: POST ${apiBase}/extract with JSON {"text": "..."}
- OpenAPI spec: GET ${apiBase}/openapi.json
Response JSON has {"success": true, "cached": boolean, "data": { code, contentId, title, actress, actresses[], releaseDate, runtime, studio, director, series, genres[], coverUrl, samples[], movieUrl, description }}.
Always URL-encode video codes, check "success": true, and handle 400 (invalid code), 404 (not found), and 429 (rate limit: 100 req/min).`;
    }

    if (promptFormat === 'tool_json') {
      return JSON.stringify(
        [
          {
            type: 'function',
            function: {
              name: 'search_video_metadata',
              description: `Search any video code via ${apiBase}/search?code={code} (no authentication required) and return cover image URL, sample screenshots, title, actresses, studio, director, release date, runtime, genres, and description.`,
              parameters: {
                type: 'object',
                properties: {
                  code: {
                    type: 'string',
                    description: 'Video code to search (e.g. ROYD-143, SONE-763, SSIS-088)',
                  },
                },
                required: ['code'],
              },
            },
          },
          {
            type: 'function',
            function: {
              name: 'batch_lookup_videos',
              description: `Look up up to 10 video codes in a single request via POST ${apiBase}/batch (no authentication required).`,
              parameters: {
                type: 'object',
                properties: {
                  codes: {
                    type: 'array',
                    items: { type: 'string' },
                    maxItems: 10,
                    description: 'List of video codes (max 10)',
                  },
                },
                required: ['codes'],
              },
            },
          },
          {
            type: 'function',
            function: {
              name: 'extract_video_codes',
              description: `Extract normalized video codes from unstructured text or logs via POST ${apiBase}/extract (no authentication required).`,
              parameters: {
                type: 'object',
                properties: {
                  text: {
                    type: 'string',
                    description: 'Raw text or log lines containing video codes',
                  },
                },
                required: ['text'],
              },
            },
          },
        ],
        null,
        2
      );
    }

    // Default: Full Markdown AI Agent Prompt
    return `# Video Metadata & Cover Lookup API — AI Agent Instructions

Use this public REST API to look up full metadata, cover artwork URLs, and preview screenshots for any video code.

## Base URL & Authentication
- **Base URL:** \`${apiBase}\`
- **Authentication:** **None required** (public open endpoint, CORS enabled)
- **OpenAPI 3.0 Spec:** \`${apiBase}/openapi.json\`
- **Rate Limit:** 100 requests/minute per IP (cached responses return immediately)

## Available Endpoints

### 1. Search Video by Code (Recommended)
- **Method & URL:** \`GET ${apiBase}/search?code={VIDEO_CODE}\`
- **Alternate REST Path:** \`GET ${apiBase}/videos/{VIDEO_CODE}\`
- **Example:** \`GET ${apiBase}/search?code=ROYD-143\`

### 2. Batch Lookup (Up to 10 Codes)
- **Method & URL:** \`POST ${apiBase}/batch\`
- **Headers:** \`Content-Type: application/json\`
- **Body:** \`{ "codes": ["ROYD-143", "SONE-763"] }\` *(or \`{ "text": "raw log containing codes" }\`)*

### 3. Extract Video Codes from Text
- **Method & URL:** \`POST ${apiBase}/extract\`
- **Headers:** \`Content-Type: application/json\`
- **Body:** \`{ "text": "Check ROYD-143 and SONE-763" }\`

### 4. Health & Status
- **Method & URL:** \`GET ${apiBase}/health\`

## Success Response Schema (\`GET /search\` & \`GET /videos/:code\`)
\`\`\`json
{
  "success": true,
  "cached": false,
  "data": {
    "code": "ROYD-143",
    "contentId": "royd00143",
    "title": "Movie title...",
    "actress": "Hinano Iori",
    "actresses": ["Hinano Iori"],
    "date": "2023-10-20",
    "releaseDate": "2023-10-20",
    "runtime": "120 min.",
    "studio": "Royal",
    "director": "Konnyac Jinno",
    "series": "Series name",
    "genres": ["Creampie", "Hi-Def"],
    "coverUrl": "https://pics.dmm.co.jp/digital/video/royd00143/royd00143pl.jpg",
    "samples": [
      "https://pics.dmm.co.jp/digital/video/royd00143/royd00143jp-1.jpg"
    ],
    "movieUrl": "https://www.javdatabase.com/movies/royd-143/",
    "description": "Meta description..."
  }
}
\`\`\`

## Error Handling Rules for Agents
- \`400\` (\`INVALID_CODE\` / \`MISSING_CODE\`): Verify code format (alphanumeric, hyphens, underscores, e.g. \`ROYD-143\`).
- \`403\` (\`PUBLIC_API_DISABLED\`): The site owner temporarily disabled public API access.
- \`404\` (\`NOT_FOUND\`): Video code was not found in the catalog.
- \`429\` (\`RATE_LIMITED\`): Respect the \`Retry-After\` header before retrying.

## Quick Usage Guidelines
1. Always check \`response.success === true\` before reading \`response.data\`.
2. Use \`data.coverUrl\` for the main poster/thumbnail and \`data.samples\` for preview screenshots.
3. For multiple codes (2–10), prefer \`POST ${apiBase}/batch\` instead of firing parallel single calls.`;
  }, [apiBase, promptFormat]);

  const activeRequestUrl = useMemo(() => {
    const cleanCode = encodeURIComponent(testCode.trim() || 'ROYD-143');
    if (playgroundEndpoint === 'search') return `${apiBase}/search?code=${cleanCode}`;
    if (playgroundEndpoint === 'video') return `${apiBase}/videos/${cleanCode}`;
    if (playgroundEndpoint === 'batch') return `${apiBase}/batch`;
    return `${apiBase}/extract`;
  }, [apiBase, playgroundEndpoint, testCode]);

  const runPlayground = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPlaygroundLoading(true);
    setPlaygroundError(null);
    const start = performance.now();

    try {
      let res: Response;
      if (playgroundEndpoint === 'search') {
        res = await fetch(`/api/v1/search?code=${encodeURIComponent(testCode.trim())}`);
      } else if (playgroundEndpoint === 'video') {
        res = await fetch(`/api/v1/videos/${encodeURIComponent(testCode.trim())}`);
      } else if (playgroundEndpoint === 'batch') {
        const codes = testBatchInput
          .split(/[\s,;\n]+/)
          .map(c => c.trim())
          .filter(Boolean);
        res = await fetch('/api/v1/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ codes }),
        });
      } else {
        res = await fetch('/api/v1/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: testExtractText }),
        });
      }

      const elapsed = Math.round(performance.now() - start);
      const data = await res.json();
      setPlaygroundStatus(res.status);
      setPlaygroundLatency(elapsed);
      setPlaygroundResponse(data);

      // Also save single lookup results into browser local cache memory
      if (data?.success && data?.data?.code) {
        setCachedMovie(data.data.code, data.data);
      } else if (data?.success && Array.isArray(data?.results)) {
        for (const item of data.results) {
          if (item?.code) setCachedMovie(item.code, item);
        }
      }
    } catch (err: any) {
      setPlaygroundError(err?.message || 'Request failed');
      setPlaygroundResponse(null);
      setPlaygroundStatus(null);
    } finally {
      setPlaygroundLoading(false);
    }
  };

  const snippetCode = useMemo(() => {
    if (codeLang === 'curl') {
      return `# 1. Search a single video code (no auth required)
curl "${apiBase}/search?code=ROYD-143"

# 2. RESTful path lookup
curl "${apiBase}/videos/ROYD-143"

# 3. Batch lookup (up to 10 codes)
curl -X POST "${apiBase}/batch" \\
  -H "Content-Type: application/json" \\
  -d '{"codes": ["ROYD-143", "SONE-763"]}'`;
    }
    if (codeLang === 'javascript') {
      return `// Works in Node.js, browsers, and edge runtimes — no API key needed
const res = await fetch("${apiBase}/search?code=ROYD-143");
const json = await res.json();

if (json.success) {
  const { code, title, coverUrl, actresses, studio, releaseDate, samples } = json.data;
  console.log({ code, title, coverUrl, actresses, studio, releaseDate, samplesCount: samples.length });
}

// Batch lookup (up to 10 codes)
const batchRes = await fetch("${apiBase}/batch", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: ["ROYD-143", "SONE-763"] }),
});
const batchData = await batchRes.json();
console.log(batchData.results);`;
    }
    return `import requests

# 1. Single video lookup (no authentication required)
resp = requests.get("${apiBase}/search", params={"code": "ROYD-143"}, timeout=15)
payload = resp.json()

if payload.get("success"):
    movie = payload["data"]
    print("Title:", movie["title"])
    print("Cover URL:", movie["coverUrl"])
    print("Actresses:", movie["actresses"])
    print("Samples:", len(movie["samples"]))

# 2. Batch lookup (max 10 codes)
batch = requests.post(
    "${apiBase}/batch",
    json={"codes": ["ROYD-143", "SONE-763"]},
    timeout=30,
).json()
print("Found:", batch["found"])`;
  }, [apiBase, codeLang]);

  const responseFields = [
    { name: 'code', type: 'string', desc: 'Normalized DVD / Video code (e.g. "ROYD-143")' },
    { name: 'contentId', type: 'string', desc: 'Catalog content identifier (e.g. "royd00143")' },
    { name: 'title', type: 'string', desc: 'Full cleaned title of the release' },
    { name: 'coverUrl', type: 'string', desc: 'Direct high-resolution poster/cover image URL' },
    { name: 'samples', type: 'string[]', desc: 'Array of up to 10 high-resolution preview screenshot URLs' },
    { name: 'actress', type: 'string', desc: 'Comma-separated actress names' },
    { name: 'actresses', type: 'string[]', desc: 'Array of featured actress / idol names' },
    { name: 'releaseDate', type: 'string', desc: 'Release date (YYYY-MM-DD); also mirrored as "date"' },
    { name: 'runtime', type: 'string', desc: 'Video duration (e.g. "120 min.")' },
    { name: 'studio', type: 'string', desc: 'Production studio name' },
    { name: 'director', type: 'string', desc: 'Director name' },
    { name: 'series', type: 'string', desc: 'Series name if part of a collection' },
    { name: 'genres', type: 'string[]', desc: 'List of genre / category tags' },
    { name: 'movieUrl', type: 'string', desc: 'Canonical source page URL' },
    { name: 'description', type: 'string', desc: 'Summary / meta description text' },
  ];

  const previewMovie = playgroundResponse?.success && playgroundResponse?.data ? playgroundResponse.data : null;

  return (
    <div className="space-y-8">
      {/* Top Hero & Public Unauthenticated API Switch */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-cyan-950/35 to-slate-900 border border-slate-800 p-6 sm:p-8 shadow-2xl">
        <div className="absolute right-0 top-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-cyan-500/10 text-cyan-400 text-xs font-semibold tracking-wide uppercase">
              <Globe className="w-3.5 h-3.5" /> Public REST API v1 · Open Access
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Public Video Search API &amp; Documentation
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Query any video code from external apps, scripts, or AI agents without authentication to retrieve
              cover URLs, preview screenshots, actresses, studio, release date, runtime, and full metadata.
            </p>

            {/* Base URL Bar */}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-cyan-300 max-w-full overflow-x-auto">
                <span className="text-slate-500 select-none">BASE</span>
                <span className="truncate">{apiBase}</span>
              </div>
              <button
                type="button"
                onClick={() => copyText(apiBase, 'base_url')}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                {copiedKey === 'base_url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
                <span>{copiedKey === 'base_url' ? 'Copied' : 'Copy Base URL'}</span>
              </button>
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <Braces className="w-3.5 h-3.5 text-purple-400" />
                <span>OpenAPI JSON</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Public API Access Toggle Card */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 min-w-[280px] space-y-3.5 shrink-0">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {publicApiEnabled ? (
                  <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
                    <ShieldOff className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                )}
                <div>
                  <div className="text-xs font-bold text-white">No-Auth Public API</div>
                  <div className={`text-[11px] font-mono ${publicApiEnabled ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {publicApiEnabled ? 'ENABLED · OPEN ACCESS' : 'DISABLED · 403 BLOCKED'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={publicApiEnabled}
                disabled={savingConfig}
                onClick={() => onTogglePublicApi(!publicApiEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
                  publicApiEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
                title="Toggle unauthenticated public API access"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                    publicApiEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="text-[11px] text-slate-400 leading-relaxed border-t border-slate-800/80 pt-3">
              {publicApiEnabled
                ? 'Anyone can query /api/v1/* without an API key or login. CORS is enabled and rate-limited to 100 req/min per IP.'
                : 'External requests to /api/v1/* return 403 Forbidden until you re-enable public access.'}
            </div>
          </div>
        </div>
      </div>

      {/* AI AGENT PROMPT GENERATOR & ONE-CLICK COPY */}
      <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 text-cyan-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>AI Agent Integration Prompt</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                  Copy &amp; Paste Ready
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Copy this pre-configured prompt into any AI coding agent or LLM assistant so it immediately knows your live endpoints, parameters, and JSON schema.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => copyText(aiAgentPrompt, 'ai_prompt')}
            className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 shrink-0"
          >
            {copiedKey === 'ai_prompt' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Prompt Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Prompt for AI Agent</span>
              </>
            )}
          </button>
        </div>

        {/* Prompt Format Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'agent_markdown' as const, label: 'Full AI Agent Prompt (Markdown)' },
            { id: 'tool_json' as const, label: 'Function / Tool Schema (JSON)' },
            { id: 'compact_system' as const, label: 'Compact System Prompt' },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPromptFormat(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all border ${
                promptFormat === tab.id
                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Prompt Preview Box */}
        <div className="relative rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
          <pre className="p-4 text-xs font-mono text-slate-300 leading-relaxed max-h-72 overflow-auto whitespace-pre-wrap">
            <code>{aiAgentPrompt}</code>
          </pre>
        </div>
      </div>

      {/* INTERACTIVE API PLAYGROUND */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-bold text-white">Interactive API Playground</h2>
              <p className="text-xs text-slate-400">Test the unauthenticated endpoints live against this server.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            {[
              { id: 'search' as const, label: 'GET /search' },
              { id: 'video' as const, label: 'GET /videos/:code' },
              { id: 'batch' as const, label: 'POST /batch' },
              { id: 'extract' as const, label: 'POST /extract' },
            ].map(ep => (
              <button
                key={ep.id}
                type="button"
                onClick={() => setPlaygroundEndpoint(ep.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  playgroundEndpoint === ep.id
                    ? 'bg-cyan-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {ep.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={runPlayground} className="space-y-4">
          {/* Request URL Preview */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 font-mono text-xs overflow-x-auto">
              <span
                className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                  playgroundEndpoint === 'search' || playgroundEndpoint === 'video'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-blue-500/15 text-blue-400'
                }`}
              >
                {playgroundEndpoint === 'search' || playgroundEndpoint === 'video' ? 'GET' : 'POST'}
              </span>
              <span className="text-slate-200 truncate">{activeRequestUrl}</span>
            </div>

            <button
              type="submit"
              disabled={playgroundLoading}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 shrink-0"
            >
              {playgroundLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
              <span>Send Request</span>
            </button>
          </div>

          {/* Endpoint-specific Input */}
          {(playgroundEndpoint === 'search' || playgroundEndpoint === 'video') && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                value={testCode}
                onChange={e => setTestCode(e.target.value.toUpperCase())}
                placeholder="Video code (e.g. ROYD-143)"
                className="sm:w-64 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500 uppercase"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">Quick test:</span>
                {['ROYD-143', 'SONE-763', 'SSIS-088', 'IPX-123'].map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTestCode(c)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 font-mono text-[11px]"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {playgroundEndpoint === 'batch' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Comma or newline separated codes (max 10)</label>
              <input
                type="text"
                value={testBatchInput}
                onChange={e => setTestBatchInput(e.target.value.toUpperCase())}
                placeholder="ROYD-143, SONE-763"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          )}

          {playgroundEndpoint === 'extract' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Raw text containing video codes</label>
              <textarea
                rows={2}
                value={testExtractText}
                onChange={e => setTestExtractText(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          )}
        </form>

        {playgroundError && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{playgroundError}</span>
          </div>
        )}

        {playgroundResponse && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            {/* JSON Output */}
            <div className={`${previewMovie ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col`}>
              <div className="px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5 font-mono">
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      playgroundStatus && playgroundStatus >= 200 && playgroundStatus < 300
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    HTTP {playgroundStatus}
                  </span>
                  {playgroundLatency !== null && <span className="text-slate-400">{playgroundLatency} ms</span>}
                  {typeof playgroundResponse.cached === 'boolean' && (
                    <span className="text-cyan-400">{playgroundResponse.cached ? 'CACHE HIT' : 'LIVE FETCH'}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(JSON.stringify(playgroundResponse, null, 2), 'pg_json')}
                  className="text-slate-400 hover:text-cyan-400 flex items-center gap-1"
                >
                  {copiedKey === 'pg_json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'pg_json' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-300 overflow-auto max-h-96 leading-relaxed">
                <code>{JSON.stringify(playgroundResponse, null, 2)}</code>
              </pre>
            </div>

            {/* Visual Preview for Single Lookup */}
            {previewMovie && (
              <div className="lg:col-span-5 rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-cyan-400">{previewMovie.code}</span>
                  <span className="text-slate-500 font-mono">{previewMovie.releaseDate || 'N/A'}</span>
                </div>
                {previewMovie.coverUrl && /^https?:\/\//i.test(previewMovie.coverUrl) && (
                  <img
                    src={previewMovie.coverUrl}
                    alt={previewMovie.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover rounded-lg border border-slate-800"
                  />
                )}
                <p className="text-xs font-semibold text-white line-clamp-2">{previewMovie.title}</p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Actress</span>
                    <span className="text-slate-200 font-medium truncate block">{previewMovie.actress || 'N/A'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-500 block">Studio / Runtime</span>
                    <span className="text-slate-200 font-medium truncate block">
                      {[previewMovie.studio, previewMovie.runtime].filter(Boolean).join(' · ') || 'N/A'}
                    </span>
                  </div>
                </div>
                {Array.isArray(previewMovie.genres) && previewMovie.genres.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {previewMovie.genres.slice(0, 6).map((g: string) => (
                      <span key={g} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-cyan-300">
                        {g}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ENDPOINT REFERENCE & CODE EXAMPLES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Endpoints List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Endpoints Reference</h2>
          </div>

          {[
            {
              method: 'GET',
              path: '/api/v1/search?code={code}',
              summary: 'Search any video code (supports ?code= or ?q=) and return cover URL, screenshots, and full metadata.',
              badge: 'No Auth',
            },
            {
              method: 'GET',
              path: '/api/v1/videos/:code',
              summary: 'RESTful path-parameter lookup returning the exact same metadata structure as /search.',
              badge: 'No Auth',
            },
            {
              method: 'POST',
              path: '/api/v1/batch',
              summary: 'Batch lookup up to 10 video codes in one call. Body: {"codes": ["ROYD-143", "SONE-763"]} or {"text": "..."}.',
              badge: 'Max 10',
            },
            {
              method: 'POST',
              path: '/api/v1/extract',
              summary: 'Extract and deduplicate valid video codes from raw text or logs. Also available via GET /api/v1/extract?text=...',
              badge: 'Fast Local',
            },
            {
              method: 'GET',
              path: '/api/v1/openapi.json',
              summary: 'Machine-readable OpenAPI 3.0.3 schema for automatic tool discovery by AI agents and HTTP clients.',
              badge: 'OpenAPI 3.0',
            },
            {
              method: 'GET',
              path: '/api/v1/health',
              summary: 'Check API availability, whether public access is enabled, and current rate limits.',
              badge: 'Status',
            },
          ].map(ep => (
            <div key={ep.path} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      ep.method === 'GET' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-blue-500/15 text-blue-400'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <span className="text-white font-semibold">{ep.path}</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                  {ep.badge}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{ep.summary}</p>
            </div>
          ))}
        </div>

        {/* Right: Multi-Language Quickstart Code */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-bold text-white">Quickstart Snippets</h2>
            </div>
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              {(['curl', 'javascript', 'python'] as const).map(lang => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setCodeLang(lang)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono capitalize transition-colors ${
                    codeLang === lang ? 'bg-cyan-500 text-white font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'curl' ? 'cURL' : lang === 'javascript' ? 'JS' : 'Python'}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-400">
                {codeLang === 'curl' ? 'bash' : codeLang === 'javascript' ? 'fetch.js' : 'lookup.py'}
              </span>
              <button
                type="button"
                onClick={() => copyText(snippetCode, 'snippet')}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
              >
                {copiedKey === 'snippet' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
              <code>{snippetCode}</code>
            </pre>
          </div>

          {/* Highlights Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs text-slate-400">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Built-In Safeguards &amp; Performance</span>
            </div>
            <ul className="space-y-1.5 list-disc list-inside text-[11px]">
              <li><strong className="text-slate-200">Zero Auth Required:</strong> CORS enabled for external apps &amp; browsers.</li>
              <li><strong className="text-slate-200">10-Minute Cache:</strong> Repeated lookups return instantly (<code className="text-cyan-400">cached: true</code>).</li>
              <li><strong className="text-slate-200">Fair Usage Limits:</strong> 100 requests/min per IP and max 10 codes per batch.</li>
              <li><strong className="text-slate-200">Kill Switch:</strong> Toggle public access on/off anytime from this page.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* RESPONSE SCHEMA TABLE */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Layers className="w-4 h-4 text-cyan-400" />
          <h2 className="text-base font-bold text-white">Response Data Schema (<code className="text-cyan-400 font-mono text-sm">data</code> object)</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                <th className="py-2.5 px-3">Field</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {responseFields.map(field => (
                <tr key={field.name} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-3 font-mono font-semibold text-cyan-300">{field.name}</td>
                  <td className="py-2.5 px-3 font-mono text-purple-300">{field.type}</td>
                  <td className="py-2.5 px-3 text-slate-300">{field.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

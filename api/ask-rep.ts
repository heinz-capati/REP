// Vercel Serverless Function: POST /api/ask-rep
// Keeps GEMINI_API_KEY strictly server-side.

interface MinimalRequest {
  method?: string;
  body?: unknown;
}

interface MinimalResponse {
  status: (code: number) => MinimalResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface AskRepRequestBody {
  mode?: 'insight' | 'chat';
  scope?: 'daily' | 'weekly' | 'monthly';
  message?: string;
  history?: ChatTurn[];
  trainingContext?: unknown;
}

const SYSTEM_PROMPT =
  'You are REP, a concise, data-grounded hybrid strength & conditioning coach. You analyze lifting (Double Progression), boxing, running, and basketball load together. Keep answers sharp, practical, and under 3 short paragraphs unless asked for detail. Reference exact numbers from the user\'s context. Never invent logs.';

function readGeminiKey(): string {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env?.GEMINI_API_KEY?.trim() ?? '';
}

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = readGeminiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'GEMINI_API_KEY not configured',
      fallback: true,
    });
    return;
  }

  let body: AskRepRequestBody = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as AskRepRequestBody;
    } catch {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as AskRepRequestBody;
  }

  const mode = body.mode === 'insight' ? 'insight' : 'chat';
  const scope =
    body.scope === 'weekly' || body.scope === 'monthly' ? body.scope : 'daily';
  const contextJson = JSON.stringify(body.trainingContext ?? {}, null, 0);

  const contents: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];

  if (mode === 'insight') {
    contents.push({
      role: 'user',
      parts: [
        {
          text:
            `Training context JSON:\n${contextJson}\n\n` +
            `Give ONE sharp ${scope} coaching insight in 1–2 short sentences explaining why today's scheduled workout (or recovery) fits their recent lifting, conditioning, bodyweight, and creatine logs. No markdown headers, no bullet points, no greeting.`,
        },
      ],
    });
  } else {
    const userMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Message is required for chat mode' });
      return;
    }

    const recentHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
    contents.push({
      role: 'user',
      parts: [{ text: `Current user training context (JSON):\n${contextJson}` }],
    });
    contents.push({
      role: 'model',
      parts: [{ text: 'Understood. I will ground every answer strictly in these logs.' }],
    });

    for (const turn of recentHistory) {
      if (!turn || typeof turn.content !== 'string' || !turn.content.trim()) continue;
      contents.push({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.content.trim() }],
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });
  }

  try {
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: mode === 'insight' ? 0.5 : 0.65,
          maxOutputTokens: mode === 'insight' ? 140 : 450,
        },
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      res.status(502).json({
        error: `Gemini upstream error (${upstream.status})`,
        detail: errText.slice(0, 200),
        fallback: true,
      });
      return;
    }

    const json = (await upstream.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const replyText =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!replyText) {
      res.status(502).json({ error: 'Empty response from Gemini', fallback: true });
      return;
    }

    res.status(200).json({ text: replyText, mode, scope });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Server error',
      fallback: true,
    });
  }
}

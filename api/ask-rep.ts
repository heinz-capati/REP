// Vercel Serverless Function: POST /api/ask-rep
// Keeps GEMINI_API_KEY strictly server-side.

declare const process: { env: Record<string, string | undefined> };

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

const MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = Array.from(
  new Set([MODEL, 'gemini-3.1-flash-lite', 'gemini-2.5-flash'])
);

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  res.setHeader('Content-Type', 'application/json');

  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';

  if (req.method === 'GET') {
    res.status(200).json({
      configured: apiKey.length > 0,
      model: MODEL,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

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
    let lastStatus = 502;
    let lastMessage = 'Gemini request failed';
    let lastModel = MODEL;

    for (const candidateModel of FALLBACK_MODELS) {
      lastModel = candidateModel;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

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
        const rawText = await upstream.text().catch(() => '');
        let message = rawText.trim().slice(0, 400) || `HTTP ${upstream.status}`;
        try {
          const parsed = JSON.parse(rawText) as { error?: { message?: string } };
          if (parsed.error?.message) {
            message = parsed.error.message;
          }
        } catch {
          // Keep rawText fallback message
        }
        lastStatus = upstream.status;
        lastMessage = message;
        console.error('[ask-rep] Gemini API error', {
          status: upstream.status,
          model: candidateModel,
          message,
        });
        // Only fall back to the next candidate model on 404 (deprecated / unknown model ID)
        if (upstream.status === 404) {
          continue;
        }
        res.status(upstream.status).json({
          error: message,
          status: upstream.status,
          model: candidateModel,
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
        console.error('[ask-rep] Empty response from Gemini', { model: candidateModel });
        res.status(502).json({
          error: 'Empty response from Gemini',
          status: 502,
          model: candidateModel,
          fallback: true,
        });
        return;
      }

      res.status(200).json({ text: replyText, mode, scope, model: candidateModel });
      return;
    }

    res.status(lastStatus).json({
      error: lastMessage,
      status: lastStatus,
      model: lastModel,
      fallback: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    console.error('[ask-rep] Request failed', { model: MODEL, message });
    res.status(500).json({
      error: message,
      status: 500,
      model: MODEL,
      fallback: true,
    });
  }
}

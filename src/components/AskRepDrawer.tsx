import { useEffect, useRef, useState } from 'react';
import { ArrowUp, RotateCcw, X } from 'lucide-react';
import type { TrainingContextPayload } from '../lib/buildTrainingContext';
import { checkAskRepStatus, sendAskRepChat } from '../lib/askRepClient';
import type { AskRepChatMessage } from '../types/rep';

interface AskRepDrawerProps {
  isOpen: boolean;
  contextLabel: string;
  insightText: string;
  isLiveAiInsight: boolean;
  trainingContext: TrainingContextPayload;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  "How should I adjust today's lift?",
  'Am I recovering enough for boxing?',
  'Summarize my week',
] as const;

type AiStatus = 'checking' | 'live' | 'unconfigured' | 'offline' | 'error';

export function AskRepDrawer({
  isOpen,
  contextLabel,
  insightText,
  isLiveAiInsight,
  trainingContext,
  onClose,
}: AskRepDrawerProps) {
  const [messages, setMessages] = useState<AskRepChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatus>(
    isLiveAiInsight ? 'live' : 'checking'
  );
  const [statusDetail, setStatusDetail] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isLiveAiInsight) {
      setAiStatus('live');
      setStatusDetail(null);
    }
  }, [isLiveAiInsight]);

  useEffect(() => {
    if (!isOpen || aiStatus === 'live') return;
    let cancelled = false;
    setAiStatus('checking');
    void checkAskRepStatus().then((status) => {
      if (cancelled) return;
      if (status.reachable && status.configured) {
        setAiStatus('live');
        setStatusDetail(null);
      } else if (status.reachable && !status.configured) {
        setAiStatus('unconfigured');
        setStatusDetail(null);
      } else {
        setAiStatus('offline');
        setStatusDetail(null);
      }
    });
    return () => {
      cancelled = true;
    };
    // Only probe when drawer opens and isn't already confirmed live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isOpen]);

  if (!isOpen) return null;

  const handleSend = async (textOverride?: string) => {
    const prompt = (textOverride ?? draft).trim();
    if (!prompt || isSending) return;

    const userMsg: AskRepChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft('');
    setIsSending(true);

    const reply = await sendAskRepChat(prompt, messages, trainingContext);
    if (reply.isLiveAi) {
      setAiStatus('live');
      setStatusDetail(null);
    } else if (reply.errorReason === 'GEMINI_API_KEY not configured') {
      setAiStatus('unconfigured');
      setStatusDetail(null);
    } else if (reply.errorReason === 'Server endpoint unavailable') {
      setAiStatus('offline');
      setStatusDetail(null);
    } else {
      setAiStatus('error');
      setStatusDetail(reply.errorReason ?? 'Gemini request failed');
    }

    const assistantMsg: AskRepChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: reply.text,
      createdAt: new Date().toISOString(),
      isLiveAi: reply.isLiveAi,
    };

    setMessages((prev) => [...prev, assistantMsg]);
    setIsSending(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-rep-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[calc(100dvh-max(env(safe-area-inset-top),16px))] flex flex-col bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="pt-3 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-5 py-2.5 flex items-center justify-between gap-2 border-b border-[#1C1C1F] shrink-0">
          <div className="flex items-center gap-2">
            <h2
              id="ask-rep-title"
              className="font-display text-[17px] font-bold tracking-tight text-[#F5F5F7]"
            >
              Ask REP<span className="text-[#FF5A1F]">+</span>
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md font-mono text-[9.5px] font-semibold tracking-wider uppercase ${
                aiStatus === 'live'
                  ? 'bg-[#B8F300]/12 text-[#B8F300]'
                  : aiStatus === 'error'
                    ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                    : 'bg-[#1C1C1F] text-[#8E8E93]'
              }`}
            >
              {aiStatus === 'live'
                ? 'Live AI'
                : aiStatus === 'checking'
                  ? 'Checking...'
                  : 'Local Mode'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                aria-label="Clear chat"
                title="Clear chat"
                className="w-8 h-8 rounded-full bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask REP"
              className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-3.5 space-y-3">
          {/* Pinned Daily Insight Bubble */}
          <div className="bg-[#0A0A0B] border border-[#262629] rounded-2xl rounded-tl-[6px] px-3.5 py-3">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium tracking-widest uppercase text-[#8E8E93]">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
              <span>{contextLabel}</span>
            </span>
            <p className="mt-1.5 text-[13px] leading-[1.45] text-[#F5F5F7]/90">
              {insightText}
            </p>
          </div>

          {/* Starter Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSending}
                onClick={() => void handleSend(prompt)}
                className="px-3 py-1.5 rounded-full bg-[#1C1C1F] hover:bg-[#262629] border border-[#262629] hover:border-[#FF5A1F]/50 text-[11.5px] font-medium text-[#F5F5F7]/90 transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Thread */}
          {messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-[6px] bg-[#1C1C1F] border border-[#262629] px-3.5 py-2.5 text-[13px] leading-[1.45] text-[#F5F5F7]">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[90%] rounded-2xl rounded-tl-[6px] bg-[#0A0A0B] border border-[#262629] px-3.5 py-2.5 space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-widest uppercase text-[#8E8E93]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
                    <span>REP</span>
                  </span>
                  <div className="text-[13px] leading-[1.5] text-[#F5F5F7]/90 whitespace-pre-line">
                    {msg.content}
                  </div>
                </div>
              </div>
            )
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-tl-[6px] bg-[#0A0A0B] border border-[#262629] px-3.5 py-2.5 inline-flex items-center gap-2 text-[12px] font-mono text-[#8E8E93]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F] animate-pulse" />
                <span>Analyzing logs...</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Footer */}
        <div className="px-4 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#1C1C1F] shrink-0 space-y-2">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask about lifts, boxing, recovery..."
              aria-label="Ask REP a question"
              className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] text-[13.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/55 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || isSending}
              aria-label="Send message"
              className="w-11 h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] disabled:bg-[#1C1C1F] disabled:text-[#8E8E93] flex items-center justify-center text-[#0A0A0B] transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={2.6} />
            </button>
          </form>

          {aiStatus === 'unconfigured' && (
            <p className="text-center font-mono text-[9.5px] text-[#8E8E93]/80">
              Connect GEMINI_API_KEY in Vercel for live AI
            </p>
          )}
          {aiStatus === 'offline' && (
            <p className="text-center font-mono text-[9.5px] text-[#8E8E93]/80">
              Local preview — deploy on Vercel for live AI
            </p>
          )}
          {aiStatus === 'error' && statusDetail && (
            <p className="text-center font-mono text-[9.5px] text-[#FF5A1F]/90 truncate">
              {statusDetail}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

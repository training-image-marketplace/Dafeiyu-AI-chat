import { useEffect, useRef, useState } from 'react';
import avatar from '@/assets/whale/avatar.webp';
import { ChatMessageList } from '@/components/ChatMessageList';
import { SettingsModal } from '@/components/SettingsModal';
import { loadSettings, saveSettings } from '@/config';
import { streamChat } from '@/utils/chat';
import {
  isSecureForMicrophone,
  isSpeechRecognitionSupported,
  speak,
  startSpeechInput,
  stopSpeaking,
  type SpeechInputController,
} from '@/utils/speech';
import type { IMessage, ISettings } from '@/types';

const Index = () => {
  const [messages, setMessages] = useState<IMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [settings, setSettings] = useState<ISettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechInputController | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    stopSpeaking();

    const next: IMessage[] = [...messages, { role: 'user', content: text }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setInput('');
    setSending(true);
    setVoiceNotice(null);
    const controller = new AbortController();
    abortRef.current = controller;
    let reply = '';

    try {
      await streamChat(
        next,
        settings,
        delta => {
          reply += delta;
          setMessages(prev => {
            const copy = prev.slice();
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = {
              ...last,
              content: last.content + delta,
            };
            return copy;
          });
        },
        controller.signal,
      );
      if (settings.autoSpeak && reply.trim()) {
        speak(reply, { voiceName: settings.voiceName });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      setMessages(prev => {
        const copy = prev.slice();
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          content: last.content
            ? `${last.content}\n（中断：${msg}）`
            : `出错了：${msg}`,
        };
        return copy;
      });
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const startMic = () => {
    if (sending || listening) return;
    if (!isSpeechRecognitionSupported()) {
      setVoiceNotice('当前浏览器不支持语音识别，请用 Chrome/Edge，或直接打字。');
      return;
    }
    if (!isSecureForMicrophone()) {
      setVoiceNotice('麦克风需要 HTTPS 或 localhost；局域网 HTTP 会被浏览器拦截。');
      return;
    }
    setVoiceNotice(null);
    const controller = startSpeechInput({
      onStart: () => setListening(true),
      onResult: text => {
        setInput(prev => (prev ? prev + text : text));
        setVoiceNotice('已识别，可编辑后发送。');
      },
      onError: message => {
        setVoiceNotice(message);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        recognitionRef.current = null;
      },
    });
    if (controller) {
      recognitionRef.current = controller;
    }
  };

  const stopMic = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const reset = () => {
    abortRef.current?.abort();
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();
    setListening(false);
    setVoiceNotice(null);
    setMessages([]);
    setInput('');
    setSending(false);
  };

  const handleSaveSettings = (next: ISettings) => {
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div
      className={
        'h-screen w-screen bg-gradient-to-br from-sky-100 via-blue-50 to-cyan-100 flex items-center justify-center p-4'
      }
    >
      <div
        className={
          'w-full max-w-[760px] h-full max-h-[860px] bg-white/85 backdrop-blur-sm rounded-3xl shadow-2xl border border-sky-100 flex flex-col overflow-hidden'
        }
      >
        <header
          className={
            'shrink-0 flex items-center justify-between px-5 py-4 border-b border-sky-100 bg-white/80'
          }
        >
          <div className={'flex items-center gap-3'}>
            <img
              src={avatar}
              alt={'大肥鱼'}
              className={
                'w-11 h-11 rounded-full object-cover bg-gradient-to-br from-sky-100 to-blue-100 ring-2 ring-sky-100'
              }
            />
            <div>
              <div className={'font-semibold text-slate-800'}>大肥鱼AI 对讲</div>
              <div className={'text-xs text-slate-400'}>
                鲸鱼娘 · 文字 / 语音
              </div>
            </div>
          </div>
          <div className={'flex items-center gap-1'}>
            <button
              type={'button'}
              onClick={() => setSettingsOpen(true)}
              className={
                'text-sm text-slate-500 hover:text-blue-600 transition-colors px-3 py-1.5 rounded-lg hover:bg-sky-50'
              }
              aria-label="设置"
            >
              ⚙
            </button>
            <button
              type={'button'}
              onClick={reset}
              className={
                'text-sm text-slate-500 hover:text-blue-600 transition-colors px-3 py-1.5 rounded-lg hover:bg-sky-50'
              }
            >
              清空对话
            </button>
          </div>
        </header>

        <ChatMessageList
          messages={messages}
          sending={sending}
          voiceName={settings.voiceName}
        />

        {voiceNotice && (
          <div
            className={
              'shrink-0 border-t border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-700 flex items-center justify-between gap-3'
            }
          >
            <span>{voiceNotice}</span>
            <button
              type={'button'}
              onClick={() => setVoiceNotice(null)}
              className={'text-amber-500 hover:text-amber-700'}
              aria-label="关闭提示"
            >
              ✕
            </button>
          </div>
        )}

        <div
          className={
            'shrink-0 border-t border-sky-100 bg-white/90 px-4 py-3 flex items-end gap-2'
          }
        >
          <button
            type={'button'}
            onClick={listening ? stopMic : startMic}
            disabled={sending}
            className={`shrink-0 h-10 w-10 rounded-xl border text-lg flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              listening
                ? 'border-red-200 bg-red-50 text-red-500 animate-pulse'
                : 'border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100'
            }`}
            aria-label={listening ? '停止语音输入' : '语音输入'}
            title={
              listening
                ? '停止语音输入'
                : '语音输入（需 HTTPS 或 localhost）'
            }
          >
            {listening ? '⏹' : '🎤'}
          </button>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder={'打字，或点麦克风说一句…（Enter 发送，Shift+Enter 换行）'}
            className={
              'flex-1 resize-none rounded-xl border border-sky-200 bg-white px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200'
            }
          />
          <button
            type={'button'}
            onClick={send}
            disabled={sending || !input.trim()}
            className={
              'shrink-0 h-10 px-5 rounded-xl bg-gradient-to-br from-blue-500 to-sky-500 text-white text-sm font-medium hover:from-blue-600 hover:to-sky-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
            }
          >
            {sending ? '发送中…' : '发送'}
          </button>
        </div>

        <div
          className={
            'shrink-0 px-4 pb-2 text-center text-[11px] text-slate-400'
          }
        >
          社区二创 · 非 DeepSeek 官方 · 形象素材 Apache-2.0
        </div>
      </div>

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};

export default Index;

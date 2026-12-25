import { useEffect, useRef } from 'react';
import avatar from '@/assets/whale/avatar.webp';
import waving from '@/assets/whale/waving.webp';
import type { IMessage } from '@/types';
import { isSpeechSynthesisSupported, speak } from '@/utils/speech';

interface Props {
  messages: IMessage[];
  sending: boolean;
  voiceName?: string;
}

export const ChatMessageList = ({ messages, sending, voiceName }: Props) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const ttsSupported = isSpeechSynthesisSupported();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!messages.length) {
    return (
      <div
        className={
          'flex-1 flex flex-col items-center justify-center text-center px-6'
        }
      >
        <img
          src={waving}
          alt={'大肥鱼'}
          className={
            'w-28 h-28 mb-4 drop-shadow-md animate-[whale-float_3s_ease-in-out_infinite]'
          }
        />
        <div className={'text-lg font-semibold text-slate-800'}>
          嗨，我是大肥鱼
        </div>
        <div className={'mt-1 text-xs text-sky-600/80'}>
          DeepSeek 鲸鱼娘 · 社区二创
        </div>
        <div className={'mt-3 text-sm text-slate-500'}>
          点麦克风说一句，或者直接打字聊聊吧
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        'flex-1 overflow-y-auto px-5 py-6 flex flex-col gap-4 scroll-smooth bg-gradient-to-b from-sky-50/60 to-transparent'
      }
    >
      {messages.map((msg, i) =>
        msg.role === 'user' ? (
          <div key={i} className={'flex justify-end'}>
            <div
              className={
                'max-w-[78%] px-4 py-2.5 rounded-2xl rounded-br-md bg-gradient-to-br from-blue-500 to-sky-500 text-white text-[15px] leading-relaxed whitespace-pre-wrap break-words shadow-sm'
              }
            >
              {msg.content}
            </div>
          </div>
        ) : (
          <div key={i} className={'flex items-start gap-3'}>
            <img
              src={avatar}
              alt={'大肥鱼'}
              className={
                'shrink-0 w-9 h-9 rounded-full object-cover bg-gradient-to-br from-sky-100 to-blue-100 ring-2 ring-sky-100'
              }
            />
            <div className={'flex flex-col items-start gap-1 max-w-[78%] min-w-0'}>
              <div
                className={
                  'px-4 py-2.5 rounded-2xl rounded-bl-md bg-white/90 border border-sky-100 text-slate-800 text-[15px] leading-relaxed whitespace-pre-wrap break-words shadow-sm'
                }
              >
                {msg.content}
                {sending && i === messages.length - 1 && (
                  <span
                    className={
                      'inline-block w-1.5 h-4 bg-sky-300 ml-1 align-middle animate-pulse'
                    }
                  />
                )}
              </div>
              {ttsSupported &&
                msg.content &&
                !(sending && i === messages.length - 1) && (
                  <button
                    type={'button'}
                    onClick={() => speak(msg.content, { voiceName })}
                    className={
                      'ml-1 text-xs text-slate-400 hover:text-blue-600 transition-colors'
                    }
                    aria-label="朗读这条回复"
                  >
                    🔊 朗读
                  </button>
                )}
            </div>
          </div>
        ),
      )}
      <div ref={bottomRef} />
    </div>
  );
};

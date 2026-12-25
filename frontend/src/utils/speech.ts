/**
 * 浏览器原生语音能力：
 * - 语音识别（Web Speech API，Chrome/Edge 支持较好）
 * - 语音合成（speechSynthesis，TTS）
 *
 * 麦克风需要安全上下文：HTTPS 或 localhost。
 */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** 麦克风需要安全上下文：HTTPS 或 localhost。 */
export function isSecureForMicrophone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export interface SpeechInputHandlers {
  onStart?: () => void;
  onResult: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export interface SpeechInputController {
  stop: () => void;
  abort: () => void;
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '麦克风权限被拒绝，请在浏览器地址栏允许麦克风。';
    case 'no-speech':
      return '没有听到声音，再试一次吧。';
    case 'audio-capture':
      return '没有找到可用的麦克风。';
    case 'network':
      return '语音识别服务不可用，请检查网络，或改用文字输入。';
    case 'aborted':
      return '语音输入已取消。';
    default:
      return `语音识别失败（${code}）`;
  }
}

export function startSpeechInput(
  handlers: SpeechInputHandlers,
  lang = 'zh-CN',
): SpeechInputController | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    handlers.onError?.('当前浏览器不支持语音识别，请使用 Chrome/Edge。');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  let finalText = '';
  recognition.onstart = () => handlers.onStart?.();
  recognition.onresult = event => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result.isFinal) {
        finalText += result[0]?.transcript ?? '';
      }
    }
  };
  recognition.onerror = event => {
    handlers.onError?.(mapSpeechError(event.error));
  };
  recognition.onend = () => {
    const text = finalText.trim();
    if (text) {
      handlers.onResult(text);
    }
    handlers.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    handlers.onError?.('语音识别启动失败，请稍后重试。');
    return null;
  }

  return {
    stop: () => recognition.stop(),
    abort: () => recognition.abort(),
  };
}

const CANTONESE_PATTERN = /cantonese|粤|粵|yue|sin-?ji|hong kong|香港/i;

function normalizeLang(lang: string | undefined): string {
  return (lang ?? '').toLowerCase().replace('_', '-');
}

function isMandarinVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = normalizeLang(voice.lang);
  if (
    lang.startsWith('yue') ||
    lang.startsWith('zh-hk') ||
    lang.startsWith('zh-mo')
  ) {
    return false;
  }
  if (CANTONESE_PATTERN.test(voice.name)) {
    return false;
  }
  return (
    lang.startsWith('zh-cn') ||
    lang.startsWith('zh-sg') ||
    lang.startsWith('zh-tw') ||
    lang.startsWith('zh-hans') ||
    lang === 'zh'
  );
}

function rankVoice(voice: SpeechSynthesisVoice): number {
  const lang = normalizeLang(voice.lang);
  if (lang.startsWith('zh-cn')) return 3;
  if (lang.startsWith('zh-sg')) return 2;
  if (lang.startsWith('zh-tw')) return 1;
  return 0;
}

/** 返回可用的普通话（非粤语）音色，zh-CN 优先。 */
export function getChineseVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis
    .getVoices()
    .filter(isMandarinVoice)
    .sort(
      (a, b) => rankVoice(b) - rankVoice(a) || a.name.localeCompare(b.name),
    );
}

let cachedVoice: SpeechSynthesisVoice | null = null;
let speakToken = 0;

function pickChineseVoice(): SpeechSynthesisVoice | null {
  const voices = getChineseVoices();
  if (voices.length === 0) return null;
  const preferred = voices.find(v =>
    /Xiaoxiao|Xiaoyi|Huihui|Tingting|Ting-Ting|Yu-shu|Yaoyao|Google 普通话|普通话|Mandarin|Chinese \(China\)|中文（中国）|小晓|晓晓|慧慧|婷婷|雨舒|雅瑶/i.test(
      v.name,
    ),
  );
  return preferred ?? voices[0];
}

if (typeof window !== 'undefined' && isSpeechSynthesisSupported()) {
  const refresh = () => {
    cachedVoice = pickChineseVoice();
  };
  refresh();
  window.speechSynthesis.onvoiceschanged = refresh;
}

function splitForSpeech(text: string): string[] {
  const chunks = text.match(/[^。！？!?\n]+[。！？!?\n]?/g);
  return chunks?.map(s => s.trim()).filter(Boolean) ?? [text];
}

/** 朗读文本。返回 false 表示浏览器不支持 TTS。 */
export function speak(
  text: string,
  options: {
    onEnd?: () => void;
    rate?: number;
    pitch?: number;
    voiceName?: string;
  } = {},
): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const synth = window.speechSynthesis;
  stopSpeaking();
  const token = ++speakToken;
  const chunks = splitForSpeech(text);
  const selectedVoice = options.voiceName
    ? window.speechSynthesis
        .getVoices()
        .find(v => v.name === options.voiceName) ?? pickChineseVoice()
    : cachedVoice ?? pickChineseVoice();

  const speakNext = (index: number) => {
    if (token !== speakToken) return;
    if (index >= chunks.length) {
      options.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    utterance.lang = selectedVoice?.lang || 'zh-CN';
    utterance.rate = options.rate ?? 1;
    utterance.pitch = options.pitch ?? 1;
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.onend = () => speakNext(index + 1);
    synth.speak(utterance);
  };

  speakNext(0);
  return true;
}

export function stopSpeaking(): void {
  speakToken += 1;
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

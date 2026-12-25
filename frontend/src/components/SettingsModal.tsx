import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS } from '@/config';
import type { ISettings } from '@/types';
import {
  getChineseVoices,
  isSpeechSynthesisSupported,
  speak,
} from '@/utils/speech';

interface Props {
  settings: ISettings;
  onSave: (settings: ISettings) => void;
  onClose: () => void;
}

export const SettingsModal = ({ settings, onSave, onClose }: Props) => {
  const [form, setForm] = useState<ISettings>({ ...settings });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const ttsSupported = isSpeechSynthesisSupported();

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const load = () => setVoices(getChineseVoices());
    load();
    const synth = window.speechSynthesis;
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);

  function update<K extends keyof ISettings>(key: K, value: ISettings[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  const save = () => {
    onSave({ ...form });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-sky-100 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <header className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="font-semibold text-slate-800">对话设置</div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition-colors"
            aria-label="关闭"
          >
            ✕
          </button>
        </header>

        <div className="px-5 py-5 flex flex-col gap-4 overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              服务地址（后端 API）
            </label>
            <input
              value={form.apiBase}
              onChange={e => update('apiBase', e.target.value)}
              placeholder="留空 = 与页面同源（推荐）"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              API Key
            </label>
            <input
              value={form.apiKey}
              onChange={e => update('apiKey', e.target.value)}
              type="password"
              placeholder="火山方舟 API Key"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              模型 / 接入点 ID
            </label>
            <input
              value={form.model}
              onChange={e => update('model', e.target.value)}
              placeholder="ep-xxxxxxxx"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              方舟网关地址
            </label>
            <input
              value={form.arkBaseUrl}
              onChange={e => update('arkBaseUrl', e.target.value)}
              placeholder="https://ark.cn-beijing.volces.com/api/v3"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200"
            />
          </div>

          <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={!!form.autoSpeak}
                  onChange={e => update('autoSpeak', e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                自动朗读回复
              </label>
              <button
                type="button"
                onClick={() =>
                  speak('你好呀，我是大肥鱼，很高兴见到你。', {
                    voiceName: form.voiceName,
                  })
                }
                disabled={!ttsSupported}
                className="text-xs text-blue-600 hover:text-blue-700 disabled:text-slate-300 transition-colors"
              >
                试听
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              语音识别使用浏览器自带能力（Chrome/Edge），需要 HTTPS 或
              localhost；朗读使用系统语音。
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              朗读音色
            </label>
            <select
              value={form.voiceName}
              onChange={e => update('voiceName', e.target.value)}
              disabled={!ttsSupported || voices.length === 0}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">自动（普通话）</option>
              {voices.map(v => (
                <option key={v.name} value={v.name}>
                  {v.name}（{v.lang}）
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              音色来自系统，已优先普通话音色；若列表为空，请先在系统里安装中文语音。
            </p>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            服务地址留空表示与当前页面同源；其他项留空会回退到后端环境变量默认值。设置保存在浏览器本地。
          </p>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            形象素材：鲸鱼娘（Apache-2.0，作者 zhu1090093659，来自{' '}
            <a
              href="https://github.com/tramington/dsh-web-ui"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-blue-600"
            >
              tramington/dsh-web-ui
            </a>
            ）。社区二创，非 DeepSeek 官方。
          </p>
        </div>

        <footer className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setForm({ ...DEFAULT_SETTINGS })}
            className="text-sm text-slate-500 hover:text-slate-800 transition-colors"
          >
            恢复默认
          </button>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-200 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={save}
              className="px-5 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-br from-blue-500 to-sky-500 hover:from-blue-600 hover:to-sky-600 transition-colors"
            >
              保存
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

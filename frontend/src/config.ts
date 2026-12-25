import type { ISettings } from '@/types';

/** 默认设置，与 backend/config.go 的默认值保持一致。 */
export const DEFAULT_SETTINGS: ISettings = {
  apiBase: '',
  apiKey: '',
  model: 'ep-20260615144919-r6gpx',
  arkBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  autoSpeak: false,
  voiceName: '',
};

const STORAGE_KEY = 'dafeiyu-ai-chat:settings';
const LEGACY_STORAGE_KEY = 'ai-chat-web:settings';

/** 从 localStorage 读取设置，缺项用默认值补齐；兼容旧版本的设置 key。 */
export function loadSettings(): ISettings {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    const raw = current ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      if (!current) {
        localStorage.setItem(STORAGE_KEY, raw);
      }
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // 解析失败时回退到默认值
  }
  return { ...DEFAULT_SETTINGS };
}

/** 保存设置到 localStorage。 */
export function saveSettings(settings: ISettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 存储不可用时忽略，设置仍会保留在内存中
  }
}

import type { IMessage, ISettings } from '@/types';

/**
 * 调用后端 /api/chat，按 SSE 逐段回调回复文本。
 * 服务地址、Key、模型等运行时配置由 settings 传入。
 */
export async function streamChat(
  messages: IMessage[],
  settings: ISettings,
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const base = settings.apiBase.trim().replace(/\/+$/, '');
  const resp = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages,
      api_key: settings.apiKey,
      model: settings.model,
      ark_base_url: settings.arkBaseUrl,
    }),
    signal,
  });
  if (!resp.ok || !resp.body) {
    const text = await resp.text().catch(() => '');
    throw new Error(
      `请求失败（HTTP ${resp.status}）${text ? `：${text}` : ''}`,
    );
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const handleEvent = (raw: string): boolean => {
    const line = raw.trim();
    if (!line.startsWith('data:')) return false;
    const data = line.slice(5).trim();
    if (data === '[DONE]') return true;
    let payload: { delta?: string; error?: string };
    try {
      payload = JSON.parse(data);
    } catch {
      return false;
    }
    if (payload.error) throw new Error(payload.error);
    if (payload.delta) onDelta(payload.delta);
    return false;
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      if (handleEvent(part)) return;
    }
  }
  if (buffer) handleEvent(buffer);
}

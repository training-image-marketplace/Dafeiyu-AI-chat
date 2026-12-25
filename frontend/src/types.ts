export interface IMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ISettings {
  /** 后端服务地址；留空表示与当前页面同源（推荐） */
  apiBase: string;
  /** 火山方舟 API Key */
  apiKey: string;
  /** 模型 / 推理接入点 ID */
  model: string;
  /** 方舟网关地址 */
  arkBaseUrl: string;
  /** 助手回复完成后是否自动朗读（浏览器 TTS） */
  autoSpeak: boolean;
  /** 朗读音色名称；空字符串表示自动选择普通话 */
  voiceName: string;
}

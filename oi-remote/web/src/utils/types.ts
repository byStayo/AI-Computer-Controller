export type MessageSender = 'user' | 'ai' | 'system';

export type MessageKind = 'text' | 'code' | 'status' | 'error';

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  text: string;
  kind?: MessageKind;
  timestamp: Date;
  isStreaming?: boolean;
}

export type ConnectionMode = 'live' | 'demo';

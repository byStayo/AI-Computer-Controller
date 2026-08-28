import React from 'react';
import type { ChatMessage } from '../utils/types';

function renderRichText(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={`t-${key++}`}>{renderInline(text.slice(lastIndex, match.index))}</span>,
      );
    }
    const lang = match[1] || 'code';
    parts.push(
      <pre key={`c-${key++}`} className="msg-code">
        <span className="msg-code-lang">{lang}</span>
        <code>{match[2].replace(/\n$/, '')}</code>
      </pre>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={`t-${key++}`}>{renderInline(text.slice(lastIndex))}</span>);
  }

  return parts.length ? parts : [<span key="empty">{text}</span>];
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const token = m[0];
    if (token.startsWith('**')) {
      nodes.push(<strong key={`b-${i++}`}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <code key={`i-${i++}`} className="msg-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    }
    last = m.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

interface MessageBubbleProps {
  message: ChatMessage;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  if (message.sender === 'system') {
    return (
      <div className="flex justify-center px-2 animate-fade-in">
        <p
          className={`text-[11px] tracking-wide uppercase px-3 py-1 rounded-full ${
            message.kind === 'error'
              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
              : 'bg-white/5 text-stone-400 border border-white/10'
          }`}
        >
          {message.text}
        </p>
      </div>
    );
  }

  const isUser = message.sender === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-rise`}>
      <div className={`max-w-[min(92%,36rem)] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
        {!isUser && (
          <span className="text-[10px] uppercase tracking-[0.18em] text-teal-400/80 pl-1">
            Interpreter
          </span>
        )}
        <div
          className={`px-4 py-3 shadow-lg ${
            isUser
              ? 'bg-teal-600 text-white rounded-2xl rounded-br-md'
              : 'bg-[#1c2228] text-stone-100 border border-white/10 rounded-2xl rounded-bl-md'
          }`}
        >
          <div className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            {renderRichText(message.text)}
            {message.isStreaming && <span className="gen-cursor" aria-hidden="true" />}
          </div>
          <div
            className={`text-[10px] mt-2 opacity-60 ${isUser ? 'text-right' : 'text-left'}`}
          >
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            {message.isStreaming ? ' · generating' : ''}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;

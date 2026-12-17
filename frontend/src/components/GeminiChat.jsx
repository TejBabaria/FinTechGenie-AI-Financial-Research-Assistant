import React, { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';
import ReactMarkdown from 'react-markdown';
import { FiSend, FiCpu, FiTrash2 } from 'react-icons/fi';
import api from '../services/api';

const ChatContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  color: ${props => props.theme.colors.text};
`;

const ChatHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.25rem 0.75rem;
  border-bottom: 1px solid ${props => props.theme.colors.border};
  margin-bottom: 0.75rem;

  .icon-badge {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    background: ${props => props.theme.colors.primary}20;
    color: ${props => props.theme.colors.primary};
    display: flex;
    align-items: center;
    justify-content: center;
  }

  h4 {
    margin: 0;
    font-size: 0.95rem;
    font-weight: 600;
  }

  span {
    font-size: 0.75rem;
    color: ${props => props.theme.colors.textLight};
  }
`;

const MessagesContainer = styled.div`
  height: min(350px, 46vh);
  overflow-y: auto;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 12px;
  background: ${props => props.theme.colors.background};
  margin-bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
`;

const EmptyState = styled.div`
  margin: auto;
  text-align: center;
  padding: 1rem;
  color: ${props => props.theme.colors.textLight};
  font-size: 0.85rem;

  .chips {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.75rem;
  }

  button {
    background: ${props => props.theme.colors.cardBg};
    color: ${props => props.theme.colors.text};
    border: 1px solid ${props => props.theme.colors.border};
    border-radius: 8px;
    padding: 0.45rem 0.65rem;
    font-size: 0.8rem;
    cursor: pointer;
    transition: border-color 0.15s ease;

    &:hover {
      border-color: ${props => props.theme.colors.primary};
      color: ${props => props.theme.colors.primary};
    }
  }
`;

const MessageBubble = styled.div`
  max-width: 86%;
  align-self: ${props => (props.isUser ? 'flex-end' : 'flex-start')};
  padding: 0.7rem 0.9rem;
  border-radius: 12px;
  background: ${props =>
    props.isUser
      ? props.theme.colors.primary
      : props.theme.colors.elevated || props.theme.colors.cardBg};
  color: ${props => (props.isUser ? '#ffffff' : props.theme.colors.text)};
  border: ${props => (props.isUser ? 'none' : `1px solid ${props.theme.colors.border}`)};
  line-height: 1.5;
  font-size: 0.88rem;
  white-space: pre-wrap;

  .metric-value {
    font-family: monospace;
    background: ${props => (props.isUser ? 'rgba(255,255,255,0.15)' : `${props.theme.colors.primary}18`)};
    padding: 0.05rem 0.3rem;
    border-radius: 4px;
  }
`;

const InputForm = styled.form`
  display: flex;
  gap: 0.5rem;
  align-items: center;
`;

const Input = styled.input`
  flex: 1;
  padding: 0.65rem 0.9rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 9999px;
  font-size: 0.9rem;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px rgba(0, 122, 255, 0.2);
  }
`;

const SendButton = styled.button`
  width: 38px;
  height: 38px;
  border-radius: 9999px;
  background-color: ${props => props.theme.colors.primary};
  color: #ffffff;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const STORAGE_KEY = 'vittsaar_chat_history';

const GeminiChat = () => {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastFailedQuery, setLastFailedQuery] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore storage quota errors
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textToSend) => {
    const query = (textToSend ?? input).trim();
    if (!query || isLoading) return;

    let activeReport = null;
    try {
      const rawReport = localStorage.getItem('vittsaar_active_report');
      if (rawReport) activeReport = JSON.parse(rawReport);
    } catch {
      activeReport = null;
    }

    const currentReportKey = activeReport?.id ?? activeReport?.query ?? null;
    const historyPayload = messages
      .filter(m => !currentReportKey || m.reportKey === currentReportKey)
      .slice(-10)
      .map(m => ({ role: m.role, content: m.content }));

    setLastFailedQuery(null);
    setMessages(prev => [...prev, { role: 'user', content: query, reportKey: currentReportKey }]);
    setInput('');
    setIsLoading(true);

    try {
      const payload = {
        message: query,
        history: historyPayload,
        active_report: activeReport,
      };
      if (activeReport?.id !== undefined && activeReport?.id !== null) {
        payload.report_id = activeReport.id;
      }
      const response = await api.post('/chat', payload);
      const text = response.data?.reply || 'No response received.';
      const sources = response.data?.sources || [];
      setMessages(prev => [...prev, { role: 'assistant', content: text, sources, reportKey: currentReportKey }]);
    } catch (error) {
      console.error('Error:', error);
      // If active_report pointed to a stale report ID from a previous server instance,
      // clear the stale report ID and retry cleanly once.
      if (error.response?.status === 404 && activeReport?.id !== undefined) {
        try {
          localStorage.removeItem('vittsaar_active_report');
          const retryRes = await api.post('/chat', {
            message: query,
            history: [],
            active_report: activeReport?.content ? activeReport : null,
          });
          const text = retryRes.data?.reply || 'No response received.';
          const sources = retryRes.data?.sources || [];
          setMessages(prev => [...prev, { role: 'assistant', content: text, sources, reportKey: null }]);
          setIsLoading(false);
          return;
        } catch (retryErr) {
          console.error('Retry error:', retryErr);
        }
      }
      setLastFailedQuery(query);
      const detail = error.response?.data?.detail;
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: detail || 'The AI service is temporarily unavailable. Please try again.',
          isError: true,
        },
      ]);
    }
    setIsLoading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  const formatMessage = (content) => {
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/(\d+\.?\d*%?)/g, '<span class="metric-value">$1</span>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>');
  };

  return (
    <ChatContainer>
      <ChatHeader>
        <div className="icon-badge">
          <FiCpu size={16} />
        </div>
        <div style={{ flex: 1 }}>
          <h4>VittSaar AI Assistant</h4>
          <span>RAG-powered financial Q&amp;A</span>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            title="Clear chat"
            onClick={() => {
              setMessages([]);
              localStorage.removeItem(STORAGE_KEY);
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              opacity: 0.65,
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <FiTrash2 size={15} />
          </button>
        )}
      </ChatHeader>

      <MessagesContainer>
        {messages.length === 0 && (
          <EmptyState>
            Ask anything about your indexed reports or Indian markets.
            <div className="chips">
              <button type="button" onClick={() => sendMessage('Summarize key insights from my indexed reports')}>
                Summarize key insights from my indexed reports
              </button>
              <button type="button" onClick={() => sendMessage('What are the major growth drivers in Indian banking?')}>
                What are the major growth drivers in Indian banking?
              </button>
            </div>
          </EmptyState>
        )}

        {messages.map((message, index) => (
          <MessageBubble key={index} isUser={message.role === 'user'}>
            {message.role === 'user' ? (
              message.content
            ) : (
              <>
                <ReactMarkdown>{message.content}</ReactMarkdown>
                {message.isError && lastFailedQuery && index === messages.length - 1 && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedQuery)}
                    style={{
                      marginTop: '0.4rem',
                      padding: '0.25rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid currentColor',
                      background: 'transparent',
                      color: 'inherit',
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    Retry
                  </button>
                )}
                {message.sources && message.sources.length > 0 && (
                  <div style={{ marginTop: '0.5rem', paddingTop: '0.4rem', borderTop: '1px solid rgba(148,163,184,0.2)', fontSize: '0.75rem', opacity: 0.85 }}>
                    Sources:{' '}
                    {message.sources.map((s, i) => (
                      <span key={i}>
                        {i > 0 ? ', ' : ''}
                        {s.url ? (
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {s.title || s.source}
                          </a>
                        ) : (
                          <span>{s.title || s.source}</span>
                        )}
                        {s.date ? ` (${s.date})` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </MessageBubble>
        ))}
        {isLoading && <MessageBubble>Analyzing market data...</MessageBubble>}
        <div ref={messagesEndRef} />
      </MessagesContainer>

      <InputForm onSubmit={handleSubmit}>
        <Input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a financial question..."
          disabled={isLoading}
        />
        <SendButton type="submit" disabled={isLoading} title="Send">
          <FiSend size={15} />
        </SendButton>
      </InputForm>
    </ChatContainer>
  );
};

export default GeminiChat;

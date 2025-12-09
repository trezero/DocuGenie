import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, AlertCircle, Edit3 } from 'lucide-react';

interface ChatInterfaceProps {
  onSendPrompt: (prompt: string) => void;
  isProcessing: boolean;
  disabled: boolean;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ onSendPrompt, isProcessing, disabled }) => {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isProcessing && !disabled) {
      onSendPrompt(input);
      setInput('');
    }
  };

  useEffect(() => {
    if (!disabled && !isProcessing) {
      inputRef.current?.focus();
    }
  }, [disabled, isProcessing]);

  return (
    <div className="border-t border-slate-200 bg-white p-4">
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative flex items-center">
          <div className="absolute left-3 text-indigo-500">
            <Sparkles className="w-5 h-5" />
          </div>
          <input
            ref={inputRef}
            type="text"
            className="w-full pl-10 pr-12 py-3 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all disabled:opacity-50 disabled:bg-slate-50 text-sm shadow-sm"
            placeholder={disabled ? "Complete previous step first..." : "Describe changes (e.g., 'Change date to 2025')"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={disabled || isProcessing}
          />
          <button
            type="submit"
            disabled={!input.trim() || isProcessing || disabled}
            className="absolute right-2 p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-slate-300 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        
        {isProcessing && (
          <div className="absolute -top-10 left-0 right-0 flex justify-center">
            <span className="bg-indigo-50 text-indigo-700 text-xs px-3 py-1 rounded-full border border-indigo-100 flex items-center gap-2 animate-pulse">
              <Sparkles className="w-3 h-3" />
              AI is thinking...
            </span>
          </div>
        )}
      </form>
    </div>
  );
};
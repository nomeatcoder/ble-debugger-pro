import React, { useRef, useEffect, useState } from 'react';
import { LogEntry } from '../types';
import { Trash2, PauseCircle, PlayCircle, Send, ArrowDown, Copy } from 'lucide-react';

interface ConsoleProps {
  logs: LogEntry[];
  onClear: () => void;
  onSend: (data: string, isHex: boolean) => void;
  isConnected: boolean;
}

export const Console: React.FC<ConsoleProps> = ({ logs, onClear, onSend, isConnected }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [inputText, setInputText] = useState('');
  const [isHex, setIsHex] = useState(false);

  // Auto-scroll logic
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleSend = () => {
    if (!inputText.trim()) return;
    onSend(inputText, isHex);
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getLogColor = (type: LogEntry['type']) => {
    switch (type) {
      case 'tx': return 'text-blue-400';
      case 'rx': return 'text-green-400';
      case 'error': return 'text-red-400';
      case 'system': return 'text-yellow-400';
      default: return 'text-slate-300';
    }
  };

  const getLogIcon = (type: LogEntry['type']) => {
    switch (type) {
      case 'tx': return '→';
      case 'rx': return '←';
      case 'error': return '!';
      case 'system': return 'i';
      default: return '•';
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 border-t border-slate-800 lg:border-l lg:border-t-0 lg:w-1/2 xl:w-2/3">
      {/* Console Toolbar */}
      <div className="flex items-center justify-between p-2 border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm">
        <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider px-2">Console</span>
            <span className="text-xs text-slate-500 bg-slate-800 px-2 py-0.5 rounded-full">{logs.length} events</span>
        </div>
        <div className="flex gap-2">
            <button
                onClick={() => setAutoScroll(!autoScroll)}
                className={`p-1.5 rounded transition-colors ${autoScroll ? 'text-green-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-800'}`}
                title="Auto Scroll"
            >
                {autoScroll ? <PauseCircle size={16} /> : <ArrowDown size={16} />}
            </button>
            <button 
                onClick={onClear} 
                className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded transition-colors"
                title="Clear Logs"
            >
                <Trash2 size={16} />
            </button>
        </div>
      </div>

      {/* Log Output */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 font-mono text-sm space-y-1 scrollbar-hide"
      >
        {logs.length === 0 && (
            <div className="text-slate-600 text-center mt-10 italic">
                No logs yet. Connect to a device to start debugging.
            </div>
        )}
        {logs.map((log) => (
          <div key={log.id} className={`flex gap-2 group hover:bg-slate-800/30 p-0.5 rounded ${getLogColor(log.type)}`}>
            <span className="text-slate-600 shrink-0 text-xs w-16 text-right select-none">{log.timestamp}</span>
            <span className="font-bold shrink-0 select-none w-4 text-center">{getLogIcon(log.type)}</span>
            <div className="break-all flex-1 font-mono-digits">
                {log.message}
                {log.detail && <div className="text-xs text-slate-500 mt-0.5">{log.detail}</div>}
            </div>
            <button 
                onClick={() => copyToClipboard(log.message)}
                className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-slate-300 transition-opacity"
            >
                <Copy size={12} />
            </button>
          </div>
        ))}
      </div>

      {/* Input Area */}
      <div className="p-3 bg-slate-900 border-t border-slate-800">
        <div className="flex gap-2 mb-2">
            <button 
                onClick={() => setIsHex(false)}
                className={`text-xs px-3 py-1 rounded-full transition-colors ${!isHex ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
            >
                Text
            </button>
            <button 
                onClick={() => setIsHex(true)}
                className={`text-xs px-3 py-1 rounded-full transition-colors ${isHex ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
            >
                Hex
            </button>
        </div>
        <div className="flex gap-2 relative">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isConnected}
            placeholder={!isConnected ? "Connect to send data..." : (isHex ? "Enter Hex (e.g. AA BB 01)" : "Enter text message")}
            className="flex-1 bg-slate-950 border border-slate-700 text-slate-200 rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed font-mono text-sm"
          />
          <button
            onClick={handleSend}
            disabled={!isConnected || !inputText.trim()}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white p-2.5 rounded-lg transition-colors flex items-center justify-center min-w-[3rem]"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};
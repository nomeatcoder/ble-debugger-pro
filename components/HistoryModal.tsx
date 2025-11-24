import React from 'react';
import { ConnectionHistoryItem } from '../types';
import { X, Clock, Bluetooth } from 'lucide-react';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: ConnectionHistoryItem[];
  onClear: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ isOpen, onClose, history, onClear }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md shadow-2xl flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Clock size={18} /> History
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {history.length === 0 ? (
                <div className="text-center text-slate-500 py-8">No connection history yet.</div>
            ) : (
                history.map((item) => (
                    <div key={`${item.id}-${item.lastConnected}`} className="bg-slate-950 p-3 rounded-lg border border-slate-800 flex items-center gap-3">
                        <div className="bg-slate-800 p-2 rounded-full text-blue-400">
                            <Bluetooth size={16} />
                        </div>
                        <div className="flex-1 overflow-hidden">
                            <div className="font-medium text-slate-200 truncate">{item.name || 'Unknown Device'}</div>
                            <div className="text-xs text-slate-500 font-mono truncate">{item.id}</div>
                        </div>
                        <div className="text-xs text-slate-600">
                            {new Date(item.lastConnected).toLocaleDateString()}
                        </div>
                    </div>
                ))
            )}
        </div>

        <div className="p-4 border-t border-slate-800 flex justify-end">
            <button 
                onClick={onClear}
                disabled={history.length === 0}
                className="text-sm text-red-400 hover:text-red-300 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 hover:bg-red-900/20 rounded transition-colors"
            >
                Clear History
            </button>
        </div>
      </div>
    </div>
  );
};
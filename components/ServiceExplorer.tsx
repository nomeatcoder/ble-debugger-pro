import React, { useState } from 'react';
import { BluetoothRemoteGATTService, BluetoothRemoteGATTCharacteristic } from '../types';
import { ChevronRight, ChevronDown, Activity, Download, Upload, Eye } from 'lucide-react';

interface ServiceExplorerProps {
  services: BluetoothRemoteGATTService[];
  characteristicsMap: Record<string, BluetoothRemoteGATTCharacteristic[]>;
  onDiscoverCharacteristics: (service: BluetoothRemoteGATTService) => Promise<void>;
  onRead: (char: BluetoothRemoteGATTCharacteristic) => void;
  onWritePrompt: (char: BluetoothRemoteGATTCharacteristic) => void;
  onToggleNotify: (char: BluetoothRemoteGATTCharacteristic) => void;
  notifyingChars: Set<string>; // Set of UUIDs currently notifying
  loadingMap: Record<string, boolean>; // Generic loading state for items
}

const CharacteristicItem: React.FC<{
  char: BluetoothRemoteGATTCharacteristic;
  onRead: () => void;
  onWrite: () => void;
  onNotify: () => void;
  isNotifying: boolean;
  isLoading: boolean;
}> = ({ char, onRead, onWrite, onNotify, isNotifying, isLoading }) => {
  const isReadable = char.properties.read;
  const isWritable = char.properties.write || char.properties.writeWithoutResponse;
  const isNotifiable = char.properties.notify || char.properties.indicate;

  return (
    <div className="pl-4 py-2 border-l border-slate-700 ml-2">
      <div className="flex items-start justify-between">
        <div>
            <div className="text-xs font-mono text-green-400 break-all select-all">{char.uuid}</div>
            <div className="flex gap-1 mt-1">
                {isReadable && <span className="text-[10px] bg-slate-800 text-slate-400 px-1 rounded">READ</span>}
                {isWritable && <span className="text-[10px] bg-slate-800 text-slate-400 px-1 rounded">WRITE</span>}
                {isNotifiable && <span className="text-[10px] bg-slate-800 text-slate-400 px-1 rounded">NOTIFY</span>}
            </div>
        </div>
        <div className="flex gap-1">
            {isReadable && (
                <button onClick={onRead} disabled={isLoading} className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded text-blue-400 disabled:opacity-50" title="Read">
                    <Download size={14} />
                </button>
            )}
             {isWritable && (
                <button onClick={onWrite} disabled={isLoading} className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded text-orange-400 disabled:opacity-50" title="Write">
                    <Upload size={14} />
                </button>
            )}
             {isNotifiable && (
                <button onClick={onNotify} disabled={isLoading} className={`p-1.5 rounded disabled:opacity-50 ${isNotifying ? 'bg-green-900 text-green-400' : 'bg-slate-800 hover:bg-slate-700 text-slate-400'}`} title="Toggle Notify">
                    <Activity size={14} />
                </button>
            )}
        </div>
      </div>
    </div>
  );
};

export const ServiceExplorer: React.FC<ServiceExplorerProps> = ({
  services,
  characteristicsMap,
  onDiscoverCharacteristics,
  onRead,
  onWritePrompt,
  onToggleNotify,
  notifyingChars,
  loadingMap
}) => {
  const [expandedServices, setExpandedServices] = useState<Set<string>>(new Set());

  const toggleService = async (service: BluetoothRemoteGATTService) => {
    const newExpanded = new Set(expandedServices);
    if (newExpanded.has(service.uuid)) {
      newExpanded.delete(service.uuid);
    } else {
      newExpanded.add(service.uuid);
      if (!characteristicsMap[service.uuid]) {
        await onDiscoverCharacteristics(service);
      }
    }
    setExpandedServices(newExpanded);
  };

  if (services.length === 0) {
      return <div className="p-4 text-slate-500 text-center text-sm">No services discovered yet.</div>;
  }

  return (
    <div className="flex flex-col gap-2 p-2">
      {services.map((service) => {
        const isExpanded = expandedServices.has(service.uuid);
        const chars = characteristicsMap[service.uuid] || [];
        const isLoading = loadingMap[service.uuid];

        return (
          <div key={service.uuid} className="bg-slate-900 rounded-lg overflow-hidden border border-slate-800">
            <button
              onClick={() => toggleService(service)}
              className="w-full flex items-center justify-between p-3 hover:bg-slate-800/50 transition-colors text-left"
            >
              <div className="flex items-center gap-2 overflow-hidden">
                {isExpanded ? <ChevronDown size={16} className="text-slate-500 shrink-0" /> : <ChevronRight size={16} className="text-slate-500 shrink-0" />}
                <div className="flex flex-col overflow-hidden">
                    <span className="text-sm font-medium text-slate-200 truncate">
                        {service.isPrimary ? 'Primary Service' : 'Secondary Service'}
                    </span>
                    <span className="text-xs font-mono text-slate-500 truncate">{service.uuid}</span>
                </div>
              </div>
              {isLoading && <span className="text-xs text-blue-400 animate-pulse">Loading...</span>}
            </button>

            {isExpanded && (
              <div className="bg-slate-950/50 p-2 space-y-2 border-t border-slate-800">
                {chars.length === 0 && !isLoading ? (
                    <div className="text-xs text-slate-500 p-2">No characteristics found or permission denied.</div>
                ) : (
                    chars.map((char) => (
                        <CharacteristicItem 
                            key={char.uuid}
                            char={char}
                            onRead={() => onRead(char)}
                            onWrite={() => onWritePrompt(char)}
                            onNotify={() => onToggleNotify(char)}
                            isNotifying={notifyingChars.has(char.uuid)}
                            isLoading={loadingMap[char.uuid]}
                        />
                    ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
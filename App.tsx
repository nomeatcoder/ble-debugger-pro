
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BluetoothDevice, BluetoothRemoteGATTServer, BluetoothRemoteGATTService, BluetoothRemoteGATTCharacteristic, LogEntry, ConnectionHistoryItem, RequestDeviceOptions } from './types';
import { Console } from './components/Console';
import { ServiceExplorer } from './components/ServiceExplorer';
import { HistoryModal } from './components/HistoryModal';
import { Bluetooth, RefreshCw, XCircle, Settings, Menu, Smartphone, Globe, AlertTriangle, Download } from 'lucide-react';

// --- Utils ---
const generateId = () => Math.random().toString(36).substr(2, 9);

const formatTime = () => {
  const now = new Date();
  return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}.${now.getMilliseconds().toString().padStart(3, '0')}`;
};

const buf2hex = (buffer: ArrayBuffer) => {
  return [...new Uint8Array(buffer)]
      .map(x => x.toString(16).padStart(2, '0'))
      .join(' ')
      .toUpperCase();
};

const hex2buf = (hexString: string): ArrayBuffer | null => {
    // Remove spaces and validate
    const cleanHex = hexString.replace(/\s/g, '');
    if (!/^[0-9A-Fa-f]+$/.test(cleanHex) || cleanHex.length % 2 !== 0) return null;
    
    const array = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
        array[i / 2] = parseInt(cleanHex.substr(i, 2), 16);
    }
    return array.buffer;
};

const App: React.FC = () => {
  // --- State ---
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [device, setDevice] = useState<BluetoothDevice | null>(null);
  const [server, setServer] = useState<BluetoothRemoteGATTServer | null>(null);
  const [services, setServices] = useState<BluetoothRemoteGATTService[]>([]);
  const [characteristicsMap, setCharacteristicsMap] = useState<Record<string, BluetoothRemoteGATTCharacteristic[]>>({});
  const [notifyingChars, setNotifyingChars] = useState<Set<string>>(new Set());
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [history, setHistory] = useState<ConnectionHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeTab, setActiveTab] = useState<'services' | 'console'>('services'); // Mobile switching
  
  // PWA Install Prompt State
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  // Last used write characteristic for the Console input
  const [targetWriteChar, setTargetWriteChar] = useState<BluetoothRemoteGATTCharacteristic | null>(null);

  // Load history from local storage
  useEffect(() => {
    const saved = localStorage.getItem('ble_history');
    if (saved) {
        try {
            setHistory(JSON.parse(saved));
        } catch (e) { console.error("History parse error", e); }
    }
  }, []);

  // Listen for PWA install event
  useEffect(() => {
    const handler = (e: any) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later.
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    // Show the install prompt
    installPrompt.prompt();
    // Wait for the user to respond to the prompt
    const { outcome } = await installPrompt.userChoice;
    // We no longer need the prompt. Clear it
    setInstallPrompt(null);
  };

  // --- Logging Helper ---
  const addLog = useCallback((type: LogEntry['type'], message: string, detail?: string) => {
    setLogs(prev => {
        const newEntry: LogEntry = {
            id: generateId(),
            timestamp: formatTime(),
            type,
            message,
            detail
        };
        const newLogs = [...prev, newEntry];
        if (newLogs.length > 1000) return newLogs.slice(newLogs.length - 1000);
        return newLogs;
    });
  }, []);

  // --- BLE Logic ---

  const handleDisconnect = useCallback(() => {
    if (device?.gatt?.connected) {
        device.gatt.disconnect();
    }
    setDevice(null);
    setServer(null);
    setServices([]);
    setCharacteristicsMap({});
    setNotifyingChars(new Set());
    setTargetWriteChar(null);
    addLog('system', 'Disconnected');
  }, [device, addLog]);

  const handleScan = async () => {
    if (!navigator.bluetooth) {
        alert("Web Bluetooth API is not available in this browser. Please use Chrome on Android/Desktop or Bluefy on iOS.");
        return;
    }

    try {
        setIsScanning(true);
        addLog('system', 'Scanning for devices...');
        
        // Note: For a generic debugger, we usually want acceptAllDevices: true.
        // However, some browsers restrict access to services unless listed in optionalServices.
        // We will list common standard services to improve discovery chances, but still use acceptAllDevices.
        const options: RequestDeviceOptions = {
            acceptAllDevices: true,
            optionalServices: [
                'battery_service', 'device_information', 'heart_rate', 'health_thermometer',
                0x1800, 0x1801, 0x180A, 0x180F, // Common short UUIDs
                // We can't list everything here, user might miss custom services if not specific
            ]
        };

        const selectedDevice = await navigator.bluetooth.requestDevice(options);
        
        addLog('system', `Device selected: ${selectedDevice.name || 'Unknown'} (${selectedDevice.id})`);
        
        setDevice(selectedDevice);
        
        // Save to history
        const historyItem: ConnectionHistoryItem = {
            id: selectedDevice.id,
            name: selectedDevice.name || 'Unknown',
            lastConnected: Date.now()
        };
        const newHistory = [historyItem, ...history.filter(h => h.id !== selectedDevice.id)].slice(0, 20);
        setHistory(newHistory);
        localStorage.setItem('ble_history', JSON.stringify(newHistory));

        selectedDevice.addEventListener('gattserverdisconnected', () => {
            addLog('error', 'Device disconnected unexpectedly');
            handleDisconnect();
        });

        addLog('system', 'Connecting to GATT Server...');
        const connectedServer = await selectedDevice.gatt?.connect();
        
        if (!connectedServer) {
            throw new Error("GATT Server connection failed");
        }

        setServer(connectedServer);
        addLog('info', 'Connected to GATT Server');

        addLog('system', 'Discovering Services...');
        const discoveredServices = await connectedServer.getPrimaryServices();
        setServices(discoveredServices);
        addLog('info', `Found ${discoveredServices.length} services`);

        // Switch view to services on mobile
        setActiveTab('services');

    } catch (error: any) {
        addLog('error', `Connection failed: ${error.message || error}`);
    } finally {
        setIsScanning(false);
    }
  };

  const discoverCharacteristics = async (service: BluetoothRemoteGATTService) => {
      if (characteristicsMap[service.uuid]) return;

      setLoadingMap(prev => ({ ...prev, [service.uuid]: true }));
      try {
          addLog('system', `Discovering chars for service ${service.uuid}...`);
          const chars = await service.getCharacteristics();
          setCharacteristicsMap(prev => ({ ...prev, [service.uuid]: chars }));
          addLog('info', `Found ${chars.length} chars in ${service.uuid}`);
      } catch (e: any) {
          addLog('error', `Failed to load chars for ${service.uuid}: ${e.message}`);
      } finally {
        setLoadingMap(prev => ({ ...prev, [service.uuid]: false }));
      }
  };

  const readValue = async (char: BluetoothRemoteGATTCharacteristic) => {
    setLoadingMap(prev => ({ ...prev, [char.uuid]: true }));
    try {
        const value = await char.readValue();
        const hex = buf2hex(value.buffer);
        const text = new TextDecoder().decode(value.buffer);
        // Clean text for display
        const cleanText = text.replace(/[^\x20-\x7E]/g, '.');
        
        addLog('rx', `Read ${char.uuid}`, `Hex: ${hex} | ASCII: ${cleanText}`);
    } catch (e: any) {
        addLog('error', `Read failed: ${e.message}`);
    } finally {
        setLoadingMap(prev => ({ ...prev, [char.uuid]: false }));
    }
  };

  const handleNotification = (event: Event) => {
      const target = event.target as BluetoothRemoteGATTCharacteristic;
      if (!target.value) return;
      const hex = buf2hex(target.value.buffer);
      addLog('rx', `Notify ${target.uuid}`, `Data: ${hex}`);
  };

  const toggleNotify = async (char: BluetoothRemoteGATTCharacteristic) => {
      setLoadingMap(prev => ({ ...prev, [char.uuid]: true }));
      try {
          if (notifyingChars.has(char.uuid)) {
              await char.stopNotifications();
              char.removeEventListener('characteristicvaluechanged', handleNotification);
              setNotifyingChars(prev => {
                  const next = new Set(prev);
                  next.delete(char.uuid);
                  return next;
              });
              addLog('info', `Notifications stopped for ${char.uuid}`);
          } else {
              await char.startNotifications();
              char.addEventListener('characteristicvaluechanged', handleNotification);
              setNotifyingChars(prev => {
                  const next = new Set(prev);
                  next.add(char.uuid);
                  return next;
              });
              addLog('info', `Notifications started for ${char.uuid}`);
          }
      } catch (e: any) {
          addLog('error', `Notify toggle failed: ${e.message}`);
      } finally {
        setLoadingMap(prev => ({ ...prev, [char.uuid]: false }));
      }
  };

  const writePrompt = (char: BluetoothRemoteGATTCharacteristic) => {
      setTargetWriteChar(char);
      setActiveTab('console');
      addLog('system', `Target set to ${char.uuid}. Use input below to write.`);
  };

  const handleConsoleSend = async (data: string, isHex: boolean) => {
      if (!targetWriteChar) {
          addLog('error', 'No write characteristic selected. Please select one from the Services list (Upload icon).');
          return;
      }
      if (!server?.connected) {
          addLog('error', 'Device disconnected.');
          return;
      }

      let buffer: ArrayBuffer | null;
      if (isHex) {
          buffer = hex2buf(data);
          if (!buffer) {
              addLog('error', 'Invalid Hex string. Use format "AA BB 01"');
              return;
          }
      } else {
          buffer = new TextEncoder().encode(data).buffer;
      }

      try {
          // Check properties
          if (targetWriteChar.properties.write) {
             await targetWriteChar.writeValueWithResponse(buffer);
             addLog('tx', `WriteWithResp to ${targetWriteChar.uuid}`, isHex ? data : `"${data}"`);
          } else if (targetWriteChar.properties.writeWithoutResponse) {
             await targetWriteChar.writeValueWithoutResponse(buffer);
             addLog('tx', `WriteNoResp to ${targetWriteChar.uuid}`, isHex ? data : `"${data}"`);
          } else {
             // Fallback
             await targetWriteChar.writeValue(buffer);
             addLog('tx', `Write to ${targetWriteChar.uuid}`, isHex ? data : `"${data}"`);
          }
      } catch (e: any) {
          addLog('error', `Write failed: ${e.message}`);
      }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200">
      
      {/* --- Header --- */}
      <header className="bg-slate-900 border-b border-slate-800 p-4 flex items-center justify-between shadow-md z-10">
        <div className="flex items-center gap-3">
            <div className={`p-2 rounded-full ${device ? 'bg-green-500/20 text-green-400' : 'bg-slate-800 text-slate-500'}`}>
                <Bluetooth size={24} />
            </div>
            <div>
                <h1 className="font-bold text-lg tracking-tight text-white leading-tight">BLE Debugger Pro</h1>
                <div className="text-xs text-slate-400 font-mono flex items-center gap-2">
                    {device ? (
                        <span className="text-green-400">Connected: {device.name}</span>
                    ) : (
                        <span>Disconnected</span>
                    )}
                </div>
            </div>
        </div>
        
        <div className="flex gap-2">
            {installPrompt && (
                <button
                    onClick={handleInstallClick}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg font-medium transition-colors shadow-lg"
                    title="Install App"
                >
                    <Download size={18} />
                    <span className="hidden sm:inline">Install App</span>
                </button>
            )}

            {!device ? (
                <button 
                    onClick={handleScan}
                    disabled={isScanning}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-blue-900/20"
                >
                    {isScanning ? <RefreshCw className="animate-spin" size={18}/> : <RefreshCw size={18}/>}
                    <span className="hidden sm:inline">Scan</span>
                </button>
            ) : (
                <button 
                    onClick={handleDisconnect}
                    className="flex items-center gap-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 px-4 py-2 rounded-lg font-medium transition-colors"
                >
                    <XCircle size={18} />
                    <span className="hidden sm:inline">Disconnect</span>
                </button>
            )}
            <button 
                onClick={() => setShowHistory(true)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors"
                title="History"
            >
                <Settings size={20} />
            </button>
        </div>
      </header>

      {/* --- Main Content --- */}
      <main className="flex-1 flex overflow-hidden relative">
        
        {/* Mobile Tabs */}
        <div className="lg:hidden absolute bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex z-20 pb-[env(safe-area-inset-bottom)]">
            <button 
                onClick={() => setActiveTab('services')}
                className={`flex-1 p-3 flex flex-col items-center gap-1 ${activeTab === 'services' ? 'text-blue-400 bg-slate-800/50' : 'text-slate-500'}`}
            >
                <Menu size={20} />
                <span className="text-[10px] font-medium uppercase">Services</span>
            </button>
            <button 
                onClick={() => setActiveTab('console')}
                className={`flex-1 p-3 flex flex-col items-center gap-1 ${activeTab === 'console' ? 'text-blue-400 bg-slate-800/50' : 'text-slate-500'}`}
            >
                <div className="relative">
                    <Smartphone size={20} />
                    {logs.length > 0 && <span className="absolute -top-1 -right-1 w-2 h-2 bg-green-500 rounded-full"></span>}
                </div>
                <span className="text-[10px] font-medium uppercase">Console</span>
            </button>
        </div>

        {/* Services Panel (Left/Top) */}
        <div className={`
            flex-1 flex flex-col overflow-y-auto bg-slate-950
            ${activeTab === 'services' ? 'block' : 'hidden'} 
            lg:block lg:w-1/3 xl:w-1/3 lg:border-r border-slate-800
            pb-24 lg:pb-0
        `}>
            {services.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500 p-8 text-center">
                    <div className="bg-slate-900 p-4 rounded-full mb-4">
                        <Globe size={48} className="text-slate-700" />
                    </div>
                    <h2 className="text-xl font-medium text-slate-300 mb-2">Ready to Connect</h2>
                    <p className="text-sm max-w-xs mx-auto mb-6">
                        Click the "Scan" button to search for nearby BLE devices. 
                        Make sure Bluetooth is enabled on your device.
                    </p>
                    <div className="text-xs bg-slate-900/50 border border-slate-800 p-3 rounded text-left max-w-xs">
                        <p className="font-bold text-slate-400 mb-1 flex items-center gap-1"><AlertTriangle size={12}/> Compatibility Check:</p>
                        <ul className="list-disc pl-4 space-y-1 text-slate-500">
                            <li>Android: Chrome Browser</li>
                            <li>Desktop: Chrome/Edge</li>
                            <li>iOS: Bluefy or WebBLE Browser (Safari has limited support)</li>
                        </ul>
                    </div>
                </div>
            ) : (
                <div className="p-2">
                    <div className="px-2 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Discovered Services
                    </div>
                    <ServiceExplorer 
                        services={services}
                        characteristicsMap={characteristicsMap}
                        onDiscoverCharacteristics={discoverCharacteristics}
                        onRead={readValue}
                        onWritePrompt={writePrompt}
                        onToggleNotify={toggleNotify}
                        notifyingChars={notifyingChars}
                        loadingMap={loadingMap}
                    />
                </div>
            )}
        </div>

        {/* Console Panel (Right/Bottom) */}
        <div className={`
            ${activeTab === 'console' ? 'block h-full' : 'hidden'} 
            lg:block lg:w-2/3 xl:w-2/3 h-full pb-24 lg:pb-0
        `}>
            <Console 
                logs={logs} 
                onClear={() => setLogs([])}
                onSend={handleConsoleSend}
                isConnected={!!device && !!server?.connected}
            />
        </div>
      </main>

      {/* History Modal */}
      <HistoryModal 
        isOpen={showHistory} 
        onClose={() => setShowHistory(false)}
        history={history}
        onClear={() => {
            setHistory([]);
            localStorage.removeItem('ble_history');
        }}
      />
    </div>
  );
};

export default App;

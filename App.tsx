import React, { useState, useEffect, useRef } from 'react';
import { Upload, FileText, Check, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { AppState, DocumentField, EditRequest, VerificationResult, LogEntry } from './types';
import * as GeminiService from './services/geminiService';
import { FieldList } from './components/FieldList';
import { ChatInterface } from './components/ChatInterface';
import { ComparisonView } from './components/ComparisonView';

export default function App() {
  const [appState, setAppState] = useState<AppState>(AppState.UPLOAD);
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [editedImage, setEditedImage] = useState<string | null>(null);
  const [fields, setFields] = useState<DocumentField[]>([]);
  const [proposedEdits, setProposedEdits] = useState<EditRequest[]>([]);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const logsEndRef = useRef<HTMLDivElement>(null);

  const addLog = (message: string, type: LogEntry['type'] = 'info') => {
    setLogs(prev => [...prev, { timestamp: Date.now(), message, type }]);
  };

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // File Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Basic validation
    if (!file.type.startsWith('image/')) {
        setError("Please upload a valid image file (PNG/JPEG)");
        return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64String = (reader.result as string).split(',')[1];
      setOriginalImage(base64String);
      setAppState(AppState.ANALYZING);
      setError(null);
      await analyzeImage(base64String);
    };
    reader.readAsDataURL(file);
  };

  // Step 1: Analyze
  const analyzeImage = async (base64: string) => {
    try {
      addLog("Starting OCR and layout analysis...", 'info');
      const detectedFields = await GeminiService.analyzeDocument(base64);
      setFields(detectedFields);
      addLog(`Analysis complete. Found ${detectedFields.length} fields.`, 'success');
      setAppState(AppState.REVIEW);
    } catch (err) {
      setError("Failed to analyze document. Please try again.");
      addLog("Analysis failed.", 'error');
      // If we are in a loop (re-analyzing after accept), we might need to be careful
      // But typically we fall back to upload if first time, or just stay on previous image?
      // Here we assume if analysis fails, we might just have to stop or try again.
      // If originalImage exists, we might want to stay in REVIEW but with empty fields?
      if (!originalImage) {
        setAppState(AppState.UPLOAD);
      } else {
        setAppState(AppState.REVIEW); // Keep user on screen
      }
    }
  };

  // Step 2: Handle Chat Request
  const handleEditRequest = async (prompt: string) => {
    if (!originalImage) return;

    setAppState(AppState.PLANNING);
    addLog(`Interpreting request: "${prompt.substring(0, 50)}${prompt.length > 50 ? '...' : ''}"`, 'info');
    
    try {
      const edits = await GeminiService.planEdits(fields, prompt);
      
      if (edits.length === 0) {
        addLog("AI could not determine any fields to change from your request.", 'error');
        setAppState(AppState.REVIEW);
        return;
      }

      setProposedEdits(edits);
      addLog(`Proposed ${edits.length} changes. Waiting for confirmation.`, 'ai');
      setAppState(AppState.CONFIRMING);
    } catch (err) {
      addLog("Failed to plan edits.", 'error');
      setAppState(AppState.REVIEW);
    }
  };

  // Step 3: Confirm & Generate
  const confirmEdits = async () => {
    if (!originalImage || proposedEdits.length === 0) return;

    setAppState(AppState.GENERATING);
    addLog("Generating new document image (this may take a few seconds)...", 'info');

    try {
      // Check for Paid API key if not already available (handled roughly by window.aistudio check in Service usually, but we do it here if needed)
      // For now assuming Service handles or user has key.
      
      // Ensure we have a key before calling heavy model
      if (window.aistudio && !window.aistudio.hasSelectedApiKey()) {
          await window.aistudio.openSelectKey();
      }

      const newImageBase64 = await GeminiService.applyEdits(originalImage, proposedEdits);
      setEditedImage(newImageBase64);
      addLog("Image generated successfully.", 'success');
      
      // Proceed to verify
      setAppState(AppState.VERIFYING);
      addLog("Verifying changes against original requirements...", 'info');
      
      const verification = await GeminiService.verifyEdits(originalImage, newImageBase64, proposedEdits);
      setVerificationResult(verification);
      
      if (verification.overallStatus === 'PASS') {
          addLog("Verification PASSED.", 'success');
      } else {
          addLog(`Verification finished with status: ${verification.overallStatus}`, 'error');
      }
      
      setAppState(AppState.PENDING_APPROVAL);
    } catch (err: any) {
      setError(err.message || "Failed to generate or verify image.");
      addLog(`Generation process failed: ${err.message}`, 'error');
      setAppState(AppState.CONFIRMING);
    }
  };

  const cancelEdits = () => {
    setProposedEdits([]);
    setAppState(AppState.REVIEW);
    addLog("Edit plan cancelled.", 'info');
  };

  const handleAcceptChange = async () => {
    if (!editedImage) return;
    
    addLog("Changes accepted. Updating base document...", 'success');
    
    // Swap images
    const newBase = editedImage;
    setOriginalImage(newBase);
    setEditedImage(null);
    setVerificationResult(null);
    setProposedEdits([]);
    
    // Trigger re-analysis of the new base
    setAppState(AppState.ANALYZING);
    await analyzeImage(newBase);
  };

  const handleRejectChange = () => {
    addLog("Changes rejected. Reverting to previous version.", 'info');
    setEditedImage(null);
    setVerificationResult(null);
    setProposedEdits([]);
    setAppState(AppState.REVIEW);
  };

  const resetApp = () => {
    setAppState(AppState.UPLOAD);
    setOriginalImage(null);
    setEditedImage(null);
    setFields([]);
    setProposedEdits([]);
    setVerificationResult(null);
    setLogs([]);
    setError(null);
  };

  // Render Helpers
  const renderLeftPanel = () => {
    if (appState === AppState.UPLOAD) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-8 bg-slate-50 border-r border-slate-200">
           <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-sm w-full text-center">
             <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Upload className="w-8 h-8" />
             </div>
             <h2 className="text-xl font-bold text-slate-800 mb-2">Upload Document</h2>
             <p className="text-sm text-slate-500 mb-6">Drag and drop a PNG/JPEG (W-2, Invoice, Form) to begin analysis.</p>
             
             <label className="block w-full">
               <span className="sr-only">Choose file</span>
               <input type="file" onChange={handleFileUpload} accept="image/*" className="block w-full text-sm text-slate-500
                 file:mr-4 file:py-2.5 file:px-4
                 file:rounded-full file:border-0
                 file:text-sm file:font-semibold
                 file:bg-indigo-600 file:text-white
                 hover:file:bg-indigo-700
                 cursor-pointer
               "/>
             </label>
             {error && <p className="text-red-500 text-xs mt-4 flex items-center justify-center gap-1"><AlertCircle className="w-3 h-3"/> {error}</p>}
           </div>
        </div>
      );
    }

    // Hide sidebar when doing full-screen comparison
    if (appState === AppState.PENDING_APPROVAL) {
        return null;
    }

    return (
      <div className="h-full flex flex-col border-r border-slate-200 bg-white w-full max-w-md">
        <FieldList fields={fields} />
        
        {/* Log Viewer */}
        <div className="flex-none h-48 border-t border-slate-200 bg-slate-50 flex flex-col">
           <div className="px-4 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider bg-slate-100">System Logs</div>
           <div className="flex-1 overflow-y-auto p-2 space-y-1 font-mono text-xs">
              {logs.map((log, i) => (
                  <div key={i} className={`flex gap-2 ${log.type === 'error' ? 'text-red-600' : log.type === 'success' ? 'text-emerald-600' : log.type === 'ai' ? 'text-indigo-600' : 'text-slate-500'}`}>
                      <span className="opacity-50">[{new Date(log.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second:'2-digit' })}]</span>
                      <span>{log.message}</span>
                  </div>
              ))}
              <div ref={logsEndRef} />
           </div>
        </div>

        <ChatInterface 
          onSendPrompt={handleEditRequest} 
          isProcessing={appState !== AppState.REVIEW} // Only allow chat in REVIEW state
          disabled={appState === AppState.CONFIRMING} 
        />
      </div>
    );
  };

  const renderMainContent = () => {
    if (appState === AppState.UPLOAD) {
        return <div className="hidden lg:flex items-center justify-center bg-slate-100 h-full text-slate-300 font-bold text-4xl">DocuGenie AI</div>;
    }

    if (appState === AppState.PENDING_APPROVAL && verificationResult && originalImage && editedImage) {
        return (
            <ComparisonView 
                originalImage={originalImage}
                editedImage={editedImage}
                verification={verificationResult}
                onAccept={handleAcceptChange}
                onReject={handleRejectChange}
            />
        );
    }

    return (
      <div className="flex-1 bg-slate-100 p-8 flex flex-col items-center justify-start overflow-y-auto relative">
        
        {/* Confirmation Overlay */}
        {appState === AppState.CONFIRMING && (
           <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-xl ring-1 ring-slate-200 max-w-lg w-full overflow-hidden">
                <div className="p-6 border-b border-slate-100">
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <Check className="w-5 h-5 text-indigo-600" />
                        Confirm Edits
                    </h3>
                    <p className="text-slate-500 text-sm mt-1">Please review the AI's plan before generating the new image.</p>
                </div>
                <div className="max-h-[300px] overflow-y-auto p-6 bg-slate-50 space-y-3">
                    {proposedEdits.map((edit, i) => (
                        <div key={i} className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="font-mono text-slate-400 text-xs">{edit.fieldId}</span>
                            </div>
                            <div className="grid grid-cols-[1fr,auto,1fr] gap-2 items-center">
                                <div className="text-red-500 line-through bg-red-50 px-2 py-1 rounded truncate" title={edit.oldValue}>{edit.oldValue}</div>
                                <ArrowRight className="w-4 h-4 text-slate-300" />
                                <div className="text-emerald-600 font-bold bg-emerald-50 px-2 py-1 rounded truncate" title={edit.newValue}>{edit.newValue}</div>
                            </div>
                            <div className="mt-2 text-xs text-slate-500 italic">"{edit.instruction}"</div>
                        </div>
                    ))}
                </div>
                <div className="p-6 bg-white border-t border-slate-100 flex gap-3 justify-end">
                    <button onClick={cancelEdits} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
                    <button onClick={confirmEdits} className="px-6 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm flex items-center gap-2">
                        Generate Image <ArrowRight className="w-4 h-4"/>
                    </button>
                </div>
              </div>
           </div>
        )}

        {/* Loading Overlay */}
        {(appState === AppState.ANALYZING || appState === AppState.GENERATING || appState === AppState.VERIFYING) && (
            <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
                <h3 className="text-lg font-semibold text-slate-800 animate-pulse">
                    {appState === AppState.ANALYZING && "Analyzing Document Structure..."}
                    {appState === AppState.GENERATING && "Synthesizing New Document Image..."}
                    {appState === AppState.VERIFYING && "Verifying Changes..."}
                </h3>
            </div>
        )}

        <div className="bg-white p-2 rounded shadow-sm border border-slate-200 max-w-3xl w-full">
           <div className="flex justify-between items-center px-2 py-1 mb-2">
               <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                   {appState === AppState.ANALYZING ? "Processing New Image..." : "Current Document"}
               </span>
           </div>
           {originalImage && (
             <img src={`data:image/png;base64,${originalImage}`} alt="Original" className="w-full h-auto" />
           )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen flex flex-col bg-white">
        {/* Header */}
        <header className="flex-none h-14 border-b border-slate-200 flex items-center px-6 bg-white z-20 shadow-sm">
            <div className="flex items-center gap-2 text-indigo-600">
                <FileText className="w-6 h-6" />
                <span className="font-bold text-lg text-slate-900">DocuGenie AI</span>
            </div>
            <div className="ml-auto flex items-center gap-4">
               {appState !== AppState.UPLOAD && (
                   <button onClick={resetApp} className="text-sm font-medium text-slate-500 hover:text-red-500 transition-colors">
                       Reset All
                   </button>
               )}
            </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex">
            {appState === AppState.PENDING_APPROVAL ? (
                renderMainContent()
            ) : (
                <>
                {renderLeftPanel()}
                {renderMainContent()}
                </>
            )}
        </div>
    </div>
  );
}
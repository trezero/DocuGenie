import React from 'react';
import { VerificationResult } from '../types';
import { CheckCircle, XCircle, AlertTriangle, ArrowRight, Download, Sparkles, ThumbsUp, ThumbsDown, Undo2 } from 'lucide-react';

interface ComparisonViewProps {
  originalImage: string;
  editedImage: string;
  verification: VerificationResult;
  onAccept: () => void;
  onReject: () => void;
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({ originalImage, editedImage, verification, onAccept, onReject }) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PASS': return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'FAIL': return 'text-red-600 bg-red-50 border-red-200';
      default: return 'text-amber-600 bg-amber-50 border-amber-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PASS': return <CheckCircle className="w-4 h-4" />;
      case 'FAIL': return <XCircle className="w-4 h-4" />;
      default: return <AlertTriangle className="w-4 h-4" />;
    }
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${editedImage}`;
    link.download = 'edited_document.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex-none p-4 border-b border-slate-200 bg-white flex justify-between items-center shadow-sm z-10">
        <div className="flex items-center gap-3">
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${getStatusColor(verification.overallStatus)}`}>
                {getStatusIcon(verification.overallStatus)}
                <span className="font-semibold text-sm">{verification.overallStatus}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-800">Review Changes</h2>
        </div>
        <div className="flex gap-2">
             <button 
                onClick={handleDownload}
                className="flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors border border-transparent hover:border-slate-200"
                title="Download this version without accepting yet"
            >
                <Download className="w-4 h-4" /> Save Copy
            </button>
            <div className="h-6 w-px bg-slate-300 mx-2 self-center"></div>
            <button 
                onClick={onReject}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
            >
                <ThumbsDown className="w-4 h-4" /> Reject & Revert
            </button>
            <button 
                onClick={onAccept}
                className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors ring-offset-2 focus:ring-2 ring-indigo-500"
            >
                <ThumbsUp className="w-4 h-4" /> Accept & Continue
            </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-3">
        
        {/* Verification Details Panel */}
        <div className="bg-white border-r border-slate-200 overflow-y-auto p-4 space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Change Report</h3>
            <div className="space-y-3">
                {verification.items.map((item, idx) => (
                    <div key={idx} className="p-3 border rounded-lg bg-slate-50">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-mono bg-slate-200 px-1.5 rounded text-slate-600 truncate max-w-[150px]">{item.fieldId}</span>
                            <div className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${getStatusColor(item.status)}`}>
                                {getStatusIcon(item.status)} {item.status}
                            </div>
                        </div>
                        <div className="grid grid-cols-[1fr,auto,1fr] gap-2 text-sm items-center">
                            <div className="text-slate-500 line-through truncate" title={item.expectedValue}>Exp: {item.expectedValue}</div>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <div className="font-semibold text-slate-800 truncate" title={item.actualValue}>Act: {item.actualValue}</div>
                        </div>
                        {item.reason && (
                            <p className="mt-2 text-xs text-slate-500 italic border-t border-slate-200 pt-2">"{item.reason}"</p>
                        )}
                    </div>
                ))}
            </div>

            {verification.followUpPrompt && (
                <div className="mt-6 p-4 bg-indigo-50 border border-indigo-100 rounded-lg">
                    <h4 className="text-xs font-bold text-indigo-700 uppercase mb-2">Suggested Fix</h4>
                    <p className="text-sm text-indigo-900 mb-3">{verification.followUpPrompt}</p>
                </div>
            )}
        </div>

        {/* Image Compare */}
        <div className="lg:col-span-2 overflow-y-auto bg-slate-100 p-8 flex flex-col gap-6 items-center">
            
            <div className="w-full max-w-2xl bg-white p-2 rounded shadow-sm opacity-70 hover:opacity-100 transition-opacity">
                <div className="mb-2 text-xs font-bold text-slate-500 uppercase text-center tracking-wider">Previous Version</div>
                <img src={`data:image/png;base64,${originalImage}`} alt="Original" className="w-full h-auto border border-slate-200" />
            </div>

            <div className="w-full max-w-2xl bg-white p-2 rounded shadow-lg ring-4 ring-indigo-100 relative">
                <div className="absolute -top-3 -right-3 bg-indigo-600 text-white p-2 rounded-full shadow-lg">
                    <Sparkles className="w-5 h-5" />
                </div>
                <div className="mb-2 text-xs font-bold text-indigo-600 uppercase text-center tracking-wider flex items-center justify-center gap-2">
                     New Version
                </div>
                <img src={`data:image/png;base64,${editedImage}`} alt="Edited" className="w-full h-auto border border-slate-200" />
            </div>
            
        </div>
      </div>
    </div>
  );
};
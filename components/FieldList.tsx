import React from 'react';
import { DocumentField } from '../types';
import { CheckCircle2, FileText, Hash, Calendar, DollarSign } from 'lucide-react';

interface FieldListProps {
  fields: DocumentField[];
}

const getIcon = (type: string) => {
  switch (type) {
    case 'currency': return <DollarSign className="w-4 h-4 text-emerald-500" />;
    case 'date': return <Calendar className="w-4 h-4 text-blue-500" />;
    case 'number': return <Hash className="w-4 h-4 text-orange-500" />;
    default: return <FileText className="w-4 h-4 text-slate-500" />;
  }
};

export const FieldList: React.FC<FieldListProps> = ({ fields }) => {
  if (fields.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 italic">
        No fields detected yet. Upload a document to start.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
        <h3 className="font-semibold text-slate-700 text-sm uppercase tracking-wide">Detected Fields</h3>
        <span className="bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full text-xs font-medium">
          {fields.length}
        </span>
      </div>
      
      <div className="overflow-y-auto flex-1 p-2 space-y-2">
        {fields.map((field) => (
          <div key={field.id} className="group flex flex-col p-3 bg-white border border-slate-200 rounded-lg hover:border-blue-400 hover:shadow-sm transition-all">
            <div className="flex items-center gap-2 mb-1">
              {getIcon(field.type)}
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">{field.label}</span>
            </div>
            <div className="font-mono text-sm text-slate-800 break-words pl-6">
              {field.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
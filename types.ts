export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface DocumentField {
  id: string;
  label: string;
  value: string | number;
  type: 'text' | 'date' | 'currency' | 'number' | 'id';
  box?: BoundingBox; // Normalized 0-1000
}

export interface EditRequest {
  fieldId: string;
  oldValue: string;
  newValue: string;
  instruction: string;
}

export interface VerificationItem {
  fieldId: string;
  expectedValue: string;
  actualValue: string;
  status: 'PASS' | 'FAIL' | 'UNCERTAIN';
  reason: string;
}

export interface VerificationResult {
  overallStatus: 'PASS' | 'FAIL' | 'WARNING';
  items: VerificationItem[];
  followUpPrompt?: string;
}

export enum AppState {
  UPLOAD = 'UPLOAD',
  ANALYZING = 'ANALYZING',
  REVIEW = 'REVIEW', // User reviewing extracted fields
  PLANNING = 'PLANNING', // AI planning edits based on chat
  CONFIRMING = 'CONFIRMING', // User confirming the plan
  GENERATING = 'GENERATING', // AI generating image
  VERIFYING = 'VERIFYING', // AI verifying result
  PENDING_APPROVAL = 'PENDING_APPROVAL', // User decides to Accept or Reject
  COMPLETE = 'COMPLETE' // (Optional) Final state if they want to stop, or we just loop
}

export interface LogEntry {
  timestamp: number;
  message: string;
  type: 'info' | 'success' | 'error' | 'ai';
}
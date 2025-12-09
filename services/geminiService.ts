import { GoogleGenAI, Type, Schema } from "@google/genai";
import { DocumentField, EditRequest, VerificationResult } from "../types";

// Ensure API key is available
const apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error("API_KEY is missing in process.env");
}

const ai = new GoogleGenAI({ apiKey: apiKey || '' });

// 1. Analyze Document
export const analyzeDocument = async (base64Image: string): Promise<DocumentField[]> => {
  const model = "gemini-2.5-flash";

  const schema: Schema = {
    type: Type.ARRAY,
    description: "List of fields extracted from the document",
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: "Unique identifier for the field (e.g., field_employer_name)" },
        label: { type: Type.STRING, description: "Short descriptive label. Use 'Unknown' if no label is clear." },
        value: { type: Type.STRING, description: "The exact content text." },
        type: { type: Type.STRING, enum: ['text', 'date', 'currency', 'number', 'id'] },
        box: {
          type: Type.OBJECT,
          description: "Bounding box coordinates normalized to 1000x1000",
          properties: {
            ymin: { type: Type.NUMBER },
            xmin: { type: Type.NUMBER },
            ymax: { type: Type.NUMBER },
            xmax: { type: Type.NUMBER },
          },
          required: ["ymin", "xmin", "ymax", "xmax"]
        }
      },
      required: ["id", "label", "value", "type"]
    }
  };

  const prompt = `
    Analyze this document image deeply.
    
    Goal: Create a map of every editable text region.
    
    Instructions:
    1. Extract ALL form fields: Names, Addresses, ID numbers (SSN/EIN), Money amounts.
    2. Extract ALL STANDALONE DATES AND YEARS. Look specifically for years like "2013", "2014", "2015" appearing in headers, footers, or box titles.
    3. If a text is "2014", create a field with value="2014" and label="Year" (or similar).
    4. Do not group distinct fields together. Separation is key.
    5. Be extremely precise with numbers and currency.
    
    Return a comprehensive JSON list.
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          { inlineData: { mimeType: "image/png", data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        systemInstruction: "You are a specialized OCR engine. You must detect every single number and date on the page.",
      }
    });

    const text = response.text || "[]";
    return JSON.parse(text) as DocumentField[];
  } catch (error) {
    console.error("Analysis failed:", error);
    throw new Error("Failed to analyze document.");
  }
};

// 2. Plan Edits
export const planEdits = async (
  currentFields: DocumentField[],
  userPrompt: string
): Promise<EditRequest[]> => {
  const model = "gemini-2.5-flash";

  const schema: Schema = {
    type: Type.ARRAY,
    description: "List of specific edits to apply",
    items: {
      type: Type.OBJECT,
      properties: {
        fieldId: { type: Type.STRING, description: "The id of the field to change" },
        oldValue: { type: Type.STRING, description: "The current value" },
        newValue: { type: Type.STRING, description: "The new value to set" },
        instruction: { type: Type.STRING, description: "Specific visual instruction for the editor (e.g. 'Replace text at top left')" }
      },
      required: ["fieldId", "oldValue", "newValue", "instruction"]
    }
  };

  // We filter fields slightly to reduce token load but keep all values that might match
  const context = JSON.stringify(currentFields.map(f => ({ id: f.id, label: f.label, value: String(f.value) })));

  const prompt = `
    User Prompt: "${userPrompt}"
    
    Task: Identify which fields from the list below need to change.
    
    STRATEGY:
    1. Search 'Current Fields' for any value that matches the user's intent.
    2. EXACT MATCH: If user says "Change 2014", find fields where value is "2014".
    3. PARTIAL MATCH: If user says "Change 2014" but field is "Year 2014", select it.
    4. CATEGORY MATCH: If user says "Change Year", find fields labeled "Year" or containing 4-digit years.
    5. GLOBAL MATCH: If user implies "everywhere", select ALL matching fields.
    
    Current Fields:
    ${context}
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts: [{ text: prompt }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema
      }
    });

    const text = response.text || "[]";
    return JSON.parse(text) as EditRequest[];
  } catch (error) {
    console.error("Planning failed:", error);
    throw new Error("Failed to interpret edit request.");
  }
};

// 3. Apply Edits (Image Generation)
export const applyEdits = async (
  base64Image: string,
  edits: EditRequest[]
): Promise<string> => {
  // Use Pro model for higher fidelity and better instruction following regarding "preservation"
  const model = "gemini-3-pro-image-preview";

  const editInstructions = edits.map(e => 
    `Replace the text "${e.oldValue}" with "${e.newValue}".`
  ).join("\n");

  const prompt = `
    Perform a precise document edit.
    
    INSTRUCTIONS:
    1. Locate the following text in the image:
       ${edits.map(e => `"${e.oldValue}"`).join(", ")}
    2. Replace ONLY those specific instances with:
       ${edits.map(e => `"${e.newValue}"`).join(", ")}
       
    CRITICAL QUALITY RULES:
    - FREEZE all other pixels. The background, lines, layout, and ALL other text (names, amounts, codes) must remain exactly as they are in the original.
    - Match the font, size, and blurriness of the original text exactly.
    - Do not "clean up" the document. Keep all original artifacts/noise.
    
    ${editInstructions}
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          { inlineData: { mimeType: "image/png", data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
         // Request higher resolution to ensure text is legible and crisp
         imageConfig: { imageSize: "2K" }
      }
    });

    const parts = response.candidates?.[0]?.content?.parts;
    const imagePart = parts?.find(p => p.inlineData);

    if (imagePart && imagePart.inlineData?.data) {
      return imagePart.inlineData.data;
    }
    
    throw new Error("No image generated.");
  } catch (error) {
    console.error("Editing failed:", error);
    throw new Error("Failed to generate edited image.");
  }
};

// 4. Verify Edits
export const verifyEdits = async (
  originalBase64: string,
  editedBase64: string,
  edits: EditRequest[]
): Promise<VerificationResult> => {
  const model = "gemini-2.5-flash"; // Multimodal verification

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      overallStatus: { type: Type.STRING, enum: ['PASS', 'FAIL', 'WARNING'] },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            fieldId: { type: Type.STRING },
            expectedValue: { type: Type.STRING },
            actualValue: { type: Type.STRING },
            status: { type: Type.STRING, enum: ['PASS', 'FAIL', 'UNCERTAIN'] },
            reason: { type: Type.STRING }
          },
          required: ["fieldId", "expectedValue", "actualValue", "status"]
        }
      },
      followUpPrompt: { type: Type.STRING, description: "Suggested prompt if verification fails" }
    },
    required: ["overallStatus", "items"]
  };

  const expectedChanges = JSON.stringify(edits.map(e => ({ id: e.fieldId, expected: e.newValue })));

  const prompt = `
    Compare the Original and Edited images.
    
    Goal: Verify that specific changes were made AND that no other data was corrupted.
    
    Intended Changes:
    ${expectedChanges}
    
    Steps:
    1. CHECK TARGETS: Did the intended fields change to the expected values?
    2. CHECK INTEGRITY: Pick 3 random numbers/names from the Original that were NOT supposed to change. Check if they are identical in the Edited version.
    3. If any non-target data was altered (e.g. wages, tax amounts changed), mark overallStatus as FAIL and explain which field was corrupted.
    
    Return JSON report.
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          { text: "Original Image:" },
          { inlineData: { mimeType: "image/png", data: originalBase64 } },
          { text: "Edited Image:" },
          { inlineData: { mimeType: "image/png", data: editedBase64 } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema
      }
    });

    const text = response.text || "{}";
    return JSON.parse(text) as VerificationResult;
  } catch (error) {
    console.error("Verification failed:", error);
    throw new Error("Failed to verify results.");
  }
};

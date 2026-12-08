// Type declarations for packages without @types

declare namespace Express {
  export interface Request {
    file?: any;
    files?: any[];
  }
}

declare module 'pdf-parse' {
  const pdfParse: any;
  export = pdfParse;
}

declare module 'tesseract.js' {
  export const recognize: any;
  export const createWorker: any;
}

declare module 'uuid' {
  export function v4(): string;
}

declare module 'langchain/text_splitter' {
  export class RecursiveCharacterTextSplitter {
    constructor(config: any);
    createDocuments(texts: string[], metadatas?: any[]): Promise<any[]>;
  }
}

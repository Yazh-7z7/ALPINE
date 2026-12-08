/**
 * Model Manager - Web Stub
 * On web, LLM models are not available via llama.rn
 * This provides a no-op implementation for web builds
 */

import { ModelStatus, ModelType } from "../../types/ai.types";

type ExtendedModelType = ModelType | "translation";

class ModelManager {
  private static instance: ModelManager;
  private modelStatuses: Map<ExtendedModelType, ModelStatus> = new Map();
  private isInitialized: boolean = false;

  private constructor() {
    this.initializeStatuses();
  }

  static getInstance(): ModelManager {
    if (!ModelManager.instance) {
      ModelManager.instance = new ModelManager();
    }
    return ModelManager.instance;
  }

  private initializeStatuses(): void {
    const defaultStatus: ModelStatus = {
      isLoaded: false,
      isLoading: false,
      error: null,
      loadProgress: 0,
      memoryUsage: 0,
    };

    this.modelStatuses.set("text", { ...defaultStatus });
    this.modelStatuses.set("translation", { ...defaultStatus });
  }

  async loadModel(modelType: ExtendedModelType): Promise<boolean> {
    console.log(
      `ModelManager: Model loading not available on web (${modelType})`,
    );
    return false;
  }

  getStatus(modelType: ExtendedModelType): ModelStatus {
    return (
      this.modelStatuses.get(modelType) || {
        isLoaded: false,
        isLoading: false,
        error: "Models not available on web",
        loadProgress: 0,
        memoryUsage: 0,
      }
    );
  }

  async generate(
    prompt: string,
    modelType?: ExtendedModelType,
    maxTokens?: number,
  ): Promise<string> {
    console.log("ModelManager: Text generation not available on web");
    return "";
  }

  async unloadModel(modelType: ExtendedModelType): Promise<void> {
    console.log(
      `ModelManager: Model unload not available on web (${modelType})`,
    );
  }

  isModelLoaded(modelType: ExtendedModelType): boolean {
    return false;
  }

  async initialize(): Promise<void> {
    console.log("ModelManager: Initialization not available on web");
    this.isInitialized = true;
  }

  getIsInitialized(): boolean {
    return this.isInitialized;
  }
}

export default ModelManager.getInstance();

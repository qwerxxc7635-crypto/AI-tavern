export { AI_TASKS, PROVIDER_PRESET_KEYS, PROVIDER_TYPES } from './protocol.js';
export { canonicalJson, sha256CanonicalJson } from './canonical-json.js';
export {
  buildAdventureTurnContext,
  buildNpcDialogueContext,
  buildWorldEventContext,
  assertTaskContextBudget,
  compressContextHistory,
  contextBudgetForTask,
  ContextBuildError,
  DEFAULT_CONTEXT_BUDGET,
  TASK_CONTEXT_BUDGETS,
} from './context-builder.js';
export type {
  AdventureContextSource,
  AdventureTurnContext,
  ContextBudget,
  NpcDialogueContext,
  NpcDialogueContextSource,
  WorldEventContext,
  WorldEventContextSource,
} from './context-builder.js';
export {
  buildUnifiedTaskContext,
  layerForContextField,
  UNIFIED_CONTEXT_LAYERS,
} from './unified-context-builder.js';
export type {
  UnifiedContextBuild,
  UnifiedContextBuildOptions,
  UnifiedContextLayer,
} from './unified-context-builder.js';
export {
  assembleContextBlocks,
  assembleTaskContext,
  CONTEXT_BLOCK_TYPES,
  CONTEXT_PRIVACY_CLASSES,
  CONTEXT_STABILITIES,
  ContextAssemblyError,
  createContextBlock,
  estimateContextTokens,
} from './context-assembly.js';
export {
  CONTEXT_CACHE_SECTION_KINDS,
  ContextCacheLayoutError,
  createContextCacheLayout,
} from './context-cache-layout.js';
export type {
  ContextCacheBlockProjection,
  ContextCacheLayout,
  ContextCacheSection,
  ContextCacheSectionKind,
} from './context-cache-layout.js';
export type {
  ContextAssembly,
  ContextAssemblyPolicy,
  ContextBlock,
  ContextBlockDraft,
  ContextBlockType,
  ContextCandidate,
  ContextExclusionReason,
  ContextManifest,
  ContextManifestEntry,
  ContextPrivacyClass,
  ContextStability,
} from './context-assembly.js';
export { FakeAIProvider, FakeAIProviderError } from './fake-ai-provider.js';
export { FAKE_TASK_OUTPUTS } from './fake-task-outputs.js';
export { validateAIOutput } from './output-validator.js';
export { routeModel, selectStructuredFormat } from './model-router.js';
export type {
  ModelRoutingDecision,
  ModelRoutingRequirements,
  RoutableModel,
  StructuredFormat,
} from './model-router.js';
export type {
  OutputValidationErrorCode,
  OutputValidationFailure,
  OutputValidationIssue,
  OutputNormalization,
  OutputValidationResult,
  OutputValidationSuccess,
} from './output-validator.js';
export { AI_TASK_SCHEMAS, taskSchemas } from './task-schema-registry.js';
export type { AITaskSchemaDefinition } from './task-schema-registry.js';
export * from './task-schemas.js';
export type {
  AIProvider,
  AIRequestOptions,
  AIStreamChunk,
  AIStreamOptions,
  AITask,
  ConnectionErrorCode,
  ModelCapabilities,
  ModelCostStatus,
  ModelInfo,
  NormalizedAIRequest,
  NormalizedAIResponse,
  NormalizedFinishReason,
  NormalizedMessage,
  NormalizedMessageRole,
  NormalizedResponseFormat,
  NormalizedTokenUsage,
  ProviderConfig,
  ProviderPresetKey,
  ProviderType,
  TestResult,
} from './protocol.js';
export {
  STANDARD_AI_ERROR_CODES,
  StandardAIError,
  standardizeAIError,
} from './standard-ai-error.js';
export type { StandardAIErrorCode } from './standard-ai-error.js';
export {
  GENERATOR_STAGES,
  GeneratorLifecycleError,
  GeneratorRunner,
  NOOP_GENERATOR_TRANSACTION,
} from './generator.js';
export {
  GENERATION_PRIORITIES,
  GenerationQueue,
  GenerationQueueError,
} from './generation-queue.js';
export type {
  GenerationPriority,
  GenerationQueueExecution,
  GenerationQueueHandle,
  GenerationQueueJob,
  GenerationQueueMetric,
  GenerationQueueOptions,
  GenerationQueueStatus,
  GenerationRoute,
} from './generation-queue.js';
export type {
  Generator,
  GeneratorAuditEntry,
  GeneratorExecution,
  GeneratorPersistence,
  GeneratorRepairRequest,
  GeneratorResult,
  GeneratorRunnerOptions,
  GeneratorStage,
  GeneratorStageStatus,
  GeneratorTransactionPort,
} from './generator.js';
export {
  CareerInputSchema,
  CareerOutputSchema,
  DirectorActionInputSchema,
  DirectorActionOutputSchema,
  FactionInputSchema,
  FactionOutputSchema,
  ItemInputSchema,
  ItemOutputSchema,
  LocationInputSchema,
  LocationOutputSchema,
  NpcLodInputSchema,
  NpcLodOutputSchema,
  QuestGraphInputSchema,
  QuestGraphOutputSchema,
  STRUCTURED_ENTITY_KINDS,
  STRUCTURED_ENTITY_SCHEMAS,
  structuredEntitySchemas,
  TraitInputSchema,
  TraitOutputSchema,
  WorldConstitutionInputSchema,
  WorldConstitutionOutputSchema,
} from './entity-schemas.js';
export type {
  CareerInput,
  CareerOutput,
  DirectorActionInput,
  DirectorActionOutput,
  FactionInput,
  FactionOutput,
  ItemInput,
  ItemOutput,
  LocationInput,
  LocationOutput,
  NpcLodInput,
  NpcLodOutput,
  QuestGraphInput,
  QuestGraphOutput,
  StructuredEntityKind,
  StructuredEntitySchemaDefinition,
  TraitInput,
  TraitOutput,
  WorldConstitutionInput,
  WorldConstitutionOutput,
} from './entity-schemas.js';
export {
  APPLICATION_ERROR_KINDS,
  ERROR_ACTIONS,
  ApplicationError,
  applicationErrorFromStandardCode,
  classifyApplicationError,
} from './application-error.js';
export {
  BASELINE_TASKS,
  summarizePerformanceMetrics,
  validatePerformanceBaselineReport,
  validatePerformanceMetric,
} from './performance-metric.js';
export {
  DEFAULT_PERFORMANCE_REGRESSION_THRESHOLDS,
  evaluatePerformanceRegression,
  M1_T04_PERFORMANCE_REFERENCE,
  renderPerformanceRegressionMarkdown,
} from './performance-regression.js';
export type {
  LongSavePerformanceObservation,
  PerformanceGateCheck,
  PerformanceGateStatus,
  PerformanceReferenceSummary,
  PerformanceRegressionGateInput,
  PerformanceRegressionReport,
  PerformanceRegressionThresholds,
  ProviderUsageObservation,
} from './performance-regression.js';
export type {
  BaselineProviderKind,
  BaselineScenario,
  BaselineStatus,
  BaselineTask,
  PerformanceMetric,
  PerformanceBaselineReport,
  PerformanceSummary,
} from './performance-metric.js';
export type {
  ApplicationErrorContract,
  ApplicationErrorKind,
  ErrorAction,
  ErrorSurface,
} from './application-error.js';
export * from './repetition-detector.js';
export {
  StructuredJsonStreamError,
  StructuredJsonStreamProjector,
} from './structured-json-stream.js';
export {
  providerConfigFromResolved,
  resolveModelConfig,
  ResolvedModelConfigError,
  verifyResolvedModelConfig,
} from './resolved-model-config.js';
export type {
  FrozenGenerationParameters,
  FrozenPromptProfile,
  ResolvedModelConfig,
  ResolveModelConfigInput,
} from './resolved-model-config.js';
export {
  isLikelyReasoningModel,
  MAX_REQUEST_OUTPUT_TOKENS,
  REASONING_HEADROOM_TOKENS,
  withReasoningHeadroom,
} from './reasoning-budget.js';

// ============================================
// FIXFLOW_STORE Injection Token
// ============================================
// This is the custom injection token that NestJS
// uses to look up the storage provider. Services
// never depend on a concrete class — they depend
// on this token, which can be swapped to any
// implementation that satisfies IFixFlowStore.
// ============================================

export const FIXFLOW_STORE = 'FIXFLOW_STORE';

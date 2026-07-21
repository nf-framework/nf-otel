/**
 * Публичный runtime-фасад инфраструктурного модуля `@nfjs/otel`.
 *
 * Все функции делегируют package-local singleton, созданному `nf-module.js`.
 * Подробные сигнатуры и русские описания находятся в `src/runtime.js`, а
 * повторно используемые JSDoc-типы доступны через `@nfjs/otel/models`.
 *
 * @module @nfjs/otel
 */

import {
  getTracer,
  getTracingIntegration,
  startSpan,
  withSpan,
  injectTraceHeaders,
  extractTraceContext,
  createTraceLinkFromHeaders,
  getActiveTraceMeta,
  createTraceContextWithSpan,
  runWithTraceContext,
  setSpanStatus
} from './src/runtime.js';

export {
  getTracer,
  getTracingIntegration,
  startSpan,
  withSpan,
  injectTraceHeaders,
  extractTraceContext,
  createTraceLinkFromHeaders,
  getActiveTraceMeta,
  createTraceContextWithSpan,
  runWithTraceContext,
  setSpanStatus
};

/**
 * Публичные функции трассировки `@nfjs/otel`.
 *
 * Функции используют общий менеджер, который создаёт `nf-module.js` при запуске NFJS.
 * Типы конфигурации и трассировки доступны через `@nfjs/otel/models`.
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

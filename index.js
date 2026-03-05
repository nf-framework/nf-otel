import {
  getTracer,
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

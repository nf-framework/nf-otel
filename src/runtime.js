let manager = null;

function setOtelInternal(instance) {
  manager = instance || null;
}

function getManager() {
  if (!manager) {
    throw new Error('@nfjs/otel is not initialized');
  }
  return manager;
}

function getTracer(name, version) {
  return getManager().getTracer(name, version);
}

function startSpan(name, options = {}) {
  return getManager().startSpan(name, options);
}

function withSpan(config, handler) {
  if (typeof config === 'string') {
    return getManager().withSpan(config, {}, handler);
  }
  return getManager().withSpan(
    config?.name,
    {
      ...(config?.options || {}),
      tracer: config?.tracer
    },
    handler
  );
}

function injectTraceHeaders(headers = {}, options = {}) {
  return getManager().injectToHeaders(headers, options);
}

function extractTraceContext(headers = {}, options = {}) {
  return getManager().extractFromHeaders(headers, options);
}

function createTraceLinkFromHeaders(headers = {}, options = {}) {
  return getManager().createLinkFromHeaders(headers, options);
}

function getActiveTraceMeta(activeContext) {
  return getManager().getActiveTraceMeta(activeContext);
}

function createTraceContextWithSpan(span, baseContext) {
  return getManager().createContextWithSpan(span, baseContext);
}

function runWithTraceContext(activeContext, handler) {
  return getManager().runWithContext(activeContext, handler);
}

function setSpanStatus(span, status, message = undefined) {
  return getManager().setSpanStatus(span, status, message);
}

export {
  setOtelInternal,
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

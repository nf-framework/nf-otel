import { isSpanContextValid, trace } from '@opentelemetry/api';

function prepareCarrier(headers = {}) {
  const carrier = {};

  for (const [key, value] of Object.entries(headers || {})) {
    if (value === undefined || value === null) {
      continue;
    }

    if (Buffer.isBuffer(value)) {
      carrier[key] = value.toString('utf8');
      continue;
    }

    if (Array.isArray(value)) {
      const first = value.find((item) => item !== undefined && item !== null);
      if (first === undefined) {
        continue;
      }
      carrier[key] = Buffer.isBuffer(first) ? first.toString('utf8') : String(first);
      continue;
    }

    carrier[key] = String(value);
  }

  return carrier;
}

function buildLinkFromContext(linkContext, attributes = undefined) {
  const spanContext = trace.getSpanContext(linkContext);
  if (!spanContext || !isSpanContextValid(spanContext)) {
    return null;
  }

  return attributes
    ? { context: spanContext, attributes }
    : { context: spanContext };
}

function buildLinkFromHeaders({ extractFromHeaders, headers = {}, attributes = undefined }) {
  const extracted = extractFromHeaders(headers);
  return buildLinkFromContext(extracted, attributes);
}

function buildLinksFromHeaders({ extractFromHeaders, headersList = [], attributes = undefined }) {
  return (headersList || [])
    .map((headers) => buildLinkFromHeaders({ extractFromHeaders, headers, attributes }))
    .filter(Boolean);
}

export {
  prepareCarrier,
  buildLinkFromContext,
  buildLinkFromHeaders,
  buildLinksFromHeaders
};

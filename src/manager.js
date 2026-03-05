import {
  context,
  propagation,
  SpanKind,
  SpanStatusCode,
  trace
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION
} from '@opentelemetry/semantic-conventions';
import {
  prepareCarrier,
  buildLinkFromContext,
  buildLinkFromHeaders,
  buildLinksFromHeaders
} from './utils.js';

class OtelManager {
  constructor({ config = {}, logger }) {
    this.config = config || {};
    this.logger = logger;

    this.initialized = false;
    this.provider = null;
    this.contextManager = null;
    this.shutdownStarted = false;
  }

  async init() {
    if (this.initialized) {
      return;
    }

    propagation.setGlobalPropagator(new W3CTraceContextPropagator());

    if (this.config.enabled === false) {
      this.initialized = true;
      this._log('info', '[nf-otel] disabled by config');
      return;
    }

    this.provider = new NodeTracerProvider({
      resource: new Resource({
        [ATTR_SERVICE_NAME]: this.config.serviceName || 'nfjs-app',
        [ATTR_SERVICE_VERSION]: this.config.serviceVersion || '1.0.0'
      })
    });

    const exporterEnabled = this.config.exporter?.enabled !== false;
    if (exporterEnabled) {
      const exporter = new OTLPTraceExporter({
        url: this.config.exporter?.url,
        headers: this.config.exporter?.headers
      });
      this.provider.addSpanProcessor(
        new BatchSpanProcessor(exporter, this.config.exporter?.batch || {})
      );
    }

    this.contextManager = new AsyncLocalStorageContextManager().enable();
    this.provider.register({
      contextManager: this.contextManager,
      propagator: new W3CTraceContextPropagator()
    });
    this.initialized = true;

    this._log('info', '[nf-otel] initialized', {
      serviceName: this.config.serviceName || 'nfjs-app',
      serviceVersion: this.config.serviceVersion || '1.0.0',
      exporterEnabled,
      exporterUrl: exporterEnabled ? this.config.exporter?.url : null
    });
  }

  getTracer(name, version) {
    return trace.getTracer(
      name || this.config.defaultTracerName || this.config.serviceName || 'nfjs-app',
      version || this.config.defaultTracerVersion || this.config.serviceVersion || '1.0.0'
    );
  }

  startSpan(name, options = {}) {
    const tracer = options.tracer || this.getTracer(options.tracerName, options.tracerVersion);
    const spanOptions = {};
    if (options.kind !== undefined) {
      spanOptions.kind = this._normalizeSpanKind(options.kind);
    }
    if (options.attributes) {
      spanOptions.attributes = options.attributes;
    }
    if (options.links) {
      spanOptions.links = options.links;
    }

    return tracer.startSpan(name, spanOptions, options.parentContext || context.active());
  }

  getActiveTraceMeta(activeContext = context.active()) {
    const currentSpan = trace.getSpan(activeContext);
    if (currentSpan) {
      const spanContext = currentSpan.spanContext();
      return {
        trace_id: spanContext.traceId,
        span_id: spanContext.spanId,
        trace_flags: spanContext.traceFlags.toString()
      };
    }
    return {};
  }

  createContextWithSpan(span, baseContext = context.active()) {
    if (!span) {
      return baseContext;
    }
    return trace.setSpan(baseContext, span);
  }

  runWithContext(activeContext, handler) {
    const contextToRun = activeContext || context.active();
    return context.with(contextToRun, handler);
  }

  injectToHeaders(headers = {}, options = {}) {
    const carrier = {
      ...(headers || {})
    };
    const { setter } = this._createTextMapAdapter();
    propagation.inject(options.context || context.active(), carrier, setter);
    return carrier;
  }

  extractFromHeaders(headers = {}, options = {}) {
    const carrier = prepareCarrier(headers);
    const { getter } = this._createTextMapAdapter();
    return propagation.extract(options.context || context.active(), carrier, getter);
  }

  createLinkFromContext(linkContext, options = {}) {
    return buildLinkFromContext(linkContext, options.attributes);
  }

  createLinkFromHeaders(headers = {}, options = {}) {
    return buildLinkFromHeaders({
      extractFromHeaders: (itemHeaders) => this.extractFromHeaders(itemHeaders, options),
      headers,
      attributes: options.attributes
    });
  }

  createLinksFromHeaders(headersList = [], options = {}) {
    return buildLinksFromHeaders({
      extractFromHeaders: (itemHeaders) => this.extractFromHeaders(itemHeaders, options),
      headersList,
      attributes: options.attributes
    });
  }

  async withSpan(name, options = {}, handler) {
    const tracer = options.tracer || this.getTracer(options.tracerName, options.tracerVersion);
    const spanOptions = {};
    if (options.kind !== undefined) {
      spanOptions.kind = this._normalizeSpanKind(options.kind);
    }
    if (options.attributes) {
      spanOptions.attributes = options.attributes;
    }
    if (options.links) {
      spanOptions.links = options.links;
    }

    const parentContext = options.parentContext || context.active();

    return new Promise((resolve, reject) => {
      tracer.startActiveSpan(name, spanOptions, parentContext, async (span) => {
        try {
          const result = await handler(span);
          span.end();
          resolve(result);
        } catch (error) {
          this.recordException(span, error);
          span.end();
          reject(error);
        }
      });
    });
  }

  recordException(span, error) {
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error?.message || 'Span failed'
    });
  }

  setSpanStatus(span, status, message = undefined) {
    if (!span) {
      return;
    }
    const preparedStatus = typeof status === 'string' ? status.toLowerCase() : status;
    span.setStatus({
      code: preparedStatus === 'error' ? SpanStatusCode.ERROR : SpanStatusCode.OK,
      message
    });
  }

  async shutdown() {
    if (!this.provider || this.shutdownStarted) {
      return;
    }

    this.shutdownStarted = true;
    await this.provider.shutdown();
    if (this.contextManager?.disable) {
      this.contextManager.disable();
    }
    this._log('info', '[nf-otel] provider shutdown complete');
  }

  _log(level, message, meta = undefined) {
    this.logger.log(level, message, meta);
  }

  _normalizeSpanKind(kind) {
    if (typeof kind === 'number') {
      return kind;
    }
    if (typeof kind !== 'string') {
      return kind;
    }
    switch (kind.toLowerCase()) {
      case 'server':
        return SpanKind.SERVER;
      case 'client':
        return SpanKind.CLIENT;
      case 'producer':
        return SpanKind.PRODUCER;
      case 'consumer':
        return SpanKind.CONSUMER;
      case 'internal':
      default:
        return SpanKind.INTERNAL;
    }
  }

  _createTextMapAdapter() {
    const getCarrierValue = (carrier, key) => {
      if (!carrier || typeof carrier !== 'object') {
        return undefined;
      }

      if (Object.prototype.hasOwnProperty.call(carrier, key)) {
        return carrier[key];
      }

      const keyLower = String(key).toLowerCase();
      for (const [carrierKey, carrierValue] of Object.entries(carrier)) {
        if (String(carrierKey).toLowerCase() === keyLower) {
          return carrierValue;
        }
      }

      return undefined;
    };

    const setter = {
      set(carrier, key, value) {
        carrier[key] = value;
      }
    };

    const getter = {
      keys(carrier) {
        return Object.keys(carrier || {});
      },
      get(carrier, key) {
        return getCarrierValue(carrier, key);
      }
    };

    return {
      setter,
      getter
    };
  }
}

export {
  OtelManager
};

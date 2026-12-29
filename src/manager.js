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
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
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

/**
 * @typedef {import('./models/config.js').OtelConfig} OtelConfig
 * @typedef {import('./models/config.js').OtelLogLevel} OtelLogLevel
 * @typedef {import('./models/config.js').OtelLogMeta} OtelLogMeta
 * @typedef {import('./models/config.js').OtelLogger} OtelLogger
 * @typedef {import('./models/config.js').OtelManagerOptions} OtelManagerOptions
 * @typedef {import('./models/tracing.js').OtelContext} OtelContext
 * @typedef {import('./models/tracing.js').OtelContextManager} OtelContextManager
 * @typedef {import('./models/tracing.js').OtelException} OtelException
 * @typedef {import('./models/tracing.js').OtelHeaders} OtelHeaders
 * @typedef {import('./models/tracing.js').OtelLink} OtelLink
 * @typedef {import('./models/tracing.js').OtelLinkOptions} OtelLinkOptions
 * @typedef {import('./models/tracing.js').OtelNodeTracerProvider} OtelNodeTracerProvider
 * @typedef {import('./models/tracing.js').OtelPropagationOptions} OtelPropagationOptions
 * @typedef {import('./models/tracing.js').OtelSpan} OtelSpan
 * @typedef {import('./models/tracing.js').OtelSpanKindInput} OtelSpanKindInput
 * @typedef {import('./models/tracing.js').OtelSpanOptions} OtelSpanOptions
 * @typedef {import('@opentelemetry/api').SpanOptions} OtelSdkSpanOptions
 * @typedef {import('./models/tracing.js').OtelSpanStatusInput} OtelSpanStatusInput
 * @typedef {import('./models/tracing.js').OtelTextCarrier} OtelTextCarrier
 * @typedef {import('./models/tracing.js').OtelTextMapAdapter} OtelTextMapAdapter
 * @typedef {import('./models/tracing.js').OtelTraceMeta} OtelTraceMeta
 * @typedef {import('./models/tracing.js').OtelTracer} OtelTracer
 * @typedef {import('./models/tracing.js').OtelTracingIntegration} OtelTracingIntegration
 */

/**
 * Читает значение заголовка из уже нормализованного строкового carrier-а.
 *
 * Сначала выполняется точное сравнение ключа, затем — регистронезависимый
 * поиск. Второй проход нужен для HTTP-заголовков, чьи имена не зависят от
 * регистра, и для plain object carrier-ов из Kafka и Temporal.
 *
 * @param {OtelTextCarrier} carrier Нормализованный carrier.
 * @param {string} key Имя заголовка, запрошенное propagator-ом.
 * @returns {string|undefined} Найденное значение или `undefined`.
 */
function getCarrierValue(carrier, key) {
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
}

/** @type {import('@opentelemetry/api').TextMapSetter<OtelHeaders>} */
const TEXT_MAP_SETTER = Object.freeze({
  /**
   * Записывает один propagation-заголовок в transport carrier.
   *
   * @param {OtelHeaders} carrier Изменяемая копия исходных заголовков.
   * @param {string} key Имя заголовка.
   * @param {string} value Строковое значение, подготовленное propagator-ом.
   * @returns {void} Заголовок записывается в переданный carrier; отдельный результат не создаётся.
   */
  set(carrier, key, value) {
    carrier[key] = value;
  }
});

/** @type {import('@opentelemetry/api').TextMapGetter<OtelTextCarrier>} */
const TEXT_MAP_GETTER = Object.freeze({
  /**
   * Возвращает имена всех заголовков нормализованного carrier-а.
   *
   * @param {OtelTextCarrier} carrier Нормализованный carrier.
   * @returns {Array<string>} Собственные ключи объекта.
   */
  keys(carrier) {
    return Object.keys(carrier || {});
  },

  /**
   * Читает заголовок без учёта регистра его имени.
   *
   * @param {OtelTextCarrier} carrier Нормализованный carrier.
   * @param {string} key Имя заголовка.
   * @returns {string|undefined} Значение заголовка.
   */
  get(carrier, key) {
    return getCarrierValue(carrier, key);
  }
});

/** @type {OtelTextMapAdapter} */
const TEXT_MAP_ADAPTER = Object.freeze({
  setter: TEXT_MAP_SETTER,
  getter: TEXT_MAP_GETTER
});

/**
 * Управляет OpenTelemetry provider-ом и предоставляет единый API трассировки NFJS.
 *
 * Экземпляр создаётся один раз во время инициализации модуля. Он устанавливает
 * W3C propagator, при необходимости настраивает OTLP exporter, хранит provider
 * и context manager, а также связывает низкоуровневые функции SDK с удобными
 * методами для других инфраструктурных модулей.
 */
class OtelManager {
  /**
   * Создаёт manager без немедленной регистрации глобального provider-а.
   *
   * Фактическая инициализация выполняется методом {@link OtelManager#init}.
   * Это позволяет NFJS сначала собрать конфигурацию и зависимости модулей.
   *
   * @param {OtelManagerOptions} options Конфигурация и инфраструктурный логгер.
   */
  constructor({ config = {}, logger }) {
    /** @type {OtelConfig} */
    this.config = config || {};
    /** @type {OtelLogger} */
    this.logger = logger;

    /** @type {boolean} */
    this.initialized = false;
    /** @type {OtelNodeTracerProvider|null} */
    this.provider = null;
    /** @type {OtelContextManager|null} */
    this.contextManager = null;
    /** @type {boolean} */
    this.shutdownStarted = false;
  }

  /**
   * Инициализирует глобальный W3C propagator и Node tracer provider.
   *
   * Повторный вызов безопасен и сразу завершается. Метод регистрирует provider
   * и context manager; при включённом exporter-е span-ы накапливаются
   * `BatchSpanProcessor` и отправляются по OTLP HTTP. Отключённые через
   * `@nfjs/core.modules.disabled` модули до этого lifecycle-метода не доходят.
   *
   * @returns {Promise<void>} Завершается после регистрации provider-а.
   */
  async init() {
    if (this.initialized) {
      return;
    }

    const exporterEnabled = this.config.exporter?.enabled !== false;
    const spanProcessors = [];
    if (exporterEnabled) {
      const exporter = new OTLPTraceExporter({
        url: this.config.exporter?.url,
        headers: this.config.exporter?.headers
      });
      spanProcessors.push(new BatchSpanProcessor({
        ...this.config.exporter?.batch,
        exporter
      }));
    }

    this.provider = new TracerProvider({
      resource: resourceFromAttributes({
        [ATTR_SERVICE_NAME]: this.config.serviceName || 'nfjs-app',
        [ATTR_SERVICE_VERSION]: this.config.serviceVersion || '1.0.0'
      }),
      spanProcessors
    });

    this.contextManager = new AsyncLocalStorageContextManager().enable();
    trace.setGlobalTracerProvider(this.provider);
    context.setGlobalContextManager(this.contextManager);
    propagation.setGlobalPropagator(new W3CTraceContextPropagator());
    this.initialized = true;

    this._log('info', '[nf-otel] initialized', {
      serviceName: this.config.serviceName || 'nfjs-app',
      serviceVersion: this.config.serviceVersion || '1.0.0',
      exporterEnabled,
      exporterUrl: exporterEnabled ? this.config.exporter?.url : null
    });
  }

  /**
   * Возвращает tracer указанного instrumentation scope.
   *
   * Пропущенные имя и версия последовательно берутся из default tracer config,
   * resource service config и встроенных значений `nfjs-app`/`1.0.0`.
   *
   * @param {string} [name] Имя instrumentation scope.
   * @param {string} [version] Версия instrumentation scope.
   * @returns {OtelTracer} Tracer глобального provider-а OpenTelemetry.
   */
  getTracer(name, version) {
    return trace.getTracer(
      name || this.config.defaultTracerName || this.config.serviceName || 'nfjs-app',
      version || this.config.defaultTracerVersion || this.config.serviceVersion || '1.0.0'
    );
  }

  /**
   * Собирает привязанный набор примитивов для инфраструктурной интеграции.
   *
   * Temporal, Kafka и другие SDK часто сохраняют callbacks и вызывают их вне
   * контекста класса. Возвращаемые функции замыкают текущий manager, поэтому
   * вызывающей стороне не требуется выполнять `bind`.
   *
   * @param {string} [name] Имя instrumentation scope интеграции.
   * @param {string} [version] Версия instrumentation scope интеграции.
   * @returns {OtelTracingIntegration} Tracer и функции переноса trace context.
   */
  getTracingIntegration(name, version) {
    return {
      tracer: this.getTracer(name, version),
      /**
       * Внедряет текущий trace context в transport-заголовки.
       * @param {OtelHeaders} [headers] Исходные заголовки, копируемые перед изменением.
       * @param {OtelPropagationOptions} [options] Явный context для внедрения.
       * @returns {OtelHeaders} Новый объект заголовков с W3C trace context.
       */
      injectTraceHeaders: (headers, options) => this.injectToHeaders(headers, options),
      /**
       * Извлекает удалённый trace context из transport-заголовков.
       * @param {OtelHeaders} [headers] Входные заголовки.
       * @param {OtelPropagationOptions} [options] Базовый локальный context.
       * @returns {OtelContext} Контекст с извлечённым удалённым span context.
       */
      extractTraceContext: (headers, options) => this.extractFromHeaders(headers, options),
      /**
       * Преобразует удалённый trace context из заголовков в OpenTelemetry link.
       * @param {OtelHeaders} [headers] Входные заголовки связанной операции.
       * @param {OtelLinkOptions} [options] Базовый context и атрибуты связи.
       * @returns {OtelLink|null} Валидная связь либо `null`.
       */
      createTraceLinkFromHeaders: (headers, options) => this.createLinkFromHeaders(headers, options),
      /**
       * Выполняет callback внутри переданного активного context.
       * @template TResult
       * @param {OtelContext|null|undefined} activeContext Контекст, активный во время выполнения; пустое значение заменяется текущим.
       * @param {() => TResult} handler Функция, выполняемая в заданном контексте.
       * @returns {TResult} Результат функции, включая промис для асинхронной операции.
       */
      runWithTraceContext: (activeContext, handler) => this.runWithContext(activeContext, handler)
    };
  }

  /**
   * Создаёт span без автоматической активации и завершения.
   *
   * Вызывающая сторона отвечает за `span.end()`. Метод подходит для операций,
   * жизненный цикл которых нельзя выразить одним callback-ом.
   *
   * @param {string} name Имя измеряемой операции.
   * @param {OtelSpanOptions} [options] Tracer, родитель, атрибуты, связи и назначение span-а.
   * @returns {OtelSpan} Созданный span.
   */
  startSpan(name, options = {}) {
    const tracer = options.tracer || this.getTracer(options.tracerName, options.tracerVersion);
    /** @type {OtelSdkSpanOptions} */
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

  /**
   * Извлекает идентификаторы активного span-а для структурированного лога.
   *
   * Метод не создаёт новый span и не изменяет контекст. Если span отсутствует,
   * возвращается пустой объект, который безопасно объединяется с log metadata.
   *
   * @param {OtelContext} [activeContext=context.active()] Контекст для поиска span-а.
   * @returns {OtelTraceMeta} Идентификаторы trace/span либо пустой объект.
   */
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

  /**
   * Помещает span в базовый контекст.
   *
   * При пустом span возвращается исходный контекст. Это упрощает интеграции,
   * где создание span-а зависит от входных данных.
   *
   * @param {OtelSpan|null|undefined} span Span, который должен стать активным в новом контексте.
   * @param {OtelContext} [baseContext=context.active()] Базовый контекст.
   * @returns {OtelContext} Новый контекст со span-ом либо неизменённый базовый контекст.
   */
  createContextWithSpan(span, baseContext = context.active()) {
    if (!span) {
      return baseContext;
    }
    return trace.setSpan(baseContext, span);
  }

  /**
   * Выполняет callback внутри переданного OpenTelemetry context.
   *
   * Активный контекст восстанавливается SDK после завершения callback-а,
   * включая асинхронный результат, поддерживаемый context manager-ом.
   *
   * @template TResult
   * @param {OtelContext|null|undefined} activeContext Контекст выполнения; пустое значение означает текущий контекст.
   * @param {() => TResult} handler Выполняемая функция.
   * @returns {TResult} Значение, возвращённое callback-ом.
   */
  runWithContext(activeContext, handler) {
    const contextToRun = activeContext || context.active();
    return context.with(contextToRun, handler);
  }

  /**
   * Внедряет текущий или явно переданный trace context в копию заголовков.
   *
   * Исходный объект не изменяется. Propagator добавляет `traceparent` и при
   * наличии — `tracestate`, сохраняя остальные transport-заголовки.
   *
   * @param {OtelHeaders} [headers] Исходные transport-заголовки.
   * @param {OtelPropagationOptions} [options] Явный контекст-источник.
   * @returns {OtelHeaders} Новая коллекция заголовков с W3C trace context.
   */
  injectToHeaders(headers = {}, options = {}) {
    const carrier = {
      ...(headers || {})
    };
    propagation.inject(options.context || context.active(), carrier, TEXT_MAP_ADAPTER.setter);
    return carrier;
  }

  /**
   * Извлекает удалённый W3C trace context из transport-заголовков.
   *
   * Значения `Buffer` и массивы приводятся к строковым заголовкам перед передачей SDK.
   * При отсутствующем или неверном `traceparent` SDK возвращает базовый контекст.
   *
   * @param {OtelHeaders} [headers] Входные transport-заголовки.
   * @param {OtelPropagationOptions} [options] Базовый локальный контекст.
   * @returns {OtelContext} Результат извлечения из заголовков на основе переданного или активного контекста.
   */
  extractFromHeaders(headers = {}, options = {}) {
    const carrier = prepareCarrier(headers);
    return propagation.extract(options.context || context.active(), carrier, TEXT_MAP_ADAPTER.getter);
  }

  /**
   * Создаёт OpenTelemetry link из валидного context.
   *
   * Link связывает трассировки без отношения родитель—потомок, что удобно для
   * очередей, повторной обработки и запуска Temporal workflow.
   *
   * @param {OtelContext} linkContext Контекст связанной трассировки.
   * @param {OtelLinkOptions} [options] Атрибуты связи.
   * @returns {OtelLink|null} Связь либо `null`, если span context отсутствует или некорректен.
   */
  createLinkFromContext(linkContext, options = {}) {
    return buildLinkFromContext(linkContext, options.attributes);
  }

  /**
   * Строит связь со span в результате извлечения контекста из заголовков.
   *
   * @param {OtelHeaders} [headers] Заголовки удалённой операции.
   * @param {OtelLinkOptions} [options] Базовый context и атрибуты связи.
   * @returns {OtelLink|null} Связь с извлечённым или базовым span. Возвращает `null`, если в результате нет корректного span.
   */
  createLinkFromHeaders(headers = {}, options = {}) {
    return buildLinkFromHeaders({
      /**
       * Извлекает context одного набора заголовков с общими параметрами вызова.
       * @param {OtelHeaders} itemHeaders Заголовки одной связанной операции.
       * @returns {OtelContext} Извлечённый OpenTelemetry context.
       */
      extractFromHeaders: (itemHeaders) => this.extractFromHeaders(itemHeaders, options),
      headers,
      attributes: options.attributes
    });
  }

  /**
   * Создаёт список валидных links из нескольких наборов заголовков.
   *
   * Связи строятся для наборов, после извлечения которых в контексте есть корректный span.
   * Порядок соответствует входному массиву.
   *
   * @param {Array<OtelHeaders>} [headersList] Наборы transport-заголовков.
   * @param {OtelLinkOptions} [options] Базовый context и общие атрибуты связей.
   * @returns {Array<OtelLink>} Только валидные связи.
   */
  createLinksFromHeaders(headersList = [], options = {}) {
    return buildLinksFromHeaders({
      /**
       * Извлекает context очередного набора заголовков с общими параметрами вызова.
       * @param {OtelHeaders} itemHeaders Заголовки одной связанной операции.
       * @returns {OtelContext} Извлечённый OpenTelemetry context.
       */
      extractFromHeaders: (itemHeaders) => this.extractFromHeaders(itemHeaders, options),
      headersList,
      attributes: options.attributes
    });
  }

  /**
   * Выполняет функцию внутри нового активного span-а.
   *
   * Span всегда завершается через `finally`. Ошибка callback-а записывается в
   * span, устанавливает статус `ERROR` и повторно выбрасывается вызывающей
   * стороне. Результат callback-а возвращается без преобразования.
   *
   * @template TResult
   * @param {string} name Имя измеряемой операции.
   * @param {OtelSpanOptions} options Tracer, родитель, атрибуты, связи и назначение span-а.
   * @param {(span: OtelSpan) => TResult|PromiseLike<TResult>} handler Код измеряемой операции.
   * @returns {Promise<TResult>} Результат callback-а.
   */
  async withSpan(name, options = {}, handler) {
    const tracer = options.tracer || this.getTracer(options.tracerName, options.tracerVersion);
    /** @type {OtelSdkSpanOptions} */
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

    return tracer.startActiveSpan(name, spanOptions, parentContext, async (span) => {
      try {
        return await handler(span);
      } catch (error) {
        this.recordException(span, /** @type {OtelException} */ (error));
        throw error;
      } finally {
        span.end();
      }
    });
  }

  /**
   * Записывает исключение и ошибочный статус в span.
   *
   * @param {OtelSpan} span Span завершившейся с ошибкой операции.
   * @param {OtelException} error Исключение в формате OpenTelemetry.
   * @returns {void} Исключение и статус записываются непосредственно в span.
   */
  recordException(span, error) {
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: typeof error === 'string' ? error : error?.message || 'Span failed'
    });
  }

  /**
   * Устанавливает упрощённый статус span-а.
   *
   * Строка `error` без учёта регистра означает `ERROR`; любое другое значение
   * означает `OK`. Пустой span допускается для условно включённой трассировки.
   *
   * @param {OtelSpan|null|undefined} span Изменяемый span.
   * @param {OtelSpanStatusInput} status Статус NFJS.
   * @param {string} [message] Диагностическое сообщение для ошибочного статуса.
   * @returns {void} Статус изменяется непосредственно у переданного span-а.
   */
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

  /**
   * Один раз завершает provider и отключает context manager.
   *
   * Первая попытка ждёт отправки накопленных span по правилам SDK. Последующие вызовы завершаются сразу.
   *
   * @returns {Promise<void>} Завершается после остановки provider-а.
   * @throws {Error} Провайдер не удалось остановить.
   */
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

  /**
   * Передаёт внутреннее событие модульному логгеру.
   *
   * @param {OtelLogLevel} level Уровень сообщения.
   * @param {string} message Текст сообщения.
   * @param {OtelLogMeta} [meta] Структурированные диагностические поля.
   * @returns {void} Результат определяется внешним логгером и не используется модулем.
   * @private
   */
  _log(level, message, meta = undefined) {
    this.logger.log(level, message, meta);
  }

  /**
   * Преобразует символьное назначение span-а в значение `SpanKind`.
   *
   * Неизвестные строки считаются внутренними операциями. Числовые значения
   * передаются как есть для совместимости с прямым API OpenTelemetry.
   *
   * @param {OtelSpanKindInput} kind Исходное назначение span-а.
   * @returns {import('@opentelemetry/api').SpanKind} Нормализованное значение SDK.
   * @private
   */
  _normalizeSpanKind(kind) {
    if (typeof kind === 'number') {
      return /** @type {import('@opentelemetry/api').SpanKind} */ (kind);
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

}

export {
  OtelManager
};

/**
 * @typedef {import('./manager.js').OtelManager} OtelManager
 * @typedef {import('./models/tracing.js').OtelContext} OtelContext
 * @typedef {import('./models/tracing.js').OtelHeaders} OtelHeaders
 * @typedef {import('./models/tracing.js').OtelLink} OtelLink
 * @typedef {import('./models/tracing.js').OtelLinkOptions} OtelLinkOptions
 * @typedef {import('./models/tracing.js').OtelPropagationOptions} OtelPropagationOptions
 * @typedef {import('./models/tracing.js').OtelSpan} OtelSpan
 * @typedef {import('./models/tracing.js').OtelSpanOptions} OtelSpanOptions
 * @typedef {import('./models/tracing.js').OtelSpanStatusInput} OtelSpanStatusInput
 * @typedef {import('./models/tracing.js').OtelTraceMeta} OtelTraceMeta
 * @typedef {import('./models/tracing.js').OtelTracer} OtelTracer
 * @typedef {import('./models/tracing.js').OtelTracingIntegration} OtelTracingIntegration
 * @typedef {import('./models/tracing.js').OtelWithSpanConfig} OtelWithSpanConfig
 */

/** @type {OtelManager|null} */
let manager = null;

/**
 * Сохраняет инициализированный manager в package-local singleton.
 *
 * Функция предназначена для `nf-module.js`. Передача `null` очищает singleton
 * и используется тестами или повторной инициализацией процесса.
 *
 * @param {OtelManager|null} instance Экземпляр manager-а либо `null`.
 * @returns {void} Singleton обновляется внутри модуля без отдельного результата.
 */
function setOtelInternal(instance) {
  manager = instance || null;
}

/**
 * Возвращает готовый singleton или сообщает об ошибке порядка инициализации.
 *
 * @returns {OtelManager} Инициализированный manager.
 * @throws {Error} Если NFJS ещё не выполнил `@nfjs/otel.init`.
 */
function getManager() {
  if (!manager) {
    throw new Error('@nfjs/otel is not initialized');
  }
  return manager;
}

/**
 * Возвращает tracer из глобального provider-а модуля.
 *
 * @param {string} [name] Имя instrumentation scope.
 * @param {string} [version] Версия instrumentation scope.
 * @returns {OtelTracer} Tracer указанного scope.
 * @throws {Error} Если модуль не инициализирован.
 */
function getTracer(name, version) {
  return getManager().getTracer(name, version);
}

/**
 * Возвращает tracer и привязанные функции переноса контекста для интеграции.
 *
 * @param {string} [name] Имя instrumentation scope интеграции.
 * @param {string} [version] Версия instrumentation scope интеграции.
 * @returns {OtelTracingIntegration} Набор функций, безопасный для передачи как callbacks.
 * @throws {Error} Если модуль не инициализирован.
 */
function getTracingIntegration(name, version) {
  return getManager().getTracingIntegration(name, version);
}

/**
 * Создаёт span, жизненным циклом которого управляет вызывающая сторона.
 *
 * @param {string} name Имя операции.
 * @param {OtelSpanOptions} [options] Tracer, родитель, атрибуты, связи и назначение.
 * @returns {OtelSpan} Созданный span; вызывающая сторона должна вызвать `end()`.
 */
function startSpan(name, options = {}) {
  return getManager().startSpan(name, options);
}

/**
 * Выполняет callback внутри автоматически завершаемого активного span-а.
 *
 * Поддерживает короткую форму с именем span-а и объектную форму с tracer-ом и
 * расширенными параметрами. Ошибка callback-а записывается в span и повторно
 * выбрасывается.
 *
 * @template TResult
 * @param {string|OtelWithSpanConfig} config Имя span-а либо полная конфигурация.
 * @param {(span: OtelSpan) => TResult|PromiseLike<TResult>} handler Измеряемая операция.
 * @returns {Promise<TResult>} Результат операции.
 */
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

/**
 * Добавляет W3C trace context в копию transport-заголовков.
 *
 * @param {OtelHeaders} [headers] Исходные заголовки.
 * @param {OtelPropagationOptions} [options] Явный context-источник.
 * @returns {OtelHeaders} Новая коллекция заголовков.
 */
function injectTraceHeaders(headers = {}, options = {}) {
  return getManager().injectToHeaders(headers, options);
}

/**
 * Извлекает удалённый W3C trace context из transport-заголовков.
 *
 * @param {OtelHeaders} [headers] Входные заголовки.
 * @param {OtelPropagationOptions} [options] Базовый локальный context.
 * @returns {OtelContext} Контекст OpenTelemetry.
 */
function extractTraceContext(headers = {}, options = {}) {
  return getManager().extractFromHeaders(headers, options);
}

/**
 * Создаёт link на удалённую трассировку из transport-заголовков.
 *
 * @param {OtelHeaders} [headers] Заголовки связанной операции.
 * @param {OtelLinkOptions} [options] Базовый context и атрибуты связи.
 * @returns {OtelLink|null} Link либо `null` для отсутствующего/некорректного context.
 */
function createTraceLinkFromHeaders(headers = {}, options = {}) {
  return getManager().createLinkFromHeaders(headers, options);
}

/**
 * Возвращает идентификаторы активного span-а для структурированного лога.
 *
 * @param {OtelContext} [activeContext] Контекст для поиска span-а.
 * @returns {OtelTraceMeta} Trace metadata либо пустой объект.
 */
function getActiveTraceMeta(activeContext) {
  return getManager().getActiveTraceMeta(activeContext);
}

/**
 * Создаёт context, в котором указанный span является активным.
 *
 * @param {OtelSpan|null|undefined} span Добавляемый span.
 * @param {OtelContext} [baseContext] Базовый context.
 * @returns {OtelContext} Context со span-ом либо неизменённый базовый context.
 */
function createTraceContextWithSpan(span, baseContext) {
  return getManager().createContextWithSpan(span, baseContext);
}

/**
 * Выполняет callback внутри указанного trace context.
 *
 * @template TResult
 * @param {OtelContext|null|undefined} activeContext Контекст выполнения.
 * @param {() => TResult} handler Выполняемая функция.
 * @returns {TResult} Результат callback-а.
 */
function runWithTraceContext(activeContext, handler) {
  return getManager().runWithContext(activeContext, handler);
}

/**
 * Устанавливает упрощённый статус span-а.
 *
 * @param {OtelSpan|null|undefined} span Изменяемый span.
 * @param {OtelSpanStatusInput} status Статус NFJS.
 * @param {string} [message] Сообщение ошибочного статуса.
 * @returns {void} Статус изменяется непосредственно у переданного span-а.
 */
function setSpanStatus(span, status, message = undefined) {
  return getManager().setSpanStatus(span, status, message);
}

export {
  setOtelInternal,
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

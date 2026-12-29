import { isSpanContextValid, trace } from '@opentelemetry/api';

/**
 * @typedef {import('./models/tracing.js').OtelAttributes} OtelAttributes
 * @typedef {import('./models/tracing.js').OtelBuildLinkOptions} OtelBuildLinkOptions
 * @typedef {import('./models/tracing.js').OtelBuildLinksOptions} OtelBuildLinksOptions
 * @typedef {import('./models/tracing.js').OtelContext} OtelContext
 * @typedef {import('./models/tracing.js').OtelHeaders} OtelHeaders
 * @typedef {import('./models/tracing.js').OtelLink} OtelLink
 * @typedef {import('./models/tracing.js').OtelTextCarrier} OtelTextCarrier
 */

/**
 * Преобразует transport-заголовки в строковый carrier OpenTelemetry.
 *
 * Значения `null` и `undefined` пропускаются. `Buffer` декодируется как UTF-8,
 * у массива используется первое значение, отличное от `null` и `undefined`, остальные примитивы
 * приводятся к строке. Исходный объект и его массивы не изменяются.
 *
 * @param {OtelHeaders} [headers] Заголовки HTTP, Kafka или другого транспорта.
 * @returns {OtelTextCarrier} Новый carrier только со строковыми значениями.
 */
function prepareCarrier(headers = {}) {
  /** @type {OtelTextCarrier} */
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

/**
 * Создаёт OpenTelemetry link из валидного span context.
 *
 * Пустой context и context с некорректными trace/span identifiers дают `null`.
 * Атрибуты добавляются только когда вызывающая сторона явно их передала.
 *
 * @param {OtelContext} linkContext Контекст связанной операции.
 * @param {OtelAttributes} [attributes] Атрибуты связи.
 * @returns {OtelLink|null} Link либо `null` для некорректного context.
 */
function buildLinkFromContext(linkContext, attributes = undefined) {
  const spanContext = trace.getSpanContext(linkContext);
  if (!spanContext || !isSpanContextValid(spanContext)) {
    return null;
  }

  return attributes
    ? { context: spanContext, attributes }
    : { context: spanContext };
}

/**
 * Извлекает context из заголовков и строит одну связь трассировок.
 *
 * @param {OtelBuildLinkOptions} options Функция извлечения, заголовки и атрибуты.
 * @returns {OtelLink|null} Связь со span из извлечённого контекста или `null` при отсутствии корректного span.
 */
function buildLinkFromHeaders({ extractFromHeaders, headers = {}, attributes = undefined }) {
  const extracted = extractFromHeaders(headers);
  return buildLinkFromContext(extracted, attributes);
}

/**
 * Строит links для всех наборов заголовков с валидным trace context.
 *
 * Результаты `null` удаляются, порядок валидных связей сохраняется.
 *
 * @param {OtelBuildLinksOptions} options Функция извлечения, список заголовков и атрибуты.
 * @returns {Array<OtelLink>} Валидные связи трассировок.
 */
function buildLinksFromHeaders({ extractFromHeaders, headersList = [], attributes = undefined }) {
  return (headersList || [])
    .map((headers) => buildLinkFromHeaders({ extractFromHeaders, headers, attributes }))
    .filter((link) => link !== null);
}

export {
  prepareCarrier,
  buildLinkFromContext,
  buildLinkFromHeaders,
  buildLinksFromHeaders
};

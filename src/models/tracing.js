/**
 * Активный или извлечённый контекст OpenTelemetry.
 *
 * @typedef {import('@opentelemetry/api').Context} OtelContext
 */

/**
 * Tracer OpenTelemetry, создающий span-ы одного instrumentation scope.
 *
 * @typedef {import('@opentelemetry/api').Tracer} OtelTracer
 */

/**
 * Span OpenTelemetry, представляющий одну измеряемую операцию.
 *
 * @typedef {import('@opentelemetry/api').Span} OtelSpan
 */

/**
 * Набор атрибутов span-а или связи между трассировками.
 *
 * @typedef {import('@opentelemetry/api').Attributes} OtelAttributes
 */

/**
 * Связь создаваемого span-а с другим trace/span context.
 *
 * @typedef {import('@opentelemetry/api').Link} OtelLink
 */

/**
 * Исключение в формате, поддерживаемом `Span.recordException`.
 *
 * @typedef {import('@opentelemetry/api').Exception} OtelException
 */

/**
 * Provider трассировок для Node.js.
 *
 * @typedef {import('@opentelemetry/sdk-trace').TracerProvider} OtelNodeTracerProvider
 */

/**
 * Менеджер асинхронного контекста на основе `AsyncLocalStorage`.
 *
 * @typedef {import('@opentelemetry/context-async-hooks').AsyncLocalStorageContextManager} OtelContextManager
 */

/**
 * Поддерживаемое символьное имя назначения span-а.
 *
 * @typedef {'internal'|'server'|'client'|'producer'|'consumer'} OtelSpanKindName
 */

/**
 * Назначение span-а в удобном для конфигурации формате.
 *
 * Число передаётся в SDK напрямую. Строка нормализуется без учёта регистра;
 * неизвестная строка трактуется как `internal`.
 *
 * @typedef {OtelSpanKindName|number|(string & {})} OtelSpanKindInput
 */

/**
 * Параметры создания обычного или активного span-а.
 *
 * `tracer` имеет приоритет над `tracerName` и `tracerVersion`. Если
 * `parentContext` отсутствует, родителем становится текущий активный контекст.
 *
 * @typedef {object} OtelSpanOptions
 * @property {OtelTracer} [tracer] Готовый tracer вызывающего модуля.
 * @property {string} [tracerName] Имя tracer-а для ленивого получения.
 * @property {string} [tracerVersion] Версия tracer-а для ленивого получения.
 * @property {OtelSpanKindInput} [kind] Назначение операции.
 * @property {OtelAttributes} [attributes] Начальные атрибуты span-а.
 * @property {Array<OtelLink>} [links] Связи с другими трассировками.
 * @property {OtelContext} [parentContext] Явный родительский контекст.
 */

/**
 * Объектная форма вызова runtime-функции `withSpan`.
 *
 * @typedef {object} OtelWithSpanConfig
 * @property {string} name Имя создаваемого span-а.
 * @property {OtelSpanOptions} [options] Параметры span. Экземпляр tracer для этого вызова указывается в верхнем поле `tracer`.
 * @property {OtelTracer} [tracer] Готовый tracer. По умолчанию определяется через `options.tracerName` и `options.tracerVersion`.
 */

/**
 * Статус, принимаемый упрощённым NFJS API.
 *
 * Строка `error` без учёта регистра устанавливает `ERROR`; остальные значения
 * устанавливают `OK`. Числовые значения сохранены для совместимости вызовов.
 *
 * @typedef {'error'|'ok'|string|number} OtelSpanStatusInput
 */

/**
 * Примитивное значение входного transport-заголовка.
 *
 * @typedef {string|number|boolean|Buffer|null|undefined} OtelHeaderPrimitive
 */

/**
 * Значение входного transport-заголовка до нормализации.
 *
 * @typedef {OtelHeaderPrimitive|Array<OtelHeaderPrimitive>} OtelHeaderValue
 */

/**
 * Заголовки HTTP, Kafka или другого транспорта.
 *
 * @typedef {Record<string, OtelHeaderValue>} OtelHeaders
 */

/**
 * Строковый carrier, совместимый с W3C propagator OpenTelemetry.
 *
 * @typedef {Record<string, string>} OtelTextCarrier
 */

/**
 * Настройки внедрения или извлечения trace context.
 *
 * @typedef {object} OtelPropagationOptions
 * @property {OtelContext} [context] Контекст-источник для inject или базовый контекст для extract.
 */

/**
 * Настройки построения связи с удалённой трассировкой.
 *
 * @typedef {OtelPropagationOptions & {attributes?: OtelAttributes}} OtelLinkOptions
 */

/**
 * Функция извлечения OpenTelemetry context из transport-заголовков.
 *
 * @callback OtelContextExtractor
 * @param {OtelHeaders} headers Входные заголовки.
 * @returns {OtelContext} Извлечённый context.
 */

/**
 * Зависимости чистой функции построения одного link из заголовков.
 *
 * @typedef {object} OtelBuildLinkOptions
 * @property {OtelContextExtractor} extractFromHeaders Функция извлечения context.
 * @property {OtelHeaders} [headers] Заголовки связанной операции.
 * @property {OtelAttributes} [attributes] Атрибуты создаваемой связи.
 */

/**
 * Зависимости чистой функции построения нескольких links из заголовков.
 *
 * @typedef {object} OtelBuildLinksOptions
 * @property {OtelContextExtractor} extractFromHeaders Функция извлечения context.
 * @property {Array<OtelHeaders>} [headersList] Наборы заголовков связанных операций.
 * @property {OtelAttributes} [attributes] Общие атрибуты создаваемых связей.
 */

/**
 * Идентификаторы активного span-а для добавления в структурированный лог.
 *
 * Пустой объект означает, что в переданном контексте нет активного span-а.
 * Имена полей соответствуют формату логов NFJS.
 *
 * @typedef {object} OtelTraceMeta
 * @property {string} [trace_id] Шестнадцатеричный идентификатор трассировки.
 * @property {string} [span_id] Шестнадцатеричный идентификатор span-а.
 * @property {string} [trace_flags] Числовые trace flags в строковом представлении.
 */

/**
 * Адаптер чтения и записи строкового carrier-а для OpenTelemetry propagation API.
 *
 * @typedef {object} OtelTextMapAdapter
 * @property {import('@opentelemetry/api').TextMapSetter<OtelHeaders>} setter Записывает W3C-заголовок в transport carrier.
 * @property {import('@opentelemetry/api').TextMapGetter<OtelTextCarrier>} getter Читает заголовки без учёта регистра ключа.
 */

/**
 * Набор привязанных функций для инфраструктурной интеграции.
 *
 * Функции сохраняют экземпляр manager-а, поэтому их можно передавать SDK как
 * callbacks без ручного `bind`.
 *
 * @typedef {object} OtelTracingIntegration
 * @property {OtelTracer} tracer Tracer указанного instrumentation scope.
 * @property {(headers?: OtelHeaders, options?: OtelPropagationOptions) => OtelHeaders} injectTraceHeaders
 * Внедряет активный trace context в копию заголовков.
 * @property {(headers?: OtelHeaders, options?: OtelPropagationOptions) => OtelContext} extractTraceContext
 * Извлекает удалённый trace context из заголовков.
 * @property {(headers?: OtelHeaders, options?: OtelLinkOptions) => OtelLink|null} createTraceLinkFromHeaders
 * Создаёт link из заголовков либо возвращает `null` для некорректного context.
 * @property {<TResult>(activeContext: OtelContext|null|undefined, handler: () => TResult) => TResult} runWithTraceContext
 * Выполняет функцию внутри переданного контекста и возвращает её результат.
 */

export {};

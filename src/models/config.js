/**
 * Уровень сообщения, передаваемый в инфраструктурный логгер NFJS.
 *
 * Модуль использует стандартные уровни `debug`, `info`, `warn` и `error`,
 * однако контракт оставляет строку расширяемой для пользовательских логгеров.
 *
 * @typedef {string} OtelLogLevel
 */

/**
 * Дополнительные структурированные поля журнального события.
 *
 * Значения передаются логгеру без форматирования. В этот объект можно помещать
 * идентификаторы сервиса, адрес экспортёра, ошибку и другую диагностическую
 * информацию, не содержащую основной текст сообщения.
 *
 * @typedef {Record<string, unknown>} OtelLogMeta
 */

/**
 * Минимальный контракт логгера, необходимый модулю `@nfjs/otel`.
 *
 * @typedef {object} OtelLogger
 * @property {(level: OtelLogLevel, message: string, meta?: OtelLogMeta) => unknown} log
 * Записывает сообщение с уровнем и необязательными структурированными полями.
 */

/**
 * Настройки пакетной отправки span-ов в OTLP-экспортёр.
 *
 * Поля напрямую передаются в `BatchSpanProcessor`. Пропущенные значения
 * заменяются стандартными значениями OpenTelemetry SDK.
 *
 * @typedef {object} OtelBatchConfig
 * @property {number} [maxQueueSize] Максимальное число ожидающих span-ов.
 * @property {number} [scheduledDelayMillis] Интервал фоновой отправки в миллисекундах.
 * @property {number} [exportTimeoutMillis] Предельное время одной отправки в миллисекундах.
 * @property {number} [maxExportBatchSize] Максимальное число span-ов в одной партии.
 */

/**
 * Конфигурация HTTP OTLP-экспортёра трассировок.
 *
 * Текущая реализация поддерживает HTTP OTLP и пакетный процессор. Поля `type`
 * и `processor` фиксируют это решение в конфигурации и предназначены для явной
 * самодокументации; выбор другой реализации ими пока не выполняется.
 *
 * @typedef {object} OtelExporterConfig
 * @property {boolean} [enabled=true] Включает отправку трасс во внешний коллектор.
 * @property {'otlp-http'} [type='otlp-http'] Тип используемого экспортёра.
 * @property {string} [url] Полный URL OTLP HTTP endpoint, например `/v1/traces`.
 * @property {Record<string, string>} [headers] HTTP-заголовки, добавляемые к запросам экспортёра.
 * @property {'batch'} [processor='batch'] Тип процессора span-ов.
 * @property {OtelBatchConfig} [batch] Настройки пакетного процессора.
 */

/**
 * Конфигурация инфраструктурного модуля `@nfjs/otel`.
 *
 * Объект описывает только уже загруженный модуль. Его загрузкой управляет
 * `@nfjs/core.modules.disabled`, поэтому отдельного lifecycle-флага здесь нет.
 *
 * @typedef {object} OtelConfig
 * @property {string} [serviceName='nfjs-app'] Имя сервиса в resource attributes.
 * @property {string} [serviceVersion='1.0.0'] Версия сервиса в resource attributes.
 * @property {string} [defaultTracerName] Имя instrumentation scope по умолчанию.
 * @property {string} [defaultTracerVersion] Версия instrumentation scope по умолчанию.
 * @property {'w3c'} [propagator='w3c'] Формат распространения trace context; текущая реализация использует W3C.
 * @property {OtelExporterConfig} [exporter] Настройки внешней отправки трасс.
 */

/**
 * Зависимости конструктора {@link import('../manager.js').OtelManager}.
 *
 * @typedef {object} OtelManagerOptions
 * @property {OtelConfig} [config] Конфигурация модуля.
 * @property {OtelLogger} logger Логгер NFJS для событий инициализации и остановки.
 */

/**
 * Журнальное событие, проходящее через глобальный interceptor `@nfjs/logger`.
 *
 * @typedef {object} OtelLogEvent
 * @property {OtelLogMeta} [meta] Исходные структурированные поля события.
 */

/**
 * Частичное изменение журнального события, возвращаемое interceptor-ом.
 *
 * @typedef {object} OtelLogEventPatch
 * @property {OtelLogMeta} meta Поля исходного события вместе с активными trace/span identifiers.
 */

/**
 * Метаданные порядка загрузки NFJS-модуля.
 *
 * @typedef {object} OtelModuleMeta
 * @property {{after: Array<string>}} require Модули, которые должны инициализироваться раньше `@nfjs/otel`.
 */

/**
 * Глобальный interceptor логгера, добавляющий trace metadata.
 *
 * @typedef {object} OtelLoggerInterceptor
 * @property {string} name Уникальное имя interceptor-а.
 * @property {(event: OtelLogEvent) => OtelLogEventPatch} beforeWrite Обогащает событие перед записью backend-ом.
 */

export {};

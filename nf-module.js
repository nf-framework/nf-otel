import { config } from '@nfjs/core';
import { getLogger, addGlobalLoggerInterceptor } from '@nfjs/logger';
import { OtelManager } from './src/manager.js';
import { setOtelInternal } from './src/runtime.js';

/**
 * @typedef {import('./src/models/config.js').OtelConfig} OtelConfig
 * @typedef {import('./src/models/config.js').OtelLogEvent} OtelLogEvent
 * @typedef {import('./src/models/config.js').OtelLogEventPatch} OtelLogEventPatch
 * @typedef {import('./src/models/config.js').OtelLogger} OtelLogger
 * @typedef {import('./src/models/config.js').OtelLoggerInterceptor} OtelLoggerInterceptor
 * @typedef {import('./src/models/config.js').OtelModuleMeta} OtelModuleMeta
 */

/**
 * Указывает NFJS загрузить логгер до модуля трассировки.
 *
 * `init` сразу получает scoped logger и регистрирует глобальный logger
 * interceptor, поэтому эта зависимость определяет корректный порядок запуска.
 *
 * @type {OtelModuleMeta}
 */
const meta = {
  require: {
    after: ['@nfjs/logger']
  }
};

/**
 * Инициализирует singleton `@nfjs/otel` и обогащение структурированных логов.
 *
 * Функция читает конфигурацию NFJS, создаёт manager, дожидается регистрации
 * provider-а и только затем публикует singleton. Глобальный interceptor
 * добавляет `trace_id`, `span_id` и `trace_flags` активного span-а к metadata
 * каждого последующего журнального события.
 *
 * @returns {Promise<void>} Завершается после готовности tracing API.
 */
async function init() {
  /** @type {OtelConfig} */
  const moduleConfig = config?.['@nfjs/otel'] || {};
  /** @type {OtelLogger} */
  const logger = getLogger('otel');

  const instance = new OtelManager({
    config: moduleConfig,
    logger
  });
  await instance.init();
  setOtelInternal(instance);

  /** @type {OtelLoggerInterceptor} */
  const traceContextInterceptor = {
    name: 'otel-trace-context',
    /**
     * Добавляет metadata активного span-а, сохраняя исходные поля события.
     *
     * @param {OtelLogEvent} logEvent Исходное журнальное событие.
     * @returns {OtelLogEventPatch} Частичное обновление события.
     */
    beforeWrite(logEvent) {
      return {
        meta: {
          ...logEvent.meta,
          ...instance.getActiveTraceMeta()
        }
      };
    }
  };
  addGlobalLoggerInterceptor(traceContextInterceptor);
}

export {
  meta,
  init
};

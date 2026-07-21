# @nfjs/otel

OpenTelemetry infrastructure module for nfjs.

## RU

Модуль добавляет единый OTel-слой для приложения:
- инициализация provider/exporter;
- singleton API `getTracer(name)` для direct-import.

### Конфиг (`config.json`)

```json
{
  "@nfjs/otel": {
    "serviceName": "nfjs-demo",
    "serviceVersion": "1.0.0",
    "defaultTracerName": "nfjs-demo",
    "propagator": "w3c",
    "exporter": {
      "enabled": true,
      "type": "otlp-http",
      "url": "http://localhost:4318/v1/traces",
      "processor": "batch"
    }
  }
}
```

Чтобы отключить модуль целиком, добавьте `@nfjs/otel` в список
`@nfjs/core.modules.disabled`.

`exporter.enabled=false` оставляет OTel включенным (span/context работают), но отключает отправку трасс наружу.

### Использование

```js
import { withSpan } from '@nfjs/otel';

await withSpan('project.main.operation', {
  tracerName: 'project.main',
  kind: 'internal',
  attributes: { 'project.operation': 'example' }
}, async (span) => {
  await doWork(span);
});
```

`withSpan` активирует span на время callback-а, возвращает его результат,
фиксирует выброшенное исключение, устанавливает статус `ERROR` и всегда завершает
span. Для операций с внешним жизненным циклом используются `startSpan` и явный
`span.end()`.

### Публичный API

- `getTracer(name, version)` — возвращает tracer instrumentation scope;
- `getTracingIntegration(name, version)` — создаёт привязанный facade для Kafka,
  Temporal и других инфраструктурных интеграций;
- `startSpan(name, options)` и `withSpan(name, options, handler)` — создают span;
- `injectTraceHeaders` и `extractTraceContext` — переносят W3C trace context через
  transport-заголовки;
- `createTraceLinkFromHeaders` — создаёт link без отношения родитель—потомок;
- `createTraceContextWithSpan` и `runWithTraceContext` — управляют активным context;
- `getActiveTraceMeta` — возвращает `trace_id`, `span_id` и `trace_flags` для логов;
- `setSpanStatus` — нормализует строковый или числовой статус span-а.

### Модели для language services

Переиспользуемые JSDoc-модели вынесены в отдельный package export
`@nfjs/otel/models`. Файлы моделей не содержат runtime-значений и безопасны для
type-only import в VSCode и Zed:

```js
/** @typedef {import('@nfjs/otel/models').OtelSpanOptions} OtelSpanOptions */
/** @typedef {import('@nfjs/otel/models').OtelTracingIntegration} OtelTracingIntegration */
```

## EN

This module provides a unified OpenTelemetry layer for nfjs:
- provider/exporter initialization;
- singleton API `getTracer(name)` for direct imports.

### Config (`config.json`)

```json
{
  "@nfjs/otel": {
    "serviceName": "nfjs-demo",
    "serviceVersion": "1.0.0",
    "defaultTracerName": "nfjs-demo",
    "propagator": "w3c",
    "exporter": {
      "enabled": true,
      "type": "otlp-http",
      "url": "http://localhost:4318/v1/traces",
      "processor": "batch"
    }
  }
}
```

To disable the module completely, add `@nfjs/otel` to
`@nfjs/core.modules.disabled`.

`exporter.enabled=false` keeps OTel enabled (span/context still work) but disables trace export.

### Usage

```js
import { getTracer } from '@nfjs/otel';

const tracer = getTracer('project.main');

tracer.startActiveSpan('project.main.operation', async (span) => {
  try {
    await doWork();
  } finally {
    span.end();
  }
});
```

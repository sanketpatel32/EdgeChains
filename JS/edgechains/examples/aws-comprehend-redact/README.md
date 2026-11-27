# aws-comprehend-redact

Redact PII from prompts with [Amazon Comprehend](https://aws.amazon.com/comprehend/) before sending them to an LLM, using the `AwsComprehend` utility from `@arakoodev/edgechains.js/ai`.

## Setup

```bash
npm install
```

Configure AWS credentials for the default provider chain:

```bash
export AWS_REGION=us-east-1
export AWS_ACCESS_KEY_ID=...
export AWS_SECRET_ACCESS_KEY=...
```

## Run

```bash
npm start
```

Expected output: detected PII entities with offsets, the redacted prompt (`[NAME]`, `[EMAIL]`, `[PHONE]` placeholders), and a chained redaction of an upstream `Promise<string>`.

## API

```ts
const comprehend = new AwsComprehend({ region: "us-east-1" });
await comprehend.detectPii(text);          // -> PiiEntity[]
await comprehend.redact(text);             // -> "[NAME] lives in [LOCATION]"
await comprehend.redact(text, {
    placeholder: "[REDACTED]",             // or a function (entity) => string
    entityTypes: ["NAME", "EMAIL"],        // restrict types
    languageCode: "en",
});
await comprehend.redact(promiseOfText);    // chains with Promise<string> endpoints
```

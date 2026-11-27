/**
 * AWS Comprehend PII redaction utility.
 *
 * Detects personally identifiable information with Amazon Comprehend
 * (`DetectPiiEntities`) and produces a redacted string. The input and output
 * are `Promise`-friendly so the utility can be chained with other Endpoint
 * classes, e.g. `comprehend.redact(openAI.chat({ prompt }))`.
 *
 * The AWS SDK is loaded lazily — only when the default client is constructed —
 * so the class can be unit-tested and tree-shaken without the SDK payload.
 *
 * Requires AWS credentials resolvable by the SDK default provider chain
 * (environment variables, shared config, IAM role, ...).
 */
import type {
  ComprehendClient,
  DetectPiiEntitiesCommand,
  LanguageCode,
  PiiEntity,
  PiiEntityType,
} from "@aws-sdk/client-comprehend";

/** Minimal client surface this class depends on; injectable for tests. */
export interface ComprehendClientLike {
  send(command: unknown): Promise<{ Entities?: PiiEntity[] }>;
}

export interface AwsComprehendOptions {
  /** AWS region, e.g. "us-east-1". Defaults to AWS_REGION / AWS_DEFAULT_REGION. */
  region?: string;
  /** Override credentials; otherwise the AWS SDK default chain is used. */
  credentials?: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken?: string;
  };
  /** Prebuilt client (mainly for tests / custom endpoints). */
  client?: ComprehendClientLike;
}

export interface RedactPiiOptions {
  /** Language of the text. Defaults to English. */
  languageCode?: LanguageCode;
  /**
   * Replacement for each detected entity.
   * - a plain string (e.g. "[REDACTED]") replaces every entity with it
   * - "type" (default) replaces each entity with `[<TYPE>]`, e.g. `[NAME]`
   * - a function maps the entity to a replacement string
   */
  placeholder?: string | ((entity: PiiEntity) => string);
  /** Restrict redaction to these entity types; omit to redact all types. */
  entityTypes?: PiiEntityType[];
}

export interface DetectPiiOptions {
  languageCode?: LanguageCode;
  entityTypes?: PiiEntityType[];
}

type MaybePromise<T> = T | Promise<T>;
type DetectPiiEntitiesCommandCtor = new (input: {
  Text: string;
  LanguageCode: LanguageCode;
}) => DetectPiiEntitiesCommand;

export class AwsComprehend {
  private client: ComprehendClientLike;
  private DetectPiiEntitiesCommand?: DetectPiiEntitiesCommandCtor;

  constructor(options: AwsComprehendOptions = {}) {
    if (options.client) {
      this.client = options.client;
    } else {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const sdk =
        require("@aws-sdk/client-comprehend") as typeof import("@aws-sdk/client-comprehend");
      this.client = new sdk.ComprehendClient({
        region:
          options.region ??
          process.env.AWS_REGION ??
          process.env.AWS_DEFAULT_REGION ??
          "us-east-1",
        credentials: options.credentials,
      }) as ComprehendClient;
      this.DetectPiiEntitiesCommand = sdk.DetectPiiEntitiesCommand;
    }
  }

  /**
   * Detect PII entities in `input`. `input` may be a string or a promise
   * resolving to one, so this can be chained behind any endpoint that
   * returns `Promise<string>`.
   */
  async detectPii(
    input: MaybePromise<string>,
    options: DetectPiiOptions = {},
  ): Promise<PiiEntity[]> {
    const text = await input;
    if (typeof text !== "string" || text.length === 0) {
      return [];
    }
    const languageCode = options.languageCode ?? ("en" as LanguageCode);
    const command = this.DetectPiiEntitiesCommand
      ? new this.DetectPiiEntitiesCommand({
          Text: text,
          LanguageCode: languageCode,
        })
      : { Text: text, LanguageCode: languageCode };
    const { Entities } = await this.client.send(command);
    const entities = Entities ?? [];
    if (options.entityTypes?.length) {
      const allowed = new Set(options.entityTypes);
      return entities.filter((e) => e.Type != null && allowed.has(e.Type));
    }
    return entities;
  }

  /**
   * Return `input` with every detected PII entity replaced by a placeholder.
   * Accepts and returns `Promise<string>`-compatible values so it chains
   * with other Endpoint classes.
   */
  async redact(
    input: MaybePromise<string>,
    options: RedactPiiOptions = {},
  ): Promise<string> {
    const text = await input;
    if (typeof text !== "string" || text.length === 0) {
      return text ?? "";
    }
    const entities = await this.detectPii(text, options);
    return AwsComprehend.applyRedactions(
      text,
      entities,
      options.placeholder ?? "type",
    );
  }

  /** Replace entity spans in `text`, from last to first so offsets stay valid. */
  static applyRedactions(
    text: string,
    entities: PiiEntity[],
    placeholder: RedactPiiOptions["placeholder"],
  ): string {
    const sorted = entities
      .filter((e) => e.BeginOffset != null && e.EndOffset != null)
      .sort((a, b) => (b.BeginOffset ?? 0) - (a.BeginOffset ?? 0));
    let result = text;
    for (const entity of sorted) {
      const begin = entity.BeginOffset ?? 0;
      const end = entity.EndOffset ?? begin;
      const replacement =
        typeof placeholder === "function"
          ? placeholder(entity)
          : placeholder && placeholder !== "type"
            ? placeholder
            : `[${entity.Type ?? "PII"}]`;
      result = result.slice(0, begin) + replacement + result.slice(end);
    }
    return result;
  }
}

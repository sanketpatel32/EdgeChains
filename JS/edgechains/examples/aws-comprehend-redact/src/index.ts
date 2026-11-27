/**
 * Example: redact PII from user prompts with AWS Comprehend before they
 * reach an LLM endpoint.
 *
 * AWS credentials must be resolvable by the default provider chain
 * (AWS_REGION + AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY, shared config,
 * or an IAM role).
 */
import { AwsComprehend } from "@arakoodev/edgechains.js/ai";

const comprehend = new AwsComprehend({ region: process.env.AWS_REGION ?? "us-east-1" });

const rawPrompt =
    "My name is John Smith, my email is john.smith@example.com and my phone number is 555-123-4567. Can you summarize my order history?";

async function main() {
    const entities = await comprehend.detectPii(rawPrompt);
    console.log("Detected PII entities:");
    for (const e of entities) {
        console.log(`  - ${e.Type} @ ${e.BeginOffset}-${e.EndOffset} (score ${e.Score?.toFixed(2)})`);
    }

    const safePrompt = await comprehend.redact(rawPrompt);
    console.log("\nRedacted prompt (safe to send to an LLM):");
    console.log(`  ${safePrompt}`);

    // The utility chains directly behind anything that returns Promise<string>,
    // e.g. an endpoint whose output may itself contain PII:
    const upstreamOutput = Promise.resolve("Contact me at alice@corp.example");
    console.log("\nChained redaction:");
    console.log(`  ${await comprehend.redact(upstreamOutput)}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});

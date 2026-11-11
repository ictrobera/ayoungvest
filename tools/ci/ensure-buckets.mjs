// Creates the two storage buckets (idempotent) and allows anonymous read on the public one only,
// like `storage-init` in docker-compose.yml. For CI jobs that run inside a container without the
// Docker CLI (the e2e job, D-319). Waits for the S3 server first. Uses the API's own AWS SDK.
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const env = process.env;
const endpoint = env.S3_ENDPOINT;
const buckets = [env.S3_BUCKET_PUBLIC, env.S3_BUCKET_PRIVATE];
if (!endpoint || buckets.some((b) => !b)) {
  console.error('S3_ENDPOINT, S3_BUCKET_PUBLIC and S3_BUCKET_PRIVATE are required');
  process.exit(1);
}

for (let i = 0; ; i++) {
  try {
    if ((await fetch(`${endpoint}/health`)).ok) break;
  } catch {
    // not up yet
  }
  if (i >= 60) {
    console.error(`S3 server at ${endpoint} not healthy after 60 s`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const s3 = new S3Client({
  endpoint,
  region: env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
});
for (const Bucket of buckets) {
  try {
    await s3.send(new HeadBucketCommand({ Bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket }));
  }
}
const publicBucket = env.S3_BUCKET_PUBLIC;
await s3.send(
  new PutBucketPolicyCommand({
    Bucket: publicBucket,
    Policy: JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${publicBucket}/*`],
        },
      ],
    }),
  }),
);
console.log(`buckets ready: ${buckets.join(', ')}`);

const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");

async function pull() {
  const repoPath = path.join(process.cwd(), ".git");

  try {
    let continuationToken = undefined;
    let pulledCount = 0;

    do {
      const data = await s3
        .listObjectsV2({
          Bucket: S3_BUCKET,
          Prefix: "commits/",
          ContinuationToken: continuationToken,
        })
        .promise();

      const objects = data.Contents || [];
      for (const object of objects) {
        const key = object.Key;
        if (!key || key.endsWith("/")) {
          continue;
        }

        const targetPath = path.join(repoPath, key);
        await fs.mkdir(path.dirname(targetPath), { recursive: true });

        const fileContent = await s3
          .getObject({
            Bucket: S3_BUCKET,
            Key: key,
          })
          .promise();

        await fs.writeFile(targetPath, fileContent.Body);
        pulledCount++;
      }

      continuationToken = data.IsTruncated ? data.NextContinuationToken : undefined;
    } while (continuationToken);

    console.log(`Pulled all commits from S3 (${pulledCount} file(s) synced)`);
  } catch (err) {
    console.error("Error pulling commits:", err.message || err);
  }
}

module.exports = { pull };

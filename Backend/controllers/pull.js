const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");
const { readRepoConfig } = require("./remote");

async function pull() {
  const cwd = process.cwd();
  const repoPath = path.join(cwd, ".git");

  try {
    const repoConfig = await readRepoConfig(cwd);
    const scopedPrefix = repoConfig.repoId
      ? `repos/${repoConfig.repoId}/commits/`
      : "commits/";

    async function pullFromPrefix(prefix) {
      let continuationToken = undefined;
      let count = 0;

      do {
        const data = await s3
          .listObjectsV2({
            Bucket: S3_BUCKET,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          })
          .promise();

        for (const object of data.Contents || []) {
          const key = object.Key;
          if (!key || key.endsWith("/")) continue;

          const relInsideCommits = key.slice(prefix.length);
          const targetPath = path.join(repoPath, "commits", relInsideCommits);
          await fs.mkdir(path.dirname(targetPath), { recursive: true });

          const fileContent = await s3
            .getObject({ Bucket: S3_BUCKET, Key: key })
            .promise();

          await fs.writeFile(targetPath, fileContent.Body);
          count++;
        }

        continuationToken = data.IsTruncated ? data.NextContinuationToken : undefined;
      } while (continuationToken);

      return count;
    }

    let pulledCount = await pullFromPrefix(scopedPrefix);
    if (pulledCount === 0 && scopedPrefix !== "commits/") {
      pulledCount = await pullFromPrefix("commits/");
    }

    console.log(`Pulled commits from S3 (${pulledCount} file(s) synced)`);
  } catch (err) {
    console.error("Error pulling commits:", err.message || err);
  }
}

module.exports = { pull };

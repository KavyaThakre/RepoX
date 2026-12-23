const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");

async function walkFiles(dirPath, baseDir = dirPath, list = []) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkFiles(fullPath, baseDir, list);
    } else {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, "/");
      list.push({ fullPath, relPath });
    }
  }
  return list;
}

async function push() {
  const repoPath = path.join(process.cwd(), ".git");
  const commitsPath = path.join(repoPath, "commits");

  try {
    try {
      await fs.access(commitsPath);
    } catch {
      console.error("No commits directory found. Initialize and commit first.");
      return;
    }

    const commitDirs = await fs.readdir(commitsPath);
    let uploadedCount = 0;

    for (const commitDir of commitDirs) {
      const commitPath = path.join(commitsPath, commitDir);
      const stats = await fs.stat(commitPath);

      if (!stats.isDirectory()) {
        continue;
      }

      const files = await walkFiles(commitPath);
      for (const { fullPath, relPath } of files) {
        const fileContent = await fs.readFile(fullPath);
        const params = {
          Bucket: S3_BUCKET,
          Key: `commits/${commitDir}/${relPath}`,
          Body: fileContent,
        };
        await s3.upload(params).promise();
        uploadedCount++;
      }
    }

    console.log(`All commits pushed to S3 (${uploadedCount} file(s) uploaded)`);
  } catch (err) {
    console.error("Error pushing commits:", err.message || err);
  }
}

module.exports = { push };

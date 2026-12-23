const fs = require("fs").promises;
const path = require("path");

async function init() {
  const repoPath = path.resolve(process.cwd(), ".git");
  const commitPath = path.join(repoPath, "commits");
  const stagingPath = path.join(repoPath, "staging");
  const configPath = path.join(commitPath, "config.json");

  try {
    let alreadyExists = false;
    try {
      await fs.access(configPath);
      alreadyExists = true;
    } catch {
      alreadyExists = false;
    }

    await fs.mkdir(repoPath, { recursive: true });
    await fs.mkdir(commitPath, { recursive: true });
    await fs.mkdir(stagingPath, { recursive: true });

    if (!alreadyExists) {
      await fs.writeFile(
        configPath,
        JSON.stringify({ bucket: process.env.S3_BUCKET || "s3" }, null, 2)
      );
      console.log(`Initialized empty RepoX repository in ${repoPath}`);
    } else {
      console.log(`Reinitialized existing RepoX repository in ${repoPath}`);
    }
  } catch (err) {
    console.error("Error initialising repo:", err.message || err);
  }
}

module.exports = { init };

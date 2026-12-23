const fs = require("fs").promises;
const path = require("path");
const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const Repository = require("../models/repoModel");
const User = require("../models/userModel");
const Issue = require("../models/issueModel");
const { readCommitMetadata, listCommitFiles } = require("./log");
const { buildZipBuffer } = require("../utils/zipBuilder");

async function createRepository(req, res) {
  const { name, description, visibility, initReadme } = req.body;
  const owner = req.user.id;

  try {
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Repository name is required" });
    }

    const cleanName = name.trim();
    const existing = await Repository.findOne({ owner, name: cleanName });
    if (existing) {
      return res
        .status(409)
        .json({ message: "You already have a repository with this name" });
    }

    const initialFiles = [];
    const initialCommits = [];

    if (initReadme) {
      const readme = {
        path: "README.md",
        content: `# ${cleanName}\n\n${description || "Created with RepoX."}\n`,
      };
      initialFiles.push(readme);
      initialCommits.push({
        commitId: uuidv4(),
        message: "Initial commit",
        author: req.user.username,
        date: new Date(),
        files: [readme],
      });
    }

    const repo = await Repository.create({
      name: cleanName,
      description: description || "",
      visibility: visibility !== undefined ? Boolean(visibility) : true,
      owner,
      content: initialFiles,
      commits: initialCommits,
    });

    await User.findByIdAndUpdate(owner, {
      $addToSet: { repositories: repo._id },
    });

    const populated = await Repository.findById(repo._id).populate(
      "owner",
      "username email"
    );

    return res.status(201).json(populated);
  } catch (err) {
    console.error("Error creating repository:", err);
    return res.status(500).json({ message: "Server error creating repository" });
  }
}

async function getAllRepositories(req, res) {
  const search = (req.query.search || "").trim();
  const viewerId = req.user ? req.user.id : null;

  try {
    const visibilityFilter = viewerId
      ? { $or: [{ visibility: true }, { owner: viewerId }] }
      : { visibility: true };

    const query = search
      ? {
          $and: [
            visibilityFilter,
            {
              $or: [
                { name: { $regex: search, $options: "i" } },
                { description: { $regex: search, $options: "i" } },
              ],
            },
          ],
        }
      : visibilityFilter;

    const repos = await Repository.find(query)
      .populate("owner", "username email")
      .sort({ updatedAt: -1 })
      .lean();

    return res.json(repos);
  } catch (err) {
    console.error("Error fetching repositories:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function deleteFileFromRepo(req, res) {
  const { id } = req.params;
  const { filePath, message } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }
    if (!filePath || !filePath.trim()) {
      return res.status(400).json({ message: "File path is required" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const cleanPath = filePath.trim().replace(/^\/+/, "");
    const existing = repo.content.find((f) => f.path === cleanPath);
    if (!existing) {
      return res.status(404).json({ message: "File not found in repository" });
    }

    repo.content = repo.content.filter((f) => f.path !== cleanPath);
    const deleteCommit = {
      commitId: uuidv4(),
      message: (message && message.trim()) || `Delete ${cleanPath}`,
      author: req.user.username,
      date: new Date(),
      files: [],
    };
    repo.commits.unshift(deleteCommit);
    await repo.save();

    const io = req.app.get("io");
    if (io) {
      io.emit("repo:commit", { repoId: id, commit: deleteCommit });
    }

    return res.json({ commit: deleteCommit, repository: repo });
  } catch (err) {
    console.error("Error deleting file:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function downloadRepositoryZip(req, res) {
  const { id } = req.params;
  const viewerId = req.user ? req.user.id : null;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id).lean();
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (!repo.visibility && repo.owner.toString() !== viewerId) {
      return res.status(403).json({ message: "This repository is private" });
    }

    const files = repo.content && repo.content.length > 0
      ? repo.content
      : [{ path: "README.md", content: `# ${repo.name}\n\n${repo.description || ""}\n` }];

    const zipBuf = buildZipBuffer(files);
    const safeName = repo.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.zip"`);
    res.setHeader("Content-Length", zipBuf.length);
    return res.send(zipBuf);
  } catch (err) {
    console.error("Error generating ZIP:", err);
    return res.status(500).json({ message: "Failed to build repository ZIP" });
  }
}

async function fetchRepositoryById(req, res) {
  const { id } = req.params;
  const viewerId = req.user ? req.user.id : null;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id)
      .populate("owner", "username email bio")
      .populate({
        path: "issues",
        populate: { path: "author", select: "username" },
        options: { sort: { createdAt: -1 } },
      });

    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }

    if (!repo.visibility && repo.owner._id.toString() !== viewerId) {
      return res.status(403).json({ message: "This repository is private" });
    }

    return res.json(repo);
  } catch (err) {
    console.error("Error fetching repository:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function fetchRepositoriesForUser(req, res) {
  const { userId } = req.params;
  const viewerId = req.user ? req.user.id : null;

  try {
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const filter =
      viewerId === userId
        ? { owner: userId }
        : { owner: userId, visibility: true };

    const repos = await Repository.find(filter)
      .populate("owner", "username")
      .sort({ updatedAt: -1 })
      .lean();

    return res.json(repos);
  } catch (err) {
    console.error("Error fetching user repositories:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function updateRepositoryById(req, res) {
  const { id } = req.params;
  const { description, visibility, name } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (typeof name === "string" && name.trim()) repo.name = name.trim();
    if (typeof description === "string") repo.description = description;
    if (typeof visibility === "boolean") repo.visibility = visibility;

    await repo.save();
    return res.json(repo);
  } catch (err) {
    console.error("Error updating repository:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function createRepoCommit(req, res) {
  const { id } = req.params;
  const { message, files } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ message: "Commit message is required" });
    }
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ message: "At least one file is required" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const fileMap = new Map(repo.content.map((f) => [f.path, f.content]));
    const changedFiles = [];

    for (const file of files) {
      if (!file.path || !file.path.trim()) continue;
      const cleanPath = file.path.trim().replace(/^\/+/, "");
      const content = typeof file.content === "string" ? file.content : "";
      fileMap.set(cleanPath, content);
      changedFiles.push({ path: cleanPath, content });
    }

    if (changedFiles.length === 0) {
      return res.status(400).json({ message: "No valid files provided" });
    }

    repo.content = Array.from(fileMap.entries()).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));

    const newCommit = {
      commitId: uuidv4(),
      message: message.trim(),
      author: req.user.username,
      date: new Date(),
      files: changedFiles,
    };

    repo.commits.unshift(newCommit);
    await repo.save();

    const io = req.app.get("io");
    if (io) {
      io.emit("repo:commit", { repoId: id, commit: newCommit });
    }

    return res.status(201).json({ commit: newCommit, repository: repo });
  } catch (err) {
    console.error("Error committing to repository:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function revertRepoCommit(req, res) {
  const { id, commitId } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const targetCommit = repo.commits.find((c) => c.commitId === commitId);
    if (!targetCommit) {
      return res.status(404).json({ message: "Commit not found" });
    }

    const fileMap = new Map(repo.content.map((f) => [f.path, f.content]));
    for (const f of targetCommit.files) {
      fileMap.set(f.path, f.content);
    }

    repo.content = Array.from(fileMap.entries()).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));

    const revertCommit = {
      commitId: uuidv4(),
      message: `Revert to "${targetCommit.message}" (${commitId.slice(0, 8)})`,
      author: req.user.username,
      date: new Date(),
      files: targetCommit.files,
    };

    repo.commits.unshift(revertCommit);
    await repo.save();

    return res.json({ commit: revertCommit, repository: repo });
  } catch (err) {
    console.error("Error reverting commit:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function syncLocalCommitsToRepo(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const commitsPath = path.join(process.cwd(), ".git", "commits");
    let entries = [];
    try {
      entries = await fs.readdir(commitsPath, { withFileTypes: true });
    } catch {
      return res.status(404).json({ message: "No local .git/commits found" });
    }

    const existingIds = new Set(repo.commits.map((c) => c.commitId));
    const imported = [];
    const fileMap = new Map(repo.content.map((f) => [f.path, f.content]));

    for (const entry of entries) {
      if (!entry.isDirectory() || existingIds.has(entry.name)) continue;
      const commitDir = path.join(commitsPath, entry.name);
      const meta = await readCommitMetadata(commitDir, entry.name);
      const relFiles = await listCommitFiles(commitDir);

      const loadedFiles = [];
      for (const rel of relFiles) {
        const content = await fs.readFile(path.join(commitDir, rel), "utf8");
        loadedFiles.push({ path: rel, content });
        fileMap.set(rel, content);
      }

      const commitObj = {
        commitId: meta.id,
        message: meta.message,
        author: req.user.username,
        date: meta.date ? new Date(meta.date) : new Date(),
        files: loadedFiles,
      };
      imported.push(commitObj);
    }

    imported.sort((a, b) => new Date(b.date) - new Date(a.date));
    repo.commits = [...imported, ...repo.commits];
    repo.content = Array.from(fileMap.entries()).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));

    await repo.save();
    return res.json({
      importedCount: imported.length,
      repository: repo,
    });
  } catch (err) {
    console.error("Error syncing local commits:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function syncS3CommitsToRepo(req, res) {
  const { id } = req.params;
  const METADATA_NAMES = new Set(["commit.json", "commit", "commits"]);

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const { s3, S3_BUCKET } = require("../config/aws-config");
    let continuationToken = undefined;
    const scopedPrefix = `repos/${id}/commits/`;
    const grouped = new Map();

    async function collectFromPrefix(prefix) {
      continuationToken = undefined;
      do {
        const data = await s3
          .listObjectsV2({
            Bucket: S3_BUCKET,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          })
          .promise();

        for (const obj of data.Contents || []) {
          const key = obj.Key;
          if (!key || key.endsWith("/")) continue;
          const afterPrefix = key.slice(prefix.length);
          const parts = afterPrefix.split("/");
          if (parts.length < 2) continue;
          const commitId = parts[0];
          const relPath = parts.slice(1).join("/");
          if (!grouped.has(commitId)) grouped.set(commitId, []);
          grouped.get(commitId).push({ key, relPath });
        }

        continuationToken = data.IsTruncated ? data.NextContinuationToken : undefined;
      } while (continuationToken);
    }

    await collectFromPrefix(scopedPrefix);
    if (grouped.size === 0) {
      await collectFromPrefix("commits/");
    }

    const existingIds = new Set(repo.commits.map((c) => c.commitId));
    const fileMap = new Map(repo.content.map((f) => [f.path, f.content]));
    const imported = [];

    for (const [commitId, items] of grouped.entries()) {
      if (existingIds.has(commitId)) continue;

      let meta = { id: commitId, message: "(synced from S3)", date: null };
      const loadedFiles = [];

      for (const { key, relPath } of items) {
        const objData = await s3.getObject({ Bucket: S3_BUCKET, Key: key }).promise();
        const text = objData.Body.toString("utf8");

        if (METADATA_NAMES.has(relPath)) {
          try {
            const parsed = JSON.parse(text);
            meta = {
              id: parsed.id || commitId,
              message: parsed.message || meta.message,
              date: parsed.date || meta.date,
            };
          } catch {
            // Keep default metadata
          }
        } else {
          loadedFiles.push({ path: relPath, content: text });
          fileMap.set(relPath, text);
        }
      }

      imported.push({
        commitId: meta.id,
        message: meta.message,
        author: req.user.username,
        date: meta.date ? new Date(meta.date) : new Date(),
        files: loadedFiles,
      });
    }

    imported.sort((a, b) => new Date(b.date) - new Date(a.date));
    repo.commits = [...imported, ...repo.commits];
    repo.content = Array.from(fileMap.entries()).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));

    await repo.save();

    const io = req.app.get("io");
    if (io && imported.length > 0) {
      io.emit("repo:commit", { repoId: id, commit: imported[0] });
    }

    return res.json({
      importedCount: imported.length,
      bucket: S3_BUCKET,
      repository: repo,
    });
  } catch (err) {
    console.error("Error syncing S3 commits:", err);
    return res.status(500).json({
      message: err.message || "Failed to sync commits from S3",
    });
  }
}

async function pushCommitsFromCli(req, res) {
  const { id } = req.params;
  const { commits } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }
    if (!Array.isArray(commits) || commits.length === 0) {
      return res.status(400).json({ message: "Commits array is required" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const existingIds = new Set(repo.commits.map((c) => c.commitId));
    const fileMap = new Map(repo.content.map((f) => [f.path, f.content]));
    const pushed = [];

    const ordered = [...commits].sort(
      (a, b) => new Date(a.date || 0) - new Date(b.date || 0)
    );

    for (const c of ordered) {
      const commitId = c.commitId || c.id;
      if (!commitId || existingIds.has(commitId)) continue;

      const loadedFiles = [];
      for (const f of c.files || []) {
        if (!f.path) continue;
        const cleanPath = String(f.path).trim().replace(/^\/+/, "");
        const content = typeof f.content === "string" ? f.content : "";
        loadedFiles.push({ path: cleanPath, content });
        fileMap.set(cleanPath, content);
      }

      const commitObj = {
        commitId,
        message: (c.message || "CLI commit").trim(),
        author: c.author || req.user.username,
        date: c.date ? new Date(c.date) : new Date(),
        files: loadedFiles,
      };
      pushed.push(commitObj);
      existingIds.add(commitId);
    }

    if (pushed.length > 0) {
      const newestFirst = [...pushed].reverse();
      repo.commits = [...newestFirst, ...repo.commits];
      repo.content = Array.from(fileMap.entries()).map(([filePath, content]) => ({
        path: filePath,
        content,
      }));
      await repo.save();

      const io = req.app.get("io");
      if (io) {
        io.emit("repo:commit", { repoId: id, commit: newestFirst[0] });
      }
    }

    return res.json({
      pushedCount: pushed.length,
      repository: repo,
    });
  } catch (err) {
    console.error("Error pushing CLI commits:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function toggleVisibilityById(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    repo.visibility = !repo.visibility;
    await repo.save();
    return res.json({ visibility: repo.visibility, repository: repo });
  } catch (err) {
    console.error("Error toggling visibility:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function toggleStarRepository(req, res) {
  const { id } = req.params;
  const userId = req.user.id;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }

    const alreadyStarred = repo.stars.some((uid) => uid.toString() === userId);
    if (alreadyStarred) {
      repo.stars.pull(userId);
      await User.findByIdAndUpdate(userId, { $pull: { starRepos: id } });
    } else {
      repo.stars.push(userId);
      await User.findByIdAndUpdate(userId, { $addToSet: { starRepos: id } });
    }

    await repo.save();
    return res.json({
      starred: !alreadyStarred,
      starsCount: repo.stars.length,
      stars: repo.stars,
    });
  } catch (err) {
    console.error("Error toggling star:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function deleteRepositoryById(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const repo = await Repository.findById(id);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }
    if (repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    await Issue.deleteMany({ repository: id });
    await User.findByIdAndUpdate(repo.owner, { $pull: { repositories: id } });
    await User.updateMany({ starRepos: id }, { $pull: { starRepos: id } });
    await Repository.findByIdAndDelete(id);

    return res.json({ message: "Repository deleted successfully" });
  } catch (err) {
    console.error("Error deleting repository:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

module.exports = {
  createRepository,
  getAllRepositories,
  fetchRepositoryById,
  fetchRepositoriesForUser,
  updateRepositoryById,
  createRepoCommit,
  revertRepoCommit,
  syncLocalCommitsToRepo,
  syncS3CommitsToRepo,
  pushCommitsFromCli,
  deleteFileFromRepo,
  downloadRepositoryZip,
  toggleVisibilityById,
  toggleStarRepository,
  deleteRepositoryById,
};

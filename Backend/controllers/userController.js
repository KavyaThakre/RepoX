const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/userModel");
const Repository = require("../models/repoModel");
const { getJwtSecret } = require("../middleware/authMiddleware");

function sanitizeUser(userDoc) {
  const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  return obj;
}

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), username: user.username },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

async function signup(req, res) {
  const { username, email, password, bio } = req.body;
  try {
    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ message: "Username, email, and password are required" });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const existing = await User.findOne({
      $or: [{ username: username.trim() }, { email: email.trim().toLowerCase() }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ message: "Username or email already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      bio: bio || "",
    });

    const token = signToken(user);
    return res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error("Error during signup:", err);
    return res.status(500).json({ message: "Server error during signup" });
  }
}

async function login(req, res) {
  const { email, username, identifier, password } = req.body;
  const loginKey = (identifier || email || username || "").trim();

  try {
    if (!loginKey || !password) {
      return res
        .status(400)
        .json({ message: "Email/username and password are required" });
    }

    const user = await User.findOne({
      $or: [{ email: loginKey.toLowerCase() }, { username: loginKey }],
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error("Error during login:", err);
    return res.status(500).json({ message: "Server error during login" });
  }
}

async function getAllUsers(req, res) {
  try {
    const users = await User.find({}, "-password")
      .sort({ createdAt: -1 })
      .lean();
    return res.json(users);
  } catch (err) {
    console.error("Error fetching users:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function getUserProfile(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const user = await User.findById(id, "-password")
      .populate({
        path: "repositories",
        select: "name description visibility stars createdAt updatedAt owner",
      })
      .populate({
        path: "starRepos",
        select: "name description visibility stars owner",
        populate: { path: "owner", select: "username" },
      });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isOwner = req.user && req.user.id === id;
    const obj = user.toObject();
    if (!isOwner) {
      obj.repositories = (obj.repositories || []).filter((r) => r.visibility);
    }

    return res.json(obj);
  } catch (err) {
    console.error("Error fetching profile:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function updateUserProfile(req, res) {
  const { id } = req.params;
  const { email, password, bio } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (!req.user || req.user.id !== id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const updates = {};
    if (typeof bio === "string") updates.bio = bio;
    if (typeof email === "string" && email.trim()) {
      updates.email = email.trim().toLowerCase();
    }
    if (typeof password === "string" && password.length > 0) {
      if (password.length < 6) {
        return res
          .status(400)
          .json({ message: "Password must be at least 6 characters" });
      }
      const salt = await bcrypt.genSalt(10);
      updates.password = await bcrypt.hash(password, salt);
    }

    const updated = await User.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json(updated);
  } catch (err) {
    console.error("Error updating profile:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function deleteUserProfile(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (!req.user || req.user.id !== id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "User not found" });
    }

    await Repository.deleteMany({ owner: id });
    return res.json({ message: "User profile deleted" });
  } catch (err) {
    console.error("Error deleting user:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function toggleFollowUser(req, res) {
  const { id } = req.params;
  const currentUserId = req.user.id;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (id === currentUserId) {
      return res.status(400).json({ message: "Cannot follow yourself" });
    }

    const target = await User.findById(id);
    const current = await User.findById(currentUserId);
    if (!target || !current) {
      return res.status(404).json({ message: "User not found" });
    }

    const alreadyFollowing = current.followedUsers.some(
      (uid) => uid.toString() === id
    );

    if (alreadyFollowing) {
      current.followedUsers.pull(id);
    } else {
      current.followedUsers.push(id);
    }
    await current.save();

    return res.json({
      following: !alreadyFollowing,
      followedUsers: current.followedUsers,
    });
  } catch (err) {
    console.error("Error toggling follow:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

module.exports = {
  signup,
  login,
  getAllUsers,
  getUserProfile,
  updateUserProfile,
  deleteUserProfile,
  toggleFollowUser,
};

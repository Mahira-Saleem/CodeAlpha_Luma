const express = require("express");
const { supabase } = require("../config/supabase");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { cleanText, isValidUrl } = require("../utils/sanitize");

const router = express.Router();

router.get("/discover", optionalAuth, async (req, res) => {
  try {
    const currentUserId = req.user ? req.user.id : null;

    const { data: users, error } = await supabase
      .from("users")
      .select("id, username, display_name, bio, avatar_url, accent_color, created_at")
      .order("created_at", { ascending: false })
      .limit(24);

    if (error) {
      return res.status(500).json({ error: "Could not load users." });
    }

    let followingSet = new Set();
    if (currentUserId) {
      const { data: followingRows } = await supabase
        .from("followers")
        .select("following_id")
        .eq("follower_id", currentUserId);

      if (followingRows) {
        followingSet = new Set(followingRows.map((r) => r.following_id));
      }
    }

    const filtered = (users || [])
      .filter((u) => u.id !== currentUserId)
      .map((u) => ({
        ...u,
        is_following: followingSet.has(u.id)
      }));

    return res.json({ users: filtered });
  } catch (err) {
    console.error("DISCOVER USERS ERROR:", err);
    return res.status(500).json({ error: "Failed to load people." });
  }
});

router.get("/activity", requireAuth, async (req, res) => {
  try {
    const myId = req.user.id;

    const [followersRes, myPostsRes] = await Promise.all([
      supabase
        .from("followers")
        .select(`
          created_at,
          follower:users!followers_follower_id_fkey (id, username, display_name, accent_color)
        `)
        .eq("following_id", myId)
        .order("created_at", { ascending: false })
        .limit(15),
      supabase.from("posts").select("id, caption").eq("user_id", myId)
    ]);

    const myPosts = myPostsRes.data || [];
    const postIds = myPosts.map((p) => p.id);
    const captionMap = new Map(myPosts.map((p) => [p.id, p.caption]));

    let likesRows = [];
    let commentsRows = [];

    if (postIds.length > 0) {
      const [lRes, cRes] = await Promise.all([
        supabase
          .from("likes")
          .select(`
            post_id,
            created_at,
            user:users!likes_user_id_fkey (id, username, display_name, accent_color)
          `)
          .in("post_id", postIds)
          .neq("user_id", myId)
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("comments")
          .select(`
            id,
            post_id,
            body,
            created_at,
            author:users!comments_user_id_fkey (id, username, display_name, accent_color)
          `)
          .in("post_id", postIds)
          .neq("user_id", myId)
          .order("created_at", { ascending: false })
          .limit(15)
      ]);
      likesRows = lRes.data || [];
      commentsRows = cRes.data || [];
    }

    const items = [];

    for (const f of followersRes.data || []) {
      if (f.follower) {
        items.push({
          type: "follow",
          actor: f.follower,
          text: `started following you`,
          created_at: f.created_at
        });
      }
    }

    for (const l of likesRows) {
      if (l.user) {
        items.push({
          type: "like",
          actor: l.user,
          text: `liked your post "${(captionMap.get(l.post_id) || "").slice(0, 36)}"`,
          created_at: l.created_at
        });
      }
    }

    for (const c of commentsRows) {
      if (c.author) {
        items.push({
          type: "comment",
          actor: c.author,
          text: `commented: "${c.body.slice(0, 48)}"`,
          created_at: c.created_at
        });
      }
    }

    items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return res.json({ activities: items.slice(0, 25) });
  } catch (err) {
    console.error("ACTIVITY ERROR:", err);
    return res.status(500).json({ error: "Could not load activity." });
  }
});

router.get("/:username", optionalAuth, async (req, res) => {
  try {
    const username = cleanText(req.params.username, 24).toLowerCase();
    const currentUserId = req.user ? req.user.id : null;

    const { data: profile, error } = await supabase
      .from("users")
      .select("id, username, display_name, bio, avatar_url, accent_color, created_at")
      .eq("username", username)
      .maybeSingle();

    if (error || !profile) {
      return res.status(404).json({ error: "User not found." });
    }

    const [followersListRes, followingListRes, postsRes, isFollowingRes] = await Promise.all([
      supabase
        .from("followers")
        .select("follower:users!followers_follower_id_fkey (id, username, display_name, bio, accent_color)")
        .eq("following_id", profile.id),
      supabase
        .from("followers")
        .select("following:users!followers_following_id_fkey (id, username, display_name, bio, accent_color)")
        .eq("follower_id", profile.id),
      supabase
        .from("posts")
        .select("id, caption, image_url, mood_tag, created_at")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false }),
      currentUserId
        ? supabase
            .from("followers")
            .select("follower_id")
            .eq("follower_id", currentUserId)
            .eq("following_id", profile.id)
            .maybeSingle()
        : Promise.resolve({ data: null })
    ]);

    const followersList = (followersListRes.data || []).map((r) => r.follower).filter(Boolean);
    const followingList = (followingListRes.data || []).map((r) => r.following).filter(Boolean);

    return res.json({
      profile,
      stats: {
        followers: followersList.length,
        following: followingList.length,
        posts: (postsRes.data || []).length
      },
      followers_list: followersList,
      following_list: followingList,
      is_following: Boolean(isFollowingRes.data),
      posts: postsRes.data || []
    });
  } catch (err) {
    console.error("PROFILE ERROR:", err);
    return res.status(500).json({ error: "Could not load profile." });
  }
});

router.patch("/me", requireAuth, async (req, res) => {
  try {
    const displayName = cleanText(req.body.display_name, 50);
    const bio = cleanText(req.body.bio, 180);
    const avatarUrl = typeof req.body.avatar_url === "string" ? req.body.avatar_url.trim() : "";

    if (!displayName) {
      return res.status(400).json({ error: "Display name is required." });
    }
    if (avatarUrl && !isValidUrl(avatarUrl)) {
      return res.status(400).json({ error: "Avatar URL must start with http:// or https://." });
    }

    const { data: updated, error } = await supabase
      .from("users")
      .update({
        display_name: displayName,
        bio,
        avatar_url: avatarUrl
      })
      .eq("id", req.user.id)
      .select("id, username, display_name, email, bio, avatar_url, accent_color, created_at")
      .single();

    if (error) {
      return res.status(500).json({ error: "Could not update profile." });
    }

    return res.json({ user: updated });
  } catch (err) {
    console.error("UPDATE PROFILE ERROR:", err);
    return res.status(500).json({ error: "Profile update failed." });
  }
});

router.post("/:id/follow", requireAuth, async (req, res) => {
  try {
    const targetId = cleanText(req.params.id, 64);
    const followerId = req.user.id;

    if (targetId === followerId) {
      return res.status(400).json({ error: "You cannot follow yourself." });
    }

    const { data: existing } = await supabase
      .from("followers")
      .select("follower_id")
      .eq("follower_id", followerId)
      .eq("following_id", targetId)
      .maybeSingle();

    let following = false;
    if (existing) {
      await supabase
        .from("followers")
        .delete()
        .eq("follower_id", followerId)
        .eq("following_id", targetId);
      following = false;
    } else {
      await supabase
        .from("followers")
        .insert({ follower_id: followerId, following_id: targetId });
      following = true;
    }

    const { count } = await supabase
      .from("followers")
      .select("*", { count: "exact", head: true })
      .eq("following_id", targetId);

    return res.json({ following, followers_count: count || 0 });
  } catch (err) {
    console.error("FOLLOW ERROR:", err);
    return res.status(500).json({ error: "Follow action failed." });
  }
});

module.exports = router;